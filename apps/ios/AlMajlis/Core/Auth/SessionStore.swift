import Foundation
import SwiftUI

/// App-wide session state. Views observe this to decide between the sign-in
/// flow and the tab bar, and to read the current user's profile and settings.
@MainActor
final class SessionStore: ObservableObject {
    enum State: Equatable {
        case loading
        case signedOut
        case signedIn(CurrentUser)
    }

    @Published private(set) var state: State = .loading
    @Published var unreadNotifications = 0

    private let client: APIClient

    init(client: APIClient = .shared) {
        self.client = client
    }

    var currentUser: CurrentUser? {
        if case let .signedIn(user) = state { return user }
        return nil
    }

    var isSignedIn: Bool { currentUser != nil }

    /// Called at launch: a stored refresh token is enough to restore a session.
    func restore() async {
        guard await TokenStore.shared.isSignedIn else {
            state = .signedOut
            return
        }
        do {
            let user: CurrentUser = try await client.send(.me)
            adopt(user)
        } catch {
            await TokenStore.shared.clear()
            state = .signedOut
        }
    }

    func signIn(with response: AuthResponse) async {
        await TokenStore.shared.save(response.tokens)
        adopt(response.user)
        await PushRegistrar.shared.registerIfAuthorized()
        await refreshUnreadCount()
    }

    func signOut() async {
        _ = try? await client.send(.logout) as EmptyResponse
        await TokenStore.shared.clear()
        state = .signedOut
        unreadNotifications = 0
    }

    func refreshUser() async {
        guard isSignedIn else { return }
        if let user: CurrentUser = try? await client.send(.me) { adopt(user) }
    }

    func refreshUnreadCount() async {
        guard isSignedIn else { return }
        if let count: UnreadCount = try? await client.send(.unreadCount) {
            unreadNotifications = count.unread
        }
    }

    /// Persists the language choice server-side too, so push notifications
    /// arrive in the language the user reads.
    func updateLanguage(_ language: AppLanguage) async {
        L10n.setLanguage(language)
        guard isSignedIn else { return }
        let updated: CurrentUser? = try? await client.send(
            .updateSettings(SettingsUpdate(languagePref: language))
        )
        if let updated { adopt(updated) }
    }

    func updateNotifications(_ preferences: NotificationPreferences) async throws {
        let updated: CurrentUser = try await client.send(
            .updateSettings(SettingsUpdate(notifications: preferences))
        )
        adopt(updated)
    }

    func updateBio(_ bio: String) async throws {
        let updated: CurrentUser = try await client.send(.updateSettings(SettingsUpdate(bio: bio)))
        adopt(updated)
    }

    private func adopt(_ user: CurrentUser) {
        // The server is the source of truth for language once signed in.
        if L10n.currentLanguage != user.languagePref, !L10n.hasExplicitOverride {
            L10n.setLanguage(user.languagePref)
        }
        state = .signedIn(user)
    }
}
