import AppKit
import Foundation
import TutuScreenTimeCore

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var coordinator: ScreenTimeCoordinator?

    func applicationDidFinishLaunching(_ notification: Notification) {
        coordinator = ScreenTimeCoordinator()
        coordinator?.start()
    }

    func applicationWillTerminate(_ notification: Notification) {
        coordinator?.stop()
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
