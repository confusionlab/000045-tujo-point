import AppKit
import Foundation

@MainActor
final class MeowPlayer {
    private let meowURLs: [URL]
    private var activeSound: NSSound?
    private var lastPlayedIndex: Int?

    init(bundle: Bundle = .module) {
        self.meowURLs = (1...5).compactMap { index in
            bundle.url(forResource: "\(index)", withExtension: "mp3", subdirectory: "meow")
        }
    }

    func playRandomMeow() {
        guard !meowURLs.isEmpty else {
            return
        }

        var nextIndex = Int.random(in: 0..<meowURLs.count)
        if meowURLs.count > 1, let lastPlayedIndex, nextIndex == lastPlayedIndex {
            nextIndex = (nextIndex + 1) % meowURLs.count
        }

        lastPlayedIndex = nextIndex
        activeSound?.stop()

        let sound = NSSound(contentsOf: meowURLs[nextIndex], byReference: false)
        sound?.volume = 0.95
        activeSound = sound
        activeSound?.play()
    }
}
