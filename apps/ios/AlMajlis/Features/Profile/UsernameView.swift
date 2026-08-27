import SwiftUI
import StoreKit

/// Username changes: the first is free, every one after costs SAR 0.99 through
/// StoreKit, and a 30-day cooldown applies either way so nobody can cycle
/// handles to dodge a block (spec §4.1).
struct UsernameView: View {
    @EnvironmentObject private var session: SessionStore
    @StateObject private var model = UsernameViewModel()
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Form {
            Section {
                TextField("username.new".localized, text: $model.username)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .environment(\.layoutDirection, .leftToRight)
                    .onChange(of: model.username) { _, _ in model.scheduleAvailabilityCheck() }

                if let available = model.isAvailable {
                    Label(
                        available ? "username.available".localized : "username.taken".localized,
                        systemImage: available ? "checkmark.circle.fill" : "xmark.circle.fill"
                    )
                    .font(Theme.Typeface.caption(13))
                    .foregroundStyle(available ? Theme.Palette.accent : Theme.Palette.danger)
                }
            } header: {
                Text(key: "username.change")
            } footer: {
                Text(key: "username.rules")
            }

            if let quote = model.quote {
                Section {
                    LabeledContent("username.changesUsed".localized) {
                        Text(Format.number(quote.changesUsed))
                    }
                    if quote.onCooldown, let next = quote.nextAllowedAt {
                        Label(L10n.string("username.cooldown", Format.date(next)), systemImage: "clock")
                            .foregroundStyle(Theme.Palette.danger)
                            .font(Theme.Typeface.caption(13))
                    } else if quote.requiresPurchase && !quote.hasCredit {
                        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                            Text(key: "username.paidNotice")
                                .font(Theme.Typeface.caption(13))
                                .foregroundStyle(Theme.Palette.inkMuted)
                            Button {
                                Task { await model.purchaseCredit() }
                            } label: {
                                HStack {
                                    if model.isPurchasing { ProgressView() }
                                    Text(model.priceLabel ?? "username.buy".localized)
                                }
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(Theme.Palette.accent)
                        }
                    } else if quote.hasCredit {
                        Label("username.creditReady".localized, systemImage: "checkmark.seal")
                            .font(Theme.Typeface.caption(13))
                            .foregroundStyle(Theme.Palette.accent)
                    }
                } header: {
                    Text(key: "username.status")
                } footer: {
                    Text(L10n.string("username.cooldownRule", Format.number(quote.cooldownDays)))
                }
            }

            if let errorMessage = model.errorMessage {
                Section { Text(errorMessage).foregroundStyle(Theme.Palette.danger) }
            }

            Section {
                Button {
                    Task {
                        if await model.submit() {
                            await session.refreshUser()
                            dismiss()
                        }
                    }
                } label: {
                    HStack {
                        if model.isSaving { ProgressView() }
                        Text(key: "username.save")
                    }
                }
                .disabled(!model.canSubmit)
            }
        }
        .navigationTitle(Text(key: "username.change"))
        .navigationBarTitleDisplayMode(.inline)
        .task { await model.load() }
    }
}

@MainActor
final class UsernameViewModel: ObservableObject {
    @Published var username = ""
    @Published private(set) var quote: UsernameQuote?
    @Published private(set) var isAvailable: Bool?
    @Published private(set) var isSaving = false
    @Published private(set) var isPurchasing = false
    @Published private(set) var errorMessage: String?
    @Published private(set) var priceLabel: String?

    private let client: APIClient
    private var availabilityTask: Task<Void, Never>?
    private var product: Product?

    init(client: APIClient = .shared) { self.client = client }

    var canSubmit: Bool {
        guard let quote, !isSaving, isAvailable == true, username.count >= 3 else { return false }
        if quote.onCooldown { return false }
        return !quote.requiresPurchase || quote.hasCredit
    }

    func load() async {
        quote = try? await client.send(.usernameQuote)
        product = try? await Product.products(for: [AppConfig.usernameChangeProductId]).first
        priceLabel = product?.displayPrice
    }

    /// Debounced so a fast typist doesn't fire a request per keystroke.
    func scheduleAvailabilityCheck() {
        availabilityTask?.cancel()
        isAvailable = nil
        let candidate = username.lowercased()
        guard candidate.count >= 3 else { return }

        availabilityTask = Task {
            try? await Task.sleep(for: .milliseconds(400))
            guard !Task.isCancelled else { return }
            let response: AvailabilityResponse? = try? await client.send(
                .usernameAvailable(candidate)
            )
            guard !Task.isCancelled, candidate == username.lowercased() else { return }
            isAvailable = response?.available
        }
    }

    /// StoreKit 2 purchase. Saudi has no external-payment carve-out, so IAP is
    /// the only permitted route (spec §7); the server records the entitlement.
    func purchaseCredit() async {
        guard let product else {
            errorMessage = L10n.string("username.storeUnavailable")
            return
        }
        isPurchasing = true
        defer { isPurchasing = false }

        do {
            let result = try await product.purchase()
            switch result {
            case let .success(verification):
                guard case let .verified(transaction) = verification else {
                    errorMessage = L10n.string("username.purchaseUnverified")
                    return
                }
                _ = try await client.send(.registerPurchase(
                    productId: product.id,
                    transactionId: String(transaction.originalID),
                    signedTransaction: verification.jwsRepresentation
                )) as EmptyResponse
                await transaction.finish()
                quote = try? await client.send(.usernameQuote)
            case .userCancelled, .pending:
                break
            @unknown default:
                break
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func submit() async -> Bool {
        guard canSubmit else { return false }
        isSaving = true
        defer { isSaving = false }
        do {
            let response: UsernameChangeResponse = try await client.send(
                .changeUsername(username.lowercased())
            )
            quote = response.nextChange
            return true
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
    }
}
