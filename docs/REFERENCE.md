# 产品参考与差异记录

参考基线：CleanMyMac 5.x；公开更新页在本次核对时列出 5.7.4。核对日期：2026-11-28。

## 证据范围

本地开发环境为 Linux；通过 macOS 26 arm64 的临时 GitHub Actions runner，已下载并校验 MacPaw 官方签名的 CleanMyMac 5.7.4，正常确认系统首次打开提示并启动原版。已完成首次运行导航并观察 Smart Care、Cleanup、Protection、Performance、Applications、My Clutter、Space Lens、Cloud Cleanup、My Tools、My Activity 的首页与可访问性树。随后出现“Let’s activate your plan”账号激活弹窗，以及 Bluetooth 权限请求；尝试点击 Scan 后仍停留在激活界面，**没有取得真实扫描结果，也未完成付费操作体验**。没有激活试用、登录账户或购买计划。

同时已查看官方智能检查首页、结果卡片、清理明细截图，并阅读卸载、空间分析、云端、工具与浏览器操作说明。文档观察、原版首次运行及本项目原生启动是三类不同证据，不互相替代。

[原版首次运行观察记录](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46141305984)：过程日志与截图保留在短期 artifact 中，不分发原版安装包。

本项目 CleanMac 0.2.0 已成功在同类 macOS runner 启动并截图，记录见 [验证说明](VALIDATION.md)。

原版图片只用于研究，没有打包进仓库。CleanMac 的图标使用 Lucide，主插图使用原创 CSS 形状。

## 原版实际页面观察

| 页面 | 原版 5.7.4 实际可见内容 | 本项目对应情况 |
| --- | --- | --- |
| Smart Care | Quick Scan、System Tune-up、Security Check | 已有首页、结果与明细流程；跨模块覆盖不完整 |
| Cleanup | System Junk、AI Clutter、Mail Attachments、Trash Bins；绿色背景 | 已有部分用户目录规则；邮件与废纸篓专用能力未实现 |
| Protection | Malware Removal、Privacy Check、Application Permissions、Configure Scan | 可选 ClamAV 和系统设置入口；保护与隐私能力不完整 |
| Performance | Maintenance Tasks、Login Items、Background Items | 固定维护任务、启动项枚举和设置入口，尚未完整验收 |
| Applications | App Uninstaller、App Updater、File Leftovers | 应用及 bundle ID 关联资源、Homebrew 检查；独立残留与完整更新未完成 |
| My Clutter | Large Files、Duplicates、Similar Images、Downloads，用户目录选择 | 已有对应核心分析；图片格式和来源识别不完整 |
| Space Lens | Visual Storage Map、Hidden Files Uncovered、Large Folders Overview，卷选择 | 当前为一级条形汇总，尚未对齐多级空间图 |
| Cloud Cleanup | iCloud、Google Drive、OneDrive、Dropbox 连接入口 | 均未连接，明确标为未实现 |
| My Tools | 搜索框及卡片；Browser Care、Screen Cleaning、Email Cleanup、AI Clutter、App Leftovers、Updater、Permissions、Background Items、Downloads | 已实现 15 个入口、搜索、可用筛选与持久收藏；各入口实际能力单独标注 |
| My Activity | Mac Health、设备与卷、建议、空间与时间统计、订阅解锁说明 | 当前只有真实本地文件操作历史；健康评分和节省时间未实现 |

部分页面截图受到账号激活弹窗及 Bluetooth 权限请求遮挡；页面内容同时通过可访问性树核实。观察到入口和说明不等于成功执行对应功能。原版在该临时虚拟机显示的健康分数和容量不是本项目的测试预期值。

## 界面与操作观察

- 首页采用深紫背景、左侧模块导航、右侧大插图与短说明；扫描是页面底部主要动作。
- 扫描结果切换为可进入明细的模块卡片。结果数字必须来自对应扫描；未执行的检查应显示未检查。
- 深入管理时切换到浅色内容区，侧边导航缩窄，按分类、项目及资源逐级选择。
- 用户可以重新扫描、搜索、选择或取消选择，并在执行前查看明细。
- 应用管理先显示汇总，再进入应用与关联资源。文件整理包含不同检测方式，不能仅凭文件名判断重复。
- 云端服务需要授权和明确同步语义，不能用本地删除按钮冒充云端移除或取消同步。

当前 React 实现复用了这一流程结构，选择项默认为空，并增加独立清理确认。空间图当前为条形图，尚未实现原版多级圆形图。0.3.0 已加入扫描动画、页面过渡、三栏明细和键盘操作，见 [本轮界面改进](UI-REFINEMENT.md)；多显示器、VoiceOver 与原版付费执行流程仍需实机对照。

## 来源

- [官方版本差异与功能基线](https://macpaw.com/support/cleanmymac/knowledgebase/missing-features)
- [官方工具目录](https://macpaw.com/support/cleanmymac/knowledgebase/my-tools)
- [官方更新记录](https://macpaw.com/cleanmymac/whats-new)
- [智能检查流程与截图](https://macpaw.com/support/cleanmymac/knowledgebase/smart-care)
- [应用卸载流程与截图](https://macpaw.com/support/cleanmymac/knowledgebase/uninstaller)
- [空间分析](https://macpaw.com/support/cleanmymac/knowledgebase/space-lens)
- [云端清理](https://macpaw.com/support/cleanmymac/knowledgebase/cloud-cleanup)
- [浏览器工具](https://macpaw.com/support/cleanmymac/knowledgebase/browser-care)
- [菜单栏能力](https://macpaw.com/support/cleanmymac/knowledgebase/cleanmymac-menu)

官方页面自身存在差异：智能检查总览中的更新支持标记，与 Applications 详细表的“可检测、不能安装”说明不同。功能矩阵分别记录检测与安装能力，未笼统视为都可安装。

## 技术选择

用户已确认 Rust + Tauri + React。Rust Anything 是现有代码逐步迁移到 Rust 的行为比对工具，不是从闭源二进制自动恢复完整产品的工具。这里没有原版源代码和可调用行为基准，因此采用公开功能规格、独立实现和针对测试夹具的验证。

参考：[Rust Anything 项目说明](https://github.com/erkamyaman/rust-anything)。没有将其安装为全局代理配置，也没有声称通过其原版行为等价验证。

## 官方交互源码核查（2026-11-28）

再次检索 MacPaw 官方 GitHub，未找到 CleanMyMac 桌面 GUI 的公开交互源码。官方 `MacPaw/cleanmymac-cli` 仓库根目录仅有 LICENSE、README.md 和 SECURITY.md；README 明确说明 CLI 是 proprietary software，并区分其与桌面 GUI。因此该仓库不能用作图标、渐变、按钮状态或动画的源码依据，也不能将第三方同名项目当成官方代码。

目前视觉实现仍是基于截图的独立近似，不应称为一比一还原。后续视觉验收应分别记录原版图标的形状/光照/材质、渐变色标与位置、按钮 normal/hover/pressed/disabled/focus 状态，以及过渡时长；没有可观察证据的项目保持未验证。

## 0.3.2 类似项目研究

- [PureMac](https://github.com/momenbasel/PureMac)：核对 MIT LICENSE，实际阅读 `PureMac/Views/Components/AppTheme.swift` 的 MotionTokens、InterfaceMotion、ToolSymbol。参考其短按压反馈、温和过渡、窗口失焦和减少动态效果适配；没有复制 Swift 源码或项目图片。
- [Pearcleaner](https://github.com/alienator88/Pearcleaner)：源码可见，GitHub 许可证标识为 NOASSERTION，不假定其素材可按 MIT 再分发，本轮没有引入其代码或图片。

本轮独立实现 `ModuleSymbol.tsx` 的模块 SVG 图形、挤出阴影、表面渐变与高光；统一图标材质与按钮 hover/pressed/focus/disabled 状态，窗口失焦暂停装饰动画。仍不是 CleanMyMac 官方素材或源码，也没有宣称视觉完全等价。16 项前端、6 项 Playwright 回归及生产构建通过。
