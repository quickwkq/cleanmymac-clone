import Foundation

public struct FileEntry: Identifiable, Sendable {
    public var id: URL { url }
    public let url: URL
    public let size: Int64
    public let modified: Date
}

public struct ScanResult: Sendable {
    public let files: [FileEntry]
    public let skipped: Int
}

public enum ScanError: LocalizedError {
    case invalidFolder
    case changedFile

    public var errorDescription: String? {
        switch self {
        case .invalidFolder: return "请选择可读取的普通文件夹。"
        case .changedFile: return "文件已变化或超出扫描范围，请重新扫描。"
        }
    }
}

public enum Scanner {
    // Foundation on Linux does not resolve symlink ancestors of missing leaves.
    public static func canonical(_ url: URL) -> URL {
        var existing = url.standardizedFileURL
        var suffix: [String] = []
        while !FileManager.default.fileExists(atPath: existing.path), existing.path != "/" {
            suffix.append(existing.lastPathComponent)
            existing.deleteLastPathComponent()
        }
        var resolved = existing.resolvingSymlinksInPath().standardizedFileURL
        for component in suffix.reversed() { resolved.appendPathComponent(component) }
        return resolved
    }
    public static func scan(_ root: URL) throws -> ScanResult {
        let root = root.resolvingSymlinksInPath().standardizedFileURL
        let values = try root.resourceValues(forKeys: [.isDirectoryKey, .isPackageKey])
        guard values.isDirectory == true, values.isPackage != true else {
            throw ScanError.invalidFolder
        }
        let keys: [URLResourceKey] = [.isRegularFileKey, .isSymbolicLinkKey,
                                      .fileSizeKey, .contentModificationDateKey]
        var skipped = 0
        guard let walker = FileManager.default.enumerator(
            at: root, includingPropertiesForKeys: keys,
            options: [.skipsHiddenFiles, .skipsPackageDescendants],
            errorHandler: { _, _ in skipped += 1; return true }
        ) else { throw ScanError.invalidFolder }
        var files: [FileEntry] = []
        for case let url as URL in walker {
            try Task.checkCancellation()
            do {
                let info = try url.resourceValues(forKeys: Set(keys))
                guard info.isSymbolicLink != true, info.isRegularFile == true else { continue }
                guard contains(url, in: root) else { skipped += 1; continue }
                files.append(FileEntry(url: url, size: Int64(info.fileSize ?? 0),
                                       modified: info.contentModificationDate ?? .distantPast))
            } catch { skipped += 1 }
        }
        return ScanResult(files: files.sorted { $0.size > $1.size }, skipped: skipped)
    }

    public static func contains(_ file: URL, in root: URL) -> Bool {
        let parent = canonical(root).pathComponents
        let child = canonical(file).pathComponents
        return child.count > parent.count && Array(child.prefix(parent.count)) == parent
    }

    /// Recheck the file immediately before moving it to Trash.
    public static func validate(_ entry: FileEntry, in root: URL) throws {
        guard contains(entry.url, in: root) else { throw ScanError.changedFile }
        let info = try entry.url.resourceValues(forKeys: [
            .isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey, .contentModificationDateKey
        ])
        guard info.isRegularFile == true, info.isSymbolicLink != true,
              Int64(info.fileSize ?? -1) == entry.size,
              info.contentModificationDate == entry.modified else {
            throw ScanError.changedFile
        }
    }
}
