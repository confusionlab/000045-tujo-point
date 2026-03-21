import AppKit
import Testing
@testable import TutuScreenTimeCore

@Test func overlayWindowsStayInGeometryDashSpace() {
    let behavior = OverlayController.windowCollectionBehavior

    #expect(behavior.contains(.fullScreenAuxiliary))
    #expect(!behavior.contains(.canJoinAllSpaces))
}

@Test func dailyLimitOverlayOnlyShowsWhenGeometryDashIsFrontmost() {
    #expect(ScreenTimeCoordinator.shouldPresentDailyLimitOverlay(
        gameFrontmost: true,
        isBreakActive: false
    ))
    #expect(!ScreenTimeCoordinator.shouldPresentDailyLimitOverlay(
        gameFrontmost: false,
        isBreakActive: false
    ))
    #expect(!ScreenTimeCoordinator.shouldPresentDailyLimitOverlay(
        gameFrontmost: true,
        isBreakActive: true
    ))
}

@Test func targetedOverlayRequiresResolvedGeometryDashScreen() {
    #expect(!ScreenTimeCoordinator.shouldPresentGameOverlay(hasResolvedGameScreen: false))
    #expect(ScreenTimeCoordinator.shouldPresentGameOverlay(hasResolvedGameScreen: true))
}
