import XCTest
@testable import AlMajlis

final class LocalizationTests: XCTestCase {
    func testArabicUsesRightToLeftLayout() {
        L10n.setLanguage(.ar)
        XCTAssertEqual(L10n.layoutDirection, .rightToLeft)
        XCTAssertTrue(L10n.isArabic)
    }

    func testEnglishUsesLeftToRightLayout() {
        L10n.setLanguage(.en)
        XCTAssertEqual(L10n.layoutDirection, .leftToRight)
        XCTAssertFalse(L10n.isArabic)
        L10n.setLanguage(.ar)
    }

    func testUnknownKeyFallsBackInsteadOfShowingTheKey() {
        XCTAssertEqual(L10n.string("not.a.real.key", fallback: "الخادم"), "الخادم")
    }

    func testEveryStringTableKeyExistsInBothLanguages() throws {
        let arabic = try keys(for: "ar")
        let english = try keys(for: "en")
        XCTAssertEqual(arabic.symmetricDifference(english), [], "String tables drifted apart")
        XCTAssertFalse(arabic.isEmpty)
    }

    private func keys(for language: String) throws -> Set<String> {
        let bundle = Bundle(for: Self.self)
        let path = try XCTUnwrap(bundle.path(forResource: language, ofType: "lproj"))
        let strings = try XCTUnwrap(Bundle(path: path)?.path(forResource: "Localizable", ofType: "strings"))
        let contents = try XCTUnwrap(NSDictionary(contentsOfFile: strings) as? [String: String])
        return Set(contents.keys)
    }
}
