import Foundation

enum AppResources {
    private static let resourceBundleName = "tutu-screentime_TutuScreenTimeCore.bundle"

    static func url(
        forResource name: String,
        withExtension extensionName: String,
        subdirectory: String? = nil
    ) -> URL? {
        if let bundle, let url = bundle.url(
            forResource: name,
            withExtension: extensionName,
            subdirectory: subdirectory
        ) {
            return url
        }

        let relativePath = [subdirectory, "\(name).\(extensionName)"]
            .compactMap { $0 }
            .joined(separator: "/")

        for directoryURL in candidateDirectories() {
            let fileURL = directoryURL.appendingPathComponent(relativePath)
            if FileManager.default.fileExists(atPath: fileURL.path) {
                return fileURL
            }
        }

        return nil
    }

    static var bundle: Bundle? {
        for bundleURL in candidateBundleURLs() {
            if let bundle = Bundle(url: bundleURL) {
                return bundle
            }
        }
        return nil
    }

    private static func candidateBundleURLs() -> [URL] {
        uniqueURLs(
            candidateDirectories().flatMap { directoryURL in
                [
                    directoryURL.appendingPathComponent(resourceBundleName, isDirectory: true),
                    directoryURL
                        .appendingPathComponent("Contents/Resources", isDirectory: true)
                        .appendingPathComponent(resourceBundleName, isDirectory: true),
                ]
            }
        )
    }

    private static func candidateDirectories() -> [URL] {
        uniqueURLs(
            [
                Bundle.main.resourceURL,
                Bundle.main.bundleURL,
                Bundle.main.executableURL?.deletingLastPathComponent(),
                Bundle.main.bundleURL
                    .appendingPathComponent("Contents/Resources", isDirectory: true),
                URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true),
            ].compactMap { $0 }
        )
    }

    private static func uniqueURLs(_ urls: [URL]) -> [URL] {
        var seen = Set<String>()
        return urls.filter { url in
            seen.insert(url.standardizedFileURL.path).inserted
        }
    }
}
