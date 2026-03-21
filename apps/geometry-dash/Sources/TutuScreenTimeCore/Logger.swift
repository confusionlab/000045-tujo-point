import Foundation

enum Logger {
    static func log(_ event: String, fields: [String: String] = [:]) {
        var payload = fields
        payload["event"] = event
        payload["ts"] = String(format: "%.3f", Date().timeIntervalSince1970)
        let line = payload
            .keys
            .sorted()
            .map { key in "\(key)=\(payload[key] ?? "")" }
            .joined(separator: " ")
        print(line)
        fflush(stdout)
    }
}
