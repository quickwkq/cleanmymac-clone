import Foundation

public struct FileSnapshot: Codable, Sendable, Identifiable {
    public var id: URL { url }
    public let url: URL
    public let root: URL
    public let size: UInt64
    public let modified: Date
    public let inode: UInt64
    public let device: UInt64
    public let directory: Bool

    public static func capture(_ url: URL, root: URL) throws -> FileSnapshot {
        let root = root.resolvingSymlinksInPath().standardizedFileURL
        let url = url.standardizedFileURL
        guard Scanner.contains(url, in: root),
              url.path == url.resolvingSymlinksInPath().path,
              !["/System", "/usr", "/bin", "/sbin", "/Library", "/private"].contains(where: {
                  url.path == $0 || url.path.hasPrefix($0 + "/")
              }) else { throw ScanError.changedFile }
        let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
        guard let type = attrs[.type] as? FileAttributeType,
              type == .typeRegular || type == .typeDirectory,
              let date = attrs[.modificationDate] as? Date else { throw ScanError.changedFile }
        return .init(url: url, root: root,
                     size: (attrs[.size] as? NSNumber)?.uint64Value ?? 0, modified: date,
                     inode: (attrs[.systemFileNumber] as? NSNumber)?.uint64Value ?? 0,
                     device: (attrs[.systemNumber] as? NSNumber)?.uint64Value ?? 0,
                     directory: type == .typeDirectory)
    }

    public func validate() throws {
        let current = try Self.capture(url, root: root)
        guard size == current.size, modified == current.modified, inode == current.inode,
              device == current.device, directory == current.directory else { throw ScanError.changedFile }
    }
}

public struct ActivityEvent: Codable, Identifiable, Sendable {
    public let id: UUID
    public let date: Date
    public let source: URL
    public let destination: URL?
    public let outcome: String
    public let detail: String
}

public struct ActivityStore: Sendable {
    public let url: URL
    public init(url: URL) { self.url = url }
    public func read() throws -> [ActivityEvent] {
        guard FileManager.default.fileExists(atPath: url.path) else { return [] }
        return try JSONDecoder().decode([ActivityEvent].self, from: Data(contentsOf: url))
    }
    public func append(_ events: [ActivityEvent]) throws {
        let existing = try read()
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        let data = try JSONEncoder().encode(Array((existing + events).suffix(5000)))
        try data.write(to: url, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }
}

public enum TrashEngine {
    /// Explicitly supplied targets only. No permanent delete API exists here.
    public static func execute(_ entries: [FileSnapshot], move: (URL) throws -> URL?) -> [ActivityEvent] {
        var seen: Set<URL> = []
        // A nested target is covered by its selected parent. Avoid duplicate moves.
        let targets = entries.sorted { $0.url.pathComponents.count < $1.url.pathComponents.count }
        var parents: [URL] = []
        return targets.compactMap { entry in
            guard seen.insert(entry.url).inserted, !parents.contains(where: { Scanner.contains(entry.url, in: $0) }) else { return nil }
            do {
                try entry.validate()
                let destination = try move(entry.url)
                if entry.directory { parents.append(entry.url) }
                return .init(id: UUID(), date: Date(), source: entry.url, destination: destination, outcome: "trashed", detail: "已移到废纸篓")
            } catch {
                return .init(id: UUID(), date: Date(), source: entry.url, destination: nil, outcome: "failed", detail: error.localizedDescription)
            }
        }
    }
}

public enum MaintenanceTask: String, CaseIterable, Identifiable, Sendable {
    case dns, spotlight, periodic, snapshots
    public var id: String { rawValue }
    public var title: String {
        switch self {
        case .dns: return "刷新 DNS 缓存"
        case .spotlight: return "重建 Spotlight 索引"
        case .periodic: return "运行周期维护脚本"
        case .snapshots: return "缩减本地 Time Machine 快照"
        }
    }
    public var explanation: String {
        switch self {
        case .dns: return "清除 DNS 缓存，可能短暂影响名称解析。"
        case .spotlight: return "重建启动卷索引；期间搜索结果不完整且可能增加负载。"
        case .periodic: return "运行系统提供的 daily、weekly、monthly 脚本；部分 macOS 版本不提供此命令。"
        case .snapshots: return "请求系统最多回收 1 GB 本地快照；会减少本机历史恢复点，不影响外部备份。"
        }
    }
    // Fixed allowlist. No user path or arbitrary shell text is interpolated.
    public var command: String {
        switch self {
        case .dns: return "/usr/bin/dscacheutil -flushcache && /usr/bin/killall -HUP mDNSResponder"
        case .spotlight: return "/usr/bin/mdutil -E /"
        case .periodic: return "/usr/sbin/periodic daily weekly monthly"
        case .snapshots: return "/usr/bin/tmutil thinlocalsnapshots / 1000000000 1"
        }
    }
    public var appleScript: String { "do shell script \"\(command)\" with administrator privileges" }
}
