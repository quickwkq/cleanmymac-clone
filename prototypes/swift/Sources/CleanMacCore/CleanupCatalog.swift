import Foundation

public struct CleanupRule: Identifiable, Sendable {
    public let id: String
    public let title: String
    public let relativePath: String
    public let note: String
    public func root(in home: URL) -> URL { home.appendingPathComponent(relativePath) }
}

public enum CleanupCatalog {
    public static let rules: [CleanupRule] = [
        .init(id: "user-cache", title: "用户缓存", relativePath: "Library/Caches", note: "先退出相关应用；缓存会重新生成。"),
        .init(id: "user-logs", title: "用户日志", relativePath: "Library/Logs", note: "日志可能用于排查故障，请按需保留。"),
        .init(id: "xcode-derived", title: "Xcode 构建缓存", relativePath: "Library/Developer/Xcode/DerivedData", note: "退出 Xcode 后清理；下次构建需要重新编译。"),
        .init(id: "xcode-archives", title: "Xcode 归档", relativePath: "Library/Developer/Xcode/Archives", note: "可能包含发布构建和符号文件，请确认备份。"),
        .init(id: "ios-backups", title: "iOS 本地备份", relativePath: "Library/Application Support/MobileSync/Backup", note: "备份可能是设备的唯一恢复副本。"),
        .init(id: "mail-downloads", title: "邮件附件下载副本", relativePath: "Library/Containers/com.apple.mail/Data/Library/Mail Downloads", note: "仅扫描附件下载目录，不改动邮件数据库。"),
        .init(id: "downloads", title: "下载文件", relativePath: "Downloads", note: "手动选择不再需要的下载文件。"),
        .init(id: "ai-cache", title: "Hugging Face 缓存", relativePath: ".cache/huggingface", note: "可能需要重新下载模型；请先退出相关 AI 工具。"),
        .init(id: "ollama-models", title: "Ollama 本地模型", relativePath: ".ollama/models", note: "模型按整包管理；请使用 Ollama 删除模型，避免破坏共享分片。")
    ]
}

public struct AppRecord: Identifiable, Sendable {
    public var id: URL { url }
    public let url: URL
    public let name: String
    public let bundleID: String
    public let version: String
}

public enum AppInventory {
    public static func scan(roots: [URL]) -> [AppRecord] {
        var records: [AppRecord] = []
        var seen: Set<URL> = []
        for root in roots {
            guard let walker = FileManager.default.enumerator(at: root, includingPropertiesForKeys: [.isSymbolicLinkKey], options: [.skipsHiddenFiles, .skipsPackageDescendants]) else { continue }
            for case let url as URL in walker where url.pathExtension.lowercased() == "app" {
                walker.skipDescendants()
                guard (try? url.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) != true,
                      seen.insert(url.standardizedFileURL).inserted,
                      let data = try? Data(contentsOf: url.appendingPathComponent("Contents/Info.plist")),
                      let plist = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
                      let identifier = plist["CFBundleIdentifier"] as? String else { continue }
                records.append(.init(url: url, name: plist["CFBundleDisplayName"] as? String ?? plist["CFBundleName"] as? String ?? url.deletingPathExtension().lastPathComponent,
                                     bundleID: identifier, version: plist["CFBundleShortVersionString"] as? String ?? "未知"))
            }
        }
        return records.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }

    /// Exact bundle identifier matches only; fuzzy matches can delete unrelated data.
    public static func relatedFiles(bundleID: String, home: URL) -> [URL] {
        guard bundleID.range(of: "^[A-Za-z0-9][A-Za-z0-9._-]+$", options: .regularExpression) != nil else { return [] }
        return ["Library/Caches/\(bundleID)", "Library/Preferences/\(bundleID).plist",
                "Library/Application Support/\(bundleID)", "Library/Saved Application State/\(bundleID).savedState"]
            .map { home.appendingPathComponent($0) }
            .filter { FileManager.default.fileExists(atPath: $0.path) && Scanner.contains($0, in: home) }
    }
}

public struct LaunchItem: Identifiable, Sendable {
    public var id: URL { url }
    public let url: URL
    public let label: String
    public let executable: String
    public let missingExecutable: Bool
}

public enum LaunchInventory {
    public static func scan(roots: [URL]) -> [LaunchItem] {
        roots.flatMap { root -> [LaunchItem] in
            let urls = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
            return urls.filter { $0.pathExtension == "plist" }.compactMap { url in
                guard let data = try? Data(contentsOf: url),
                      let plist = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
                      let label = plist["Label"] as? String else { return nil }
                let executable = plist["Program"] as? String ?? (plist["ProgramArguments"] as? [String])?.first ?? ""
                return LaunchItem(url: url, label: label, executable: executable,
                                  missingExecutable: executable.hasPrefix("/") && !FileManager.default.fileExists(atPath: executable))
            }
        }.sorted { $0.label < $1.label }
    }
}
