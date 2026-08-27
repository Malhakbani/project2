import SwiftUI

/// A post with its comment thread. Replies nest visually by depth, capped
/// server-side so a thread never runs off the edge of a phone screen.
struct PostDetailView: View {
    let postId: String

    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = PostDetailViewModel()
    @State private var replyTarget: Comment?
    @State private var reportTarget: ReportTarget?
    @FocusState private var composerFocused: Bool

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: Theme.Spacing.lg) {
                if let post = model.post {
                    postHeader(post)
                    Divider().overlay(Theme.Palette.line)

                    if model.comments.isEmpty {
                        EmptyStateView(symbol: "bubble.left", titleKey: "post.noComments",
                                       messageKey: "post.noComments.message")
                    } else {
                        ForEach(model.flatComments) { comment in
                            CommentRow(comment: comment) { value in
                                Task { await model.vote(comment: comment, value: value) }
                            } onReply: {
                                replyTarget = comment
                                composerFocused = true
                            } onReport: {
                                reportTarget = ReportTarget(type: "comment", id: comment.id)
                            }
                            .padding(.horizontal, Theme.Spacing.lg)
                        }
                    }
                } else if model.isLoading {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, Theme.Spacing.xl)
                } else if let error = model.errorMessage {
                    ErrorBanner(message: error) { Task { await model.load(postId: postId) } }
                }
            }
            .padding(.vertical, Theme.Spacing.lg)
        }
        .background(Theme.Palette.background)
        .navigationTitle(Text(key: "post.title"))
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    if let post = model.post {
                        Button {
                            reportTarget = ReportTarget(type: "post", id: post.id)
                        } label: {
                            Label("action.report".localized, systemImage: "flag")
                        }
                        if let url = post.url.flatMap(URL.init(string:)) {
                            ShareLink(item: url) { Label("action.share".localized, systemImage: "square.and.arrow.up") }
                        }
                        if post.author?.id == session.currentUser?.id {
                            Button(role: .destructive) {
                                Task { await model.deletePost() }
                            } label: {
                                Label("action.delete".localized, systemImage: "trash")
                            }
                        }
                    }
                } label: {
                    Image(systemName: "ellipsis.circle")
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if session.isSignedIn, model.post?.locked == false {
                CommentComposer(
                    replyingTo: replyTarget?.author?.username,
                    text: $model.draft,
                    isSending: model.isSending,
                    onCancelReply: { replyTarget = nil }
                ) {
                    Task {
                        await model.submitComment(parentId: replyTarget?.id)
                        replyTarget = nil
                        composerFocused = false
                    }
                }
                .focused($composerFocused)
            } else if model.post?.locked == true {
                Label("post.locked".localized, systemImage: "lock.fill")
                    .font(Theme.Typeface.caption())
                    .foregroundStyle(Theme.Palette.inkMuted)
                    .frame(maxWidth: .infinity)
                    .padding(Theme.Spacing.md)
                    .background(.ultraThinMaterial)
            }
        }
        .sheet(item: $reportTarget) { target in
            ReportSheet(targetType: target.type, targetId: target.id)
        }
        .navigationDestination(for: ProfileRoute.self) { route in
            if case let .user(username) = route { ProfileView(username: username) }
        }
        .navigationDestination(for: TopicRef.self) { TopicDetailView(slug: $0.slug) }
        .task(id: postId) { await model.load(postId: postId) }
        .refreshable { await model.load(postId: postId) }
    }

    @ViewBuilder
    private func postHeader(_ post: Post) -> some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            HStack(spacing: Theme.Spacing.sm) {
                NavigationLink(value: post.topic) { TopicChip(name: post.topic.name) }
                    .buttonStyle(.plain)
                Text(Format.relative(post.createdAt))
                    .font(Theme.Typeface.caption(12))
                    .foregroundStyle(Theme.Palette.inkMuted)
                if post.editedAt != nil {
                    Text(key: "post.edited")
                        .font(Theme.Typeface.caption(12))
                        .foregroundStyle(Theme.Palette.inkMuted)
                }
            }

            if post.isRemoved {
                RemovedContentNotice(reason: post.removalReason)
            } else {
                Text(post.title).font(Theme.Typeface.title(22))

                if let content = post.content, !content.isEmpty {
                    Text(content)
                        .font(Theme.Typeface.body())
                        .foregroundStyle(Theme.Palette.ink)
                        .textSelection(.enabled)
                }

                if post.type == .image, let url = post.imageUrl.flatMap(URL.init(string:)) {
                    AsyncImage(url: url) { image in
                        image.resizable().scaledToFit()
                    } placeholder: {
                        Theme.Palette.surfaceMuted.frame(height: 200)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
                }

                if post.type == .link, let url = post.url.flatMap(URL.init(string:)) {
                    Link(destination: url) {
                        Label(post.linkHost ?? url.absoluteString, systemImage: "link")
                            .font(Theme.Typeface.caption(14))
                            .environment(\.layoutDirection, .leftToRight)
                    }
                    .tint(Theme.Palette.accent)
                }
            }

            HStack(spacing: Theme.Spacing.lg) {
                VoteControl(score: post.score, viewerVote: post.viewerVote, axis: .horizontal) { value in
                    Task { await model.vote(post: post, value: value) }
                }
                Label(Format.number(post.commentCount), systemImage: "bubble.right")
                    .font(Theme.Typeface.caption(14))
                    .foregroundStyle(Theme.Palette.inkMuted)
                Spacer()
                if let author = post.author {
                    NavigationLink(value: ProfileRoute.user(username: author.username)) {
                        Text(author.username)
                            .font(Theme.Typeface.caption(14))
                            .foregroundStyle(Theme.Palette.accent)
                            .environment(\.layoutDirection, .leftToRight)
                    }
                }
            }
        }
        .padding(.horizontal, Theme.Spacing.lg)
    }
}

struct ReportTarget: Identifiable {
    let type: String
    let id: String
}

@MainActor
final class PostDetailViewModel: ObservableObject {
    @Published private(set) var post: Post?
    @Published private(set) var comments: [Comment] = []
    @Published private(set) var isLoading = false
    @Published private(set) var isSending = false
    @Published private(set) var errorMessage: String?
    @Published var draft = ""

    private let client: APIClient
    private var postId: String?

    init(client: APIClient = .shared) { self.client = client }

    /// The API returns a tree; the list renders it flat with indentation.
    var flatComments: [Comment] { comments.flatMap { $0.flattened() } }

    func load(postId: String) async {
        self.postId = postId
        isLoading = true
        defer { isLoading = false }
        do {
            async let postCall: Post = client.send(.post(id: postId))
            async let commentsCall: ItemsResponse<Comment> = client.send(.comments(postId: postId))
            post = try await postCall
            comments = try await commentsCall.items
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func submitComment(parentId: String?) async {
        guard let postId, !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        isSending = true
        defer { isSending = false }
        do {
            _ = try await client.send(.createComment(
                postId: postId,
                draft: CommentDraft(parentCommentId: parentId, content: draft)
            )) as EmptyResponse
            draft = ""
            await load(postId: postId)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func vote(post: Post, value: Int) async {
        guard var current = self.post else { return }
        let previousVote = current.viewerVote
        current.viewerVote = value
        current.score += value - previousVote
        self.post = current

        if let response: VoteResponse = try? await client.send(
            .vote(target: .post, id: post.id, value: value)
        ) {
            current.score = response.score
            current.viewerVote = response.viewerVote
            self.post = current
        }
    }

    func vote(comment: Comment, value: Int) async {
        guard let response: VoteResponse = try? await client.send(
            .vote(target: .comment, id: comment.id, value: value)
        ) else { return }
        comments = comments.map { $0.updating(id: comment.id, score: response.score, vote: response.viewerVote) }
    }

    func deletePost() async {
        guard let postId else { return }
        _ = try? await client.send(.deletePost(id: postId)) as EmptyResponse
        post = nil
    }
}

private extension Comment {
    /// Rewrites one node in the tree without rebuilding the whole thread.
    func updating(id: String, score: Int, vote: Int) -> Comment {
        var copy = self
        if self.id == id {
            copy.score = score
            copy.viewerVote = vote
        }
        copy.replies = replies.map { $0.updating(id: id, score: score, vote: vote) }
        return copy
    }
}
