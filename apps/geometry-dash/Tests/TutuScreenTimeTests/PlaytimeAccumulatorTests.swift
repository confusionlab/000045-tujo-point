import Testing
@testable import TutuScreenTimeCore

@Test func accumulatorIncrementsOnlyWhenEnabled() {
    let accumulator = PlaytimeAccumulator()

    #expect(accumulator.tick(shouldAccumulate: false) == 0)
    #expect(accumulator.tick(shouldAccumulate: true) == 1)
    #expect(accumulator.tick(shouldAccumulate: true) == 2)
    #expect(accumulator.tick(shouldAccumulate: false) == 2)
}

@Test func accumulatorPausesAndResumesOnFocusChanges() {
    let accumulator = PlaytimeAccumulator()

    _ = accumulator.tick(shouldAccumulate: true)
    _ = accumulator.tick(shouldAccumulate: true)
    _ = accumulator.tick(shouldAccumulate: false)
    _ = accumulator.tick(shouldAccumulate: false)
    _ = accumulator.tick(shouldAccumulate: true)

    #expect(accumulator.activeSeconds == 3)
}
