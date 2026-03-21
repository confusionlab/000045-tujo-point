import AppKit
import CoreGraphics
import Foundation

struct GameProcess: Equatable {
    let pid: pid_t
    let name: String
    let executablePath: String?
}

final class GameDetector: NSObject {
    private let workspace: NSWorkspace
    private var frontmostPID: pid_t?

    init(workspace: NSWorkspace = .shared) {
        self.workspace = workspace
        self.frontmostPID = workspace.frontmostApplication?.processIdentifier
        super.init()
        registerObservers()
    }

    deinit {
        workspace.notificationCenter.removeObserver(self)
    }

    func currentGameProcesses() -> [GameProcess] {
        workspace.runningApplications.compactMap { app in
            guard matchesGame(app) else {
                return nil
            }
            return GameProcess(
                pid: app.processIdentifier,
                name: app.localizedName ?? "unknown",
                executablePath: app.executableURL?.path
            )
        }
    }

    func isGameFrontmost() -> Bool {
        if let frontmostPID,
           let app = workspace.runningApplications.first(where: { $0.processIdentifier == frontmostPID }) {
            if matchesGame(app) {
                return true
            }
        }

        if let app = workspace.frontmostApplication {
            frontmostPID = app.processIdentifier
            return matchesGame(app)
        }
        return false
    }

    func gameScreens(for pids: Set<pid_t>) -> [NSScreen] {
        guard let targetScreen = screenForLargestGameWindow(pids: pids) else {
            return []
        }
        return [targetScreen]
    }

    private func registerObservers() {
        workspace.notificationCenter.addObserver(
            self,
            selector: #selector(handleDidActivateApplication(_:)),
            name: NSWorkspace.didActivateApplicationNotification,
            object: nil
        )
    }

    @objc
    private func handleDidActivateApplication(_ notification: Notification) {
        guard
            let app = notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
        else {
            return
        }
        frontmostPID = app.processIdentifier
    }

    private func matchesGame(_ app: NSRunningApplication) -> Bool {
        if let path = steamRelevantPath(for: app) {
            let lowered = path.lowercased()
            if lowered.contains("/steamapps/common/") {
                return true
            }
        }

        if hasSteamAppIDFile(app) {
            return true
        }

        return false
    }

    private func screenForLargestGameWindow(pids: Set<pid_t>) -> NSScreen? {
        guard !pids.isEmpty else {
            return nil
        }

        let options: CGWindowListOption = [.optionOnScreenOnly, .excludeDesktopElements]
        guard
            let rawWindows = CGWindowListCopyWindowInfo(options, kCGNullWindowID) as? [[String: Any]]
        else {
            return nil
        }

        var largestWindowMidpoint: CGPoint?
        var largestArea: CGFloat = 0

        for window in rawWindows {
            guard
                let ownerPIDNumber = window[kCGWindowOwnerPID as String] as? NSNumber,
                pids.contains(pid_t(ownerPIDNumber.intValue)),
                let boundsDictionary = window[kCGWindowBounds as String] as? [String: Any],
                let bounds = CGRect(dictionaryRepresentation: boundsDictionary as CFDictionary),
                bounds.width > 0,
                bounds.height > 0
            else {
                continue
            }

            let area = bounds.width * bounds.height
            if area > largestArea {
                largestArea = area
                largestWindowMidpoint = CGPoint(x: bounds.midX, y: bounds.midY)
            }
        }

        guard let midpoint = largestWindowMidpoint else {
            return nil
        }

        return NSScreen.screens.first(where: { $0.frame.contains(midpoint) })
    }

    private func steamRelevantPath(for app: NSRunningApplication) -> String? {
        if let executablePath = app.executableURL?.path {
            return executablePath
        }
        if let bundlePath = app.bundleURL?.path {
            return bundlePath
        }
        return nil
    }

    private func hasSteamAppIDFile(_ app: NSRunningApplication) -> Bool {
        guard let executableURL = app.executableURL else {
            return false
        }

        let appIDFileURL = executableURL
            .deletingLastPathComponent()
            .appendingPathComponent("steam_appid.txt")

        guard let appIDContents = try? String(contentsOf: appIDFileURL, encoding: .utf8) else {
            return false
        }

        let trimmed = appIDContents.trimmingCharacters(in: .whitespacesAndNewlines)
        return !trimmed.isEmpty && Int(trimmed) != nil
    }
}
