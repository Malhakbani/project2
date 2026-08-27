import SwiftUI

/// Reporting a post, comment or user. The reasons mirror the platform's
/// "removed on sight" policy so the queue arrives pre-categorised (spec §4.6).
struct ReportSheet: View {
    let targetType: String
    let targetId: String

    @Environment(\.dismiss) private var dismiss
    @State private var reason: ReportReason = .spam
    @State private var details = ""
    @State private var isSending = false
    @State private var errorMessage: String?
    @State private var didSend = false

    var body: some View {
        NavigationStack {
            Form {
                if didSend {
                    Section {
                        Label("report.sent".localized, systemImage: "checkmark.circle.fill")
                            .foregroundStyle(Theme.Palette.accent)
                        Text(key: "report.sent.message")
                            .font(Theme.Typeface.caption())
                            .foregroundStyle(Theme.Palette.inkMuted)
                    }
                } else {
                    Section {
                        Picker("report.reason".localized, selection: $reason) {
                            ForEach(ReportReason.allCases) { reason in
                                Text(key: reason.titleKey).tag(reason)
                            }
                        }
                        .pickerStyle(.inline)
                        .labelsHidden()
                    } header: {
                        Text(key: "report.reason")
                    }

                    Section {
                        TextField("report.details".localized, text: $details, axis: .vertical)
                            .lineLimit(3...6)
                    } footer: {
                        Text(key: "report.footer")
                    }

                    if let errorMessage {
                        Section { Text(errorMessage).foregroundStyle(Theme.Palette.danger) }
                    }
                }
            }
            .navigationTitle(Text(key: "report.title"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("action.close".localized) { dismiss() }
                }
                if !didSend {
                    ToolbarItem(placement: .confirmationAction) {
                        Button {
                            Task { await submit() }
                        } label: {
                            if isSending { ProgressView() } else { Text(key: "action.send") }
                        }
                        .disabled(isSending)
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    private func submit() async {
        isSending = true
        defer { isSending = false }
        do {
            _ = try await APIClient.shared.send(.report(ReportDraft(
                targetType: targetType,
                targetId: targetId,
                reason: reason,
                details: details.isEmpty ? nil : details
            ))) as EmptyResponse
            didSend = true
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
