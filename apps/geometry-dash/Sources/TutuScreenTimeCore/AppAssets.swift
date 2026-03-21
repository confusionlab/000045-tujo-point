import AppKit
import Foundation

public enum AppAssets {
    @MainActor
    public static func appIconImage() -> NSImage? {
        guard let url = Bundle.module.url(forResource: "tujo", withExtension: "png") else {
            return nil
        }
        return NSImage(contentsOf: url)
    }
}
