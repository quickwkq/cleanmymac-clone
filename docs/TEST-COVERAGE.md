# 逐项测试映射

每项独立列出证据。同一底层测试可以覆盖多个入口，但不等于逐项完成原生验收。无测试的能力明确留空，未实现项不以占位界面测试宣称通过。

具体执行结果及 CI 版本见 [验证记录](VALIDATION.md)。本表与功能状态共同来自 `src/features.json`。

| ID | 自动化测试证据 | 验收范围与缺口 |
| --- | --- | --- |
| smart | [`distinguishes unperformed analysis from zero findings`](../src/App.test.tsx#L92) | 待验收：跨模块真实扫描、取消及每个任务失败的汇总。 |
| cache | [`cache_rule_limits_scope_and_honors_ignored_files`](../crates/cleanmac-core/src/catalog.rs#L290) | 待验收：不同应用的缓存重建、权限不足及退出应用后移入废纸篓。 |
| logs | [`logs_rule_limits_scope_and_honors_ignored_files`](../crates/cleanmac-core/src/catalog.rs#L294) | 待验收：日志权限、正在写入的文件及恢复。 |
| system-cache | 无专项测试 | 未实现，未验收。 |
| xcode | [`xcode_rule_keeps_whole_projects_and_ignored_descendants`](../crates/cleanmac-core/src/catalog.rs#L298)<br>[`archives_rule_keeps_whole_days_and_ignored_descendants`](../crates/cleanmac-core/src/catalog.rs#L302) | 待验收：真实项目重建、归档恢复、运行中 Xcode 提示。 |
| backups | [`backup_rule_keeps_whole_backup_as_one_target`](../crates/cleanmac-core/src/catalog.rs#L358) | 待验收：备份元数据、可恢复性、设备识别和整目录恢复。 |
| ai-cache | [`ai_rule_keeps_whole_models_and_ignored_descendants`](../crates/cleanmac-core/src/catalog.rs#L306) | 待验收：Hugging Face 共享分片、重新下载及运行中模型。 |
| ai-models | 无专项测试 | 未实现，未验收。 |
| broken-login | [`missing_launch_executable_is_reported`](../crates/cleanmac-core/src/catalog.rs#L341) | 待验收：ProgramArguments、多用户启动项及系统实际状态。 |
| preferences | 无专项测试 | 未实现，未验收。 |
| deleted-users | 无专项测试 | 未实现，未验收。 |
| document-versions | 无专项测试 | 未实现，未验收。 |
| languages | 无专项测试 | 未实现，未验收。 |
| universal | 无专项测试 | 未实现，未验收。 |
| mail-attachments | 无专项测试 | 未实现，未验收。 |
| trash-local | 无专项测试 | 未实现，未验收。 |
| trash-external | 无专项测试 | 未实现，未验收。 |
| trash-mail | 无专项测试 | 未实现，未验收。 |
| malware | 无专项测试 | 暂无专项自动化测试，macOS 集成未验收。 |
| quarantine | 无专项测试 | 未实现，未验收。 |
| realtime | 无专项测试 | 未实现，未验收。 |
| privacy-safari | 无专项测试 | 未实现，未验收。 |
| privacy-chrome | 无专项测试 | 未实现，未验收。 |
| privacy-firefox | 无专项测试 | 未实现，未验收。 |
| recent | 无专项测试 | 未实现，未验收。 |
| wifi | 无专项测试 | 未实现，未验收。 |
| permissions | 无专项测试 | 暂无专项自动化测试，macOS 集成未验收。 |
| dns | [`maintenance_rejects_shell_input`](../crates/cleanmac-core/src/operations.rs#L329) | 仅测试固定命令白名单；真实管理员授权、取消、执行后效果未验收。 |
| spotlight | [`maintenance_rejects_shell_input`](../crates/cleanmac-core/src/operations.rs#L329) | 仅测试固定命令白名单；真实管理员授权、取消、执行后效果未验收。 |
| periodic | [`maintenance_rejects_shell_input`](../crates/cleanmac-core/src/operations.rs#L329) | 仅测试固定命令白名单；真实管理员授权、取消、执行后效果未验收。 |
| snapshots | [`maintenance_rejects_shell_input`](../crates/cleanmac-core/src/operations.rs#L329) | 仅测试固定命令白名单；真实管理员授权、取消、执行后效果未验收。 |
| purgeable | 无专项测试 | 未实现，未验收。 |
| ram-release | 无专项测试 | 未实现，未验收。 |
| disk-permissions | 无专项测试 | 未实现，未验收。 |
| mail-speed | 无专项测试 | 未实现，未验收。 |
| login | 无专项测试 | 暂无专项自动化测试，macOS 集成未验收。 |
| background | [`missing_launch_executable_is_reported`](../crates/cleanmac-core/src/catalog.rs#L341) | 测试仅覆盖 plist 缺失路径识别；启停未实现、未验收。 |
| uninstall | [`application_plists_are_parsed_and_system_apps_excluded`](../crates/cleanmac-core/src/catalog.rs#L322)<br>[`exact_related_files_and_traversal_rejection`](../crates/cleanmac-core/src/catalog.rs#L314) | 待验收：运行中应用和辅助进程、应用与关联资源的废纸篓恢复。 |
| orphan | 无专项测试 | 未实现，未验收。 |
| installers | 无专项测试 | 暂无专项自动化测试，macOS 集成未验收。 |
| custom-updates | 无专项测试 | 暂无专项自动化测试，macOS 集成未验收。 |
| sparkle | 无专项测试 | 未实现，未验收。 |
| appstore-update | 无专项测试 | 未实现，未验收。 |
| macos-update | 无专项测试 | 未实现，未验收。 |
| large-old | [`scans_real_files_and_omits_hidden_packages_links`](../crates/cleanmac-core/src/scanner.rs#L250)<br>[`large and old filters respect byte and age boundaries`](../src/App.test.tsx#L111) | 待验收：原生选择器、外置卷、权限拒绝及大数据集性能。 |
| duplicates | [`duplicate_detection_compares_content_and_excludes_hardlinks`](../crates/cleanmac-core/src/analysis.rs#L175)<br>[`duplicate_scan_reports_deleted_input`](../crates/cleanmac-core/src/analysis.rs#L190)<br>[`deleting_all_duplicates_or_last_survivor_is_rejected`](../crates/cleanmac-core/src/operations.rs#L216)<br>[`deleting_duplicate_requires_an_unchanged_surviving_copy`](../crates/cleanmac-core/src/operations.rs#L236)<br>[`bulk selection preserves one duplicate even across pages`](../src/Interactions.test.tsx#L55) | 待验收：原生清理后的最后副本、Finder 恢复及变化中的文件。 |
| similar | [`image_comparison_is_bounded`](../crates/cleanmac-core/src/analysis.rs#L218) | 待验收：照片质量、误匹配及方向变化；未覆盖 HEIC/RAW。 |
| downloads | [`downloads_rule_limits_scope_and_honors_ignored_files`](../crates/cleanmac-core/src/catalog.rs#L310) | 待验收：实际下载目录权限和恢复；下载来源归属未实现。 |
| space | [`space_map_aggregates_direct_children`](../crates/cleanmac-core/src/analysis.rs#L204) | 测试仅覆盖逻辑大小汇总；APFS 独占大小和多级地图未验收。 |
| icloud | 无专项测试 | 未实现，未验收。 |
| gdrive | 无专项测试 | 未实现，未验收。 |
| onedrive | 无专项测试 | 未实现，未验收。 |
| dropbox | 无专项测试 | 未实现，未验收。 |
| email | 无专项测试 | 未实现，未验收。 |
| browser | [`duplicates retain exact URL semantics including fragments`](../browser-extension/logic.test.js#L4)<br>[`close preserves one copy and all protected tabs`](../browser-extension/logic.test.js#L14)<br>[`stale tabs need an observed timestamp and remain protected`](../browser-extension/logic.test.js#L24)<br>[`installed extension confirms closing, retains a duplicate and protects pinned tabs`](../tests/extension.spec.ts#L4) | 纯逻辑及 Chromium 实装的确认/取消、保留副本与固定标签保护已测试；休眠、多窗口、确认期间状态变化和正式 Chrome 实装待验收。 |
| screen | 无专项测试 | 未实现，未验收。 |
| tools | [`tools search and favorites persist while pending actions stay disabled`](../src/Interactions.test.tsx#L129)<br>[`invalid favorite storage recovers to an empty list`](../src/Interactions.test.tsx#L147)<br>[`module artwork, tool search and favorites survive navigation`](../tests/interaction.spec.ts#L155) | 检索、收藏重载、异常存储和未实现入口禁用通过组件/浏览器测试；macOS VoiceOver 及跨设备同步不在此验收范围。 |
| activity | [`partial_failures_are_preserved_in_history`](../crates/cleanmac-core/src/operations.rs#L304) | 测试注入移动函数；真实文件操作后的历史持久化和写入失败待验收。 |
| health | 无专项测试 | 未实现，未验收。 |
| insights | 无专项测试 | 未实现，未验收。 |
| menu-cpu | [`real_system_sample_has_consistent_totals`](../crates/cleanmac-core/src/monitor.rs#L83) | 采样在 Linux/macOS 核心测试中运行；菜单栏、休眠唤醒及采样精度待验收。 |
| menu-ram | [`real_system_sample_has_consistent_totals`](../crates/cleanmac-core/src/monitor.rs#L83) | 总量一致性有测试；内存压力、交换变化和菜单栏显示待验收。 |
| menu-battery | 无专项测试 | 未实现，未验收。 |
| menu-storage | [`real_system_sample_has_consistent_totals`](../crates/cleanmac-core/src/monitor.rs#L83) | 卷容量一致性有测试；热插拔、网络卷及实际 UI 待验收。 |
| menu-network | [`real_system_sample_has_consistent_totals`](../crates/cleanmac-core/src/monitor.rs#L83)<br>[`rates_use_elapsed_time_and_handle_invalid_intervals`](../crates/cleanmac-core/src/monitor.rs#L77) | 速率算法有测试；虚拟网卡重复计数、实际传输比对和休眠待验收。 |
| menu-devices | 无专项测试 | 未实现，未验收。 |
| alerts | 无专项测试 | 未实现，未验收。 |
| ignore | [`parent_ignore_deduplicates_children_and_persists`](../crates/cleanmac-core/src/settings.rs#L67)<br>[`invalid_settings_do_not_silently_disable_exclusions`](../crates/cleanmac-core/src/settings.rs#L85)<br>[`ignored_directory_is_not_traversed`](../crates/cleanmac-core/src/scanner.rs#L228)<br>[`persists ignored selections and invalidates the old review`](../src/App.test.tsx#L148) | 待验收：原生跨次启动、权限变化及忽略列表管理。 |
| billing | 无专项测试 | 不适用。 |
