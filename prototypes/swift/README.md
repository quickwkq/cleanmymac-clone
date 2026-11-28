# CleanMac

以 CleanMyMac 的空间整理体验为参考，用 SwiftUI 实现的独立 macOS 工具。项目仓库名为 `cleanmymac-clone`，应用名为 **CleanMac**。

这是可继续开发的 v0.1 初版，不是完整的 CleanMyMac 功能替代品。没有使用 MacPaw 的源代码、图标或品牌素材，与 MacPaw 无关联。

## 已实现

- 原生中文界面：侧边导航、空间概览、文件表格和搜索。
- 显示选定磁盘的总容量与可用空间。
- 后台扫描手动选择的文件夹，支持取消；显示无法读取的项目数。
- 按大小排序，筛选 ≥100 MiB 的大文件和超过 180 天未修改的旧文件。
- 默认不选择任何文件；按住 Command 或 Shift 多选后，确认移到系统废纸篓。
- 清理前重新检查路径、大小、修改时间及符号链接；逐项显示失败信息。
- 跳过隐藏文件、符号链接和应用等包内部内容。

大文件或旧文件不等于垃圾，请自行检查内容。移入废纸篓不会立即释放磁盘空间，恢复文件请使用 Finder。空间扫描不计算 APFS 压缩、克隆和硬链接的实际独占占用。

## 运行

需要 macOS 13+、Xcode 15+ 或对应的 Swift 5.9+ 命令行工具。

```sh
swift run CleanMac
```

也可以用 Xcode 打开 `Package.swift`，选择 CleanMac scheme 运行。

```sh
swift test
bash scripts/build-app.sh
open dist/CleanMac.app
```

打包脚本生成本机架构的 `.app`，使用本地 ad-hoc 签名；尚未配置 Developer ID、Apple 公证和自动更新。GitHub Actions 使用 macOS runner 执行测试、打包并上传应用压缩包。

## 目录

```text
Sources/CleanMac/          SwiftUI 界面及废纸篓操作
Sources/CleanMacCore/      文件扫描及路径校验
Tests/CleanMacCoreTests/   扫描、路径边界和文件变化测试
scripts/build-app.sh      macOS app 打包
.github/workflows/ci.yml   macOS 构建与测试
```

## 范围与后续开发

当前仅操作用户选择的文件夹，不请求管理员权限，不执行后台清理，不上传文件内容。隐私目录受 macOS 权限管理；权限不足会导致扫描不完整。

扫描会把文件元数据保存在内存中，超大型目录可能消耗较多内存。清理前校验用于降低误操作概率，并非防范恶意并发文件替换的安全边界。扫描完成后若目录持续变化，应重新扫描。

尚未实现系统缓存规则、应用卸载及残留分析、重复文件识别、启动项管理和恶意软件检测。建议后续优先增加增量扫描、分页结果、操作历史，再扩展清理规则。

## 验证状态

已提供自动化测试和 macOS CI 配置。初始化环境为 Linux，未安装 Swift/macOS SDK，因此尚未完成编译、测试执行和 macOS 界面验收；首次在 Mac 或 GitHub Actions 运行后应核对结果。
