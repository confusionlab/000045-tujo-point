import AppKit
import Foundation

struct ScreenTimeMenuSnapshot {
    let displayName: String
    let isScreenTimeActive: Bool
    let isGameDetected: Bool
    let isGameFrontmost: Bool
    let isBreakActive: Bool
    let breakRemainingSeconds: Int?
    let isDailyLimitActive: Bool
    let activeUsedSeconds: Int
    let secondsUntilBreak: Int?
    let syncDiagnostics: ScreenTimeClientDiagnostics
}

@MainActor
final class StatusBarController: NSObject {
    private let statusItem: NSStatusItem
    private let statusMenuItem = NSMenuItem()
    private let elapsedMenuItem = NSMenuItem()
    private let breakMenuItem = NSMenuItem()
    private let syncMenuItem = NSMenuItem()

    override init() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        super.init()

        let menu = NSMenu()

        let titleItem = NSMenuItem(title: "TuJo Point", action: nil, keyEquivalent: "")
        titleItem.isEnabled = false
        menu.addItem(titleItem)

        [statusMenuItem, elapsedMenuItem, breakMenuItem, syncMenuItem].forEach { item in
            item.isEnabled = false
            menu.addItem(item)
        }

        menu.addItem(.separator())
        let quitItem = NSMenuItem(title: "Quit TuJo Point", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
        update(with: ScreenTimeMenuSnapshot(
            displayName: "Geometry Dash",
            isScreenTimeActive: true,
            isGameDetected: false,
            isGameFrontmost: false,
            isBreakActive: false,
            breakRemainingSeconds: nil,
            isDailyLimitActive: false,
            activeUsedSeconds: 0,
            secondsUntilBreak: 18 * 60,
            syncDiagnostics: ScreenTimeClientDiagnostics(phase: .connected, pendingUsageSeconds: 0)
        ))
    }

    func update(with snapshot: ScreenTimeMenuSnapshot) {
        statusItem.button?.title = buttonTitle(for: snapshot)

        let statusText = statusLine(for: snapshot)
        let elapsedText = "Elapsed today: \(formatElapsed(snapshot.activeUsedSeconds))"
        let nextBreakText = nextBreakLine(for: snapshot)
        let syncText = syncLine(for: snapshot.syncDiagnostics)

        statusMenuItem.title = statusText
        elapsedMenuItem.title = elapsedText
        breakMenuItem.title = nextBreakText
        syncMenuItem.title = syncText

        statusItem.button?.toolTip = [statusText, elapsedText, nextBreakText, syncText].joined(separator: "\n")
    }

    @objc private func quitApp() {
        NSApp.terminate(nil)
    }

    private func buttonTitle(for snapshot: ScreenTimeMenuSnapshot) -> String {
        if !snapshot.isScreenTimeActive {
            return "TuJo Off"
        }
        if snapshot.isDailyLimitActive {
            return "TuJo Limit"
        }
        if snapshot.isBreakActive {
            return "TuJo Break"
        }
        if snapshot.isGameDetected && snapshot.isGameFrontmost {
            return "TuJo On"
        }
        if snapshot.isGameDetected {
            return "TuJo Wait"
        }
        return "TuJo"
    }

    private func statusLine(for snapshot: ScreenTimeMenuSnapshot) -> String {
        if !snapshot.isScreenTimeActive {
            return "Status: screen time is off"
        }
        if snapshot.isDailyLimitActive {
            return "Status: daily limit reached"
        }
        if snapshot.isBreakActive {
            return "Status: eye break active"
        }
        if snapshot.isGameDetected && snapshot.isGameFrontmost {
            return "Status: counting now"
        }
        if snapshot.isGameDetected {
            return "Status: waiting for focus"
        }
        return "Status: waiting for \(snapshot.displayName)"
    }

    private func nextBreakLine(for snapshot: ScreenTimeMenuSnapshot) -> String {
        if !snapshot.isScreenTimeActive {
            return "Next eye break: inactive"
        }
        if snapshot.isDailyLimitActive {
            return "Next eye break: daily limit active"
        }
        if let breakRemainingSeconds = snapshot.breakRemainingSeconds {
            return "Next eye break: now (\(formatCountdown(breakRemainingSeconds)) left)"
        }
        guard let secondsUntilBreak = snapshot.secondsUntilBreak else {
            return "Next eye break: --"
        }
        return "Next eye break: \(formatCountdown(secondsUntilBreak))"
    }

    private func syncLine(for diagnostics: ScreenTimeClientDiagnostics) -> String {
        switch diagnostics.phase {
        case .localOnly:
            return "Convex sync: local only"
        case .connected:
            return "Convex sync: connected"
        case .sending:
            return "Convex sync: sending"
        case .queued:
            return "Convex sync: queued (\(formatElapsed(diagnostics.pendingUsageSeconds)))"
        case .retrying:
            return "Convex sync: retrying (\(formatElapsed(diagnostics.pendingUsageSeconds)))"
        case .synced:
            return "Convex sync: synced"
        }
    }

    private func formatElapsed(_ totalSeconds: Int) -> String {
        let seconds = max(0, totalSeconds)
        let hours = seconds / 3600
        let minutes = (seconds % 3600) / 60
        let remainingSeconds = seconds % 60

        if hours > 0 {
            return minutes > 0 ? "\(hours)h \(minutes)m" : "\(hours)h"
        }
        if minutes > 0 {
            return remainingSeconds > 0 ? "\(minutes)m \(remainingSeconds)s" : "\(minutes)m"
        }
        return "\(remainingSeconds)s"
    }

    private func formatCountdown(_ totalSeconds: Int) -> String {
        let seconds = max(0, totalSeconds)
        let hours = seconds / 3600
        let minutes = (seconds % 3600) / 60
        let remainingSeconds = seconds % 60

        if hours > 0 {
            return String(format: "%d:%02d:%02d", hours, minutes, remainingSeconds)
        }
        return String(format: "%d:%02d", minutes, remainingSeconds)
    }
}
