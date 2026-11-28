# CleanMac

**免费的开源 macOS 整理工具，目标是逐项实现 CleanMyMac 完整版对应能力。**

Rust + Tauri 2 + React。MIT 许可，无订阅、试用限制或功能付费墙。当前是 **v0.3.2 开发版本**，尚未达到完整替代或生产就绪状态。已实现、部分实现与未实现项目详见 [逐项功能表](docs/FEATURES.md)。

![CleanMac 智能检查界面](docs/screenshots/smart-care.png)

[下载 0.3.2 Apple Silicon 开发包](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46158406119/artifacts/15269150887)。

v0.3.0 重做模块配色和独立插画、扫描状态、结果卡片、文件明细与工具目录；[界面对照与截图](docs/UI-REFINEMENT.md)。

## 目前可以做什么

- 本地文件扫描与取消；三栏明细、分类、排序、分页、Shift 连选及键盘检索。
- 用户缓存、日志、Xcode 数据、iOS 备份与 Hugging Face 缓存扫描。
- 重复文件：大小分桶、SHA-256 分组、逐字节核实，并排除硬链接。
- 相似图片：PNG / JPEG / WebP 的 dHash 比对，供人工审阅。
- 空间分布、应用清单、精确 bundle ID 关联资源、启动 plist 识别。
- 服务端保存扫描快照；清理先生成计划，再确认移入废纸篓；记录部分失败。
- 可选 ClamAV 检测适配器、Homebrew cask 更新检查、固定系统维护命令。
- 独立 Chrome 标签整理扩展、工具检索与持久收藏、本地文件操作历史。
- CPU、内存、网卡流量及卷空间监控，菜单栏常驻，持久化扫描忽略列表。

这些是已经写入代码的范围，不代表所有 macOS 集成已经通过真机验收。云盘、Gmail、实时防护、完整更新器、电池与设备监控等仍未实现。界面中的未实现功能会明确标记，不生成模拟扫描结果。

## 开发与运行

配置的最低系统版本为 macOS 13；目前原生构建与启动验证使用 macOS 26 arm64，较旧版本仍待验收。开发需要 Node.js 24+、Rust stable 和 Xcode Command Line Tools。

```sh
git clone https://github.com/quickwkq/cleanmymac-clone.git
cd cleanmymac-clone
npm ci
npm run tauri dev
```

```sh
npm run tauri build -- --bundles app
```

输出：`target/release/bundle/macos/CleanMac.app`。目前未配置 Developer ID 签名与 Apple 公证。GitHub Actions 在 macOS 上编译并提供应用 artifact；当前产物为 Apple Silicon（arm64），Intel/Universal 构建尚未提供。

在 [Actions 构建记录](https://github.com/quickwkq/cleanmymac-clone/actions/workflows/ci.yml) 中选择成功的构建，下载 `CleanMac-macOS-arm64-dev`。0.2.1 修复了旧包签名不完整导致的“已损坏”提示，并验证压缩/解压后的签名。开发包仍未经过 Apple 公证，首次打开可能需要系统单独允许；操作方法见 [macOS 安装说明](docs/INSTALL-macOS.md)。不要继续使用旧的 `CleanMac-macOS-unsigned` 包。

只查看界面（Linux / Windows / macOS 均可）：

```sh
npm ci
npm run dev
```

浏览器模式只展示界面，扫描按钮会说明需要桌面应用，不会假装读取本机磁盘。

## 测试

```sh
cargo test -p cleanmac-core --locked
npm test
node --test browser-extension/logic.test.js
npm run build
npx playwright install chromium
npm run test:e2e
```

核心测试使用临时目录，不执行系统维护，也不清理真实用户文件。前端测试验证预览、选择、确认和错误反馈。浏览器测试验证布局与导航。macOS 构建、真实废纸篓、系统权限及第三方引擎验收分别记录于 [测试说明](docs/VALIDATION.md)。

## Chrome 扩展

打开 `chrome://extensions`，启用开发者模式，加载 `browser-extension` 文件夹。支持重复标签审阅、手动关闭和休眠；保留活动、固定、播放音频和隐私窗口标签。标签观察时间从安装或浏览器本次启动计时，不伪称真实创建时间；不提供 CPU / RAM 数据。

## 架构

```text
src/                       React 界面、状态和 Tauri 命令调用
src/features.json          功能覆盖状态的唯一数据源
src-tauri/                 本机命令、扫描会话、清理确认计划
crates/cleanmac-core/       扫描、比对、目录规则、安全校验和历史
browser-extension/         独立 Chrome MV3 扩展
tests/                     Playwright 界面测试
docs/                      功能表、参考研究、验证和下一步工作
prototypes/swift/          早期 Swift 原型，非当前主应用
```

文件内容不上传。应用无通用 shell 或文件写入桥接接口。删除命令只接受当前扫描会话的已知项目；最终执行会重新检查 inode、设备、大小、时间及路径。清理使用系统废纸篓，不提供永久删除入口。移入废纸篓不等于立即释放容量。

目录项大小不用于宣称可释放空间；APFS 克隆、压缩与硬链接的独占磁盘占用尚未计算。快照检查降低意外文件变化风险，但尚不是对抗恶意并发路径替换的安全边界，详见 [安全设计](docs/SAFETY.md)。

## 独立实现与参考

参考 [官方功能清单](https://macpaw.com/support/cleanmymac/knowledgebase/missing-features)、[工具说明](https://macpaw.com/support/cleanmymac/knowledgebase/my-tools) 和各模块公开操作流程。设计研究见 [REFERENCE.md](docs/REFERENCE.md)。已在 macOS CI 启动并截图验证本项目应用；原版 5.7.4 的下载和签名验证成功，并已实际查看 10 个模块首页；后续扫描被账号激活弹窗阻挡，尚未完成付费功能的操作对照。具体记录见参考研究。

本项目与 MacPaw 无关联，未使用其源代码、图标、商标素材或商业安全数据库。界面插图以 CSS 独立绘制。
