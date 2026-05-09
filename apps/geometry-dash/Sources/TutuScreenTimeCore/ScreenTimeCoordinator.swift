import AppKit
import Foundation

@MainActor
public final class ScreenTimeCoordinator {
    private let detector: GameDetector
    private let breakEnforcer: BreakEnforcer
    private let processController: ProcessController
    private let overlayController: OverlayController
    private let meowPlayer: MeowPlayer
    private let screenTimeClient: ScreenTimeAPIClient
    private let statusBarController: StatusBarController
    private let colorFilterController: ColorFilterControlling
    private let grayscaleMirrorController: GrayscaleMirrorController

    private var timer: Timer?
    private var wasGameRunning: Bool = false
    private var lastLoggedMinute: Int = -1
    private var limitedPIDs: Set<pid_t> = []
    private var isDailyLimitActive: Bool = false
    private var lastRemoteRefresh: Date = .distantPast

    nonisolated static func shouldPresentGameOverlay(hasResolvedGameScreen: Bool) -> Bool {
        hasResolvedGameScreen
    }

    nonisolated static func shouldPresentDailyLimitOverlay(gameFrontmost: Bool, isBreakActive: Bool) -> Bool {
        gameFrontmost && !isBreakActive
    }

    public init() {
        self.detector = GameDetector()
        self.breakEnforcer = BreakEnforcer()
        self.processController = ProcessController()
        self.overlayController = OverlayController()
        self.meowPlayer = MeowPlayer()
        self.screenTimeClient = ScreenTimeAPIClient(target: "geometry_dash", displayName: "Geometry Dash")
        self.statusBarController = StatusBarController()
        self.colorFilterController = SystemColorFilterController()
        self.grayscaleMirrorController = GrayscaleMirrorController()
    }

    init(
        detector: GameDetector = GameDetector(),
        breakEnforcer: BreakEnforcer = BreakEnforcer(),
        processController: ProcessController = ProcessController(),
        overlayController: OverlayController = OverlayController(),
        meowPlayer: MeowPlayer = MeowPlayer(),
        statusBarController: StatusBarController = StatusBarController(),
        colorFilterController: ColorFilterControlling = SystemColorFilterController(),
        grayscaleMirrorController: GrayscaleMirrorController = GrayscaleMirrorController(),
        screenTimeClient: ScreenTimeAPIClient = ScreenTimeAPIClient(
            target: "geometry_dash",
            displayName: "Geometry Dash"
        )
    ) {
        self.detector = detector
        self.breakEnforcer = breakEnforcer
        self.processController = processController
        self.overlayController = overlayController
        self.meowPlayer = meowPlayer
        self.statusBarController = statusBarController
        self.colorFilterController = colorFilterController
        self.grayscaleMirrorController = grayscaleMirrorController
        self.screenTimeClient = screenTimeClient
    }

    public func start() {
        Logger.log("service_started", fields: [
            "trigger_seconds": String(breakEnforcer.triggerSeconds),
            "break_seconds": String(breakEnforcer.breakDurationSeconds)
        ])

        Task {
            let currentState = await screenTimeClient.refreshIfNeeded(force: true)
            await self.updateStatusSnapshot(
                gameExists: false,
                gameFrontmost: false,
                currentState: currentState
            )
        }

        timer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            Task { @MainActor [weak self] in
                await self?.handleTick()
            }
        }
        timer?.tolerance = 0.2
        if let timer {
            RunLoop.main.add(timer, forMode: .common)
        }
    }

    public func stop() {
        timer?.invalidate()
        timer = nil
        overlayController.hide()
        grayscaleMirrorController.hide()
        colorFilterController.restoreOriginalState()
        Task {
            await screenTimeClient.syncPendingUsage()
        }
        Logger.log("service_stopped")
    }

    private func handleTick() async {
        let gameProcesses = detector.currentGameProcesses()
        let gamePIDs = Set(gameProcesses.map(\.pid))
        let gameExists = !gamePIDs.isEmpty

        if gameExists && !wasGameRunning {
            Logger.log("game_detected", fields: [
                "pids": pidList(gamePIDs)
            ])
        } else if !gameExists && wasGameRunning {
            Logger.log("game_lost")
        }
        wasGameRunning = gameExists

        if shouldRefreshRemoteState() {
            _ = await screenTimeClient.refreshIfNeeded(force: true)
            lastRemoteRefresh = Date()
        }

        let screenTimeState = await screenTimeClient.currentState()
        let gameFrontmost = gameExists && detector.isGameFrontmost()
        guard screenTimeState.isActive else {
            resetScreenTimeEnforcement()
            await updateGrayscaleEffect(
                gameExists: gameExists,
                gameFrontmost: gameFrontmost,
                gamePIDs: gamePIDs
            )
            await updateStatusSnapshot(
                gameExists: gameExists,
                gameFrontmost: gameFrontmost,
                currentState: screenTimeState
            )
            return
        }

        let pausedAlive = processController.anyAlive(in: breakEnforcer.pausedPIDs)

        let decision = breakEnforcer.tick(
            gameExists: gameExists,
            gameFrontmost: gameFrontmost,
            pausedPIDsAlive: pausedAlive
        )

        logActivePlaytimeMilestoneIfNeeded()
        apply(decision: decision, currentGamePIDs: gamePIDs, currentState: screenTimeState)
        await handleDailyLimit(
            gameExists: gameExists,
            gameFrontmost: gameFrontmost,
            decision: decision,
            currentGamePIDs: gamePIDs,
            currentState: screenTimeState
        )
        await updateGrayscaleEffect(
            gameExists: gameExists,
            gameFrontmost: gameFrontmost,
            gamePIDs: gamePIDs
        )
        let finalState = await screenTimeClient.currentState()
        await updateStatusSnapshot(
            gameExists: gameExists,
            gameFrontmost: gameFrontmost,
            currentState: finalState
        )
    }

    private func updateGrayscaleEffect(
        gameExists: Bool,
        gameFrontmost: Bool,
        gamePIDs: Set<pid_t>
    ) async {
        let shouldShow =
            gameExists &&
            gameFrontmost &&
            !breakEnforcer.isBreakActive &&
            !isDailyLimitActive

        guard shouldShow else {
            grayscaleMirrorController.hide()
            colorFilterController.restoreOriginalState()
            return
        }

        var screens = detector.gameScreens(for: gamePIDs)
        if screens.isEmpty {
            screens = NSScreen.screens
        }
        await grayscaleMirrorController.show(on: screens, gamePIDs: gamePIDs)
    }

    private func apply(
        decision: BreakDecision,
        currentGamePIDs: Set<pid_t>,
        currentState: ScreenTimeState
    ) {
        switch decision {
        case .none:
            return

        case .playtimeReset:
            lastLoggedMinute = -1
            Logger.log("playtime_reset", fields: ["reason": "game_not_running"])

        case .startBreak:
            let pausedPIDs = processController.stopProcesses(currentGamePIDs)
            breakEnforcer.beginBreak(pausedPIDs: pausedPIDs.isEmpty ? currentGamePIDs : pausedPIDs)

            let screens = detector.gameScreens(for: currentGamePIDs)
            let shouldPresentOverlay = Self.shouldPresentGameOverlay(
                hasResolvedGameScreen: !screens.isEmpty
            )

            if shouldPresentOverlay {
                NSApp.activate(ignoringOtherApps: true)
                meowPlayer.playRandomMeow()
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    overlayController.show(
                        on: screens,
                        title: "look out the window",
                        subtitle: breakSubtitle(for: currentState),
                        detailText: nil
                    )
                }
            } else {
                Logger.log("overlay_suppressed", fields: [
                    "mode": "break",
                    "reason": "game_window_not_visible"
                ])
            }
            Logger.log("break_started", fields: [
                "paused_pids": pidList(breakEnforcer.pausedPIDs),
                "screen_count": String(screens.count),
                "overlay": shouldPresentOverlay ? "shown" : "suppressed"
            ])

        case .endBreak(let reason):
            overlayController.hide()
            meowPlayer.playRandomMeow()

            let resumablePIDs = processController.alivePIDs(in: breakEnforcer.pausedPIDs)
            if !resumablePIDs.isEmpty {
                let resumed = processController.resumeProcesses(resumablePIDs)
                Logger.log("processes_resumed", fields: ["pids": pidList(resumed)])
            }

            breakEnforcer.completeBreak()
            lastLoggedMinute = -1
            Logger.log("break_ended", fields: ["reason": endReasonLabel(reason)])
        }
    }

    private func handleDailyLimit(
        gameExists: Bool,
        gameFrontmost: Bool,
        decision: BreakDecision,
        currentGamePIDs: Set<pid_t>,
        currentState: ScreenTimeState
    ) async {
        if isDailyLimitActive {
            if currentState.remainingSeconds > 0 {
                resumeLimitedProcesses()
                if !breakEnforcer.isBreakActive {
                    overlayController.hide()
                }
            } else if Self.shouldPresentDailyLimitOverlay(
                gameFrontmost: gameFrontmost,
                isBreakActive: breakEnforcer.isBreakActive
            ) {
                presentDailyLimitOverlay(for: currentState)
            }
        }

        guard gameExists else {
            return
        }

        if gameFrontmost && !breakEnforcer.isBreakActive {
            let updatedState = await screenTimeClient.noteActiveSecond()
            if updatedState.remainingSeconds <= 0 {
                activateDailyLimit(currentGamePIDs: currentGamePIDs, state: updatedState)
            }
        }

        if case .endBreak = decision {
            let refreshedState = await screenTimeClient.currentState()
            if refreshedState.remainingSeconds <= 0 {
                activateDailyLimit(currentGamePIDs: currentGamePIDs, state: refreshedState)
            }
        }
    }

    private func activateDailyLimit(currentGamePIDs: Set<pid_t>, state: ScreenTimeState) {
        let paused = processController.stopProcesses(currentGamePIDs)
        limitedPIDs = paused.isEmpty ? currentGamePIDs : paused
        isDailyLimitActive = true
        presentDailyLimitOverlay(for: state)
    }

    private func presentDailyLimitOverlay(for state: ScreenTimeState) {
        let screens = detector.gameScreens(for: limitedPIDs)
        guard Self.shouldPresentGameOverlay(hasResolvedGameScreen: !screens.isEmpty) else {
            Logger.log("overlay_suppressed", fields: [
                "mode": "daily_limit",
                "reason": "game_window_not_visible"
            ])
            return
        }

        overlayController.show(
            on: screens,
            title: "\(state.displayName) time is used up",
            subtitle: dailyLimitSubtitle(for: state),
            detailText: nil
        )
        NSApp.activate(ignoringOtherApps: true)
    }

    private func resumeLimitedProcesses() {
        let resumable = processController.alivePIDs(in: limitedPIDs)
        if !resumable.isEmpty {
            _ = processController.resumeProcesses(resumable)
        }
        limitedPIDs.removeAll()
        isDailyLimitActive = false
    }

    private func shouldRefreshRemoteState() -> Bool {
        Date().timeIntervalSince(lastRemoteRefresh) > 12
    }

    private func resetScreenTimeEnforcement() {
        if isDailyLimitActive {
            resumeLimitedProcesses()
        } else {
            limitedPIDs.removeAll()
        }

        let pausedPIDs = processController.alivePIDs(in: breakEnforcer.pausedPIDs)
        if !pausedPIDs.isEmpty {
            _ = processController.resumeProcesses(pausedPIDs)
        }

        breakEnforcer.reset()
        overlayController.hide()
        grayscaleMirrorController.hide()
        lastLoggedMinute = -1
    }

    private func breakSubtitle(for state: ScreenTimeState) -> String {
        "Break time. \(max(0, state.remainingSeconds / 60)) minutes left today."
    }

    private func dailyLimitSubtitle(for state: ScreenTimeState) -> String {
        "Daily limit reached. Wait for the next daily reset."
    }

    private func logActivePlaytimeMilestoneIfNeeded() {
        guard !breakEnforcer.isBreakActive else {
            return
        }
        let activeSeconds = breakEnforcer.activeSeconds
        guard activeSeconds > 0, activeSeconds % 60 == 0 else {
            return
        }
        let minute = activeSeconds / 60
        guard minute != lastLoggedMinute else {
            return
        }
        lastLoggedMinute = minute
        Logger.log("active_playtime", fields: ["seconds": String(activeSeconds)])
    }

    private func endReasonLabel(_ reason: BreakEndReason) -> String {
        switch reason {
        case .durationElapsed:
            return "duration_elapsed"
        case .gameExited:
            return "game_exited"
        }
    }

    private func pidList(_ pids: Set<pid_t>) -> String {
        pids
            .map(String.init)
            .sorted()
            .joined(separator: ",")
    }

    private func updateStatusSnapshot(
        gameExists: Bool,
        gameFrontmost: Bool,
        currentState: ScreenTimeState
    ) async {
        let diagnostics = await screenTimeClient.diagnostics()
        let snapshot = ScreenTimeMenuSnapshot(
            displayName: currentState.displayName,
            isScreenTimeActive: currentState.isActive,
            isGameDetected: gameExists,
            isGameFrontmost: gameFrontmost,
            isBreakActive: breakEnforcer.isBreakActive,
            breakRemainingSeconds: breakEnforcer.isBreakActive
                ? max(0, breakEnforcer.breakDurationSeconds - breakEnforcer.breakElapsedSeconds)
                : nil,
            isDailyLimitActive: isDailyLimitActive,
            activeUsedSeconds: currentState.activeUsedSeconds,
            secondsUntilBreak: breakEnforcer.isBreakActive
                ? nil
                : max(0, breakEnforcer.triggerSeconds - breakEnforcer.activeSeconds),
            syncDiagnostics: diagnostics
        )
        statusBarController.update(with: snapshot)
    }
}
