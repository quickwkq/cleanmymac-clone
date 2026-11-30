# 验证记录

## 自动化

| 层级 | 检查 | 当前结果 |
| --- | --- | --- |
| Rust 核心 | 扫描、取消、上限、符号链接、文件变化 | Linux 与 macOS 通过（核心行为） |
| Rust 核心 | SHA-256 与逐字节重复比对、硬链接排除、丢失文件 | Linux 与 macOS 通过（核心行为） |
| Rust 核心 | 空间汇总、图像哈希、格式错误 | Linux 与 macOS 通过（核心行为） |
| Rust 核心 | bundle ID 路径匹配、应用 plist、启动项、完整备份 | Linux 与 macOS 通过（核心行为） |
| Rust 操作 | 计划范围、系统路径、执行前验证、父子去重、部分失败、历史持久化 | Linux 与 macOS 通过（核心行为） |
| 前端 | 文件选择、两阶段确认、执行反馈、失败状态、未检查状态 | 本地通过 |
| 前端构建 | TypeScript + Vite | 通过 |
| Chrome 扩展逻辑 | 重复 URL、受保护标签、保留一份、观察时间 | 3 项通过 |
| 浏览器交互 | 桌面导航、小屏主按钮、预览限制、页面错误及扩展实装 | 6 项本地通过（含测试专用 IPC 交互夹具） |
| macOS 编译打包 | Tauri 原生应用与 Rust 核心测试 | 已通过，见下方 CI 证据 |

Rust 核心已扩展为 29 项、前端 15 项、扩展逻辑 3 项、浏览器交互 6 项测试通过。测试中通过注入移动函数验证计划执行，没有对真实用户目录运行清理。

## CI 与原生启动证据

- [已通过的 Linux/macOS 编译与测试](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46139614609)：提交 `036590f`，23 项 Rust 核心测试在两个平台通过，macOS `.app` 产物已生成。
- [新增规则测试与小屏回归](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46140322248)：提交 `8b27855`，29 项核心测试在 Linux/macOS 均通过，8 项前端、3 项扩展和 3 项 Playwright 测试通过。该次 macOS 应用打包也已通过，[Apple Silicon 开发构建下载](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46140322248/artifacts/15261578311)。
- [macOS 原生启动观察](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46139893657)：提交 `0e8846a`，CleanMac 0.2.0 成功启动、进程存在、窗口截图成功。发现小屏主按钮偏低，已补充 1024×640 视口回归测试和布局调整。
- 原版 CleanMyMac 5.7.4 官方下载与 Developer ID 签名验证成功；最初 `open` 超时来自正常系统首次打开确认。后续通过该确认，已实际观察首次运行流程和 10 个模块首页；账号激活弹窗阻挡扫描，没有取得原版扫描结果或执行清理。详见 [原版模块观察](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46141305984)。观察 workflow 对参考应用设置了 `continue-on-error`，不能只根据整个 workflow 绿色认定所有观察成功，应检查日志与截图。
- [当前完整自动化检查](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46140912916)：提交 `9e3da67`，29 项核心、8 项前端、3 项扩展逻辑、4 项浏览器测试通过；macOS 核心测试与应用打包也通过。[对应 arm64 开发构建](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46140912916/artifacts/15261374943)。
- Chromium MV3 扩展实装已通过：加载 service worker、取消与确认关闭、每组保留一份、固定标签保护。该测试使用独立临时浏览器会话与本地测试页面。
- 每个功能的测试名称、代码位置及未验收范围见 [逐项测试映射](TEST-COVERAGE.md)。

## 尚未完成的真机验收

1. 已在 macOS CI 启动 `.app`；仍需在独立测试账户验证文件选择、应用激活、窗口缩放、VoiceOver 和键盘焦点。
2. 用临时文件扫描，核对总数与逻辑大小；取消、权限拒绝及目录变化应有准确提示。
3. 使用三份重复文件，尝试全选应拒绝；保留一份后清理，使用 Finder 恢复并核对哈希。
4. 尝试运行中的测试应用卸载；应拒绝。退出后只删除明确选择的应用与关联资源，其他应用数据必须保留。
5. 检查权限不足时的部分失败和历史记录；确认不会显示未执行的成功结果。
6. 使用测试备份目录验证整目录处理；真实 iOS 备份删除前需单独验证恢复与元数据。
7. 对固定维护任务分别验证授权成功、取消授权、命令缺失与非零退出；不要对用户主机自动运行。
8. 安装 ClamAV 并更新病毒库，使用标准无害测试夹具验证检测、未安装、数据库缺失、错误退出。真实隔离尚未实现。
9. Homebrew 更新检查仅在人工触发时运行；验证未安装 Homebrew、网络错误、空更新和有更新。
10. Chrome 扩展实装，核对重新打开关闭标签、音频状态变化、浏览器重启及扩展更新。

Linux 测试通过和 macOS 编译通过都不能替代以上验收。不把待验收项记为功能完全完成。

## 0.2.0 下载后无法打开的问题

此前的 CI 本机启动没有覆盖浏览器下载后的 Gatekeeper 校验。对历史构建的真实 ZIP 下载、解压后执行严格验签，发现只有链接器对可执行文件的签名：`Info.plist=not bound`、`Sealed Resources=none`，完整应用校验失败，报 `code has no resources but signature indicates they must be present`。

[旧包审计记录](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46143575792) 中，对独立测试副本重新签完整应用后，严格验签成功；Gatekeeper 仍拒绝未公证开发包。这分别验证了包完整性问题与发布信任限制，不能混为一谈。

0.2.1 在 Tauri 配置中明确使用完整应用 ad-hoc 签名，并在打包流程新增：压缩前验签、ZIP 解压后验签、Finder 重复下载名称验签、解压应用启动、模拟下载标记下的安全评估记录、修改 Info.plist 后必须验签失败。完整 Apple Developer ID 签名与公证发布仍未完成；[安装说明](INSTALL-macOS.md) 说明单个应用的系统允许流程。

[0.2.1 构建与打包验证](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46143841626) 已通过：压缩前、解压后及重命名后的严格验签均成功，解压的应用实际启动并截图；修改 Info.plist 后验签正确失败。新鲜 macOS runner 上给同一构建添加下载隔离标记后，[首次打开观察](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46144257175) 显示正常的“Apple 无法验证应用”提示，未再出现旧包的资源签名损坏错误。此提示仍需用户对开发版单独允许。

[全新系统环境的放行入口观察](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46144399657) 已确认：关闭首次提示后，隐私与安全性底部显示 CleanMac 的单应用 `Open Anyway` 按钮。没有修改系统全局安全策略，也没有清除下载隔离标记。

## 0.3.0 界面交互回归

本地 15 项前端测试、6 项 Playwright 测试和 TypeScript/Vite 构建通过。新增覆盖：重复文件批量保留一份、分页选择边界、隐藏选择、Shift 连选、日期排序、工具搜索/收藏重载/异常存储、取消等待、弹窗焦点及小屏固定操作栏。[界面对照与截图](UI-REFINEMENT.md) 明确区分浏览器界面、测试 IPC 夹具和原生证据。Rust 核心未改动；[本版最终 CI](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46146604369) 已通过，应用代码提交 `2ddfa02`：29 项 Rust 核心测试在 Linux/macOS 均通过，加上 15 项前端、3 项扩展逻辑及 6 项 Playwright 测试，共 53 项独立测试。压缩前、解压后及重命名后的严格验签通过，解压应用实际启动并截图；篡改 Info.plist 后按预期验签失败。Gatekeeper 评估仍拒绝未公证开发包，不能把完整性签名通过理解为 Apple 公证通过。

[Apple Silicon 0.3.0 开发包](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46146604369/artifacts/15264261280) · [macOS 原生启动截图](screenshots/native-030.png)。原生截图发现并修复了短窗口侧栏底部溢出和品牌副标题换行；浏览器回归新增 1024×674 原生外壳布局检查。

## 0.3.2 视觉材质与交互反馈

[最终 CI](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46158406119) 通过：29 项核心、16 项前端、3 项扩展逻辑、6 项浏览器测试，生产构建与 macOS 完整应用包校验通过。已实际查看解压应用的原生启动截图，确认模块图标、渐变与主要按钮显示正常。截图不代表所有按钮状态已经通过原生交互验收。

![0.3.2 原生启动](screenshots/native-032.png)

## 0.3.3 按钮简化

[最终 CI](https://github.com/quickwkq/cleanmymac-clone/actions/runs/46398314023) 通过：29 项核心、16 项前端、3 项扩展逻辑、7 项浏览器测试。新增悬停/按住坐标稳定性回归；生产构建、完整包签名、解压启动通过。已查看真实 macOS 启动截图，扫描按钮显示为简洁文字圆形，无旧高光厚边。

![0.3.3 原生启动](screenshots/native-033.png)
