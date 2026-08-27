import SwiftUI

/// Per-topic moderation queue. Moderators act on reports without leaving the
/// app; anything beyond their topic scope is the admin platform's job.
struct ModerationQueueView: View {
    let topicId: String?

    @StateObject private var model = ModerationQueueViewModel()
    @State private var actioning: ModerationReport?

    var body: some View {
        List {
            ForEach(model.reports) { report in
                VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                    HStack {
                        Text(key: report.reason.titleKey)
                            .font(Theme.Typeface.caption(13).weight(.semibold))
                            .foregroundStyle(Theme.Palette.danger)
                        Spacer()
                        Text(Format.relative(report.createdAt))
                            .font(Theme.Typeface.caption(12))
                            .foregroundStyle(Theme.Palette.inkMuted)
                    }

                    if let preview = report.preview {
                        if let title = preview.title, !title.isEmpty {
                            Text(title).font(Theme.Typeface.title(16))
                        }
                        if let content = preview.content, !content.isEmpty {
                            Text(content)
                                .font(Theme.Typeface.body(14))
                                .foregroundStyle(Theme.Palette.inkMuted)
                                .lineLimit(3)
                        }
                    }

                    if let details = report.details, !details.isEmpty {
                        Text(L10n.string("moderation.reporterNote", details))
                            .font(Theme.Typeface.caption(12))
                            .foregroundStyle(Theme.Palette.inkMuted)
                    }

                    Button { actioning = report } label: {
                        Text(key: "moderation.takeAction")
                            .font(Theme.Typeface.caption(14).weight(.semibold))
                    }
                    .buttonStyle(.bordered)
                    .tint(Theme.Palette.accent)
                }
                .padding(.vertical, Theme.Spacing.xs)
            }

            if model.reports.isEmpty && !model.isLoading {
                EmptyStateView(symbol: "checkmark.shield", titleKey: "moderation.queue.empty")
            }
        }
        .listStyle(.plain)
        .navigationTitle(Text(key: "moderation.queue"))
        .navigationBarTitleDisplayMode(.inline)
        .task { await model.load(topicId: topicId) }
        .refreshable { await model.load(topicId: topicId) }
        .sheet(item: $actioning) { report in
            ModerationActionSheet(report: report) {
                Task { await model.load(topicId: topicId) }
            }
        }
    }
}

/// Escalation ladder in one sheet: warning + removal, then suspension, then
/// a permanent ban. The server records every action for the audit log.
struct ModerationActionSheet: View {
    let report: ModerationReport
    var onDone: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var action: ModerationActionType = .removeContent
    @State private var reason = ""
    @State private var durationDays = 7
    @State private var isSending = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("moderation.action".localized, selection: $action) {
                        ForEach([ModerationActionType.removeContent, .warn, .suspendUser, .banUser]) {
                            Text(key: $0.titleKey).tag($0)
                        }
                    }
                    if action == .suspendUser {
                        Stepper(value: $durationDays, in: 1...365) {
                            Text(L10n.string("moderation.duration", Format.number(durationDays)))
                        }
                    }
                }

                Section {
                    TextField("moderation.reason".localized, text: $reason, axis: .vertical)
                        .lineLimit(2...5)
                } footer: {
                    Text(key: "moderation.reason.footer")
                }

                if let errorMessage {
                    Section { Text(errorMessage).foregroundStyle(Theme.Palette.danger) }
                }
            }
            .navigationTitle(Text(key: "moderation.takeAction"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("action.cancel".localized) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        Task { await submit() }
                    } label: {
                        if isSending { ProgressView() } else { Text(key: "action.confirm") }
                    }
                    .disabled(isSending)
                }
            }
        }
    }

    private func submit() async {
        isSending = true
        defer { isSending = false }
        let draft = ModerationActionDraft(
            action: action,
            targetType: report.targetType,
            targetId: report.targetId,
            reason: reason.isEmpty ? nil : reason,
            durationDays: action == .suspendUser ? durationDays : nil,
            reportId: report.id
        )
        do {
            _ = try await APIClient.shared.send(.moderationAction(draft)) as EmptyResponse
            onDone()
            dismiss()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

@MainActor
final class ModerationQueueViewModel: ObservableObject {
    @Published private(set) var reports: [ModerationReport] = []
    @Published private(set) var isLoading = false
    @Published private(set) var errorMessage: String?

    private let client: APIClient

    init(client: APIClient = .shared) { self.client = client }

    func load(topicId: String?) async {
        isLoading = true
        defer { isLoading = false }
        do {
            let page: Page<ModerationReport> = try await client.send(.moderationQueue(topicId: topicId))
            reports = page.items
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
