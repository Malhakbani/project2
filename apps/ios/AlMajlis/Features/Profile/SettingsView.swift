import SwiftUI

/// Language, notification preferences and account management (spec §4.4).
struct SettingsView: View {
    @EnvironmentObject private var session: SessionStore
    @StateObject private var push = PushRegistrar.shared
    @State private var preferences = NotificationPreferences(
        push: true, replies: true, mentions: true, trending: true, modActions: true
    )
    @State private var bio = ""
    @State private var errorMessage: String?
    @State private var confirmingSignOut = false

    var body: some View {
        Form {
            Section {
                Picker("settings.language".localized, selection: languageBinding) {
                    ForEach(AppLanguage.allCases) { language in
                        Text(language.displayName).tag(language)
                    }
                }
                .pickerStyle(.segmented)
            } header: {
                Text(key: "settings.language")
            } footer: {
                Text(key: "settings.language.footer")
            }

            Section {
                Toggle("settings.push".localized, isOn: $preferences.push)
                Toggle("settings.push.replies".localized, isOn: $preferences.replies)
                    .disabled(!preferences.push)
                Toggle("settings.push.mentions".localized, isOn: $preferences.mentions)
                    .disabled(!preferences.push)
                Toggle("settings.push.trending".localized, isOn: $preferences.trending)
                    .disabled(!preferences.push)
                Toggle("settings.push.modActions".localized, isOn: $preferences.modActions)
                    .disabled(!preferences.push)

                if push.authorizationStatus == .denied {
                    Label("settings.push.denied".localized, systemImage: "bell.slash")
                        .font(Theme.Typeface.caption(13))
                        .foregroundStyle(Theme.Palette.danger)
                }
            } header: {
                Text(key: "settings.notifications")
            } footer: {
                Text(key: "settings.notifications.footer")
            }

            Section {
                TextField("settings.bio".localized, text: $bio, axis: .vertical)
                    .lineLimit(2...4)
                Button("action.save".localized) {
                    Task {
                        try? await session.updateBio(bio)
                    }
                }
            } header: {
                Text(key: "settings.profile")
            }

            Section {
                if let user = session.currentUser {
                    LabeledContent("settings.username".localized) {
                        Text(user.username).environment(\.layoutDirection, .leftToRight)
                    }
                    LabeledContent("settings.email".localized) {
                        Text(user.email)
                            .environment(\.layoutDirection, .leftToRight)
                            .foregroundStyle(Theme.Palette.inkMuted)
                    }
                }
                Button(role: .destructive) {
                    confirmingSignOut = true
                } label: {
                    Text(key: "settings.signOut")
                }
            } header: {
                Text(key: "settings.account")
            } footer: {
                Text(key: "settings.email.footer")
            }

            if let errorMessage {
                Section { Text(errorMessage).foregroundStyle(Theme.Palette.danger) }
            }
        }
        .navigationTitle(Text(key: "settings.title"))
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("settings.signOut".localized, isPresented: $confirmingSignOut) {
            Button("settings.signOut".localized, role: .destructive) {
                Task { await session.signOut() }
            }
        }
        .task {
            await push.refreshAuthorizationStatus()
            if let user = session.currentUser {
                preferences = user.notifications
                bio = user.bio ?? ""
            }
        }
        .onChange(of: preferences) { _, updated in
            Task {
                do { try await session.updateNotifications(updated) }
                catch { errorMessage = error.localizedDescription }
            }
        }
    }

    private var languageBinding: Binding<AppLanguage> {
        Binding(
            get: { L10n.currentLanguage },
            set: { language in Task { await session.updateLanguage(language) } }
        )
    }
}
