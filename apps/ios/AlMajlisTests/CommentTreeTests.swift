import XCTest
@testable import AlMajlis

final class CommentTreeTests: XCTestCase {
    private func comment(
        id: String, parent: String? = nil, depth: Int, replies: [Comment] = []
    ) -> Comment {
        Comment(
            id: id, postId: "p1", parentCommentId: parent, content: "نص",
            url: nil, imageUrl: nil, status: .published, depth: depth, score: 0,
            replyCount: replies.count, createdAt: Date(), editedAt: nil,
            author: AuthorRef(id: "u1", username: "quiet_falcon_204"),
            viewerVote: 0, replies: replies
        )
    }

    func testFlattenPreservesDepthFirstOrder() {
        let tree = comment(id: "a", depth: 0, replies: [
            comment(id: "b", parent: "a", depth: 1, replies: [
                comment(id: "c", parent: "b", depth: 2),
            ]),
            comment(id: "d", parent: "a", depth: 1),
        ])

        XCTAssertEqual(tree.flattened().map(\.id), ["a", "b", "c", "d"])
        XCTAssertEqual(tree.flattened().map(\.depth), [0, 1, 2, 1])
    }

    func testRemovedCommentKeepsItsPlaceInTheThread() {
        var removed = comment(id: "b", parent: "a", depth: 1)
        removed = Comment(
            id: removed.id, postId: removed.postId, parentCommentId: removed.parentCommentId,
            content: "", url: nil, imageUrl: nil, status: .removed, depth: removed.depth,
            score: 0, replyCount: 1, createdAt: removed.createdAt, editedAt: nil,
            author: nil, viewerVote: 0,
            replies: [comment(id: "c", parent: "b", depth: 2)]
        )
        let tree = comment(id: "a", depth: 0, replies: [removed])

        XCTAssertTrue(removed.isRemoved)
        // A removed parent must not take its replies down with it.
        XCTAssertEqual(tree.flattened().map(\.id), ["a", "b", "c"])
    }
}
