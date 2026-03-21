import Foundation

final class PlaytimeAccumulator {
    private(set) var activeSeconds: Int = 0

    @discardableResult
    func tick(shouldAccumulate: Bool) -> Int {
        if shouldAccumulate {
            activeSeconds += 1
        }
        return activeSeconds
    }

    func reset() {
        activeSeconds = 0
    }
}
