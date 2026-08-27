import Foundation

enum HTTPMethod: String {
    case get = "GET"
    case post = "POST"
    case patch = "PATCH"
    case delete = "DELETE"
}

/// A single API call. Endpoints are values, so view models stay free of URL
/// building and every call site reads as one line.
struct Endpoint {
    var path: String
    var method: HTTPMethod = .get
    var query: [String: String] = [:]
    var body: Data?
    var requiresAuth: Bool = true

    static func json<T: Encodable>(
        _ path: String,
        method: HTTPMethod,
        body: T,
        requiresAuth: Bool = true
    ) -> Endpoint {
        let encoder = JSONEncoder()
        return Endpoint(
            path: path,
            method: method,
            body: try? encoder.encode(body),
            requiresAuth: requiresAuth
        )
    }
}

// MARK: - Auth

extension Endpoint {
    static func requestOTP(email: String) -> Endpoint {
        .json("auth/otp/request", method: .post,
              body: ["email": email, "language": L10n.currentLanguage.rawValue],
              requiresAuth: false)
    }

    static func verifyOTP(email: String, code: String, deviceId: String) -> Endpoint {
        .json("auth/otp/verify", method: .post,
              body: ["email": email, "code": code, "deviceId": deviceId,
                     "language": L10n.currentLanguage.rawValue],
              requiresAuth: false)
    }

    static let logout = Endpoint(path: "auth/logout", method: .post)
    static let me = Endpoint(path: "me")
}

// MARK: - Feed & topics

extension Endpoint {
    static func homeFeed(sort: FeedSort, offset: Int, limit: Int = 20) -> Endpoint {
        Endpoint(path: "feed", query: [
            "sort": sort.rawValue, "offset": String(offset), "limit": String(limit),
        ])
    }

    static func discoverFeed(sort: FeedSort, offset: Int, limit: Int = 20) -> Endpoint {
        Endpoint(path: "feed/discover", query: [
            "sort": sort.rawValue, "offset": String(offset), "limit": String(limit),
        ], requiresAuth: false)
    }

    static let explore = Endpoint(path: "feed/explore", query: ["limit": "10"], requiresAuth: false)
    static let topicTree = Endpoint(path: "topics/tree", requiresAuth: false)
    static let followedTopics = Endpoint(path: "topics/followed")

    static func topic(slug: String) -> Endpoint {
        Endpoint(path: "topics/\(slug)", requiresAuth: false)
    }

    static func topicPosts(topicId: String, sort: FeedSort, offset: Int, limit: Int = 20) -> Endpoint {
        Endpoint(path: "topics/\(topicId)/posts", query: [
            "sort": sort.rawValue, "offset": String(offset), "limit": String(limit),
        ], requiresAuth: false)
    }

    static func followTopic(_ topicId: String, follow: Bool) -> Endpoint {
        Endpoint(path: "topics/\(topicId)/follow", method: follow ? .post : .delete)
    }

    static func moderationContext(topicId: String) -> Endpoint {
        Endpoint(path: "topics/\(topicId)/moderation-context")
    }
}

// MARK: - Content

extension Endpoint {
    static func post(id: String) -> Endpoint {
        Endpoint(path: "posts/\(id)", requiresAuth: false)
    }

    static func comments(postId: String) -> Endpoint {
        Endpoint(path: "posts/\(postId)/comments", requiresAuth: false)
    }

    static func createPost(_ draft: PostDraft) -> Endpoint {
        .json("posts", method: .post, body: draft)
    }

    static func createComment(postId: String, draft: CommentDraft) -> Endpoint {
        .json("posts/\(postId)/comments", method: .post, body: draft)
    }

    static func vote(target: VoteTarget, id: String, value: Int) -> Endpoint {
        .json("\(target.pathComponent)/\(id)/vote", method: .post, body: ["value": value])
    }

    static func deletePost(id: String) -> Endpoint {
        Endpoint(path: "posts/\(id)", method: .delete)
    }

    static func search(query: String, kind: String) -> Endpoint {
        Endpoint(path: "search", query: ["q": query, "kind": kind], requiresAuth: false)
    }
}

// MARK: - Profile, notifications, moderation

extension Endpoint {
    static func profile(username: String) -> Endpoint {
        Endpoint(path: "users/\(username)", requiresAuth: false)
    }

    static func userPosts(username: String, offset: Int) -> Endpoint {
        Endpoint(path: "users/\(username)/posts",
                 query: ["offset": String(offset), "limit": "20"], requiresAuth: false)
    }

    static func followUser(username: String, follow: Bool) -> Endpoint {
        Endpoint(path: "users/\(username)/follow", method: follow ? .post : .delete)
    }

    static func updateSettings(_ update: SettingsUpdate) -> Endpoint {
        .json("me", method: .patch, body: update)
    }

    static let usernameQuote = Endpoint(path: "me/username")

    static func changeUsername(_ username: String) -> Endpoint {
        .json("me/username", method: .patch, body: ["username": username])
    }

    static func usernameAvailable(_ username: String) -> Endpoint {
        Endpoint(path: "usernames/\(username)/available", requiresAuth: false)
    }

    static func registerPurchase(productId: String, transactionId: String, signedTransaction: String?) -> Endpoint {
        .json("purchases", method: .post, body: PurchaseReceipt(
            productId: productId,
            transactionId: transactionId,
            signedTransaction: signedTransaction
        ))
    }

    static func notifications(offset: Int) -> Endpoint {
        Endpoint(path: "notifications", query: ["offset": String(offset), "limit": "30"])
    }

    static let unreadCount = Endpoint(path: "notifications/unread-count")

    static func markNotificationsRead(ids: [String]?) -> Endpoint {
        .json("notifications/read", method: .post, body: ["ids": ids])
    }

    static func registerDevice(token: String) -> Endpoint {
        .json("notifications/devices", method: .post, body: [
            "token": token, "platform": "ios", "locale": L10n.currentLanguage.rawValue,
        ])
    }

    static func report(_ report: ReportDraft) -> Endpoint {
        .json("reports", method: .post, body: report)
    }

    static func moderationAction(_ action: ModerationActionDraft) -> Endpoint {
        .json("moderation/actions", method: .post, body: action)
    }

    static func moderationQueue(topicId: String?) -> Endpoint {
        var query = ["limit": "25", "offset": "0"]
        if let topicId { query["topicId"] = topicId }
        return Endpoint(path: "moderation/queue", query: query)
    }

    static func appeal(actionId: String, message: String) -> Endpoint {
        .json("appeals", method: .post, body: ["actionId": actionId, "message": message])
    }
}
