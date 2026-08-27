import SwiftUI

/// The home feed: posts from followed topics and followed users, ranked by the
/// selected sort (spec §4.2). Signed-out visitors get the discover feed.
struct HomeView: View {
    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = FeedViewModel(source: .home)
    @State private var reportTarget: Post?

    var body: some View {
        NavigationStack {
            Group {
                if model.posts.isEmpty && model.isLoading {
                    ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if model.posts.isEmpty {
                    EmptyStateView(
                        symbol: "square.stack.3d.up",
                        titleKey: "home.empty.title",
                        messageKey: "home.empty.message",
                        actionKey: "home.empty.action"
                    ) { model.showExplore = true }
                } else {
                    feedList
                }
            }
            .background(Theme.Palette.background)
            .navigationTitle(Text(key: "tab.home"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { sortMenu }
            }
            .refreshable { await model.reload() }
            .task { await model.loadIfNeeded() }
            .navigationDestination(for: Post.self) { post in
                PostDetailView(postId: post.id)
            }
            .navigationDestination(for: Topic.self) { topic in
                TopicDetailView(slug: topic.slug)
            }
            .sheet(item: $reportTarget) { post in
                ReportSheet(targetType: "post", targetId: post.id)
            }
            .sheet(isPresented: $model.showExplore) {
                ExploreView().environmentObject(session)
            }
        }
    }

    private var feedList: some View {
        List {
            ForEach(model.posts) { post in
                ZStack(alignment: .leading) {
                    // A zero-opacity NavigationLink keeps the row's own
                    // controls (votes, swipes) tappable.
                    NavigationLink(value: post) { EmptyView() }.opacity(0)
                    PostRow(post: post) { value in
                        Task { await model.vote(post: post, value: value) }
                    } onReport: {
                        reportTarget = post
                    }
                }
                .listRowBackground(Theme.Palette.background)
                .listRowSeparatorTint(Theme.Palette.line)
                .onAppear { Task { await model.loadMoreIfNeeded(currentItem: post) } }
            }

            if model.isLoadingMore {
                HStack { Spacer(); ProgressView(); Spacer() }
                    .listRowBackground(Theme.Palette.background)
            }
        }
        .listStyle(.plain)
    }

    private var sortMenu: some View {
        Menu {
            Picker("feed.sort".localized, selection: $model.sort) {
                ForEach(FeedSort.allCases) { sort in
                    Text(key: sort.titleKey).tag(sort)
                }
            }
        } label: {
            Label("feed.sort".localized, systemImage: "arrow.up.arrow.down")
        }
        .onChange(of: model.sort) { _, _ in Task { await model.reload() } }
    }
}

/// Shared by the home feed and topic feeds — same paging, sorting and voting.
@MainActor
final class FeedViewModel: ObservableObject {
    enum Source: Equatable {
        case home
        case discover
        case topic(id: String)
    }

    @Published private(set) var posts: [Post] = []
    @Published private(set) var isLoading = false
    @Published private(set) var isLoadingMore = false
    @Published private(set) var errorMessage: String?
    @Published var sort: FeedSort = .hot
    @Published var showExplore = false

    private let client: APIClient
    private var source: Source
    private var nextOffset: Int? = 0
    private var hasLoaded = false

    init(source: Source, client: APIClient = .shared) {
        self.source = source
        self.client = client
    }

    func updateSource(_ source: Source) {
        guard source != self.source else { return }
        self.source = source
        hasLoaded = false
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await reload()
    }

    func reload() async {
        hasLoaded = true
        isLoading = true
        nextOffset = 0
        defer { isLoading = false }
        do {
            let page: Page<Post> = try await client.send(endpoint(offset: 0))
            posts = page.items
            nextOffset = page.nextOffset
            errorMessage = nil
        } catch APIError.unauthorized {
            // Signed out mid-session: fall back to the public feed.
            source = .discover
            if let page: Page<Post> = try? await client.send(endpoint(offset: 0)) {
                posts = page.items
                nextOffset = page.nextOffset
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func loadMoreIfNeeded(currentItem: Post) async {
        guard let offset = nextOffset,
              !isLoadingMore,
              posts.suffix(4).contains(where: { $0.id == currentItem.id }) else { return }

        isLoadingMore = true
        defer { isLoadingMore = false }
        if let page: Page<Post> = try? await client.send(endpoint(offset: offset)) {
            let known = Set(posts.map(\.id))
            posts.append(contentsOf: page.items.filter { !known.contains($0.id) })
            nextOffset = page.nextOffset
        }
    }

    /// Optimistic vote: the row updates immediately and reconciles with the
    /// server's authoritative score when the call returns.
    func vote(post: Post, value: Int) async {
        guard let index = posts.firstIndex(where: { $0.id == post.id }) else { return }
        let previous = posts[index]
        posts[index].viewerVote = value
        posts[index].score += value - previous.viewerVote

        do {
            let response: VoteResponse = try await client.send(
                .vote(target: .post, id: post.id, value: value)
            )
            posts[index].score = response.score
            posts[index].viewerVote = response.viewerVote
        } catch {
            posts[index] = previous
            errorMessage = error.localizedDescription
        }
    }

    private func endpoint(offset: Int) -> Endpoint {
        switch source {
        case .home: return .homeFeed(sort: sort, offset: offset)
        case .discover: return .discoverFeed(sort: sort, offset: offset)
        case let .topic(id): return .topicPosts(topicId: id, sort: sort, offset: offset)
        }
    }
}
