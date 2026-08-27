import SwiftUI

/// The visual identity: warm sand neutrals with a deep majlis green, an
/// original palette rather than a Reddit reskin (spec §3). Everything else in
/// the app pulls colour, spacing and type from here so a future design-system
/// pass has one place to change.
enum Theme {
    enum Palette {
        static let background = Color(asset: "Background", light: 0xF6F5F1, dark: 0x141715)
        static let surface = Color(asset: "Surface", light: 0xFFFFFF, dark: 0x1C201E)
        static let surfaceMuted = Color(asset: "SurfaceMuted", light: 0xFAF9F6, dark: 0x22271F)
        static let ink = Color(asset: "Ink", light: 0x1A1D1B, dark: 0xEDEEEB)
        static let inkMuted = Color(asset: "InkMuted", light: 0x6B706C, dark: 0x9AA19C)
        static let line = Color(asset: "Line", light: 0xE4E1D9, dark: 0x2E332F)
        static let accent = Color(asset: "Accent", light: 0x0F6B4F, dark: 0x4CB391)
        static let accentSoft = Color(asset: "AccentSoft", light: 0xE6F1EC, dark: 0x1D2F28)
        static let upvote = Color(asset: "Upvote", light: 0x0F6B4F, dark: 0x4CB391)
        static let downvote = Color(asset: "Downvote", light: 0x9C4A2F, dark: 0xD08A6E)
        static let danger = Color(asset: "Danger", light: 0xA12A1F, dark: 0xE08479)
    }

    enum Spacing {
        static let xs: CGFloat = 4
        static let sm: CGFloat = 8
        static let md: CGFloat = 12
        static let lg: CGFloat = 16
        static let xl: CGFloat = 24
    }

    enum Radius {
        static let card: CGFloat = 14
        static let control: CGFloat = 10
        static let pill: CGFloat = 999
    }

    enum Typeface {
        /// SF Arabic carries Arabic well and falls back to the system face for
        /// Latin, so one stack serves both languages.
        static func title(_ size: CGFloat = 20) -> Font { .system(size: size, weight: .semibold) }
        static func body(_ size: CGFloat = 16) -> Font { .system(size: size) }
        static func caption(_ size: CGFloat = 13) -> Font { .system(size: size) }
    }
}

private extension Color {
    /// Asset-catalogue colour with a code-level fallback, so the app renders
    /// correctly before the design workstream ships the catalogue.
    init(asset name: String, light: UInt32, dark: UInt32) {
        if let named = UIColor(named: name) {
            self.init(uiColor: named)
        } else {
            self.init(uiColor: UIColor { traits in
                UIColor(hex: traits.userInterfaceStyle == .dark ? dark : light)
            })
        }
    }
}

private extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}

// MARK: - Shared view modifiers

struct CardStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(Theme.Spacing.lg)
            .background(Theme.Palette.surface)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous)
                    .stroke(Theme.Palette.line, lineWidth: 1)
            )
    }
}

extension View {
    func card() -> some View { modifier(CardStyle()) }

    /// Mirrors directional glyphs (chevrons, arrows) under RTL. SF Symbols
    /// handle most of this, but explicitly flipping keeps custom art honest.
    func mirroredForRTL() -> some View {
        environment(\.layoutDirection, L10n.layoutDirection)
    }
}
