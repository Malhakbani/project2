import SwiftUI

/// Text, link and image posts (spec §4.3 — video is deferred to v2). The
/// required fields change with the type, matching the server's validation.
struct ComposePostView: View {
    let topic: Topic
    var onPosted: () -> Void

    @Environment(\.dismiss) private var dismiss
    @StateObject private var model = ComposeViewModel()

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("compose.type".localized, selection: $model.type) {
                        ForEach(PostType.allCases) { type in
                            Label("compose.type.\(type.rawValue)".localized, systemImage: type.symbol)
                                .tag(type)
                        }
                    }
                    .pickerStyle(.segmented)
                } header: {
                    Text(topic.name)
                }

                Section {
                    TextField("compose.title".localized, text: $model.title, axis: .vertical)
                        .lineLimit(1...3)

                    switch model.type {
                    case .text:
                        TextField("compose.body".localized, text: $model.content, axis: .vertical)
                            .lineLimit(5...15)
                    case .link:
                        TextField("compose.url".localized, text: $model.url)
                            .textInputAutocapitalization(.never)
                            .keyboardType(.URL)
                            .autocorrectionDisabled()
                            .environment(\.layoutDirection, .leftToRight)
                        TextField("compose.caption".localized, text: $model.content, axis: .vertical)
                            .lineLimit(2...6)
                    case .image:
                        TextField("compose.imageUrl".localized, text: $model.imageUrl)
                            .textInputAutocapitalization(.never)
                            .keyboardType(.URL)
                            .autocorrectionDisabled()
                            .environment(\.layoutDirection, .leftToRight)
                        TextField("compose.caption".localized, text: $model.content, axis: .vertical)
                            .lineLimit(2...6)
                    }
                }

                if let error = model.errorMessage {
                    Section { Text(error).foregroundStyle(Theme.Palette.danger) }
                }

                Section {
                    Text(key: "compose.guidelines")
                        .font(Theme.Typeface.caption(12))
                        .foregroundStyle(Theme.Palette.inkMuted)
                }
            }
            .navigationTitle(Text(key: "compose.newPost"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("action.cancel".localized) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        Task {
                            if await model.submit(topicId: topic.id) {
                                onPosted()
                                dismiss()
                            }
                        }
                    } label: {
                        if model.isSending { ProgressView() } else { Text(key: "action.publish") }
                    }
                    .disabled(!model.canSubmit)
                }
            }
        }
    }
}

@MainActor
final class ComposeViewModel: ObservableObject {
    @Published var type: PostType = .text
    @Published var title = ""
    @Published var content = ""
    @Published var url = ""
    @Published var imageUrl = ""
    @Published private(set) var isSending = false
    @Published private(set) var errorMessage: String?

    private let client: APIClient

    init(client: APIClient = .shared) { self.client = client }

    var canSubmit: Bool {
        guard !isSending, title.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 else {
            return false
        }
        switch type {
        case .text: return !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        case .link: return URL(string: url)?.scheme != nil
        case .image: return URL(string: imageUrl)?.scheme != nil
        }
    }

    func submit(topicId: String) async -> Bool {
        guard canSubmit else { return false }
        isSending = true
        defer { isSending = false }

        let draft = PostDraft(
            topicId: topicId,
            type: type,
            title: title.trimmingCharacters(in: .whitespacesAndNewlines),
            content: content.isEmpty ? nil : content,
            url: type == .link ? url : nil,
            imageUrl: type == .image ? imageUrl : nil
        )

        do {
            _ = try await client.send(.createPost(draft)) as EmptyResponse
            // First post is a natural moment to ask for notifications.
            await PushRegistrar.shared.requestAuthorization()
            return true
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
    }
}
