import Foundation
import UIKit
import UserNotifications

/// APNs registration. Push is the primary channel for replies, mentions,
/// trending activity and moderator actions (spec §4.5); email is reserved for
/// account-critical mail only, which the server handles.
@MainActor
final class PushRegistrar: NSObject, ObservableObject {
    static let shared = PushRegistrar()

    @Published private(set) var authorizationStatus: UNAuthorizationStatus = .notDetermined
    /// Set by the app delegate once APNs hands back a device token.
    private var pendingToken: String?

    func refreshAuthorizationStatus() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        authorizationStatus = settings.authorizationStatus
    }

    /// Asks for permission at a moment the user understands it — after they
    /// follow a topic or post — never at first launch.
    @discardableResult
    func requestAuthorization() async -> Bool {
        let granted = (try? await UNUserNotificationCenter.current()
            .requestAuthorization(options: [.alert, .badge, .sound])) ?? false
        await refreshAuthorizationStatus()
        if granted { UIApplication.shared.registerForRemoteNotifications() }
        return granted
    }

    func registerIfAuthorized() async {
        await refreshAuthorizationStatus()
        guard authorizationStatus == .authorized || authorizationStatus == .provisional else { return }
        UIApplication.shared.registerForRemoteNotifications()
        if let pendingToken { await send(token: pendingToken) }
    }

    func handle(deviceToken: Data) async {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        pendingToken = token
        guard await TokenStore.shared.isSignedIn else { return }
        await send(token: token)
    }

    private func send(token: String) async {
        _ = try? await APIClient.shared.send(.registerDevice(token: token)) as EmptyResponse
    }
}
