import Foundation

public struct DuplicateGroup: Identifiable, Sendable {
    public var id: URL { files[0].url }
    public let files: [FileEntry]
    public var redundantBytes: Int64 { files[0].size * Int64(files.count - 1) }
}

public struct DuplicateResult: Sendable {
    public let groups: [DuplicateGroup]
    public let unreadable: [URL]
}

public enum DuplicateFinder {
    /// Hashes only bucket candidates. Equality is always verified byte-for-byte.
    public static func find(_ files: [FileEntry]) throws -> DuplicateResult {
        var groups: [DuplicateGroup] = []
        var unreadable: [URL] = []
        var identities: Set<String> = []
        var unique: [FileEntry] = []
        for file in files {
            let attrs = try? FileManager.default.attributesOfItem(atPath: file.url.path)
            if let device = attrs?[.systemNumber], let inode = attrs?[.systemFileNumber] {
                let identity = "\(device):\(inode)"
                guard identities.insert(identity).inserted else { continue }
            }
            unique.append(file)
        }
        for candidates in Dictionary(grouping: unique.filter { $0.size > 0 }, by: \.size).values where candidates.count > 1 {
            var buckets: [UInt64: [[FileEntry]]] = [:]
            for file in candidates.sorted(by: { $0.url.path < $1.url.path }) {
                try Task.checkCancellation()
                do {
                    let hash = try fingerprint(file.url)
                    var collisions = buckets[hash] ?? []
                    var matched = false
                    for i in collisions.indices {
                        if try equal(file.url, collisions[i][0].url) {
                            collisions[i].append(file); matched = true; break
                        }
                    }
                    if !matched { collisions.append([file]) }
                    buckets[hash] = collisions
                } catch is CancellationError { throw CancellationError() }
                catch { unreadable.append(file.url) }
            }
            for bucket in buckets.values {
                groups += bucket.filter { $0.count > 1 }.map { DuplicateGroup(files: $0) }
            }
        }
        return DuplicateResult(groups: groups.sorted { $0.redundantBytes > $1.redundantBytes }, unreadable: unreadable)
    }

    private static func fingerprint(_ url: URL) throws -> UInt64 {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        var hash: UInt64 = 14695981039346656037
        while let chunk = try handle.read(upToCount: 1024 * 1024), !chunk.isEmpty {
            try Task.checkCancellation()
            for byte in chunk { hash = (hash ^ UInt64(byte)) &* 1099511628211 }
        }
        return hash
    }

    private static func equal(_ a: URL, _ b: URL) throws -> Bool {
        let first = try FileHandle(forReadingFrom: a)
        defer { try? first.close() }
        let second = try FileHandle(forReadingFrom: b)
        defer { try? second.close() }
        while true {
            try Task.checkCancellation()
            let lhs = try first.read(upToCount: 1024 * 1024) ?? Data()
            let rhs = try second.read(upToCount: 1024 * 1024) ?? Data()
            guard lhs == rhs else { return false }
            if lhs.isEmpty { return true }
        }
    }
}

public struct SpaceNode: Identifiable, Sendable {
    public var id: URL { url }
    public let url: URL
    public let bytes: Int64
    public let count: Int
}

public enum SpaceMap {
    public static func children(of root: URL, files: [FileEntry]) -> [SpaceNode] {
        let root = root.resolvingSymlinksInPath().standardizedFileURL
        let depth = root.pathComponents.count
        var totals: [URL: (Int64, Int)] = [:]
        for file in files where Scanner.contains(file.url, in: root) {
            let relative = file.url.resolvingSymlinksInPath().pathComponents[depth]
            let child = root.appendingPathComponent(relative)
            let current = totals[child] ?? (0, 0)
            totals[child] = (current.0 + file.size, current.1 + 1)
        }
        return totals.map { SpaceNode(url: $0.key, bytes: $0.value.0, count: $0.value.1) }
            .sorted { $0.bytes == $1.bytes ? $0.url.path < $1.url.path : $0.bytes > $1.bytes }
    }
}

public enum ImageSimilarity {
    public static func distance(_ first: UInt64, _ second: UInt64) -> Int {
        (first ^ second).nonzeroBitCount
    }

    /// 9 by 8 grayscale pixels, row-major. Returns a 64-bit difference hash.
    public static func differenceHash(_ pixels: [UInt8]) -> UInt64? {
        guard pixels.count == 72 else { return nil }
        var hash: UInt64 = 0
        for row in 0..<8 {
            for col in 0..<8 {
                if pixels[row * 9 + col] > pixels[row * 9 + col + 1] {
                    hash |= UInt64(1) << UInt64(row * 8 + col)
                }
            }
        }
        return hash
    }
}
