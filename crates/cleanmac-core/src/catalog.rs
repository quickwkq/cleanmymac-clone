use crate::{FileRecord, ScanReport};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::atomic::AtomicBool,
};

#[derive(Debug, Clone, Serialize)]
pub struct Rule {
    pub id: &'static str,
    pub name: &'static str,
    pub path: &'static str,
    pub note: &'static str,
    pub whole_children: bool,
}
pub fn rules() -> Vec<Rule> {
    vec![
        Rule {
            id: "cache",
            name: "用户缓存",
            path: "Library/Caches",
            note: "退出相关应用后选择可重新生成的缓存。",
            whole_children: false,
        },
        Rule {
            id: "logs",
            name: "用户日志",
            path: "Library/Logs",
            note: "保留仍需用于故障诊断的日志。",
            whole_children: false,
        },
        Rule {
            id: "xcode",
            name: "Xcode 构建数据",
            path: "Library/Developer/Xcode/DerivedData",
            note: "退出 Xcode；下次编译将重新生成。",
            whole_children: true,
        },
        Rule {
            id: "archives",
            name: "Xcode 归档",
            path: "Library/Developer/Xcode/Archives",
            note: "可能包含发布包和调试符号；确认备份后按整日目录处理。",
            whole_children: true,
        },
        Rule {
            id: "backups",
            name: "iOS 本地备份",
            path: "Library/Application Support/MobileSync/Backup",
            note: "按整个备份处理；可能是设备的唯一恢复副本。",
            whole_children: true,
        },
        Rule {
            id: "downloads",
            name: "下载文件",
            path: "Downloads",
            note: "大文件和旧文件不等于垃圾。",
            whole_children: false,
        },
        Rule {
            id: "ai",
            name: "AI 缓存",
            path: ".cache/huggingface/hub",
            note: "按模型缓存目录处理；会重新下载，退出使用模型的程序。",
            whole_children: true,
        },
    ]
}

pub fn scan_rule(home: &Path, id: &str, cancel: &AtomicBool) -> Result<ScanReport, String> {
    scan_rule_with_settings(home, id, cancel, &crate::settings::Settings::default())
}
pub fn scan_rule_with_settings(
    home: &Path,
    id: &str,
    cancel: &AtomicBool,
    settings: &crate::settings::Settings,
) -> Result<ScanReport, String> {
    let rule = rules()
        .into_iter()
        .find(|r| r.id == id)
        .ok_or("未知清理规则")?;
    let root = home
        .join(rule.path)
        .canonicalize()
        .map_err(|e| e.to_string())?;
    if !root.starts_with(home.canonicalize().map_err(|e| e.to_string())?) {
        return Err("规则路径已重定向到用户目录外".into());
    }
    if !rule.whole_children {
        return crate::scan_with_settings(&root, id, true, 100_000, cancel, settings);
    }
    let mut report = ScanReport::default();
    for entry in fs::read_dir(&root).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if settings.protects(&entry.path()) {
            continue;
        }
        if cancel.load(std::sync::atomic::Ordering::Relaxed) {
            report.cancelled = true;
            break;
        }
        if entry.file_name().to_string_lossy().starts_with('.') {
            continue;
        }
        match FileRecord::capture(&entry.path(), &root, id) {
            Ok(file) => report.files.push(file),
            Err(e) => report.issues.push(e),
        }
    }
    // Directory size is metadata only. UI labels it as a directory, never reclaimed bytes.
    Ok(report)
}

#[derive(Debug, Clone, Serialize)]
pub struct AppRecord {
    pub path: PathBuf,
    pub name: String,
    pub bundle_id: String,
    pub version: String,
    pub related: Vec<PathBuf>,
}
fn identifier_valid(id: &str) -> bool {
    !id.is_empty()
        && id.len() < 256
        && id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
        && !id.starts_with('.')
}
pub fn related_files(home: &Path, id: &str) -> Vec<PathBuf> {
    let Ok(home) = home.canonicalize() else {
        return vec![];
    };
    if !identifier_valid(id) {
        return vec![];
    }
    [
        format!("Library/Caches/{id}"),
        format!("Library/Preferences/{id}.plist"),
        format!("Library/Application Support/{id}"),
        format!("Library/Saved Application State/{id}.savedState"),
    ]
    .iter()
    .map(|p| home.join(p))
    .filter(|p| p.exists() && crate::absolute_without_links(p).is_ok())
    .collect()
}
pub fn applications(roots: &[PathBuf], home: &Path) -> Result<Vec<AppRecord>, String> {
    let mut output = vec![];
    let mut stack = roots.to_vec();
    while let Some(root) = stack.pop() {
        if !root.exists() {
            continue;
        }
        let root = root.canonicalize().map_err(|e| e.to_string())?;
        let children = fs::read_dir(&root).map_err(|e| e.to_string())?;
        for child in children {
            let path = child.map_err(|e| e.to_string())?.path();
            let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
            if !meta.is_dir() || meta.file_type().is_symlink() {
                continue;
            }
            if path.extension().and_then(|s| s.to_str()) != Some("app") {
                stack.push(path);
                continue;
            }
            let Ok(plist) = plist::Value::from_file(path.join("Contents/Info.plist")) else {
                continue;
            };
            let Some(dict) = plist.as_dictionary() else {
                continue;
            };
            let text = |key: &str| {
                dict.get(key)
                    .and_then(|v| v.as_string())
                    .unwrap_or("")
                    .to_string()
            };
            let id = text("CFBundleIdentifier");
            if !identifier_valid(&id) || id.starts_with("com.apple.") {
                continue;
            }
            let mut name = text("CFBundleDisplayName");
            if name.is_empty() {
                name = text("CFBundleName");
            }
            if name.is_empty() {
                name = path
                    .file_stem()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into();
            }
            output.push(AppRecord {
                path,
                name,
                related: related_files(home, &id),
                bundle_id: id,
                version: text("CFBundleShortVersionString"),
            });
        }
    }
    output.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(output)
}

#[derive(Debug, Clone, Serialize)]
pub struct LaunchItem {
    pub path: PathBuf,
    pub label: String,
    pub executable: String,
    pub broken: bool,
}
pub fn launch_items(roots: &[PathBuf]) -> Vec<LaunchItem> {
    let mut output = vec![];
    for root in roots {
        let Ok(entries) = fs::read_dir(root) else {
            continue;
        };
        for entry in entries.flatten() {
            let Ok(plist) = plist::Value::from_file(entry.path()) else {
                continue;
            };
            let Some(dict) = plist.as_dictionary() else {
                continue;
            };
            let Some(label) = dict.get("Label").and_then(|v| v.as_string()) else {
                continue;
            };
            let executable = dict
                .get("Program")
                .and_then(|v| v.as_string())
                .or_else(|| {
                    dict.get("ProgramArguments")
                        .and_then(|v| v.as_array())
                        .and_then(|v| v.first())
                        .and_then(|v| v.as_string())
                })
                .unwrap_or("")
                .to_string();
            let broken = executable.starts_with('/') && !Path::new(&executable).exists();
            output.push(LaunchItem {
                path: entry.path(),
                label: label.into(),
                executable,
                broken,
            });
        }
    }
    output.sort_by(|a, b| a.label.cmp(&b.label));
    output
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    // Each rule gets an independently reported case. The expected path and
    // selection boundary are specified here, not read back from rules().
    fn assert_rule_boundary(id: &str, relative: &str, whole: bool) {
        let tmp = tempdir().unwrap();
        let root = tmp.path().join(relative);
        fs::create_dir_all(root.join("target/nested")).unwrap();
        fs::write(root.join("target/nested/data"), "payload").unwrap();
        fs::write(tmp.path().join("unrelated"), "keep").unwrap();
        let report = scan_rule(tmp.path(), id, &AtomicBool::new(false)).unwrap();
        assert!(report.issues.is_empty());
        assert_eq!(report.files.len(), 1);
        let expected = if whole {
            root.join("target")
        } else {
            root.join("target/nested/data")
        };
        assert_eq!(report.files[0].path, expected.canonicalize().unwrap());
        assert_eq!(report.files[0].directory, whole);
        assert_eq!(fs::read(tmp.path().join("unrelated")).unwrap(), b"keep");
        let mut settings = crate::settings::Settings::default();
        settings.add(&root.join("target/nested/data")).unwrap();
        let ignored =
            scan_rule_with_settings(tmp.path(), id, &AtomicBool::new(false), &settings).unwrap();
        // A whole-directory rule must protect an ignored descendant as well.
        assert!(ignored.files.is_empty());
        let cancelled = scan_rule(tmp.path(), id, &AtomicBool::new(true)).unwrap();
        assert!(cancelled.cancelled);
        assert!(cancelled.files.is_empty());
    }
    #[test]
    fn cache_rule_limits_scope_and_honors_ignored_files() {
        assert_rule_boundary("cache", "Library/Caches", false);
    }
    #[test]
    fn logs_rule_limits_scope_and_honors_ignored_files() {
        assert_rule_boundary("logs", "Library/Logs", false);
    }
    #[test]
    fn xcode_rule_keeps_whole_projects_and_ignored_descendants() {
        assert_rule_boundary("xcode", "Library/Developer/Xcode/DerivedData", true);
    }
    #[test]
    fn archives_rule_keeps_whole_days_and_ignored_descendants() {
        assert_rule_boundary("archives", "Library/Developer/Xcode/Archives", true);
    }
    #[test]
    fn ai_rule_keeps_whole_models_and_ignored_descendants() {
        assert_rule_boundary("ai", ".cache/huggingface/hub", true);
    }
    #[test]
    fn downloads_rule_limits_scope_and_honors_ignored_files() {
        assert_rule_boundary("downloads", "Downloads", false);
    }
    #[test]
    fn exact_related_files_and_traversal_rejection() {
        let tmp = tempdir().unwrap();
        fs::create_dir_all(tmp.path().join("Library/Caches/org.example.app")).unwrap();
        fs::create_dir_all(tmp.path().join("Library/Caches/org.example.app.extra")).unwrap();
        assert_eq!(related_files(tmp.path(), "org.example.app").len(), 1);
        assert!(related_files(tmp.path(), "../../secret").is_empty());
    }
    #[test]
    fn application_plists_are_parsed_and_system_apps_excluded() {
        let tmp = tempdir().unwrap();
        for (name, id) in [
            ("Example", "org.example.app"),
            ("System", "com.apple.system"),
        ] {
            let path = tmp.path().join(format!("{name}.app/Contents"));
            fs::create_dir_all(&path).unwrap();
            let mut dict = plist::Dictionary::new();
            dict.insert("CFBundleIdentifier".into(), plist::Value::String(id.into()));
            plist::Value::Dictionary(dict)
                .to_file_xml(path.join("Info.plist"))
                .unwrap();
        }
        let apps = applications(&[tmp.path().into()], tmp.path()).unwrap();
        assert_eq!(apps.len(), 1);
        assert_eq!(apps[0].name, "Example");
    }
    #[test]
    fn missing_launch_executable_is_reported() {
        let tmp = tempdir().unwrap();
        let mut dict = plist::Dictionary::new();
        dict.insert(
            "Label".into(),
            plist::Value::String("org.example.agent".into()),
        );
        dict.insert(
            "Program".into(),
            plist::Value::String("/nonexistent/example".into()),
        );
        plist::Value::Dictionary(dict)
            .to_file_xml(tmp.path().join("agent.plist"))
            .unwrap();
        assert!(launch_items(&[tmp.path().into()])[0].broken);
    }
    #[test]
    fn backup_rule_keeps_whole_backup_as_one_target() {
        let tmp = tempdir().unwrap();
        let path = tmp
            .path()
            .join("Library/Application Support/MobileSync/Backup/device");
        fs::create_dir_all(&path).unwrap();
        fs::write(path.join("manifest"), "data").unwrap();
        let report = scan_rule(tmp.path(), "backups", &AtomicBool::new(false)).unwrap();
        assert_eq!(report.files.len(), 1);
        assert!(report.files[0].directory);
    }
}
