import SwiftUI

/// The explorer: followed topics, their top posts, suggestions based on
/// interests, and what's trending (spec §4.2). One request fills the screen.
struct ExploreView: View {
    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = ExploreViewModel()

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Theme.Spacing.xl) {
                    if let error = model.errorMessage {
                        ErrorBanner(message: error) { Task { await model.load() } }
                    }

                    if !model.followedTopics.isEmpty {
                        section(titleKey: "explore.followed") {
                            topicScroller(model.followedTopics)
                        }
                    }

                    if !model.trendingTopics.isEmpty {
                        section(titleKey: "explore.trending") {
                            topicScroller(model.trendingTopics)
                        }
                    }

                    if !model.topPosts.isEmpty {
                        section(titleKey: "explore.topPosts") {
                            VStack(spacing: 0) {
                                ForEach(model.topPosts) { post in
                                    NavigationLink(value: post) {
                                        PostRow(post: post) { value in
                                            Task { await model.vote(post: post, value: value) }
                                        }
                                    }
                                    .buttonStyle(.plain)
                                    Divider().overlay(Theme.Palette.line)
                                }
                            }
                            .padding(.horizontal, Theme.Spacing.lg)
                        }
                    }

                    if !model.suggestedTopics.isEmpty {
                        section(titleKey: "explore.suggested") {
                            VStack(spacing: Theme.Spacing.sm) {
                                ForEach(model.suggestedTopics) { topic in
                                    TopicSuggestionRow(topic: topic) {
                                        Task { await model.toggleFollow(topic) }
                                    }
                                }
                            }
                            .padding(.horizontal, Theme.Spacing.lg)
                        }
                    }
                }
                .padding(.vertical, Theme.Spacing.lg)
            }
            .background(Theme.Palette.background)
            .navigationTitle(Text(key: "tab.explore"))
            .refreshable { await model.load() }
            .task { await model.loadIfNeeded() }
            .navigationDestination(for: Topic.self) { TopicDetailView(slug: $0.slug) }
            .navigationDestination(for: Post.self) { PostDetailView(postId: $0.id) }
        }
    }

    @ViewBuilder
    private func section<Content: View>(
        titleKey: String, @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text(key: titleKey)
                .font(Theme.Typeface.title(18))
                .padding(.horizontal, Theme.Spacing.lg)
            content()
        }
    }

    private func topicScroller(_ topics: [Topic]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Theme.Spacing.md) {
                ForEach(topics) { topic in
                    NavigationLink(value: topic) {
                        VStack(alignment: .leading, spacing: Theme.Spacing.xs) {
                            Text(topic.name)
                                .font(Theme.Typeface.title(16))
                                .foregroundStyle(Theme.Palette.ink)
                            Text(L10n.string("topic.memberCount", Format.compact(topic.followerCount)))
                                .font(Theme.Typeface.caption(12))
                                .foregroundStyle(Theme.Palette.inkMuted)
                        }
                        .frame(width: 150, alignment: .leading)
                        .card()
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, Theme.Spacing.lg)
        }
    }
}

struct TopicSuggestionRow: View {
    let topic: Topic
    let onToggleFollow: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: Theme.Spacing.md) {
            VStack(alignment: .leading, spacing: 2) {
                NavigationLink(value: topic) {
                    Text(topic.name)
                        .font(Theme.Typeface.title(16))
                        .foregroundStyle(Theme.Palette.ink)
                }
                .buttonStyle(.plain)

                if let summary = topic.summary {
                    Text(summary)
                        .font(Theme.Typeface.caption(13))
                        .foregroundStyle(Theme.Palette.inkMuted)
                        .lineLimit(2)
                }
            }
            Spacer(minLength: Theme.Spacing.md)
            Button(action: onToggleFollow) {
                Text(key: topic.isFollowing == true ? "action.following" : "action.follow")
                    .font(Theme.Typeface.caption(14).weight(.semibold))
            }
            .buttonStyle(.bordered)
            .tint(topic.isFollowing == true ? Theme.Palette.inkMuted : Theme.Palette.accent)
        }
        .card()
    }
}

@MainActor
final class ExploreViewModel: ObservableObject {
    @Published private(set) var followedTopics: [Topic] = []
    @Published private(set) var suggestedTopics: [Topic] = []
    @Published private(set) var trendingTopics: [Topic] = []
    @Published private(set) var topPosts: [Post] = []
    @Published private(set) var errorMessage: String?

    private let client: APIClient
    private var hasLoaded = false

    init(client: APIClient = .shared) { self.client = client }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        do {
            let response: ExploreResponse = try await client.send(.explore)
            followedTopics = response.followedTopics
            suggestedTopics = response.suggestedTopics
            trendingTopics = response.trendingTopics
            topPosts = response.topPosts
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func toggleFollow(_ topic: Topic) async {
        guard let index = suggestedTopics.firstIndex(where: { $0.id == topic.id }) else { return }
        let follow = !(topic.isFollowing ?? false)
        suggestedTopics[index].isFollowing = follow
        do {
            _ = try await client.send(.followTopic(topic.id, follow: follow)) as EmptyResponse
            await load()
        } catch {
            suggestedTopics[index].isFollowing = !follow
            errorMessage = error.localizedDescription
        }
    }

    func vote(post: Post, value: Int) async {
        guard let index = topPosts.firstIndex(where: { $0.id == post.id }) else { return }
        let previous = topPosts[index]
        topPosts[index].viewerVote = value
        topPosts[index].score += value - previous.viewerVote
        if let response: VoteResponse = try? await client.send(
            .vote(target: .post, id: post.id, value: value)
        ) {
            topPosts[index].score = response.score
            topPosts[index].viewerVote = response.viewerVote
        } else {
            topPosts[index] = previous
        }
    }
}
