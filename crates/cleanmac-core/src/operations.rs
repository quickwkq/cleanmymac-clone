use crate::FileRecord;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

pub fn preserve_duplicate_copy(
    groups: &[crate::analysis::DuplicateGroup],
    ids: &[String],
) -> Result<(), String> {
    for group in groups {
        if !group.ids.is_empty() && group.ids.iter().all(|id| ids.contains(id)) {
            return Err("每组重复文件至少保留一份".into());
        }
    }
    Ok(())
}

pub fn validate_retained_copies(
    groups: &[crate::analysis::DuplicateGroup],
    ids: &[String],
    files: &[FileRecord],
) -> Result<(), String> {
    preserve_duplicate_copy(groups, ids)?;
    for group in groups {
        if !group.ids.iter().any(|id| ids.contains(id)) {
            continue;
        }
        let valid = group.ids.iter().filter(|id| !ids.contains(id)).any(|id| {
            files
                .iter()
                .find(|f| &f.id == id)
                .is_some_and(|file| file.validate().is_ok())
        });
        if !valid {
            return Err("要保留的重复副本已丢失或变化，请重新扫描".into());
        }
    }
    Ok(())
}

pub fn protected(path: &Path, home: &Path) -> bool {
    let system = [
        "/System",
        "/Library",
        "/usr",
        "/bin",
        "/sbin",
        "/etc",
        "/private/etc",
        "/private/var/db",
        "/private/var/root",
        "/dev",
        "/proc",
        "/sys",
    ];
    path == Path::new("/")
        || path == home
        || system.iter().any(|p| path.starts_with(p))
        || [
            "Library",
            "Desktop",
            "Documents",
            "Downloads",
            "Pictures",
            "Music",
            "Movies",
            ".Trash",
        ]
        .iter()
        .any(|p| path == home.join(p))
        || [
            "Library/Keychains",
            "Library/Mail",
            "Library/Messages",
            "Library/Accounts",
            "Library/CloudStorage",
            "Library/Mobile Documents",
            "Library/Application Support/com.apple.TCC",
        ]
        .iter()
        .any(|p| path.starts_with(home.join(p)))
}

pub fn plan(
    files: &[FileRecord],
    selected: &[String],
    home: &Path,
) -> Result<Vec<FileRecord>, String> {
    if selected.is_empty() {
        return Err("请选择要处理的项目".into());
    }
    let mut unique = HashSet::new();
    let mut plan = Vec::new();
    for id in selected {
        if !unique.insert(id) {
            continue;
        }
        let file = files
            .iter()
            .find(|f| &f.id == id)
            .ok_or("选中项目不属于当前扫描，请重新扫描")?;
        if protected(&file.path, home) {
            return Err(format!("受保护路径：{}", file.path.display()));
        }
        file.validate()?;
        plan.push(file.clone());
    }
    plan.sort_by_key(|f| f.path.components().count());
    let mut output: Vec<FileRecord> = Vec::new();
    for file in plan {
        if !output
            .iter()
            .any(|parent| parent.directory && file.path.starts_with(&parent.path))
        {
            output.push(file);
        }
    }
    Ok(output)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityEvent {
    pub timestamp_ms: u64,
    pub path: PathBuf,
    pub success: bool,
    pub message: String,
}
pub fn execute(
    plan: &[FileRecord],
    home: &Path,
    mut move_to_trash: impl FnMut(&Path) -> Result<(), String>,
) -> Vec<ActivityEvent> {
    plan.iter()
        .map(|file| {
            let result = if protected(&file.path, home) {
                Err("受保护路径".into())
            } else {
                file.validate().and_then(|_| move_to_trash(&file.path))
            };
            ActivityEvent {
                timestamp_ms: now_ms(),
                path: file.path.clone(),
                success: result.is_ok(),
                message: match result {
                    Ok(()) => "已移到废纸篓；可在 Finder 中恢复".into(),
                    Err(e) => e,
                },
            }
        })
        .collect()
}
pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

pub fn read_history(path: &Path) -> Result<Vec<ActivityEvent>, String> {
    if !path.exists() {
        return Ok(Vec::new());
    }
    serde_json::from_slice(&fs::read(path).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}
pub fn save_history(path: &Path, events: &[ActivityEvent]) -> Result<(), String> {
    let mut all = read_history(path)?;
    all.extend_from_slice(events);
    if all.len() > 5000 {
        all.drain(..all.len() - 5000);
    }
    let parent = path.parent().ok_or("无效历史路径")?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    let temporary = path.with_extension("pending");
    // Never follow an existing temporary symlink.
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut handle = options.open(&temporary).map_err(|e| e.to_string())?;
    let result = (|| {
        use std::io::Write;
        handle
            .write_all(&serde_json::to_vec_pretty(&all).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;
        handle.sync_all().map_err(|e| e.to_string())?;
        fs::rename(&temporary, path).map_err(|e| e.to_string())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

pub fn maintenance_script(id: &str) -> Result<&'static str, String> {
    match id {
        "dns" => Ok("do shell script \"/usr/bin/dscacheutil -flushcache && /usr/bin/killall -HUP mDNSResponder\" with administrator privileges"),
        "spotlight" => Ok("do shell script \"/usr/bin/mdutil -E /\" with administrator privileges"),
        "periodic" => Ok("do shell script \"/usr/sbin/periodic daily weekly monthly\" with administrator privileges"),
        "snapshots" => Ok("do shell script \"/usr/bin/tmutil thinlocalsnapshots / 1000000000 1\" with administrator privileges"),
        _ => Err("未知维护任务".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    #[test]
    fn deleting_all_duplicates_or_last_survivor_is_rejected() {
        use crate::analysis::DuplicateGroup;
        let mut group = DuplicateGroup {
            ids: vec!["a".into(), "b".into()],
            redundant_bytes: 4,
        };
        assert!(preserve_duplicate_copy(&[group.clone()], &["a".into()]).is_ok());
        assert!(preserve_duplicate_copy(&[group.clone()], &["a".into(), "b".into()]).is_err());
        group.ids.remove(0);
        assert!(preserve_duplicate_copy(&[group], &["b".into()]).is_err());
        assert!(preserve_duplicate_copy(
            &[DuplicateGroup {
                ids: vec![],
                redundant_bytes: 0
            }],
            &["unrelated".into()]
        )
        .is_ok());
    }
    #[test]
    fn deleting_duplicate_requires_an_unchanged_surviving_copy() {
        let temp = tempdir().unwrap();
        let root = temp.path().canonicalize().unwrap();
        for name in ["a", "b"] {
            fs::write(root.join(name), b"same").unwrap();
        }
        let files: Vec<_> = ["a", "b"]
            .iter()
            .map(|name| FileRecord::capture(&root.join(name), &root, "files").unwrap())
            .collect();
        let groups = vec![crate::analysis::DuplicateGroup {
            ids: files.iter().map(|f| f.id.clone()).collect(),
            redundant_bytes: 4,
        }];
        assert!(validate_retained_copies(&groups, &[files[0].id.clone()], &files).is_ok());
        fs::remove_file(&files[1].path).unwrap();
        assert!(validate_retained_copies(&groups, &[files[0].id.clone()], &files).is_err());
    }
    #[test]
    fn plans_reject_unknown_and_protected_targets() {
        let tmp = tempdir().unwrap();
        let root = tmp.path().canonicalize().unwrap();
        fs::write(root.join("file"), b"x").unwrap();
        let file = FileRecord::capture(&root.join("file"), &root, "files").unwrap();
        assert!(plan(&[file.clone()], &["unknown".into()], &root).is_err());
        assert!(plan(&[file.clone()], &[file.id.clone()], &root).is_ok());
        assert!(protected(Path::new("/System/Library/core"), &root));
        assert!(protected(
            &root.join("Library/Keychains/login.keychain"),
            &root
        ));
        assert!(!protected(&root.join("Library/Caches/app/file"), &root));
    }
    #[test]
    fn execution_revalidates_and_never_calls_move_for_changed_files() {
        let tmp = tempdir().unwrap();
        let root = tmp.path().canonicalize().unwrap();
        let path = root.join("file");
        fs::write(&path, b"before").unwrap();
        let file = FileRecord::capture(&path, &root, "files").unwrap();
        let planned = plan(&[file.clone()], &[file.id.clone()], &root).unwrap();
        fs::write(&path, b"after changes").unwrap();
        let events = execute(&planned, &root, |_| panic!("must not move"));
        assert!(!events[0].success);
        assert!(path.exists());
    }
    #[test]
    fn parent_and_child_are_not_moved_twice() {
        let tmp = tempdir().unwrap();
        let root = tmp.path().canonicalize().unwrap();
        fs::create_dir(root.join("dir")).unwrap();
        fs::write(root.join("dir/file"), b"x").unwrap();
        let files = vec![
            FileRecord::capture(&root.join("dir"), &root, "apps").unwrap(),
            FileRecord::capture(&root.join("dir/file"), &root, "apps").unwrap(),
        ];
        assert_eq!(
            plan(
                &files,
                &files.iter().map(|f| f.id.clone()).collect::<Vec<_>>(),
                &root
            )
            .unwrap()
            .len(),
            1
        );
    }
    #[test]
    fn partial_failures_are_preserved_in_history() {
        let tmp = tempdir().unwrap();
        let root = tmp.path().canonicalize().unwrap();
        fs::write(root.join("a"), b"a").unwrap();
        fs::write(root.join("b"), b"b").unwrap();
        let files: Vec<_> = ["a", "b"]
            .iter()
            .map(|p| FileRecord::capture(&root.join(p), &root, "files").unwrap())
            .collect();
        let events = execute(&files, &root, |p| {
            if p.ends_with("a") {
                Ok(())
            } else {
                Err("permission denied".into())
            }
        });
        assert!(events[0].success);
        assert!(!events[1].success);
        let path = root.join("history.json");
        save_history(&path, &events).unwrap();
        assert_eq!(read_history(&path).unwrap().len(), 2);
        fs::write(&path, "broken").unwrap();
        assert!(save_history(&path, &events).is_err());
    }
    #[test]
    fn maintenance_rejects_shell_input() {
        assert!(maintenance_script("dns; rm -rf /").is_err());
        assert!(maintenance_script("dns")
            .unwrap()
            .contains("administrator privileges"));
    }
}
