import SwiftUI

/// A topic and its subtopics, with the topic's own feed underneath. Moderators
/// see their tools here; everyone else sees the same screen without them.
struct TopicDetailView: View {
    let slug: String

    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = TopicViewModel()
    @StateObject private var feed = FeedViewModel(source: .discover)
    @State private var composing = false

    var body: some View {
        List {
            if let topic = model.topic {
                Section {
                    header(topic)
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Theme.Palette.background)
                }

                if let subtopics = topic.subtopics, !subtopics.isEmpty {
                    Section {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: Theme.Spacing.sm) {
                                ForEach(subtopics) { subtopic in
                                    NavigationLink(value: subtopic) {
                                        TopicChip(name: subtopic.name, isFollowing: subtopic.isFollowing ?? false)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            .padding(.vertical, Theme.Spacing.xs)
                        }
                        .listRowBackground(Theme.Palette.background)
                    } header: {
                        Text(key: "topic.subtopics")
                    }
                }
            }

            Section {
                ForEach(feed.posts) { post in
                    ZStack(alignment: .leading) {
                        NavigationLink(value: post) { EmptyView() }.opacity(0)
                        PostRow(post: post, showsTopic: false) { value in
                            Task { await feed.vote(post: post, value: value) }
                        }
                    }
                    .listRowBackground(Theme.Palette.background)
                    .swipeActions(edge: .trailing) {
                        if model.moderation?.canRemove == true {
                            Button(role: .destructive) {
                                Task { await model.remove(post: post) }
                            } label: {
                                Label("moderation.action.remove_content".localized, systemImage: "trash")
                            }
                        }
                        if model.moderation?.canPin == true {
                            Button {
                                Task { await model.togglePin(post: post) }
                            } label: {
                                Label("moderation.action.pin_post".localized, systemImage: "pin")
                            }
                            .tint(Theme.Palette.accent)
                        }
                    }
                    .onAppear { Task { await feed.loadMoreIfNeeded(currentItem: post) } }
                }

                if feed.posts.isEmpty && !feed.isLoading {
                    EmptyStateView(symbol: "text.bubble", titleKey: "topic.empty.title",
                                   messageKey: "topic.empty.message")
                        .listRowBackground(Theme.Palette.background)
                }
            }
        }
        .listStyle(.plain)
        .background(Theme.Palette.background)
        .navigationTitle(model.topic?.name ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Picker("feed.sort".localized, selection: $feed.sort) {
                        ForEach(FeedSort.allCases) { Text(key: $0.titleKey).tag($0) }
                    }
                    if model.moderation?.canReview == true, let topic = model.topic {
                        NavigationLink(value: ModerationRoute.queue(topicId: topic.id)) {
                            Label("moderation.queue".localized, systemImage: "flag")
                        }
                    }
                } label: {
                    Image(systemName: "ellipsis.circle")
                }
                .onChange(of: feed.sort) { _, _ in Task { await feed.reload() } }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if session.isSignedIn, let topic = model.topic {
                Button {
                    composing = true
                } label: {
                    Label("compose.newPost".localized, systemImage: "square.and.pencil")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .tint(Theme.Palette.accent)
                .padding(Theme.Spacing.lg)
                .background(.ultraThinMaterial)
                .accessibilityIdentifier("compose-\(topic.slug)")
            }
        }
        .sheet(isPresented: $composing) {
            if let topic = model.topic {
                ComposePostView(topic: topic) { Task { await feed.reload() } }
            }
        }
        .navigationDestination(for: ModerationRoute.self) { route in
            if case let .queue(topicId) = route { ModerationQueueView(topicId: topicId) }
        }
        .task(id: slug) {
            await model.load(slug: slug, signedIn: session.isSignedIn)
            if let topic = model.topic {
                feed.updateSource(.topic(id: topic.id))
                await feed.loadIfNeeded()
            }
        }
        .refreshable {
            await model.load(slug: slug, signedIn: session.isSignedIn)
            await feed.reload()
        }
    }

    private func header(_ topic: Topic) -> some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: Theme.Spacing.xs) {
                    Text(topic.name).font(Theme.Typeface.title(24))
                    Text(L10n.string("topic.stats",
                                     Format.compact(topic.followerCount),
                                     Format.compact(topic.postCount)))
                        .font(Theme.Typeface.caption())
                        .foregroundStyle(Theme.Palette.inkMuted)
                }
                Spacer()
                if session.isSignedIn {
                    Button { Task { await model.toggleFollow() } } label: {
                        Text(key: topic.isFollowing == true ? "action.following" : "action.follow")
                            .font(Theme.Typeface.caption(14).weight(.semibold))
                    }
                    .buttonStyle(.bordered)
                    .tint(topic.isFollowing == true ? Theme.Palette.inkMuted : Theme.Palette.accent)
                }
            }

            if let summary = topic.summary {
                Text(summary)
                    .font(Theme.Typeface.body(15))
                    .foregroundStyle(Theme.Palette.inkMuted)
            }

            if model.moderation?.isModerator == true {
                Label("moderation.youModerate".localized, systemImage: "shield.lefthalf.filled")
                    .font(Theme.Typeface.caption(13))
                    .foregroundStyle(Theme.Palette.accent)
            }
        }
        .padding(Theme.Spacing.lg)
    }
}

enum ModerationRoute: Hashable {
    case queue(topicId: String)
}

@MainActor
final class TopicViewModel: ObservableObject {
    @Published private(set) var topic: Topic?
    @Published private(set) var moderation: ModerationContext?
    @Published private(set) var errorMessage: String?

    private let client: APIClient

    init(client: APIClient = .shared) { self.client = client }

    func load(slug: String, signedIn: Bool) async {
        do {
            let loaded: Topic = try await client.send(.topic(slug: slug))
            topic = loaded
            // Moderator status decides which tools render; a plain member
            // never sees them, and the server enforces it regardless.
            if signedIn {
                moderation = try? await client.send(.moderationContext(topicId: loaded.id))
            } else {
                moderation = nil
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func toggleFollow() async {
        guard var current = topic else { return }
        let follow = !(current.isFollowing ?? false)
        current.isFollowing = follow
        topic = current
        do {
            _ = try await client.send(.followTopic(current.id, follow: follow)) as EmptyResponse
        } catch {
            current.isFollowing = !follow
            topic = current
            errorMessage = error.localizedDescription
        }
    }

    func remove(post: Post) async {
        await act(.init(action: .removeContent, targetType: "post", targetId: post.id))
    }

    func togglePin(post: Post) async {
        await act(.init(action: post.pinned ? .unpinPost : .pinPost,
                        targetType: "post", targetId: post.id))
    }

    private func act(_ draft: ModerationActionDraft) async {
        do {
            _ = try await client.send(.moderationAction(draft)) as EmptyResponse
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
