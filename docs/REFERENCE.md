# 产品参考与差异记录

参考基线：CleanMyMac 5.x；公开更新页在本次核对时列出 5.7.4。核对日期：2026-11-28。

## 证据范围

本地开发环境为 Linux；通过 macOS 26 arm64 的临时 GitHub Actions runner，已下载并校验 MacPaw 官方签名的 CleanMyMac 5.7.4，正常确认系统首次打开提示并启动原版。已实际观察“移到 Applications 文件夹”和首次隐私条款页面。**尚未完成原版功能模块和付费能力的操作体验**。

同时已查看官方智能检查首页、结果卡片、清理明细截图，并阅读卸载、空间分析、云端、工具与浏览器操作说明。文档观察、原版首次运行及本项目原生启动是三类不同证据，不互相替代。

[原版首次运行观察记录](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46140724698)：过程日志与截图保留在短期 artifact 中，不分发原版安装包。

本项目 CleanMac 0.2.0 已成功在同类 macOS runner 启动并截图，记录见 [验证说明](VALIDATION.md)。

原版图片只用于研究，没有打包进仓库。CleanMac 的图标使用 Lucide，主插图使用原创 CSS 形状。

## 界面与操作观察

- 首页采用深紫背景、左侧模块导航、右侧大插图与短说明；扫描是页面底部主要动作。
- 扫描结果切换为可进入明细的模块卡片。结果数字必须来自对应扫描；未执行的检查应显示未检查。
- 深入管理时切换到浅色内容区，侧边导航缩窄，按分类、项目及资源逐级选择。
- 用户可以重新扫描、搜索、选择或取消选择，并在执行前查看明细。
- 应用管理先显示汇总，再进入应用与关联资源。文件整理包含不同检测方式，不能仅凭文件名判断重复。
- 云端服务需要授权和明确同步语义，不能用本地删除按钮冒充云端移除或取消同步。

当前 React 实现复用了这一流程结构，选择项默认为空，并增加独立清理确认。空间图当前为条形图，尚未实现原版多级圆形图。扫描动画、过渡、键盘体验与多显示器布局尚需实机对照。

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
