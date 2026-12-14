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

    private var timer: Timer?
    private var wasGameRunning: Bool = false
    private var lastLoggedMinute: Int = -1
    private var limitedPIDs: Set<pid_t> = []
    private var isDailyLimitActive: Bool = false
    private var lastRemoteRefresh: Date = .distantPast
    private var remoteRefreshTask: Task<Void, Never>?
    private var tickInProgress = false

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
    }

    init(
        detector: GameDetector = GameDetector(),
        breakEnforcer: BreakEnforcer = BreakEnforcer(),
        processController: ProcessController = ProcessController(),
        overlayController: OverlayController = OverlayController(),
        meowPlayer: MeowPlayer = MeowPlayer(),
        statusBarController: StatusBarController = StatusBarController(),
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
        remoteRefreshTask?.cancel()
        remoteRefreshTask = nil
        resetScreenTimeEnforcement()
        Task {
            await screenTimeClient.syncPendingUsage()
        }
        Logger.log("service_stopped")
    }

    private func handleTick() async {
        guard !tickInProgress else { return }
        tickInProgress = true
        defer { tickInProgress = false }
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

        // Enforcement must keep ticking even when the backend is offline.
        if shouldRefreshRemoteState() && remoteRefreshTask == nil {
            lastRemoteRefresh = Date()
            remoteRefreshTask = Task { [weak self] in
                guard let self else { return }
                _ = await screenTimeClient.refreshIfNeeded(force: true)
                remoteRefreshTask = nil
            }
        }

        let screenTimeState = await screenTimeClient.currentState()
        let gameFrontmost = gameExists && detector.isGameFrontmost()
        guard screenTimeState.isActive else {
            resetScreenTimeEnforcement()
            await updateStatusSnapshot(
                gameExists: gameExists,
                gameFrontmost: gameFrontmost,
                currentState: screenTimeState
            )
            return
        }

        let gameAlive = processController.anyAlive(in: breakEnforcer.gamePIDs)

        let decision = breakEnforcer.tick(
            gameExists: gameExists,
            gameFrontmost: gameFrontmost,
            gamePIDsAlive: gameAlive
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
        let finalState = await screenTimeClient.currentState()
        await updateStatusSnapshot(
            gameExists: gameExists,
            gameFrontmost: gameFrontmost,
            currentState: finalState
        )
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
            // Block interaction with the overlay, not SIGSTOP. Suspending every
            // game thread interrupts uploads and can leave its network client stuck.
            breakEnforcer.beginBreak(gamePIDs: currentGamePIDs)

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
                "game_pids": pidList(breakEnforcer.gamePIDs),
                "screen_count": String(screens.count),
                "overlay": shouldPresentOverlay ? "shown" : "suppressed"
            ])

        case .endBreak(let reason):
            overlayController.hide()
            meowPlayer.playRandomMeow()

            // Only return focus when the break overlay still owns it. Do not
            // interrupt another app the user switched to during the break.
            if NSWorkspace.shared.frontmostApplication?.processIdentifier == ProcessInfo.processInfo.processIdentifier,
               let pid = processController.alivePIDs(in: breakEnforcer.gamePIDs).sorted().first {
                NSRunningApplication(processIdentifier: pid)?.activate(options: [])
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
                clearDailyLimit()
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
        limitedPIDs.formUnion(currentGamePIDs)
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

        guard !overlayController.isShowing else { return }
        overlayController.show(
            on: screens,
            title: "\(state.displayName) time is used up",
            subtitle: dailyLimitSubtitle(for: state),
            detailText: nil
        )
        NSApp.activate(ignoringOtherApps: true)
    }

    private func clearDailyLimit() {
        limitedPIDs.removeAll()
        isDailyLimitActive = false
    }

    private func shouldRefreshRemoteState() -> Bool {
        Date().timeIntervalSince(lastRemoteRefresh) > 12
    }

    private func resetScreenTimeEnforcement() {
        if isDailyLimitActive {
            clearDailyLimit()
        } else {
            limitedPIDs.removeAll()
        }

        breakEnforcer.reset()
        overlayController.hide()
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
