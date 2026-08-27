import Foundation
import Security

/// Tokens live in the Keychain, never in UserDefaults: the refresh token is a
/// long-lived credential and a pseudonymous account is only as private as the
/// device storage behind it.
actor TokenStore {
    static let shared = TokenStore()

    private let service = "sa.almajlis.app.tokens"
    private let accessKey = "access"
    private let refreshKey = "refresh"

    private var cachedAccess: String?
    private var cachedRefresh: String?
    private var loaded = false

    var accessToken: String? {
        loadIfNeeded()
        return cachedAccess
    }

    var refreshToken: String? {
        loadIfNeeded()
        return cachedRefresh
    }

    var isSignedIn: Bool { refreshToken != nil }

    func save(_ tokens: TokenPair) {
        cachedAccess = tokens.accessToken
        cachedRefresh = tokens.refreshToken
        loaded = true
        write(tokens.accessToken, for: accessKey)
        write(tokens.refreshToken, for: refreshKey)
    }

    func clear() {
        cachedAccess = nil
        cachedRefresh = nil
        loaded = true
        delete(accessKey)
        delete(refreshKey)
    }

    // MARK: - Keychain

    private func loadIfNeeded() {
        guard !loaded else { return }
        cachedAccess = read(accessKey)
        cachedRefresh = read(refreshKey)
        loaded = true
    }

    private func query(_ key: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
        ]
    }

    private func write(_ value: String, for key: String) {
        delete(key)
        var attributes = query(key)
        attributes[kSecValueData as String] = Data(value.utf8)
        // Tokens are unavailable until the device has been unlocked once, and
        // never sync to another device.
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(attributes as CFDictionary, nil)
    }

    private func read(_ key: String) -> String? {
        var attributes = query(key)
        attributes[kSecReturnData as String] = true
        attributes[kSecMatchLimit as String] = kSecMatchLimitOne

        var result: CFTypeRef?
        guard SecItemCopyMatching(attributes as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func delete(_ key: String) {
        SecItemDelete(query(key) as CFDictionary)
    }
}
