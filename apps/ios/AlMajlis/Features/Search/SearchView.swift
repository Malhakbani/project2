import SwiftUI

/// Search across posts and topics. The server uses Meilisearch when it's
/// enabled — Arabic tokenisation out of the box — and a SQL fallback otherwise.
struct SearchView: View {
    @StateObject private var model = SearchViewModel()

    var body: some View {
        NavigationStack {
            List {
                if !model.topics.isEmpty {
                    Section {
                        ForEach(model.topics) { topic in
                            NavigationLink(value: topic) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(topic.name).font(Theme.Typeface.title(16))
                                    Text(L10n.string("topic.memberCount",
                                                     Format.compact(topic.followerCount)))
                                        .font(Theme.Typeface.caption(12))
                                        .foregroundStyle(Theme.Palette.inkMuted)
                                }
                            }
                        }
                    } header: {
                        Text(key: "search.topics")
                    }
                }

                if !model.posts.isEmpty {
                    Section {
                        ForEach(model.posts) { post in
                            NavigationLink(value: post) {
                                PostRow(post: post) { _ in }
                            }
                            .buttonStyle(.plain)
                        }
                    } header: {
                        Text(key: "search.posts")
                    }
                }

                if model.hasSearched && model.posts.isEmpty && model.topics.isEmpty {
                    EmptyStateView(symbol: "magnifyingglass", titleKey: "search.noResults")
                }
            }
            .listStyle(.plain)
            .navigationTitle(Text(key: "tab.search"))
            .searchable(text: $model.query, prompt: Text(key: "search.placeholder"))
            .onSubmit(of: .search) { Task { await model.search() } }
            .onChange(of: model.query) { _, _ in model.scheduleSearch() }
            .navigationDestination(for: Topic.self) { TopicDetailView(slug: $0.slug) }
            .navigationDestination(for: Post.self) { PostDetailView(postId: $0.id) }
        }
    }
}

@MainActor
final class SearchViewModel: ObservableObject {
    @Published var query = ""
    @Published private(set) var posts: [Post] = []
    @Published private(set) var topics: [Topic] = []
    @Published private(set) var hasSearched = false

    private let client: APIClient
    private var searchTask: Task<Void, Never>?

    init(client: APIClient = .shared) { self.client = client }

    func scheduleSearch() {
        searchTask?.cancel()
        guard query.count >= 2 else {
            posts = []
            topics = []
            hasSearched = false
            return
        }
        searchTask = Task {
            try? await Task.sleep(for: .milliseconds(350))
            guard !Task.isCancelled else { return }
            await search()
        }
    }

    func search() async {
        guard query.count >= 2 else { return }
        hasSearched = true
        if let response: SearchResponse = try? await client.send(
            .search(query: query, kind: "all")
        ) {
            posts = response.posts
            topics = response.topics
        }
    }
}
