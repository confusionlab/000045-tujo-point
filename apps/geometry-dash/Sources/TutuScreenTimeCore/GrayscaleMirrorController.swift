import AppKit
import CoreImage
import CoreMedia
import Foundation
import Metal
@preconcurrency import ScreenCaptureKit

@MainActor
private final class GrayscaleMirrorWindow: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}

@MainActor
final class GrayscaleMirrorController {
    private var session: GrayscaleMirrorSession?

    var isShowing: Bool {
        session != nil
    }

    func show(on screens: [NSScreen], gamePIDs: Set<pid_t>) async {
        guard !screens.isEmpty else {
            hide()
            return
        }

        do {
            let content = try await SCShareableContent.current
            let gameWindows = content.windows
                .filter { window in
                    guard let owningApplication = window.owningApplication else {
                        return false
                    }
                    return gamePIDs.contains(pid_t(owningApplication.processID)) &&
                        window.frame.width > 0 &&
                        window.frame.height > 0
                }
                .sorted { lhs, rhs in
                    lhs.frame.width * lhs.frame.height > rhs.frame.width * rhs.frame.height
                }

            if let gameWindow = gameWindows.first {
                Logger.log("grayscale_mirror_window_ignored", fields: [
                    "reason": "game_window_capture_static",
                    "window_id": String(gameWindow.windowID)
                ])
            }

            if session?.matches(screens: screens) == true {
                return
            }
            hide()
            session = try await GrayscaleMirrorSession(screens: screens, content: content)
        } catch {
            Logger.log("grayscale_mirror_start_failed", fields: [
                "error": String(describing: error)
            ])
        }
    }

    func hide() {
        session?.stop()
        session = nil
    }
}

@MainActor
private final class GrayscaleMirrorSession {
    private let screenIDs: Set<CGDirectDisplayID>
    private var windows: [CGDirectDisplayID: NSWindow] = [:]
    private var renderers: [CGDirectDisplayID: GrayscaleFrameRenderer] = [:]
    private var streams: [SCStream] = []

    init(screens: [NSScreen], content: SCShareableContent? = nil) async throws {
        self.screenIDs = Set(screens.compactMap(Self.displayID(for:)))

        guard !screenIDs.isEmpty else {
            throw GrayscaleMirrorError.noDisplayID
        }

        let shareableContent: SCShareableContent
        if let providedContent = content {
            shareableContent = providedContent
        } else {
            shareableContent = try await SCShareableContent.current
        }
        let currentApp = shareableContent.applications.first(where: { $0.processID == getpid() })

        for screen in screens {
            guard
                let displayID = Self.displayID(for: screen),
                let display = shareableContent.displays.first(where: { $0.displayID == displayID })
            else {
                continue
            }

            let window = Self.makeWindow(frame: screen.frame, screen: screen)
            let imageView = Self.makeImageView(frame: screen.frame)
            window.contentView = imageView
            window.orderFrontRegardless()
            windows[displayID] = window

            let renderer = GrayscaleFrameRenderer(imageView: imageView)
            renderers[displayID] = renderer

            let filter = SCContentFilter(
                display: display,
                excludingApplications: currentApp.map { [$0] } ?? [],
                exceptingWindows: []
            )
            let configuration = SCStreamConfiguration()
            configuration.width = Int(screen.frame.width * screen.backingScaleFactor)
            configuration.height = Int(screen.frame.height * screen.backingScaleFactor)
            configuration.minimumFrameInterval = CMTime(value: 1, timescale: 20)
            configuration.queueDepth = 1
            configuration.showsCursor = false
            configuration.capturesAudio = false

            let stream = SCStream(filter: filter, configuration: configuration, delegate: nil)
            try stream.addStreamOutput(
                renderer,
                type: .screen,
                sampleHandlerQueue: renderer.queue
            )
            try await stream.startCapture()
            streams.append(stream)
        }

        if streams.isEmpty {
            hideWindows()
            throw GrayscaleMirrorError.noStreams
        }

        Logger.log("grayscale_mirror_started", fields: [
            "mode": "display",
            "screen_count": String(streams.count)
        ])
    }

    func matches(screens: [NSScreen]) -> Bool {
        return Set(screens.compactMap(Self.displayID(for:))) == screenIDs
    }

    func stop() {
        for stream in streams {
            Task {
                try? await stream.stopCapture()
            }
        }
        streams.removeAll()
        hideWindows()
        Logger.log("grayscale_mirror_stopped")
    }

    private func hideWindows() {
        for window in windows.values {
            window.orderOut(nil)
        }
        windows.removeAll()
        renderers.removeAll()
    }

    private static func makeWindow(frame: CGRect, screen: NSScreen) -> NSWindow {
        let window = GrayscaleMirrorWindow(
            contentRect: frame,
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false,
            screen: screen
        )
        window.level = .screenSaver
        window.backgroundColor = .black
        window.isOpaque = true
        window.hasShadow = false
        window.collectionBehavior = [
            .fullScreenAuxiliary,
            .stationary,
            .ignoresCycle,
        ]
        window.ignoresMouseEvents = true
        window.isMovable = false
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        return window
    }

    private static func makeImageView(frame: CGRect) -> NSImageView {
        let imageView = NSImageView(frame: frame)
        imageView.wantsLayer = true
        imageView.imageScaling = .scaleAxesIndependently
        imageView.layer?.contentsGravity = .resize
        imageView.layer?.backgroundColor = NSColor.black.cgColor
        return imageView
    }

    private static func displayID(for screen: NSScreen) -> CGDirectDisplayID? {
        screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID
    }
}

private final class GrayscaleFrameRenderer: NSObject, SCStreamOutput, @unchecked Sendable {
    let queue = DispatchQueue(label: "com.tutu.screentime.grayscale-render")

    private weak var imageView: NSImageView?
    private let context: CIContext
    private let filter = CIFilter(name: "CIColorControls")
    private let renderLock = NSLock()
    private var isRendering = false

    init(imageView: NSImageView) {
        self.imageView = imageView
        if let device = MTLCreateSystemDefaultDevice() {
            self.context = CIContext(mtlDevice: device)
        } else {
            self.context = CIContext()
        }
        filter?.setValue(0, forKey: kCIInputSaturationKey)
    }

    func stream(
        _ stream: SCStream,
        didOutputSampleBuffer sampleBuffer: CMSampleBuffer,
        of outputType: SCStreamOutputType
    ) {
        guard
            outputType == .screen,
            sampleBuffer.isValid,
            let pixelBuffer = sampleBuffer.imageBuffer
        else {
            return
        }

        renderLock.lock()
        if isRendering {
            renderLock.unlock()
            return
        }
        isRendering = true
        renderLock.unlock()
        defer {
            renderLock.lock()
            isRendering = false
            renderLock.unlock()
        }

        let inputImage = CIImage(cvPixelBuffer: pixelBuffer)
        filter?.setValue(inputImage, forKey: kCIInputImageKey)
        guard
            let outputImage = filter?.outputImage,
            let cgImage = context.createCGImage(outputImage, from: inputImage.extent)
        else {
            return
        }

        let imageView = imageView
        DispatchQueue.main.async {
            imageView?.layer?.contents = cgImage
        }
    }
}

private enum GrayscaleMirrorError: Error {
    case noDisplayID
    case noStreams
}
