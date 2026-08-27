import Foundation

// MARK: - Enums mirroring the API vocabulary

enum FeedSort: String, CaseIterable, Identifiable, Codable {
    case hot, new, top
    var id: String { rawValue }
    var titleKey: String { "feed.sort.\(rawValue)" }
}

enum PostType: String, Codable, CaseIterable, Identifiable {
    case text, link, image
    var id: String { rawValue }
    var titleKey: String { "compose.type.\(rawValue)" }
    var symbol: String {
        switch self {
        case .text: return "text.alignright"
        case .link: return "link"
        case .image: return "photo"
        }
    }
}

enum ContentStatus: String, Codable {
    case published, removed, deleted
}

enum VoteTarget {
    case post, comment
    var pathComponent: String { self == .post ? "posts" : "comments" }
}

enum ReportReason: String, Codable, CaseIterable, Identifiable {
    case illegal, harassment, hateSpeech = "hate_speech", spam
    case sexualContent = "sexual_content", doxxing, misinformation, other
    var id: String { rawValue }
    var titleKey: String { "report.reason.\(rawValue)" }
}

enum ModeratorPermission: String, Codable {
    case removeContent = "remove_content"
    case pinPosts = "pin_posts"
    case manageSubtopics = "manage_subtopics"
    case manageReports = "manage_reports"
    case suspendUsers = "suspend_users"
    case manageModerators = "manage_moderators"
}

enum ModerationActionType: String, Codable, CaseIterable, Identifiable {
    case warn
    case removeContent = "remove_content"
    case restoreContent = "restore_content"
    case pinPost = "pin_post"
    case unpinPost = "unpin_post"
    case lockPost = "lock_post"
    case suspendUser = "suspend_user"
    case banUser = "ban_user"
    var id: String { rawValue }
    var titleKey: String { "moderation.action.\(rawValue)" }
}

enum AppLanguage: String, CaseIterable, Identifiable, Codable {
    case ar, en
    var id: String { rawValue }
    /// Each language is named in its own script, never translated.
    var displayName: String { self == .ar ? "العربية" : "English" }
}

// MARK: - Core entities

struct TokenPair: Codable {
    let accessToken: String
    let refreshToken: String
    let expiresIn: Int
}

struct AuthResponse: Decodable {
    let accessToken: String
    let refreshToken: String
    let expiresIn: Int
    let isNewUser: Bool
    let user: CurrentUser

    var tokens: TokenPair {
        TokenPair(accessToken: accessToken, refreshToken: refreshToken, expiresIn: expiresIn)
    }
}

struct Badge: Codable, Identifiable, Hashable {
    let key: String
    let kind: Kind
    let nameAr: String
    let nameEn: String
    let iconRef: String?

    enum Kind: String, Codable { case trust, cosmetic, achievement }

    var id: String { key }
    var name: String { L10n.isArabic ? nameAr : nameEn }
    /// Trust badges are visually distinct from cosmetic ones so a paid badge
    /// never reads as an official endorsement (spec §8).
    var isOfficial: Bool { kind == .trust }
}

struct PublicProfile: Codable, Identifiable, Hashable {
    let id: String
    let username: String
    let bio: String?
    let createdAt: Date
    let postKarma: Int
    let commentKarma: Int
    let badges: [Badge]
    let followerCount: Int
    let followingCount: Int
    var isFollowing: Bool?

    var karma: Int { postKarma + commentKarma }
}

struct NotificationPreferences: Codable, Hashable {
    var push: Bool
    var replies: Bool
    var mentions: Bool
    var trending: Bool
    var modActions: Bool
}

struct UsernameQuote: Codable, Hashable {
    let changesUsed: Int
    let freeChanges: Int
    let requiresPurchase: Bool
    let hasCredit: Bool
    let cooldownDays: Int
    let nextAllowedAt: Date?
    let onCooldown: Bool
}

/// The signed-in user's own record — the only place `email` ever appears.
struct CurrentUser: Codable, Identifiable, Hashable {
    let id: String
    let username: String
    let email: String
    let bio: String?
    let createdAt: Date
    let postKarma: Int
    let commentKarma: Int
    let badges: [Badge]
    var languagePref: AppLanguage
    var notifications: NotificationPreferences
    let usernameChange: UsernameQuote
    let suspendedUntil: Date?
}

struct TopicRef: Codable, Hashable {
    let id: String
    let slug: String
    let nameAr: String
    let nameEn: String

    var name: String { L10n.isArabic ? nameAr : nameEn }
}

struct Topic: Codable, Identifiable, Hashable {
    let id: String
    let slug: String
    let nameAr: String
    let nameEn: String
    let descriptionAr: String?
    let descriptionEn: String?
    let parentTopicId: String?
    let followerCount: Int
    let postCount: Int
    var isFollowing: Bool?
    var subtopics: [Topic]?

    var name: String { L10n.isArabic ? nameAr : nameEn }
    var summary: String? { L10n.isArabic ? descriptionAr : descriptionEn }
    var ref: TopicRef { TopicRef(id: id, slug: slug, nameAr: nameAr, nameEn: nameEn) }
}

struct AuthorRef: Codable, Hashable {
    let id: String
    let username: String
}

struct Post: Codable, Identifiable, Hashable {
    let id: String
    let type: PostType
    let title: String
    let content: String?
    let url: String?
    let imageUrl: String?
    let status: ContentStatus
    let pinned: Bool
    let locked: Bool
    var score: Int
    let commentCount: Int
    let createdAt: Date
    let editedAt: Date?
    let removalReason: String?
    let author: AuthorRef?
    let topic: TopicRef
    var viewerVote: Int

    var isRemoved: Bool { status == .removed }
    var linkHost: String? { url.flatMap { URL(string: $0)?.host }?.replacingOccurrences(of: "www.", with: "") }
}

struct Comment: Codable, Identifiable, Hashable {
    let id: String
    let postId: String
    let parentCommentId: String?
    let content: String
    let url: String?
    let imageUrl: String?
    let status: ContentStatus
    let depth: Int
    var score: Int
    let replyCount: Int
    let createdAt: Date
    let editedAt: Date?
    let author: AuthorRef?
    var viewerVote: Int
    var replies: [Comment]

    var isRemoved: Bool { status == .removed }

    /// Flattens the server's tree for a `List`, keeping depth for indentation.
    func flattened() -> [Comment] {
        [self] + replies.flatMap { $0.flattened() }
    }
}

struct AppNotification: Codable, Identifiable, Hashable {
    let id: String
    let type: String
    let targetType: String?
    let targetId: String?
    let data: [String: String]?
    let readAt: Date?
    let createdAt: Date

    var isUnread: Bool { readAt == nil }
    var bodyKey: String { "push.\(type).body" }
    var symbol: String {
        switch type {
        case "post_reply", "comment_reply": return "bubble.left.and.bubble.right"
        case "mention": return "at"
        case "mod_action", "appeal_decision": return "exclamationmark.shield"
        case "new_follower": return "person.badge.plus"
        default: return "flame"
        }
    }
}

struct ModerationReport: Codable, Identifiable, Hashable {
    let id: String
    let targetType: String
    let targetId: String
    let reason: ReportReason
    let details: String?
    let status: String
    let createdAt: Date
    let preview: Preview?

    struct Preview: Codable, Hashable {
        let kind: String
        let title: String?
        let content: String?
        let username: String?
        let status: String?
    }
}

// MARK: - Request payloads

struct PostDraft: Encodable {
    let topicId: String
    let type: PostType
    let title: String
    var content: String?
    var url: String?
    var imageUrl: String?
}

struct CommentDraft: Encodable {
    var parentCommentId: String?
    let content: String
}

struct SettingsUpdate: Encodable {
    var languagePref: AppLanguage?
    var bio: String?
    var notifications: NotificationPreferences?
}

struct PurchaseReceipt: Encodable {
    let productId: String
    let transactionId: String
    let signedTransaction: String?
}

struct ReportDraft: Encodable {
    let targetType: String
    let targetId: String
    let reason: ReportReason
    var details: String?
}

struct ModerationActionDraft: Encodable {
    let action: ModerationActionType
    let targetType: String
    let targetId: String
    var reason: String?
    var durationDays: Int?
    var reportId: String?
}

// MARK: - Envelopes

struct Page<Item: Decodable>: Decodable {
    let items: [Item]
    let total: Int?
    let nextOffset: Int?
}

struct ItemsResponse<Item: Decodable>: Decodable {
    let items: [Item]
}

struct VoteResponse: Decodable {
    let score: Int
    let upvotes: Int
    let downvotes: Int
    let viewerVote: Int
}

struct ExploreResponse: Decodable {
    let followedTopics: [Topic]
    let topPosts: [Post]
    let suggestedTopics: [Topic]
    let trendingTopics: [Topic]
}

struct SearchResponse: Decodable {
    let engine: String
    let posts: [Post]
    let topics: [Topic]
}

struct ModerationContext: Decodable {
    let permissions: [ModeratorPermission]

    var canRemove: Bool { permissions.contains(.removeContent) }
    var canPin: Bool { permissions.contains(.pinPosts) }
    var canReview: Bool { permissions.contains(.manageReports) }
    var isModerator: Bool { !permissions.isEmpty }
}

struct UnreadCount: Decodable {
    let unread: Int
}

struct AvailabilityResponse: Decodable {
    let available: Bool
}

struct UsernameChangeResponse: Decodable {
    let username: String
    let nextChange: UsernameQuote
}
