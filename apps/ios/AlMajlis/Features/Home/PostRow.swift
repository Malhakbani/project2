import SwiftUI

/// One post in a feed. Swipe actions cover the common gestures (vote, share,
/// report) so the main interactions are reachable one-handed (spec §4.4).
struct PostRow: View {
    let post: Post
    var showsTopic: Bool = true
    let onVote: (Int) -> Void
    var onReport: (() -> Void)?

    var body: some View {
        HStack(alignment: .top, spacing: Theme.Spacing.md) {
            VoteControl(score: post.score, viewerVote: post.viewerVote, onVote: onVote)
                .padding(.top, 2)

            VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                metadata

                if post.isRemoved {
                    RemovedContentNotice(reason: post.removalReason)
                } else {
                    Text(post.title)
                        .font(Theme.Typeface.title(17))
                        .foregroundStyle(Theme.Palette.ink)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)

                    if let preview = bodyPreview {
                        Text(preview)
                            .font(Theme.Typeface.body(15))
                            .foregroundStyle(Theme.Palette.inkMuted)
                            .lineLimit(3)
                            .multilineTextAlignment(.leading)
                    }

                    if post.type == .image, let imageUrl = post.imageUrl.flatMap(URL.init(string:)) {
                        AsyncImage(url: imageUrl) { phase in
                            switch phase {
                            case let .success(image):
                                image.resizable().scaledToFill()
                            case .failure:
                                Color.clear
                            default:
                                Theme.Palette.surfaceMuted
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 180)
                        .clipped()
                        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
                    }

                    if post.type == .link, let host = post.linkHost {
                        Label(host, systemImage: "link")
                            .font(Theme.Typeface.caption(13))
                            .foregroundStyle(Theme.Palette.accent)
                            .environment(\.layoutDirection, .leftToRight)
                    }
                }

                footer
            }
        }
        .padding(.vertical, Theme.Spacing.sm)
        .contentShape(Rectangle())
        .swipeActions(edge: .leading, allowsFullSwipe: true) {
            Button {
                onVote(post.viewerVote == 1 ? 0 : 1)
            } label: {
                Label("a11y.upvote".localized, systemImage: "arrowtriangle.up.fill")
            }
            .tint(Theme.Palette.upvote)
        }
        .swipeActions(edge: .trailing) {
            if let onReport {
                Button(role: .destructive, action: onReport) {
                    Label("action.report".localized, systemImage: "flag")
                }
            }
        }
    }

    private var bodyPreview: String? {
        guard let content = post.content?.trimmingCharacters(in: .whitespacesAndNewlines),
              !content.isEmpty else { return nil }
        return content
    }

    private var metadata: some View {
        HStack(spacing: Theme.Spacing.sm) {
            if showsTopic {
                TopicChip(name: post.topic.name)
            }
            if post.pinned {
                Image(systemName: "pin.fill")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.Palette.accent)
            }
            Text(Format.relative(post.createdAt))
                .font(Theme.Typeface.caption(12))
                .foregroundStyle(Theme.Palette.inkMuted)
        }
    }

    private var footer: some View {
        HStack(spacing: Theme.Spacing.lg) {
            Label(Format.number(post.commentCount), systemImage: "bubble.right")
                .font(Theme.Typeface.caption(13))
                .foregroundStyle(Theme.Palette.inkMuted)

            if let author = post.author {
                Text(author.username)
                    .font(Theme.Typeface.caption(13))
                    .foregroundStyle(Theme.Palette.inkMuted)
                    .environment(\.layoutDirection, .leftToRight)
            }

            if post.locked {
                Image(systemName: "lock.fill")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.Palette.inkMuted)
            }
        }
    }
}
