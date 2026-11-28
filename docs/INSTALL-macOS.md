# macOS 开发版安装

适用：CleanMac 0.2.1 起的 Apple Silicon（M 系列）开发包。

## 安装

1. 从本仓库成功的 Actions 构建下载 `CleanMac-macOS-arm64-dev`，解压外层 artifact。
2. 可在包含 `CleanMac-macOS.zip` 和 `SHA256SUMS` 的目录运行 `shasum -a 256 -c SHA256SUMS` 核对下载是否完整。
3. 解压内部的 `CleanMac-macOS.zip`，将 `CleanMac.app` 放入“应用程序”，替换旧的 0.2.0 开发版。
4. 尝试打开一次。因为开发版尚无 Developer ID 签名和 Apple 公证，macOS 仍可能提示无法验证开发者或安全性。先关闭提示（新版系统可点“完成”），确认来源后，打开“系统设置 → 隐私与安全性”，向下滚到“安全性”，找到 CleanMac 的阻止提示并点“仍要打开”，按系统提示确认。这是对该应用的单独允许。

完整应用包的临时签名（ad-hoc）只验证包的完整性，不代表 Apple 认证。是否允许打开由你的 Mac 决定。如果系统没有“仍要打开”选项，或新版本仍显示“已损坏”，请提供 macOS 版本和下列只读检查结果，不要关闭系统安全保护：

```sh
/usr/bin/codesign --verify --deep --strict --verbose=2 "/Applications/CleanMac.app"
/usr/bin/codesign -dv --verbose=4 "/Applications/CleanMac.app"
```

也可按 README 在自己的 Mac 上从源码构建。企业管理策略可能不允许运行此类开发包。

## 0.2.0 的“已损坏”问题

旧包只带有链接器给可执行文件生成的签名，没有正确绑定 `Info.plist` 和应用资源。实际下载解压后验证报错：

```text
code has no resources but signature indicates they must be present
```

0.2.1 修复为打包时对完整应用签名，CI 验证压缩前、解压后、重命名为 `CleanMac 2.app` 后的签名与启动，并确认修改 `Info.plist` 会使验签失败。旧包的“已损坏”与新包的“未经 Apple 公证”是两种不同问题；公证发布仍未完成。
