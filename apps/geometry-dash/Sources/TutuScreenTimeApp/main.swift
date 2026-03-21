import AppKit
import Foundation
import TutuScreenTimeCore

private func buildMainMenu(appName: String) -> NSMenu {
    let mainMenu = NSMenu()

    let appMenuItem = NSMenuItem()
    mainMenu.addItem(appMenuItem)

    let appMenu = NSMenu(title: appName)
    appMenu.addItem(
        withTitle: "About \(appName)",
        action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
        keyEquivalent: ""
    )
    appMenu.addItem(.separator())
    appMenu.addItem(withTitle: "Hide \(appName)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")

    let hideOthersItem = NSMenuItem(
        title: "Hide Others",
        action: #selector(NSApplication.hideOtherApplications(_:)),
        keyEquivalent: "h"
    )
    hideOthersItem.keyEquivalentModifierMask = [.command, .option]
    appMenu.addItem(hideOthersItem)
    appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
    appMenu.addItem(.separator())
    appMenu.addItem(withTitle: "Quit \(appName)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

    mainMenu.setSubmenu(appMenu, for: appMenuItem)
    return mainMenu
}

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

ProcessInfo.processInfo.processName = "TuJo Point"
let app = NSApplication.shared
app.setActivationPolicy(.regular)
app.mainMenu = buildMainMenu(appName: ProcessInfo.processInfo.processName)
if let appIconImage = AppAssets.appIconImage() {
    app.applicationIconImage = appIconImage
}
let delegate = AppDelegate()
app.delegate = delegate
app.run()
