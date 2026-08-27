import SwiftUI

struct CommentRow: View {
    let comment: Comment
    let onVote: (Int) -> Void
    let onReply: () -> Void
    let onReport: () -> Void

    /// Indentation stops growing past a few levels so deep threads stay
    /// readable on a phone — in RTL the inset is applied on the leading edge,
    /// which SwiftUI mirrors for us.
    private var indent: CGFloat { CGFloat(min(comment.depth, 5)) * 14 }

    var body: some View {
        HStack(alignment: .top, spacing: Theme.Spacing.sm) {
            if comment.depth > 0 {
                Rectangle()
                    .fill(Theme.Palette.line)
                    .frame(width: 2)
                    .padding(.leading, indent)
            }

            VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                HStack(spacing: Theme.Spacing.sm) {
                    if let author = comment.author {
                        Text(author.username)
                            .font(Theme.Typeface.caption(13).weight(.semibold))
                            .environment(\.layoutDirection, .leftToRight)
                    }
                    Text(Format.relative(comment.createdAt))
                        .font(Theme.Typeface.caption(12))
                        .foregroundStyle(Theme.Palette.inkMuted)
                }

                if comment.isRemoved {
                    RemovedContentNotice(reason: nil)
                } else {
                    Text(comment.content)
                        .font(Theme.Typeface.body(15))
                        .fixedSize(horizontal: false, vertical: true)
                        .multilineTextAlignment(.leading)
                }

                HStack(spacing: Theme.Spacing.lg) {
                    VoteControl(score: comment.score, viewerVote: comment.viewerVote,
                                axis: .horizontal, onVote: onVote)
                    Button(action: onReply) {
                        Label("action.reply".localized, systemImage: "arrowshape.turn.up.left")
                            .font(Theme.Typeface.caption(13))
                    }
                    .tint(Theme.Palette.inkMuted)
                    Button(action: onReport) {
                        Image(systemName: "flag")
                            .font(.system(size: 12))
                    }
                    .tint(Theme.Palette.inkMuted)
                    .accessibilityLabel("action.report".localized)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, Theme.Spacing.sm)
    }
}

/// Sticky composer pinned above the keyboard; shows who is being replied to.
struct CommentComposer: View {
    let replyingTo: String?
    @Binding var text: String
    let isSending: Bool
    let onCancelReply: () -> Void
    let onSend: () -> Void

    var body: some View {
        VStack(spacing: Theme.Spacing.sm) {
            if let replyingTo {
                HStack {
                    Text(L10n.string("comment.replyingTo", replyingTo))
                        .font(Theme.Typeface.caption(12))
                        .foregroundStyle(Theme.Palette.inkMuted)
                    Spacer()
                    Button(action: onCancelReply) {
                        Image(systemName: "xmark.circle.fill")
                    }
                    .tint(Theme.Palette.inkMuted)
                }
            }

            HStack(alignment: .bottom, spacing: Theme.Spacing.sm) {
                TextField("comment.placeholder".localized, text: $text, axis: .vertical)
                    .lineLimit(1...5)
                    .padding(Theme.Spacing.md)
                    .background(Theme.Palette.surface)
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))

                Button(action: onSend) {
                    if isSending {
                        ProgressView()
                    } else {
                        Image(systemName: "paperplane.fill")
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(Theme.Palette.accent)
                .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isSending)
                .accessibilityLabel("action.send".localized)
            }
        }
        .padding(Theme.Spacing.md)
        .background(.ultraThinMaterial)
    }
}
