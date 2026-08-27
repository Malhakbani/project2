import SwiftUI

/// In-app inbox mirroring what APNs delivered. Bodies are rendered from
/// localisation keys so a notification reads in whichever language the user
/// has selected, not the one it was sent in.
struct NotificationsView: View {
    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = NotificationsViewModel()

    var body: some View {
        NavigationStack {
            List {
                ForEach(model.notifications) { notification in
                    row(notification)
                        .listRowBackground(
                            notification.isUnread ? Theme.Palette.accentSoft : Theme.Palette.background
                        )
                }

                if model.notifications.isEmpty && !model.isLoading {
                    EmptyStateView(symbol: "bell", titleKey: "notifications.empty")
                        .listRowBackground(Theme.Palette.background)
                }
            }
            .listStyle(.plain)
            .background(Theme.Palette.background)
            .navigationTitle(Text(key: "tab.notifications"))
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("notifications.markAllRead".localized) {
                        Task {
                            await model.markAllRead()
                            await session.refreshUnreadCount()
                        }
                    }
                    .disabled(model.notifications.allSatisfy { !$0.isUnread })
                }
            }
            .task { await model.load() }
            .refreshable {
                await model.load()
                await session.refreshUnreadCount()
            }
            .navigationDestination(for: Post.self) { PostDetailView(postId: $0.id) }
        }
    }

    @ViewBuilder
    private func row(_ notification: AppNotification) -> some View {
        let destination = notification.data?["postId"] ?? notification.targetId

        HStack(alignment: .top, spacing: Theme.Spacing.md) {
            Image(systemName: notification.symbol)
                .font(.system(size: 16))
                .foregroundStyle(Theme.Palette.accent)
                .frame(width: 24)

            VStack(alignment: .leading, spacing: 2) {
                Text(body(for: notification))
                    .font(Theme.Typeface.body(15))
                Text(Format.relative(notification.createdAt))
                    .font(Theme.Typeface.caption(12))
                    .foregroundStyle(Theme.Palette.inkMuted)
            }
        }
        .padding(.vertical, Theme.Spacing.xs)
        .contentShape(Rectangle())
        .overlay {
            if let destination, notification.targetType != "user" {
                NavigationLink(value: Post.placeholder(id: destination)) { EmptyView() }.opacity(0)
            }
        }
    }

    /// Falls back to a generic line if the server ever sends a type this build
    /// doesn't know about, rather than showing a raw key.
    private func body(for notification: AppNotification) -> String {
        let actor = notification.data?["actorUsername"] ?? ""
        let localised = L10n.string(notification.bodyKey, fallback: L10n.string("push.generic.body"))
        return actor.isEmpty ? localised : String(format: localised, actor)
    }
}

@MainActor
final class NotificationsViewModel: ObservableObject {
    @Published private(set) var notifications: [AppNotification] = []
    @Published private(set) var isLoading = false

    private let client: APIClient

    init(client: APIClient = .shared) { self.client = client }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        if let page: Page<AppNotification> = try? await client.send(.notifications(offset: 0)) {
            notifications = page.items
        }
    }

    func markAllRead() async {
        _ = try? await client.send(.markNotificationsRead(ids: nil)) as EmptyResponse
        await load()
    }
}

private extension Post {
    /// Minimal stand-in so a notification can push straight to a post detail,
    /// which loads the real record by id.
    static func placeholder(id: String) -> Post {
        Post(
            id: id, type: .text, title: "", content: nil, url: nil, imageUrl: nil,
            status: .published, pinned: false, locked: false, score: 0, commentCount: 0,
            createdAt: Date(), editedAt: nil, removalReason: nil, author: nil,
            topic: TopicRef(id: "", slug: "", nameAr: "", nameEn: ""), viewerVote: 0
        )
    }
}
