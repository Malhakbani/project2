import Foundation
import SwiftUI

/// Localisation with an in-app language switch.
///
/// Arabic is the default and the development language. Switching language
/// swaps the string bundle *and* the layout direction immediately, without
/// requiring a relaunch — English readers shouldn't have to restart the app,
/// and Arabic readers shouldn't see a half-mirrored screen.
enum L10n {
    private static let overrideKey = "app.language.override"

    private(set) static var currentLanguage: AppLanguage = {
        if let raw = UserDefaults.standard.string(forKey: overrideKey),
           let stored = AppLanguage(rawValue: raw) {
            return stored
        }
        let preferred = Locale.preferredLanguages.first ?? "ar"
        return preferred.hasPrefix("en") ? .en : .ar
    }()

    static var hasExplicitOverride: Bool {
        UserDefaults.standard.string(forKey: overrideKey) != nil
    }

    static var isArabic: Bool { currentLanguage == .ar }

    static var layoutDirection: LayoutDirection { isArabic ? .rightToLeft : .leftToRight }

    static var locale: Locale { Locale(identifier: isArabic ? "ar_SA" : "en_US") }

    private static var bundle: Bundle = resolveBundle()

    static func setLanguage(_ language: AppLanguage) {
        guard language != currentLanguage else { return }
        UserDefaults.standard.set(language.rawValue, forKey: overrideKey)
        currentLanguage = language
        bundle = resolveBundle()
        NotificationCenter.default.post(name: .appLanguageChanged, object: nil)
    }

    static func string(_ key: String, fallback: String? = nil) -> String {
        let value = bundle.localizedString(forKey: key, value: "\u{0}", table: nil)
        if value == "\u{0}" {
            return fallback ?? key
        }
        return value
    }

    static func string(_ key: String, _ arguments: CVarArg...) -> String {
        String(format: string(key), locale: locale, arguments: arguments)
    }

    private static func resolveBundle() -> Bundle {
        guard let path = Bundle.main.path(forResource: currentLanguage.rawValue, ofType: "lproj"),
              let localised = Bundle(path: path) else { return .main }
        return localised
    }
}

extension Notification.Name {
    static let appLanguageChanged = Notification.Name("appLanguageChanged")
}

/// `Text(key: "home.title")` reads better than a function call at every site.
extension Text {
    init(key: String) {
        self.init(verbatim: L10n.string(key))
    }
}

extension String {
    /// `"home.title".localized` for places that need a plain String.
    var localized: String { L10n.string(self) }
}

// MARK: - Formatting

enum Format {
    /// Arabic-Indic digits in Arabic, Western digits in English.
    static func number(_ value: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = L10n.locale
        formatter.numberStyle = .decimal
        return formatter.string(from: NSNumber(value: value)) ?? String(value)
    }

    /// Compact score for vote controls: ١٫٢ ألف / 1.2K.
    static func compact(_ value: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = L10n.locale
        formatter.numberStyle = .decimal
        formatter.maximumFractionDigits = 1
        if abs(value) >= 1000 {
            let thousands = Double(value) / 1000
            let digits = formatter.string(from: NSNumber(value: thousands)) ?? "\(thousands)"
            return digits + L10n.string("unit.thousand")
        }
        return number(value)
    }

    static func relative(_ date: Date) -> String {
        let formatter = RelativeDateTimeFormatter()
        formatter.locale = L10n.locale
        formatter.unitsStyle = .short
        return formatter.localizedString(for: date, relativeTo: Date())
    }

    static func date(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = L10n.locale
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.dateStyle = .medium
        return formatter.string(from: date)
    }
}
