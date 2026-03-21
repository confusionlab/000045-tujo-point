import AppKit
import Foundation

@MainActor
private final class OverlayWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

@MainActor
final class OverlayController {
    nonisolated static let windowCollectionBehavior: NSWindow.CollectionBehavior = [
        .fullScreenAuxiliary,
        .stationary,
        .ignoresCycle,
    ]

    private var windows: [NSWindow] = []
    private var actionTrampolines: [ActionTrampoline] = []
    private let tujoImage = AppResources
        .url(forResource: "tujo", withExtension: "png")
        .flatMap(NSImage.init(contentsOf:))

    var isShowing: Bool {
        !windows.isEmpty
    }

    func show(
        on screens: [NSScreen],
        title: String,
        subtitle: String? = nil,
        detailText: String? = nil,
        buttonTitle: String? = nil,
        action: (@MainActor () async -> String)? = nil
    ) {
        hide()

        for screen in screens {
            let window = OverlayWindow(
                contentRect: screen.frame,
                styleMask: .borderless,
                backing: .buffered,
                defer: false,
                screen: screen
            )

            window.level = .screenSaver
            window.backgroundColor = .black
            window.isOpaque = true
            window.hasShadow = false
            window.collectionBehavior = Self.windowCollectionBehavior
            window.ignoresMouseEvents = false
            window.isMovable = false
            window.titleVisibility = .hidden
            window.titlebarAppearsTransparent = true

            let contentView = NSView(frame: screen.frame)
            contentView.wantsLayer = true
            contentView.layer?.backgroundColor = NSColor(calibratedRed: 0.03, green: 0.03, blue: 0.04, alpha: 1).cgColor
            window.contentView = contentView

            let panel = NSView()
            panel.translatesAutoresizingMaskIntoConstraints = false
            panel.wantsLayer = true
            panel.layer?.backgroundColor = NSColor(calibratedRed: 0.11, green: 0.11, blue: 0.12, alpha: 0.96).cgColor
            panel.layer?.cornerRadius = 34
            panel.layer?.borderWidth = 1
            panel.layer?.borderColor = NSColor.white.withAlphaComponent(0.08).cgColor
            panel.layer?.shadowColor = NSColor.black.cgColor
            panel.layer?.shadowOpacity = 0.45
            panel.layer?.shadowRadius = 28
            panel.layer?.shadowOffset = .init(width: 0, height: -6)
            contentView.addSubview(panel)

            let stack = NSStackView()
            stack.translatesAutoresizingMaskIntoConstraints = false
            stack.orientation = .vertical
            stack.alignment = .centerX
            stack.spacing = 16
            panel.addSubview(stack)

            if let tujoImage {
                let imageView = NSImageView(image: tujoImage)
                imageView.translatesAutoresizingMaskIntoConstraints = false
                imageView.imageScaling = .scaleProportionallyUpOrDown
                imageView.imageAlignment = .alignCenter
                imageView.setContentCompressionResistancePriority(.required, for: .vertical)
                stack.addArrangedSubview(imageView)
                NSLayoutConstraint.activate([
                    imageView.widthAnchor.constraint(lessThanOrEqualToConstant: min(240, screen.frame.width * 0.24)),
                    imageView.heightAnchor.constraint(lessThanOrEqualToConstant: min(240, screen.frame.width * 0.24)),
                ])
            }

            if let detailText {
                let detailLabel = NSTextField(labelWithString: detailText.uppercased())
                detailLabel.translatesAutoresizingMaskIntoConstraints = false
                detailLabel.alignment = .center
                detailLabel.textColor = NSColor(calibratedRed: 0.96, green: 0.77, blue: 0.42, alpha: 1)
                detailLabel.font = .systemFont(ofSize: max(13, min(screen.frame.width, screen.frame.height) * 0.015), weight: .semibold)
                detailLabel.lineBreakMode = .byWordWrapping
                stack.addArrangedSubview(detailLabel)
            }

            let titleLabel = NSTextField(labelWithString: title)
            titleLabel.translatesAutoresizingMaskIntoConstraints = false
            titleLabel.alignment = .center
            titleLabel.textColor = .white
            titleLabel.font = .systemFont(
                ofSize: max(38, min(screen.frame.width, screen.frame.height) * 0.075),
                weight: .bold
            )
            titleLabel.lineBreakMode = .byWordWrapping
            titleLabel.maximumNumberOfLines = 3
            stack.addArrangedSubview(titleLabel)

            let subtitleLabel = NSTextField(labelWithString: subtitle ?? "")
            subtitleLabel.translatesAutoresizingMaskIntoConstraints = false
            subtitleLabel.alignment = .center
            subtitleLabel.textColor = .white.withAlphaComponent(0.78)
            subtitleLabel.font = .systemFont(ofSize: max(18, min(screen.frame.width, screen.frame.height) * 0.024))
            subtitleLabel.lineBreakMode = .byWordWrapping
            subtitleLabel.maximumNumberOfLines = 4
            subtitleLabel.isHidden = subtitle == nil
            stack.addArrangedSubview(subtitleLabel)

            if let buttonTitle, let action {
                let button = NSButton(title: buttonTitle, target: nil, action: nil)
                button.bezelStyle = .regularSquare
                button.contentTintColor = NSColor(calibratedRed: 0.12, green: 0.09, blue: 0.03, alpha: 1)
                button.font = .systemFont(ofSize: 20, weight: .bold)
                button.isBordered = false
                button.wantsLayer = true
                button.layer?.backgroundColor = NSColor(calibratedRed: 0.95, green: 0.79, blue: 0.33, alpha: 1).cgColor
                button.layer?.cornerRadius = 19
                button.setButtonType(.momentaryPushIn)
                let trampoline = ActionTrampoline {
                    button.isEnabled = false
                    button.title = "Working..."
                    Task { @MainActor in
                        let result = await action()
                        subtitleLabel.stringValue = result
                        subtitleLabel.isHidden = false
                        button.isEnabled = true
                        button.title = buttonTitle
                    }
                }
                actionTrampolines.append(trampoline)
                button.target = trampoline
                button.action = #selector(ActionTrampoline.invoke)
                stack.addArrangedSubview(button)
            }

            NSLayoutConstraint.activate([
                panel.centerXAnchor.constraint(equalTo: contentView.centerXAnchor),
                panel.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),
                panel.leadingAnchor.constraint(greaterThanOrEqualTo: contentView.leadingAnchor, constant: 32),
                panel.trailingAnchor.constraint(lessThanOrEqualTo: contentView.trailingAnchor, constant: -32),
                panel.widthAnchor.constraint(lessThanOrEqualToConstant: 760),

                stack.topAnchor.constraint(equalTo: panel.topAnchor, constant: 34),
                stack.bottomAnchor.constraint(equalTo: panel.bottomAnchor, constant: -34),
                stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 34),
                stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -34),
            ])

            window.orderFrontRegardless()
            window.makeKeyAndOrderFront(nil)
            windows.append(window)
        }
    }

    func hide() {
        for window in windows {
            window.orderOut(nil)
        }
        windows.removeAll()
        actionTrampolines.removeAll()
    }
}

@MainActor
private final class ActionTrampoline: NSObject {
    private let handler: () -> Void

    init(handler: @escaping () -> Void) {
        self.handler = handler
    }

    @objc
    func invoke() {
        handler()
    }
}
