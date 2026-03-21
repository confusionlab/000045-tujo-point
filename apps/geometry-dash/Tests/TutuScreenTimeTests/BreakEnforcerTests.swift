import Darwin
import Testing
@testable import TutuScreenTimeCore

@Test func breakTriggersExactlyAt1080Seconds() {
    let enforcer = BreakEnforcer(triggerSeconds: 1080, breakDurationSeconds: 120)
    var decision: BreakDecision = .none

    for _ in 0..<1079 {
        decision = enforcer.tick(gameExists: true, gameFrontmost: true, pausedPIDsAlive: true)
    }

    #expect(decision == .none)
    #expect(enforcer.activeSeconds == 1079)

    decision = enforcer.tick(gameExists: true, gameFrontmost: true, pausedPIDsAlive: true)
    #expect(decision == .startBreak)
    #expect(enforcer.activeSeconds == 1080)
}

@Test func gameQuitResetsPlaytimeWhenNoBreakIsActive() {
    let enforcer = BreakEnforcer(triggerSeconds: 1080, breakDurationSeconds: 120)

    for _ in 0..<45 {
        _ = enforcer.tick(gameExists: true, gameFrontmost: true, pausedPIDsAlive: true)
    }
    #expect(enforcer.activeSeconds == 45)

    let decision = enforcer.tick(gameExists: false, gameFrontmost: false, pausedPIDsAlive: false)
    #expect(decision == .playtimeReset)
    #expect(enforcer.activeSeconds == 0)
}

@Test func breakEndsAt120SecondsAndClearsState() {
    let enforcer = BreakEnforcer(triggerSeconds: 1080, breakDurationSeconds: 120)
    let pausedPIDs: Set<pid_t> = [1234, 5678]
    enforcer.beginBreak(pausedPIDs: pausedPIDs)

    var decision: BreakDecision = .none
    for _ in 0..<119 {
        decision = enforcer.tick(gameExists: true, gameFrontmost: false, pausedPIDsAlive: true)
    }

    #expect(decision == .none)
    #expect(enforcer.breakElapsedSeconds == 119)

    decision = enforcer.tick(gameExists: true, gameFrontmost: false, pausedPIDsAlive: true)
    #expect(decision == .endBreak(.durationElapsed))

    enforcer.completeBreak()
    #expect(enforcer.activeSeconds == 0)
    #expect(enforcer.pausedPIDs.isEmpty)
    #expect(enforcer.isBreakActive == false)
}
