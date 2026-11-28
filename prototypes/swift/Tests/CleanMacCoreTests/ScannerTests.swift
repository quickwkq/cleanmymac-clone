import XCTest
@testable import CleanMacCore

final class ScannerTests: XCTestCase {
    private var root: URL!

    override func setUpWithError() throws {
        root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try FileManager.default.removeItem(at: root)
    }

    func testScansRegularFilesAndSkipsHiddenFilesAndSymlinks() throws {
        let file = root.appendingPathComponent("visible.txt")
        try Data("hello".utf8).write(to: file)
        try Data("hidden".utf8).write(to: root.appendingPathComponent(".hidden"))
        try FileManager.default.createSymbolicLink(at: root.appendingPathComponent("alias"), withDestinationURL: file)
        let result = try Scanner.scan(root)
        XCTAssertEqual(result.files.count, 1)
        XCTAssertEqual(result.files.first?.size, 5)
        XCTAssertEqual(result.files.first?.url.lastPathComponent, "visible.txt")
    }

    func testContainmentRejectsSiblingWithSamePrefixAndRootItself() {
        XCTAssertTrue(Scanner.contains(root.appendingPathComponent("child"), in: root))
        XCTAssertFalse(Scanner.contains(root, in: root))
        XCTAssertFalse(Scanner.contains(URL(fileURLWithPath: root.path + "-other/file"), in: root))
    }

    func testContainmentRejectsSymlinkEscapes() throws {
        let link = root.appendingPathComponent("escape")
        try FileManager.default.createSymbolicLink(at: link, withDestinationURL: root.deletingLastPathComponent())
        XCTAssertFalse(Scanner.contains(link.appendingPathComponent("outside.txt"), in: root))
    }

    func testChangedFileIsRejectedBeforeTrash() throws {
        let file = root.appendingPathComponent("sample.txt")
        try Data("before".utf8).write(to: file)
        let entry = try XCTUnwrap(Scanner.scan(root).files.first)
        XCTAssertNoThrow(try Scanner.validate(entry, in: root))
        try Data("changed contents".utf8).write(to: file)
        XCTAssertThrowsError(try Scanner.validate(entry, in: root))
    }

    func testScanRejectsFileAsRoot() throws {
        let file = root.appendingPathComponent("sample.txt")
        try Data().write(to: file)
        XCTAssertThrowsError(try Scanner.scan(file))
    }
}
