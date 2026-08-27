import SwiftUI

enum ProfileRoute: Hashable {
    case user(username: String)
    case settings
    case username
}

/// A profile: handle, join date, karma, badges and history. No real name is
/// shown or asked for anywhere — the account is pseudonymous by design.
struct ProfileView: View {
    var username: String?

    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = ProfileViewModel()

    private var isOwnProfile: Bool {
        username == nil || username == session.currentUser?.username
    }

    var body: some View {
        List {
            if let profile = model.profile {
                Section {
                    header(profile)
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Theme.Palette.background)
                }

                if isOwnProfile {
                    Section {
                        NavigationLink(value: ProfileRoute.settings) {
                            Label("settings.title".localized, systemImage: "gearshape")
                        }
                        NavigationLink(value: ProfileRoute.username) {
                            Label("username.change".localized, systemImage: "at")
                        }
                    }
                }

                Section {
                    ForEach(model.posts) { post in
                        NavigationLink(value: post) {
                            PostRow(post: post) { value in
                                Task { await model.vote(post: post, value: value) }
                            }
                        }
                        .buttonStyle(.plain)
                        .listRowBackground(Theme.Palette.background)
                    }
                    if model.posts.isEmpty {
                        EmptyStateView(symbol: "doc.text", titleKey: "profile.noPosts")
                            .listRowBackground(Theme.Palette.background)
                    }
                } header: {
                    Text(key: "profile.posts")
                }
            } else if model.isLoading {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .listStyle(.plain)
        .background(Theme.Palette.background)
        .navigationTitle(model.profile?.username ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: username ?? session.currentUser?.username) {
            await model.load(username: username ?? session.currentUser?.username)
        }
        .refreshable { await model.load(username: username ?? session.currentUser?.username) }
        .navigationDestination(for: ProfileRoute.self) { route in
            switch route {
            case let .user(username): ProfileView(username: username)
            case .settings: SettingsView()
            case .username: UsernameView()
            }
        }
        .navigationDestination(for: Post.self) { PostDetailView(postId: $0.id) }
    }

    private func header(_ profile: PublicProfile) -> some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: Theme.Spacing.xs) {
                    Text(profile.username)
                        .font(Theme.Typeface.title(24))
                        .environment(\.layoutDirection, .leftToRight)
                    Text(L10n.string("profile.joined", Format.date(profile.createdAt)))
                        .font(Theme.Typeface.caption())
                        .foregroundStyle(Theme.Palette.inkMuted)
                }
                Spacer()
                if !isOwnProfile, session.isSignedIn {
                    Button { Task { await model.toggleFollow() } } label: {
                        Text(key: profile.isFollowing == true ? "action.following" : "action.follow")
                            .font(Theme.Typeface.caption(14).weight(.semibold))
                    }
                    .buttonStyle(.bordered)
                    .tint(profile.isFollowing == true ? Theme.Palette.inkMuted : Theme.Palette.accent)
                }
            }

            if let bio = profile.bio, !bio.isEmpty {
                Text(bio).font(Theme.Typeface.body(15))
            }

            if !profile.badges.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Theme.Spacing.sm) {
                        ForEach(profile.badges) { BadgeView(badge: $0) }
                    }
                }
            }

            HStack(spacing: Theme.Spacing.xl) {
                stat(value: profile.karma, labelKey: "profile.karma")
                stat(value: profile.followerCount, labelKey: "profile.followers")
                stat(value: profile.followingCount, labelKey: "profile.following")
            }
        }
        .padding(Theme.Spacing.lg)
    }

    private func stat(value: Int, labelKey: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(Format.compact(value))
                .font(Theme.Typeface.title(17))
                .monospacedDigit()
            Text(key: labelKey)
                .font(Theme.Typeface.caption(12))
                .foregroundStyle(Theme.Palette.inkMuted)
        }
    }
}

@MainActor
final class ProfileViewModel: ObservableObject {
    @Published private(set) var profile: PublicProfile?
    @Published private(set) var posts: [Post] = []
    @Published private(set) var isLoading = false
    @Published private(set) var errorMessage: String?

    private let client: APIClient

    init(client: APIClient = .shared) { self.client = client }

    func load(username: String?) async {
        guard let username else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            async let profileCall: PublicProfile = client.send(.profile(username: username))
            async let postsCall: Page<Post> = client.send(.userPosts(username: username, offset: 0))
            profile = try await profileCall
            posts = try await postsCall.items
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func toggleFollow() async {
        guard var current = profile else { return }
        let follow = !(current.isFollowing ?? false)
        current.isFollowing = follow
        profile = current
        do {
            _ = try await client.send(
                .followUser(username: current.username, follow: follow)
            ) as EmptyResponse
        } catch {
            current.isFollowing = !follow
            profile = current
        }
    }

    func vote(post: Post, value: Int) async {
        guard let index = posts.firstIndex(where: { $0.id == post.id }) else { return }
        if let response: VoteResponse = try? await client.send(
            .vote(target: .post, id: post.id, value: value)
        ) {
            posts[index].score = response.score
            posts[index].viewerVote = response.viewerVote
        }
    }
}
