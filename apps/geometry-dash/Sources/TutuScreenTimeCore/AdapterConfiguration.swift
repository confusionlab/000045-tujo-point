import Foundation

struct AdapterConfiguration: Decodable {
    let convexSiteUrl: String?
    let fallbackDailyMinutes: Int?
    let usageBucketSeconds: Int?

    static let shared = load()

    var fallbackMinutes: Int {
        fallbackDailyMinutes ?? 60
    }

    var bucketSeconds: Int {
        usageBucketSeconds ?? 15
    }

    var siteURL: URL? {
        guard let convexSiteUrl, !convexSiteUrl.isEmpty else {
            return nil
        }
        return URL(string: convexSiteUrl)
    }

    private static func load() -> AdapterConfiguration {
        if let value = ProcessInfo.processInfo.environment["TUJO_POINT_CONVEX_SITE_URL"] {
            return AdapterConfiguration(
                convexSiteUrl: value,
                fallbackDailyMinutes: 60,
                usageBucketSeconds: 15
            )
        }

        let fileURL = FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/Application Support/TuJoPoint/config.json")

        guard
            let data = try? Data(contentsOf: fileURL),
            let decoded = try? JSONDecoder().decode(AdapterConfiguration.self, from: data)
        else {
            return AdapterConfiguration(convexSiteUrl: nil, fallbackDailyMinutes: 60, usageBucketSeconds: 15)
        }

        return decoded
    }
}
