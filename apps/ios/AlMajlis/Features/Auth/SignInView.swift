import SwiftUI

/// Email + OTP, no password and no phone number (spec §4.1). The same screen
/// covers sign-up and sign-in: the account is created server-side on the first
/// successful verification, with a handle already assigned.
struct SignInView: View {
    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = SignInViewModel()
    @FocusState private var codeFocused: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Theme.Spacing.xl) {
                header

                switch model.step {
                case .email: emailStep
                case .code: codeStep
                }

                if let error = model.errorMessage {
                    ErrorBanner(message: error).padding(.horizontal, -Theme.Spacing.lg)
                }

                languageToggle
            }
            .padding(Theme.Spacing.xl)
        }
        .background(Theme.Palette.background)
        .scrollDismissesKeyboard(.interactively)
        .onChange(of: model.step) { _, step in codeFocused = step == .code }
        .task(id: model.authResponse?.user.id) {
            if let response = model.authResponse { await session.signIn(with: response) }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            Text(key: "app.name")
                .font(.system(size: 34, weight: .bold))
            Text(key: "auth.tagline")
                .font(Theme.Typeface.body())
                .foregroundStyle(Theme.Palette.inkMuted)
        }
        .padding(.top, Theme.Spacing.xl)
    }

    private var emailStep: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text(key: "auth.email.label").font(Theme.Typeface.caption())
                .foregroundStyle(Theme.Palette.inkMuted)
            TextField("auth.email.placeholder".localized, text: $model.email)
                .textFieldStyle(.plain)
                .textContentType(.emailAddress)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                // The address itself is always LTR even in an RTL layout.
                .environment(\.layoutDirection, .leftToRight)
                .multilineTextAlignment(L10n.isArabic ? .trailing : .leading)
                .padding(Theme.Spacing.md)
                .background(Theme.Palette.surface)
                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))

            Button {
                Task { await model.requestCode() }
            } label: {
                HStack {
                    if model.isBusy { ProgressView().tint(.white) }
                    Text(key: "auth.sendCode")
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .tint(Theme.Palette.accent)
            .disabled(!model.canSubmitEmail)

            Text(key: "auth.privacyNote")
                .font(Theme.Typeface.caption(12))
                .foregroundStyle(Theme.Palette.inkMuted)
        }
    }

    private var codeStep: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text(L10n.string("auth.code.sentTo", model.email))
                .font(Theme.Typeface.caption())
                .foregroundStyle(Theme.Palette.inkMuted)

            TextField("", text: $model.code)
                .textContentType(.oneTimeCode)
                .keyboardType(.numberPad)
                .focused($codeFocused)
                .font(.system(size: 28, weight: .semibold, design: .rounded))
                .multilineTextAlignment(.center)
                .kerning(8)
                .environment(\.layoutDirection, .leftToRight)
                .padding(Theme.Spacing.md)
                .background(Theme.Palette.surface)
                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
                .onChange(of: model.code) { _, value in
                    model.code = String(value.filter(\.isNumber).prefix(6))
                    if model.code.count == 6 { Task { await model.verify() } }
                }

            Button {
                Task { await model.verify() }
            } label: {
                HStack {
                    if model.isBusy { ProgressView().tint(.white) }
                    Text(key: "auth.verify")
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .tint(Theme.Palette.accent)
            .disabled(model.code.count != 6 || model.isBusy)

            HStack {
                Button { model.reset() } label: { Text(key: "auth.changeEmail") }
                Spacer()
                Button { Task { await model.requestCode() } } label: { Text(key: "auth.resend") }
                    .disabled(model.isBusy)
            }
            .font(Theme.Typeface.caption(14))
            .tint(Theme.Palette.accent)
        }
    }

    private var languageToggle: some View {
        HStack(spacing: Theme.Spacing.sm) {
            ForEach(AppLanguage.allCases) { language in
                Button(language.displayName) {
                    Task { await session.updateLanguage(language) }
                }
                .font(Theme.Typeface.caption(14))
                .padding(.horizontal, Theme.Spacing.md)
                .padding(.vertical, Theme.Spacing.sm)
                .background(L10n.currentLanguage == language
                            ? Theme.Palette.accentSoft : Theme.Palette.surface)
                .foregroundStyle(L10n.currentLanguage == language
                                 ? Theme.Palette.accent : Theme.Palette.inkMuted)
                .clipShape(Capsule())
            }
        }
    }
}

@MainActor
final class SignInViewModel: ObservableObject {
    enum Step { case email, code }

    @Published var email = ""
    @Published var code = ""
    @Published private(set) var step: Step = .email
    @Published private(set) var isBusy = false
    @Published private(set) var errorMessage: String?
    @Published private(set) var authResponse: AuthResponse?

    private let client: APIClient

    init(client: APIClient = .shared) { self.client = client }

    var canSubmitEmail: Bool {
        !isBusy && email.contains("@") && email.contains(".")
    }

    func requestCode() async {
        guard canSubmitEmail else { return }
        isBusy = true
        errorMessage = nil
        defer { isBusy = false }
        do {
            _ = try await client.send(.requestOTP(email: email.trimmed)) as EmptyResponse
            step = .code
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func verify() async {
        guard code.count == 6, !isBusy else { return }
        isBusy = true
        errorMessage = nil
        defer { isBusy = false }
        do {
            let response: AuthResponse = try await client.send(
                .verifyOTP(email: email.trimmed, code: code, deviceId: AppConfig.deviceId)
            )
            authResponse = response
        } catch {
            errorMessage = error.localizedDescription
            code = ""
        }
    }

    func reset() {
        step = .email
        code = ""
        errorMessage = nil
    }
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
}
