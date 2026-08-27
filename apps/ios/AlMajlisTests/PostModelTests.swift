import XCTest
@testable import AlMajlis

final class PostModelTests: XCTestCase {
    private func makePost(type: PostType, url: String? = nil) -> Post {
        Post(
            id: "p1", type: type, title: "عنوان", content: "نص", url: url, imageUrl: nil,
            status: .published, pinned: false, locked: false, score: 12, commentCount: 3,
            createdAt: Date(), editedAt: nil, removalReason: nil,
            author: AuthorRef(id: "u1", username: "noble_oryx_871"),
            topic: TopicRef(id: "t1", slug: "technology", nameAr: "تقنية", nameEn: "Technology"),
            viewerVote: 0
        )
    }

    func testLinkHostStripsWwwForDisplay() {
        let post = makePost(type: .link, url: "https://www.example.sa/article/12")
        XCTAssertEqual(post.linkHost, "example.sa")
    }

    func testTopicNameFollowsSelectedLanguage() {
        let post = makePost(type: .text)
        L10n.setLanguage(.ar)
        XCTAssertEqual(post.topic.name, "تقنية")
        L10n.setLanguage(.en)
        XCTAssertEqual(post.topic.name, "Technology")
        L10n.setLanguage(.ar)
    }

    func testDecodesTheAPIPostShape() throws {
        let json = """
        {
          "id": "p1", "type": "text", "title": "عنوان", "content": "نص",
          "url": null, "imageUrl": null, "status": "published", "pinned": false,
          "locked": false, "score": 4, "commentCount": 2,
          "createdAt": "2026-08-27T10:00:00.000Z", "editedAt": null,
          "removalReason": null,
          "author": { "id": "u1", "username": "quiet_falcon_204" },
          "topic": { "id": "t1", "slug": "technology", "nameAr": "تقنية", "nameEn": "Technology" },
          "viewerVote": 1
        }
        """.data(using: .utf8)!

        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let raw = try decoder.singleValueContainer().decode(String.self)
            return DateFormatters.iso8601WithFractional.date(from: raw) ?? Date()
        }

        let post = try decoder.decode(Post.self, from: json)
        XCTAssertEqual(post.viewerVote, 1)
        XCTAssertEqual(post.topic.nameAr, "تقنية")
        XCTAssertFalse(post.isRemoved)
    }

    func testTrustBadgeIsDistinctFromCosmetic() {
        let moderator = Badge(key: "moderator", kind: .trust, nameAr: "مشرف", nameEn: "Moderator", iconRef: nil)
        let gold = Badge(key: "gold", kind: .cosmetic, nameAr: "ذهبي", nameEn: "Gold", iconRef: nil)
        XCTAssertTrue(moderator.isOfficial)
        XCTAssertFalse(gold.isOfficial)
    }
}
