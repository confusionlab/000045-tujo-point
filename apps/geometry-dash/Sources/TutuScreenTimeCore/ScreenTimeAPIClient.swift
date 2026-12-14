import Foundation

struct ExtensionTicket: Codable {
    let id: String?
    let name: String
    let costPoints: Int
    let grantedMinutes: Int
    let pointTypeName: String
    let pointBalance: Int
    let isAvailable: Bool

    init(
        id: String?,
        name: String,
        costPoints: Int,
        grantedMinutes: Int,
        pointTypeName: String = "Screen",
        pointBalance: Int = 0,
        isAvailable: Bool = false
    ) {
        self.id = id
        self.name = name
        self.costPoints = costPoints
        self.grantedMinutes = grantedMinutes
        self.pointTypeName = pointTypeName
        self.pointBalance = pointBalance
        self.isAvailable = isAvailable
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decodeIfPresent(String.self, forKey: .id)
        name = try container.decode(String.self, forKey: .name)
        costPoints = try container.decode(Int.self, forKey: .costPoints)
        grantedMinutes = try container.decode(Int.self, forKey: .grantedMinutes)
        pointTypeName = try container.decodeIfPresent(String.self, forKey: .pointTypeName) ?? "Screen"
        pointBalance = try container.decodeIfPresent(Int.self, forKey: .pointBalance) ?? 0
        isAvailable = try container.decodeIfPresent(Bool.self, forKey: .isAvailable) ?? false
    }

    func withAvailability(_ isAvailable: Bool) -> ExtensionTicket {
        ExtensionTicket(
            id: id,
            name: name,
            costPoints: costPoints,
            grantedMinutes: grantedMinutes,
            pointTypeName: pointTypeName,
            pointBalance: pointBalance,
            isAvailable: isAvailable
        )
    }
}

struct ScreenTimeState: Codable {
    let target: String
    let displayName: String
    let timezone: String
    let localDate: String
    let isActive: Bool
    let breakIntervalMinutes: Int
    let breakDurationMinutes: Int
    let baseDailyMinutes: Int
    let activeUsedSeconds: Int
    let extraGrantedMinutes: Int
    let remainingSeconds: Int
    let purchaseTicket: ExtensionTicket?

    static func fallback(target: String, displayName: String, minutes: Int) -> ScreenTimeState {
        ScreenTimeState(
            target: target,
            displayName: displayName,
            timezone: TimeZone.current.identifier,
            localDate: localDateKey(in: TimeZone.current.identifier),
            isActive: true,
            breakIntervalMinutes: 18,
            breakDurationMinutes: 2,
            baseDailyMinutes: minutes,
            activeUsedSeconds: 0,
            extraGrantedMinutes: 0,
            remainingSeconds: minutes * 60,
            purchaseTicket: nil
        )
    }

    func withPurchaseAvailability() -> ScreenTimeState {
        ScreenTimeState(
            target: target,
            displayName: displayName,
            timezone: timezone,
            localDate: localDate,
            isActive: isActive,
            breakIntervalMinutes: breakIntervalMinutes,
            breakDurationMinutes: breakDurationMinutes,
            baseDailyMinutes: baseDailyMinutes,
            activeUsedSeconds: activeUsedSeconds,
            extraGrantedMinutes: extraGrantedMinutes,
            remainingSeconds: remainingSeconds,
            purchaseTicket: purchaseTicket?.withAvailability(remainingSeconds <= 0)
        )
    }
}

private struct UsageBucketState: Codable {
    var bucketStartedAt: Int
    var totalSeconds: Int
    var syncedSeconds: Int
}

enum ScreenTimeClientSyncPhase {
    case localOnly
    case connected
    case sending
    case queued
    case retrying
    case synced
}

struct ScreenTimeClientDiagnostics {
    let phase: ScreenTimeClientSyncPhase
    let pendingUsageSeconds: Int
}

actor ScreenTimeAPIClient {
    private let target: String
    private let displayName: String
    private let configuration: AdapterConfiguration
    private let session: URLSession
    private let storageKey: String
    private let usageStorageKey: String

    private var state: ScreenTimeState
    private var usageBuckets: [String: UsageBucketState]
    private var lastRefreshAt: Date?
    private var networkActivityCount: Int = 0
    private var lastSuccessfulSyncAt: Date?
    private var lastFailedSyncAt: Date?
    private var refreshInProgress = false
    private var usageFlushInProgress = false
    private var lastUsageFlushAttempt: Date = .distantPast

    nonisolated static func makeSessionConfiguration() -> URLSessionConfiguration {
        let configuration = URLSessionConfiguration.default
        configuration.timeoutIntervalForRequest = 10
        configuration.timeoutIntervalForResource = 15
        configuration.waitsForConnectivity = false
        return configuration
    }

    init(
        target: String,
        displayName: String,
        configuration: AdapterConfiguration = .shared,
        session: URLSession? = nil
    ) {
        self.target = target
        self.displayName = displayName
        self.configuration = configuration
        self.session = session ?? URLSession(configuration: Self.makeSessionConfiguration())
        self.storageKey = "tujo.point.\(target).state"
        self.usageStorageKey = "tujo.point.\(target).usageBuckets"

        if
            let data = UserDefaults.standard.data(forKey: storageKey),
            let decoded = try? JSONDecoder().decode(ScreenTimeState.self, from: data)
        {
            self.state = decoded.withPurchaseAvailability()
        } else {
            self.state = .fallback(
                target: target,
                displayName: displayName,
                minutes: configuration.fallbackMinutes
            )
        }

        if
            let data = UserDefaults.standard.data(forKey: usageStorageKey),
            let decoded = try? JSONDecoder().decode([String: UsageBucketState].self, from: data)
        {
            self.usageBuckets = decoded
        } else {
            self.usageBuckets = [:]
        }
    }

    func currentState() -> ScreenTimeState {
        rollOverLocalDateIfNeeded()
        return state
    }

    func diagnostics() -> ScreenTimeClientDiagnostics {
        let pendingUsageSeconds = usageBuckets.values.reduce(into: 0) { partialResult, bucket in
            partialResult += max(0, bucket.totalSeconds - bucket.syncedSeconds)
        }

        guard configuration.siteURL != nil else {
            return ScreenTimeClientDiagnostics(phase: .localOnly, pendingUsageSeconds: pendingUsageSeconds)
        }

        if networkActivityCount > 0 {
            return ScreenTimeClientDiagnostics(phase: .sending, pendingUsageSeconds: pendingUsageSeconds)
        }

        if pendingUsageSeconds > 0 {
            let shouldRetry = {
                guard let lastFailedSyncAt else {
                    return false
                }
                guard let lastSuccessfulSyncAt else {
                    return true
                }
                return lastFailedSyncAt >= lastSuccessfulSyncAt
            }()

            return ScreenTimeClientDiagnostics(
                phase: shouldRetry ? .retrying : .queued,
                pendingUsageSeconds: pendingUsageSeconds
            )
        }

        if lastSuccessfulSyncAt != nil {
            return ScreenTimeClientDiagnostics(phase: .synced, pendingUsageSeconds: pendingUsageSeconds)
        }

        return ScreenTimeClientDiagnostics(phase: .connected, pendingUsageSeconds: pendingUsageSeconds)
    }

    func refreshIfNeeded(force: Bool = false) async -> ScreenTimeState {
        rollOverLocalDateIfNeeded()

        guard let siteURL = configuration.siteURL else {
            return state
        }

        if !force, let lastRefreshAt, Date().timeIntervalSince(lastRefreshAt) < 10 {
            return state
        }

        guard !refreshInProgress else { return state }
        refreshInProgress = true
        lastRefreshAt = Date()
        defer { refreshInProgress = false }

        do {
            await flushUsageBuckets(includeCurrentBucket: true)
            let requestURL = siteURL
                .appendingPathComponent("adapter/state")
                .appending(queryItems: [URLQueryItem(name: "target", value: target)])
            beginNetworkActivity()
            defer { endNetworkActivity() }
            let (data, response) = try await session.data(from: requestURL)
            guard let response = response as? HTTPURLResponse,
                  (200..<300).contains(response.statusCode) else {
                throw ScreenTimeClientError.invalidResponse
            }
            let remoteState = try JSONDecoder().decode(ScreenTimeState.self, from: data)
            state = remoteState.withPurchaseAvailability()
            persistState()
            lastRefreshAt = Date()
            recordSyncSuccess()
        } catch {
            recordSyncFailure()
            Logger.log("screen_time_refresh_failed", fields: ["error": String(describing: error)])
        }

        return state
    }

    func noteActiveSecond() async -> ScreenTimeState {
        rollOverLocalDateIfNeeded()
        guard state.isActive else {
            return state
        }

        state = ScreenTimeState(
            target: state.target,
            displayName: state.displayName,
            timezone: state.timezone,
            localDate: state.localDate,
            isActive: state.isActive,
            breakIntervalMinutes: state.breakIntervalMinutes,
            breakDurationMinutes: state.breakDurationMinutes,
            baseDailyMinutes: state.baseDailyMinutes,
            activeUsedSeconds: state.activeUsedSeconds + 1,
            extraGrantedMinutes: state.extraGrantedMinutes,
            remainingSeconds: max(0, state.remainingSeconds - 1),
            purchaseTicket: state.purchaseTicket
        ).withPurchaseAvailability()
        persistState()
        await enqueueUsage(seconds: 1)
        return state
    }

    func syncPendingUsage() async {
        await flushUsageBuckets(includeCurrentBucket: true)
    }

    func purchaseExtension() async throws -> ScreenTimeState {
        await syncPendingUsage()

        guard let siteURL = configuration.siteURL else {
            throw ScreenTimeClientError.purchaseUnavailable
        }

        var request = URLRequest(url: siteURL.appendingPathComponent("adapter/purchase-extension"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["target": target])

        beginNetworkActivity()
        defer { endNetworkActivity() }
        let (data, response) = try await session.data(for: request)
        guard let httpResponse = response as? HTTPURLResponse else {
            recordSyncFailure()
            throw ScreenTimeClientError.invalidResponse
        }

        guard (200..<300).contains(httpResponse.statusCode) else {
            let errorMessage = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            recordSyncFailure()
            throw ScreenTimeClientError.server(errorMessage ?? "purchase_failed")
        }

        state = try JSONDecoder().decode(ScreenTimeState.self, from: data).withPurchaseAvailability()
        persistState()
        recordSyncSuccess()
        return state
    }

    private func enqueueUsage(seconds: Int) async {
        let bucket = buildBucketInfo()
        var entry = usageBuckets[bucket.key] ?? UsageBucketState(
            bucketStartedAt: bucket.bucketStartedAt,
            totalSeconds: 0,
            syncedSeconds: 0
        )
        entry.bucketStartedAt = bucket.bucketStartedAt
        entry.totalSeconds += seconds
        usageBuckets[bucket.key] = entry
        pruneSyncedUsageBuckets(currentBucketKey: bucket.key)
        persistUsageBuckets()

        // Recording playtime must never wait for a network response.
        Task { await flushUsageBuckets(includeCurrentBucket: false) }
    }

    private func flushUsageBuckets(includeCurrentBucket: Bool) async {
        guard configuration.siteURL != nil else {
            return
        }

        guard !usageFlushInProgress else { return }
        if !includeCurrentBucket, Date().timeIntervalSince(lastUsageFlushAttempt) < 12 {
            return
        }
        usageFlushInProgress = true
        lastUsageFlushAttempt = Date()
        defer { usageFlushInProgress = false }

        let activeBucketKey = buildBucketInfo().key
        let pendingBuckets = usageBuckets
            .filter { bucketKey, bucketState in
                bucketState.totalSeconds > bucketState.syncedSeconds &&
                    (includeCurrentBucket || bucketKey != activeBucketKey)
            }
            .sorted { lhs, rhs in
                lhs.value.bucketStartedAt < rhs.value.bucketStartedAt
            }

        for (bucketKey, bucketState) in pendingBuckets {
            let flushSucceeded = await flush(
                bucketKey: bucketKey,
                bucketStartedAt: bucketState.bucketStartedAt,
                seconds: bucketState.totalSeconds
            )
            guard flushSucceeded else {
                // Keep the queue intact and retry later, rather than spending
                // a full request timeout on every queued bucket while offline.
                break
            }

            guard var currentBucket = usageBuckets[bucketKey] else {
                continue
            }

            currentBucket.syncedSeconds = max(currentBucket.syncedSeconds, bucketState.totalSeconds)
            let liveBucketKey = buildBucketInfo().key
            if bucketKey != liveBucketKey && currentBucket.syncedSeconds >= currentBucket.totalSeconds {
                usageBuckets.removeValue(forKey: bucketKey)
            } else {
                usageBuckets[bucketKey] = currentBucket
            }

            pruneSyncedUsageBuckets(currentBucketKey: liveBucketKey)
            persistUsageBuckets()
        }
    }

    private func flush(bucketKey: String, bucketStartedAt: Int, seconds: Int) async -> Bool {
        guard let siteURL = configuration.siteURL else {
            return false
        }

        var request = URLRequest(url: siteURL.appendingPathComponent("adapter/report-usage"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(
            withJSONObject: [
                "target": target,
                "bucketKey": bucketKey,
                "bucketStartedAt": bucketStartedAt,
                "seconds": seconds,
            ]
        )

        do {
            beginNetworkActivity()
            defer { endNetworkActivity() }
            let (data, response) = try await session.data(for: request)
            guard let httpResponse = response as? HTTPURLResponse, (200..<300).contains(httpResponse.statusCode) else {
                recordSyncFailure()
                Logger.log("screen_time_usage_sync_failed", fields: ["bucket": bucketKey])
                return false
            }
            state = try JSONDecoder().decode(ScreenTimeState.self, from: data).withPurchaseAvailability()
            persistState()
            recordSyncSuccess()
            return true
        } catch {
            recordSyncFailure()
            Logger.log("screen_time_usage_sync_failed", fields: ["error": String(describing: error)])
            return false
        }
    }

    private func buildBucketInfo() -> (key: String, bucketStartedAt: Int) {
        let seconds = Int(Date().timeIntervalSince1970)
        let bucketStart = seconds - (seconds % configuration.bucketSeconds)
        return ("\(target):\(bucketStart)", bucketStart * 1000)
    }

    private func persistState() {
        if let data = try? JSONEncoder().encode(state) {
            UserDefaults.standard.set(data, forKey: storageKey)
        }
    }

    private func persistUsageBuckets() {
        pruneSyncedUsageBuckets(currentBucketKey: buildBucketInfo().key)
        if usageBuckets.isEmpty {
            UserDefaults.standard.removeObject(forKey: usageStorageKey)
            return
        }

        if let data = try? JSONEncoder().encode(usageBuckets) {
            UserDefaults.standard.set(data, forKey: usageStorageKey)
        }
    }

    private func pruneSyncedUsageBuckets(currentBucketKey: String) {
        usageBuckets = usageBuckets.filter { bucketKey, bucketState in
            bucketKey == currentBucketKey || bucketState.totalSeconds > bucketState.syncedSeconds
        }
    }

    private func beginNetworkActivity() {
        networkActivityCount += 1
    }

    private func endNetworkActivity() {
        networkActivityCount = max(0, networkActivityCount - 1)
    }

    private func recordSyncSuccess() {
        lastSuccessfulSyncAt = Date()
    }

    private func recordSyncFailure() {
        lastFailedSyncAt = Date()
    }

    private func rollOverLocalDateIfNeeded() {
        let today = localDateKey(in: state.timezone)
        guard today != state.localDate else {
            return
        }

        state = ScreenTimeState(
            target: state.target,
            displayName: state.displayName,
            timezone: state.timezone,
            localDate: today,
            isActive: state.isActive,
            breakIntervalMinutes: state.breakIntervalMinutes,
            breakDurationMinutes: state.breakDurationMinutes,
            baseDailyMinutes: state.baseDailyMinutes,
            activeUsedSeconds: 0,
            extraGrantedMinutes: 0,
            remainingSeconds: state.baseDailyMinutes * 60,
            purchaseTicket: state.purchaseTicket
        ).withPurchaseAvailability()
        persistState()
    }
}

enum ScreenTimeClientError: Error {
    case invalidResponse
    case purchaseUnavailable
    case server(String)
}

private func localDateKey(in timezoneID: String) -> String {
    let formatter = DateFormatter()
    formatter.calendar = Calendar(identifier: .gregorian)
    formatter.timeZone = TimeZone(identifier: timezoneID) ?? .current
    formatter.dateFormat = "yyyy-MM-dd"
    return formatter.string(from: Date())
}

private extension URL {
    func appending(queryItems: [URLQueryItem]) -> URL {
        guard var components = URLComponents(url: self, resolvingAgainstBaseURL: false) else {
            return self
        }
        components.queryItems = queryItems
        return components.url ?? self
    }
}
