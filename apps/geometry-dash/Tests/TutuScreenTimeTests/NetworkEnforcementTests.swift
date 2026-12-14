import Foundation
import Testing
@testable import TutuScreenTimeCore

private final class SlowOfflineProtocol: URLProtocol, @unchecked Sendable {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        DispatchQueue.global().asyncAfter(deadline: .now() + 0.5) { [self] in
            client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
        }
    }
    override func stopLoading() {}
}

@Test func networkRequestsHaveBoundedOfflineWaits() {
    let configuration = ScreenTimeAPIClient.makeSessionConfiguration()
    #expect(!configuration.waitsForConnectivity)
    #expect(configuration.timeoutIntervalForRequest <= 10)
    #expect(configuration.timeoutIntervalForResource <= 15)
}

@Test func offlineRefreshDoesNotBlockEnforcementOrOverlapRefreshes() async throws {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.protocolClasses = [SlowOfflineProtocol.self]
    let session = URLSession(configuration: configuration)
    let target = "network-test-\(UUID().uuidString)"
    defer {
        session.invalidateAndCancel()
        UserDefaults.standard.removeObject(forKey: "tujo.point.\(target).state")
        UserDefaults.standard.removeObject(forKey: "tujo.point.\(target).usageBuckets")
    }
    let client = ScreenTimeAPIClient(
        target: target, displayName: "Test",
        configuration: AdapterConfiguration(convexSiteUrl: "https://offline.invalid", fallbackDailyMinutes: 60, usageBucketSeconds: 15),
        session: session
    )
    let refresh = Task { await client.refreshIfNeeded(force: true) }
    try await Task.sleep(for: .milliseconds(50))
    let clock = ContinuousClock()
    let start = clock.now
    let second = await client.noteActiveSecond()
    let existing = await client.refreshIfNeeded(force: true)
    #expect(clock.now - start < .milliseconds(250))
    #expect(second.activeUsedSeconds == 1)
    #expect(existing.remainingSeconds == 3599)
    let enforcer = BreakEnforcer(triggerSeconds: 1, breakDurationSeconds: 2)
    enforcer.beginBreak(gamePIDs: [1234])
    #expect(enforcer.tick(gameExists: true, gameFrontmost: false, gamePIDsAlive: true) == .none)
    #expect(enforcer.tick(gameExists: true, gameFrontmost: false, gamePIDsAlive: true) == .endBreak(.durationElapsed))
    _ = await refresh.value
}
