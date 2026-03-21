import Foundation

enum BreakEndReason: Equatable {
    case durationElapsed
    case gameExited
}

enum BreakDecision: Equatable {
    case none
    case startBreak
    case endBreak(BreakEndReason)
    case playtimeReset
}

final class BreakEnforcer {
    let triggerSeconds: Int
    let breakDurationSeconds: Int

    private let accumulator: PlaytimeAccumulator
    private(set) var isBreakActive: Bool = false
    private(set) var breakElapsedSeconds: Int = 0
    private(set) var pausedPIDs: Set<pid_t> = []

    var activeSeconds: Int {
        accumulator.activeSeconds
    }

    init(
        triggerSeconds: Int = 18 * 60,
        breakDurationSeconds: Int = 120,
        accumulator: PlaytimeAccumulator = PlaytimeAccumulator()
    ) {
        self.triggerSeconds = triggerSeconds
        self.breakDurationSeconds = breakDurationSeconds
        self.accumulator = accumulator
    }

    func tick(gameExists: Bool, gameFrontmost: Bool, pausedPIDsAlive: Bool) -> BreakDecision {
        if !gameExists {
            if isBreakActive {
                return .endBreak(.gameExited)
            }
            if accumulator.activeSeconds > 0 {
                accumulator.reset()
                return .playtimeReset
            }
            return .none
        }

        if isBreakActive {
            if !pausedPIDsAlive {
                return .endBreak(.gameExited)
            }
            breakElapsedSeconds += 1
            if breakElapsedSeconds >= breakDurationSeconds {
                return .endBreak(.durationElapsed)
            }
            return .none
        }

        _ = accumulator.tick(shouldAccumulate: gameFrontmost)
        if accumulator.activeSeconds >= triggerSeconds {
            return .startBreak
        }
        return .none
    }

    func beginBreak(pausedPIDs: Set<pid_t>) {
        isBreakActive = true
        breakElapsedSeconds = 0
        self.pausedPIDs = pausedPIDs
    }

    func completeBreak() {
        isBreakActive = false
        breakElapsedSeconds = 0
        pausedPIDs.removeAll()
        accumulator.reset()
    }

    func reset() {
        isBreakActive = false
        breakElapsedSeconds = 0
        pausedPIDs.removeAll()
        accumulator.reset()
    }
}
