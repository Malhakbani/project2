import Foundation

enum AppConfig {
    /// Read from Info.plist so TestFlight and production builds point at the
    /// in-Kingdom API without a code change.
    static var apiBaseURL: URL {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "ALMajlisAPIBaseURL") as? String,
              let url = URL(string: raw) else {
            return URL(string: "http://localhost:3000/api/v1")!
        }
        return url
    }

    /// Stable per-install identifier used for session bookkeeping and the
    /// "new device" security email. Not tied to any real-world identity.
    static var deviceId: String {
        let key = "app.device.id"
        if let existing = UserDefaults.standard.string(forKey: key) { return existing }
        let generated = UUID().uuidString
        UserDefaults.standard.set(generated, forKey: key)
        return generated
    }

    static let usernameChangeProductId = "sa.almajlis.app.username_change"
}
