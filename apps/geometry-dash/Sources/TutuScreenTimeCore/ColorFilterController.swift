import Darwin
import Foundation

protocol ColorFilterControlling: AnyObject {
    func setManagedGrayscaleActive(_ active: Bool)
    func restoreOriginalState()
}

final class SystemColorFilterController: ColorFilterControlling {
    private let universalAccessDomain = "com.apple.universalaccess"
    private let coreGraphicsDomain = "com.apple.CoreGraphics"
    private let grayscaleKey = "grayscale"
    private let forcedGrayKey = "DisplayUseForcedGray"
    private let originalGrayscaleEnabled: Bool
    private let originalForcedGrayEnabled: Bool
    private var managedGrayscaleActive = false

    init() {
        self.originalGrayscaleEnabled = Self.readBool(
            domain: universalAccessDomain,
            key: grayscaleKey
        ) ?? false
        self.originalForcedGrayEnabled = Self.readBool(
            domain: coreGraphicsDomain,
            key: forcedGrayKey
        ) ?? originalGrayscaleEnabled
    }

    func setManagedGrayscaleActive(_ active: Bool) {
        guard active != managedGrayscaleActive else {
            return
        }

        let targetValue = active ? true : originalGrayscaleEnabled
        let targetForcedGrayValue = active ? true : originalForcedGrayEnabled
        guard
            Self.writeBool(targetValue, domain: universalAccessDomain, key: grayscaleKey),
            Self.writeBool(targetForcedGrayValue, domain: coreGraphicsDomain, key: forcedGrayKey)
        else {
            Logger.log("color_filter_toggle_failed", fields: [
                "target": active ? "grayscale" : "original"
            ])
            return
        }

        managedGrayscaleActive = active
        Self.refreshAccessibilityDaemon()
        Logger.log("color_filter_toggled", fields: [
            "grayscale": targetValue ? "1" : "0",
            "managed_active": active ? "1" : "0"
        ])
    }

    func restoreOriginalState() {
        guard managedGrayscaleActive else {
            return
        }
        setManagedGrayscaleActive(false)
    }

    private static func readBool(domain: String, key: String) -> Bool? {
        let process = Process()
        let output = Pipe()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/defaults")
        process.arguments = ["read", domain, key]
        process.standardOutput = output
        process.standardError = Pipe()

        do {
            try process.run()
            process.waitUntilExit()
        } catch {
            return nil
        }

        guard process.terminationStatus == 0 else {
            return nil
        }

        let data = output.fileHandleForReading.readDataToEndOfFile()
        let value = String(data: data, encoding: .utf8)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()

        switch value {
        case "1", "true", "yes":
            return true
        case "0", "false", "no":
            return false
        default:
            return nil
        }
    }

    private static func writeBool(_ value: Bool, domain: String, key: String) -> Bool {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/defaults")
        process.arguments = ["write", domain, key, "-bool", value ? "true" : "false"]
        process.standardOutput = Pipe()
        process.standardError = Pipe()

        do {
            try process.run()
            process.waitUntilExit()
        } catch {
            return false
        }

        return process.terminationStatus == 0
    }

    private static func refreshAccessibilityDaemon() {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/launchctl")
        process.arguments = [
            "kickstart",
            "-k",
            "gui/\(getuid())/com.apple.universalaccessd"
        ]
        process.standardOutput = Pipe()
        process.standardError = Pipe()

        do {
            try process.run()
            process.waitUntilExit()
        } catch {
            Logger.log("color_filter_refresh_failed", fields: ["reason": "launch_failed"])
            return
        }

        if process.terminationStatus != 0 {
            Logger.log("color_filter_refresh_failed", fields: [
                "status": String(process.terminationStatus)
            ])
        }
    }
}
