import Darwin
import Foundation

protocol ColorFilterControlling: AnyObject {
    func setManagedGrayscaleActive(_ active: Bool)
    func restoreOriginalState()
}

final class SystemColorFilterController: ColorFilterControlling {
    private let displayFilterAccess: DisplayFilterAccess?
    private let originalFilterEnabled: Bool
    private let originalFilterType: Int32
    private var managedGrayscaleActive = false

    init() {
        self.displayFilterAccess = DisplayFilterAccess.load()
        self.originalFilterEnabled = displayFilterAccess?.isEnabled() ?? false
        self.originalFilterType = displayFilterAccess?.filterType() ?? DisplayFilterAccess.grayscaleType
    }

    func setManagedGrayscaleActive(_ active: Bool) {
        guard active != managedGrayscaleActive else {
            return
        }

        guard let displayFilterAccess else {
            Logger.log("color_filter_toggle_failed", fields: [
                "reason": "media_accessibility_unavailable",
                "target": active ? "grayscale" : "original"
            ])
            return
        }

        if active {
            displayFilterAccess.setFilterType(DisplayFilterAccess.grayscaleType)
            displayFilterAccess.setEnabled(true)
        } else {
            displayFilterAccess.setFilterType(originalFilterType)
            displayFilterAccess.setEnabled(originalFilterEnabled)
        }

        displayFilterAccess.wakeUniversalAccessDaemon()
        managedGrayscaleActive = active
        Logger.log("color_filter_toggled", fields: [
            "enabled": displayFilterAccess.isEnabled() ? "1" : "0",
            "filter_type": String(displayFilterAccess.filterType()),
            "managed_active": active ? "1" : "0"
        ])
    }

    func restoreOriginalState() {
        guard managedGrayscaleActive else {
            return
        }
        setManagedGrayscaleActive(false)
    }
}

private final class DisplayFilterAccess {
    static let systemFilter: Int32 = 1
    static let grayscaleType: Int32 = 1

    private typealias GetCategoryEnabled = @convention(c) (Int32) -> Bool
    private typealias SetCategoryEnabled = @convention(c) (Int32, Bool) -> Void
    private typealias GetType = @convention(c) (Int32) -> Int32
    private typealias SetType = @convention(c) (Int32, Int32) -> Void
    private typealias UniversalAccessDStart = @convention(c) (Int32) -> Void

    private let mediaAccessibilityHandle: UnsafeMutableRawPointer
    private let universalAccessHandle: UnsafeMutableRawPointer
    private let getCategoryEnabled: GetCategoryEnabled
    private let setCategoryEnabled: SetCategoryEnabled
    private let getType: GetType
    private let setType: SetType
    private let universalAccessDStart: UniversalAccessDStart

    deinit {
        dlclose(mediaAccessibilityHandle)
        dlclose(universalAccessHandle)
    }

    static func load() -> DisplayFilterAccess? {
        guard
            let mediaAccessibilityHandle = dlopen(
                "/System/Library/Frameworks/MediaAccessibility.framework/Versions/A/MediaAccessibility",
                RTLD_NOW
            ),
            let universalAccessHandle = dlopen("/usr/lib/libUniversalAccess.dylib", RTLD_NOW)
        else {
            Logger.log("color_filter_load_failed", fields: [
                "reason": String(cString: dlerror())
            ])
            return nil
        }

        guard
            let getCategoryEnabled = loadSymbol(
                mediaAccessibilityHandle,
                "MADisplayFilterPrefGetCategoryEnabled",
                as: GetCategoryEnabled.self
            ),
            let setCategoryEnabled = loadSymbol(
                mediaAccessibilityHandle,
                "MADisplayFilterPrefSetCategoryEnabled",
                as: SetCategoryEnabled.self
            ),
            let getType = loadSymbol(
                mediaAccessibilityHandle,
                "MADisplayFilterPrefGetType",
                as: GetType.self
            ),
            let setType = loadSymbol(
                mediaAccessibilityHandle,
                "MADisplayFilterPrefSetType",
                as: SetType.self
            ),
            let universalAccessDStart = loadSymbol(
                universalAccessHandle,
                "_UniversalAccessDStart",
                as: UniversalAccessDStart.self
            )
        else {
            dlclose(mediaAccessibilityHandle)
            dlclose(universalAccessHandle)
            Logger.log("color_filter_load_failed", fields: ["reason": "missing_symbols"])
            return nil
        }

        return DisplayFilterAccess(
            mediaAccessibilityHandle: mediaAccessibilityHandle,
            universalAccessHandle: universalAccessHandle,
            getCategoryEnabled: getCategoryEnabled,
            setCategoryEnabled: setCategoryEnabled,
            getType: getType,
            setType: setType,
            universalAccessDStart: universalAccessDStart
        )
    }

    func isEnabled() -> Bool {
        getCategoryEnabled(Self.systemFilter)
    }

    func setEnabled(_ enabled: Bool) {
        setCategoryEnabled(Self.systemFilter, enabled)
    }

    func filterType() -> Int32 {
        getType(Self.systemFilter)
    }

    func setFilterType(_ type: Int32) {
        setType(Self.systemFilter, type)
    }

    func wakeUniversalAccessDaemon() {
        universalAccessDStart(8)
    }

    private init(
        mediaAccessibilityHandle: UnsafeMutableRawPointer,
        universalAccessHandle: UnsafeMutableRawPointer,
        getCategoryEnabled: @escaping GetCategoryEnabled,
        setCategoryEnabled: @escaping SetCategoryEnabled,
        getType: @escaping GetType,
        setType: @escaping SetType,
        universalAccessDStart: @escaping UniversalAccessDStart
    ) {
        self.mediaAccessibilityHandle = mediaAccessibilityHandle
        self.universalAccessHandle = universalAccessHandle
        self.getCategoryEnabled = getCategoryEnabled
        self.setCategoryEnabled = setCategoryEnabled
        self.getType = getType
        self.setType = setType
        self.universalAccessDStart = universalAccessDStart
    }

    private static func loadSymbol<T>(
        _ handle: UnsafeMutableRawPointer,
        _ name: String,
        as _: T.Type
    ) -> T? {
        guard let symbol = dlsym(handle, name) else {
            return nil
        }
        return unsafeBitCast(symbol, to: T.self)
    }
}
