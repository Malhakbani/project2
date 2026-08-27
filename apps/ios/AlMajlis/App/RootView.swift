import SwiftUI

/// Signed-out visitors can still read (discover feed, topics, search); posting,
/// voting and following prompt for sign-in.
struct RootView: View {
    @EnvironmentObject private var session: SessionStore
    @State private var selectedTab = Tab.home

    enum Tab: Hashable { case home, explore, search, notifications, profile }

    var body: some View {
        switch session.state {
        case .loading:
            ProgressView()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Theme.Palette.background)

        case .signedOut:
            SignInView()

        case .signedIn:
            TabView(selection: $selectedTab) {
                HomeView()
                    .tabItem { Label("tab.home".localized, systemImage: "house") }
                    .tag(Tab.home)

                ExploreView()
                    .tabItem { Label("tab.explore".localized, systemImage: "square.grid.2x2") }
                    .tag(Tab.explore)

                SearchView()
                    .tabItem { Label("tab.search".localized, systemImage: "magnifyingglass") }
                    .tag(Tab.search)

                NotificationsView()
                    .tabItem { Label("tab.notifications".localized, systemImage: "bell") }
                    .badge(session.unreadNotifications)
                    .tag(Tab.notifications)

                NavigationStack { ProfileView() }
                    .tabItem { Label("tab.profile".localized, systemImage: "person") }
                    .tag(Tab.profile)
            }
            .tint(Theme.Palette.accent)
            .task { await session.refreshUnreadCount() }
            .onChange(of: selectedTab) { _, tab in
                if tab == .notifications { Task { await session.refreshUnreadCount() } }
            }
        }
    }
}
