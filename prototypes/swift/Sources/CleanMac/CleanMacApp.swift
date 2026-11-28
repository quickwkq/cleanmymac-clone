import AppKit
import SwiftUI
import CleanMacCore

@main
struct CleanMacApp: App {
    var body: some Scene {
        WindowGroup("CleanMac") {
            ContentView().frame(minWidth: 920, minHeight: 640)
                .onAppear {
                    NSApp.setActivationPolicy(.regular)
                    NSApp.activate(ignoringOtherApps: true)
                }
        }
        .defaultSize(width: 1080, height: 740)
    }
}

enum Section: String, CaseIterable, Identifiable {
    case all = "空间概览", large = "大文件", old = "旧文件"
    var id: String { rawValue }
    var icon: String {
        switch self {
        case .all: return "sparkles"
        case .large: return "doc.zipper"
        case .old: return "clock.arrow.circlepath"
        }
    }
}

@MainActor
final class CleanerModel: ObservableObject {
    @Published var root: URL?
    @Published var files: [FileEntry] = []
    @Published var selected: Set<URL> = []
    @Published var busy = false
    @Published var message = "选择一个文件夹，了解空间都用在了哪里。"
    @Published var diskTotal: Int64 = 0
    @Published var diskFree: Int64 = 0
    private var worker: Task<ScanResult, Error>?

    func chooseFolder() {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.allowsMultipleSelection = false
        panel.prompt = "扫描文件夹"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        root = url.resolvingSymlinksInPath().standardizedFileURL
        scan()
    }

    func scan() {
        guard let root, !busy else { return }
        busy = true
        files = []
        selected = []
        message = "正在扫描 \(root.lastPathComponent)…"
        let task = Task.detached(priority: .userInitiated) { try Scanner.scan(root) }
        worker = task
        Task {
            defer { busy = false; worker = nil }
            do {
                let result = try await task.value
                files = result.files
                message = "找到 \(files.count) 个文件 · 跳过 \(result.skipped) 个无法读取的项目"
            } catch is CancellationError {
                message = "扫描已取消。"
            } catch { message = error.localizedDescription }
            refreshDisk()
        }
    }

    func cancel() { worker?.cancel() }

    func refreshDisk() {
        guard let info = try? FileManager.default.attributesOfFileSystem(
            forPath: root?.path ?? NSHomeDirectory()
        ) else { diskTotal = 0; diskFree = 0; return }
        diskTotal = (info[.systemSize] as? NSNumber)?.int64Value ?? 0
        diskFree = (info[.systemFreeSize] as? NSNumber)?.int64Value ?? 0
    }

    func trashSelected() {
        guard let root, !busy else { return }
        var moved: Set<URL> = []
        var failures: [String] = []
        for entry in files where selected.contains(entry.id) {
            do {
                try Scanner.validate(entry, in: root)
                try FileManager.default.trashItem(at: entry.url, resultingItemURL: nil)
                moved.insert(entry.id)
            } catch { failures.append("\(entry.url.lastPathComponent)：\(error.localizedDescription)") }
        }
        files.removeAll { moved.contains($0.id) }
        selected.subtract(moved)
        message = "已将 \(moved.count) 个文件移到废纸篓。"
        if !failures.isEmpty { message += "\n" + failures.joined(separator: "\n") }
        refreshDisk()
    }
}

struct ContentView: View {
    @StateObject private var model = CleanerModel()
    @State private var section: Section? = .all
    @State private var query = ""
    @State private var confirming = false
    private let accent = Color(red: 0.28, green: 0.38, blue: 0.95)

    private var visibleFiles: [FileEntry] {
        let cutoff = Date().addingTimeInterval(-180 * 24 * 60 * 60)
        return model.files.filter { file in
            let matches = query.isEmpty || file.url.lastPathComponent.localizedCaseInsensitiveContains(query)
            switch section ?? .all {
            case .all: return matches
            case .large: return matches && file.size >= 100 * 1024 * 1024
            case .old: return matches && file.modified < cutoff
            }
        }
    }

    private var selectedBytes: Int64 {
        model.files.filter { model.selected.contains($0.id) }.reduce(0) { $0 + $1.size }
    }

    var body: some View {
        NavigationSplitView {
            VStack(alignment: .leading, spacing: 24) {
                Label("CleanMac", systemImage: "sparkles")
                    .font(.title2.bold()).foregroundStyle(accent).padding(.top, 20)
                Text("给 Mac 多一点空间").font(.caption).foregroundStyle(.secondary)
                List(Section.allCases, selection: $section) { item in
                    Label(item.rawValue, systemImage: item.icon).tag(item)
                }.listStyle(.sidebar)
                Text("本地扫描 · 手动选择 · 废纸篓恢复")
                    .font(.caption2).foregroundStyle(.secondary).padding(.bottom)
            }.padding(.horizontal, 14).navigationSplitViewColumnWidth(210)
        } detail: {
            VStack(alignment: .leading, spacing: 22) {
                HStack {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(section?.rawValue ?? "空间概览").font(.largeTitle.bold())
                        Text("整理文件，让重要的内容拥有更多空间。")
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button("选择文件夹", action: model.chooseFolder)
                        .buttonStyle(.borderedProminent).disabled(model.busy)
                }
                HStack(spacing: 16) {
                    metric("磁盘可用", value: model.diskTotal > 0 ? bytes(model.diskFree) : "—", icon: "internaldrive")
                    metric("已扫描文件", value: bytes(model.files.reduce(0) { $0 + $1.size }), icon: "doc.on.doc")
                    metric("已选文件大小", value: bytes(selectedBytes), icon: "checkmark.circle")
                }
                if model.diskTotal > 0 {
                    ProgressView(value: Double(model.diskTotal - model.diskFree), total: Double(model.diskTotal))
                        .tint(accent)
                    Text("磁盘总容量 \(bytes(model.diskTotal)) · 移入废纸篓不会立即释放空间")
                        .font(.caption).foregroundStyle(.secondary)
                }
                HStack {
                    Text(model.root?.path ?? "尚未选择文件夹")
                        .font(.caption).lineLimit(1).truncationMode(.middle).help(model.root?.path ?? "")
                    Spacer()
                    if model.busy {
                        ProgressView().controlSize(.small)
                        Button("取消", action: model.cancel)
                    } else {
                        Button("重新扫描", action: model.scan).disabled(model.root == nil)
                    }
                }
                TextField("搜索文件名", text: $query).textFieldStyle(.roundedBorder)
                Table(visibleFiles, selection: $model.selected) {
                    TableColumn("文件") { file in
                        VStack(alignment: .leading, spacing: 3) {
                            Text(file.url.lastPathComponent).lineLimit(1)
                            Text(file.url.deletingLastPathComponent().path)
                                .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                        }.help(file.url.path)
                    }
                    TableColumn("大小") { file in Text(bytes(file.size)).monospacedDigit() }.width(90)
                    TableColumn("修改时间") { file in Text(file.modified, style: .date) }.width(110)
                }
                .overlay {
                    if visibleFiles.isEmpty && !model.busy {
                        Text(model.root == nil ? "选择文件夹以开始扫描" : "没有符合条件的文件")
                            .foregroundStyle(.secondary)
                    }
                }
                HStack(alignment: .bottom) {
                    ScrollView {
                        Text(model.message).font(.caption).foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled)
                    }.frame(maxHeight: 60)
                    Spacer()
                    Button("移到废纸篓（\(model.selected.count)）") { confirming = true }
                        .disabled(model.selected.isEmpty || model.busy)
                }
            }.padding(28)
        }
        .tint(accent)
        .onAppear { model.refreshDisk() }
        .onChange(of: section) { _ in model.selected = [] }
        .onChange(of: query) { _ in model.selected = [] }
        .confirmationDialog("将 \(model.selected.count) 个文件移到废纸篓？", isPresented: $confirming) {
            Button("移到废纸篓", role: .destructive, action: model.trashSelected)
            Button("取消", role: .cancel) {}
        } message: {
            Text("共 \(bytes(selectedBytes))。请确认这些文件不再需要；你可以在 Finder 的废纸篓中恢复它们。")
        }
    }

    private func metric(_ title: String, value: String, icon: String) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(title, systemImage: icon).font(.subheadline).foregroundStyle(.secondary)
            Text(value).font(.title2.bold()).monospacedDigit()
        }
        .frame(maxWidth: .infinity, alignment: .leading).padding(20)
        .background(accent.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
    }

    private func bytes(_ value: Int64) -> String {
        ByteCountFormatter.string(fromByteCount: value, countStyle: .file)
    }
}
