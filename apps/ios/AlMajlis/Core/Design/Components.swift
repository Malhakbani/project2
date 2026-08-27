import SwiftUI

/// Up/down vote control shared by posts and comments. Tapping the active
/// arrow clears the vote, matching the API's `value: 0`.
struct VoteControl: View {
    let score: Int
    let viewerVote: Int
    var axis: Axis = .vertical
    let onVote: (Int) -> Void

    var body: some View {
        let layout = axis == .vertical
            ? AnyLayout(VStackLayout(spacing: Theme.Spacing.xs))
            : AnyLayout(HStackLayout(spacing: Theme.Spacing.sm))

        layout {
            button(value: 1, symbol: "arrowtriangle.up.fill", tint: Theme.Palette.upvote)
            Text(Format.compact(score))
                .font(Theme.Typeface.caption(14).weight(.semibold))
                .monospacedDigit()
                .foregroundStyle(voteColor)
                .accessibilityLabel(L10n.string("a11y.score", Format.number(score)))
            button(value: -1, symbol: "arrowtriangle.down.fill", tint: Theme.Palette.downvote)
        }
    }

    private var voteColor: Color {
        switch viewerVote {
        case 1: return Theme.Palette.upvote
        case -1: return Theme.Palette.downvote
        default: return Theme.Palette.inkMuted
        }
    }

    private func button(value: Int, symbol: String, tint: Color) -> some View {
        Button {
            onVote(viewerVote == value ? 0 : value)
        } label: {
            Image(systemName: symbol)
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(viewerVote == value ? tint : Theme.Palette.inkMuted)
                .frame(width: 30, height: 26)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(L10n.string(value == 1 ? "a11y.upvote" : "a11y.downvote"))
    }
}

struct TopicChip: View {
    let name: String
    var isFollowing: Bool = false

    var body: some View {
        Text(name)
            .font(Theme.Typeface.caption())
            .padding(.horizontal, Theme.Spacing.md)
            .padding(.vertical, Theme.Spacing.xs)
            .background(isFollowing ? Theme.Palette.accentSoft : Theme.Palette.surfaceMuted)
            .foregroundStyle(isFollowing ? Theme.Palette.accent : Theme.Palette.inkMuted)
            .clipShape(Capsule())
    }
}

/// Trust badges (moderator, verified) read differently from cosmetic ones.
struct BadgeView: View {
    let badge: Badge

    var body: some View {
        HStack(spacing: Theme.Spacing.xs) {
            Image(systemName: badge.isOfficial ? "checkmark.seal.fill" : "sparkles")
                .font(.system(size: 11))
            Text(badge.name)
                .font(Theme.Typeface.caption(12))
        }
        .padding(.horizontal, Theme.Spacing.sm)
        .padding(.vertical, 3)
        .background(badge.isOfficial ? Theme.Palette.accentSoft : Theme.Palette.surfaceMuted)
        .foregroundStyle(badge.isOfficial ? Theme.Palette.accent : Theme.Palette.inkMuted)
        .clipShape(Capsule())
    }
}

struct EmptyStateView: View {
    let symbol: String
    let titleKey: String
    var messageKey: String?
    var actionKey: String?
    var action: (() -> Void)?

    var body: some View {
        VStack(spacing: Theme.Spacing.md) {
            Image(systemName: symbol)
                .font(.system(size: 34))
                .foregroundStyle(Theme.Palette.inkMuted)
            Text(key: titleKey)
                .font(Theme.Typeface.title(17))
            if let messageKey {
                Text(key: messageKey)
                    .font(Theme.Typeface.body(15))
                    .foregroundStyle(Theme.Palette.inkMuted)
                    .multilineTextAlignment(.center)
            }
            if let actionKey, let action {
                Button(action: action) { Text(key: actionKey) }
                    .buttonStyle(.borderedProminent)
                    .tint(Theme.Palette.accent)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, Theme.Spacing.xl * 2)
        .padding(.horizontal, Theme.Spacing.xl)
    }
}

struct ErrorBanner: View {
    let message: String
    var retry: (() -> Void)?

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Theme.Spacing.sm) {
            Image(systemName: "exclamationmark.triangle.fill")
            Text(message).font(Theme.Typeface.caption(14))
            Spacer()
            if let retry {
                Button(action: retry) { Text(key: "action.retry") }
                    .font(Theme.Typeface.caption(14).weight(.semibold))
            }
        }
        .foregroundStyle(Theme.Palette.danger)
        .padding(Theme.Spacing.md)
        .background(Theme.Palette.danger.opacity(0.08))
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
        .padding(.horizontal, Theme.Spacing.lg)
    }
}

/// A removed post/comment keeps its place in the thread with the reason shown,
/// so moderation is visible rather than silent.
struct RemovedContentNotice: View {
    let reason: String?

    var body: some View {
        HStack(spacing: Theme.Spacing.sm) {
            Image(systemName: "eye.slash")
            VStack(alignment: .leading, spacing: 2) {
                Text(key: "content.removed")
                if let reason, !reason.isEmpty {
                    Text(reason).foregroundStyle(Theme.Palette.inkMuted)
                }
            }
        }
        .font(Theme.Typeface.caption(14))
        .foregroundStyle(Theme.Palette.inkMuted)
        .padding(Theme.Spacing.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.Palette.surfaceMuted)
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
    }
}
