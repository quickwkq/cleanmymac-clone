use serde::{Deserialize, Serialize};
#[cfg(unix)]
use std::os::unix::fs::MetadataExt;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
    time::UNIX_EPOCH,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileRecord {
    pub id: String,
    pub path: PathBuf,
    pub root: PathBuf,
    pub name: String,
    pub size: u64,
    pub modified_ms: u64,
    pub stamp: String,
    pub inode: u64,
    pub device: u64,
    pub directory: bool,
    pub category: String,
}

impl FileRecord {
    pub fn capture(path: &Path, root: &Path, category: &str) -> Result<Self, String> {
        let root = root.canonicalize().map_err(|e| e.to_string())?;
        // Reject links in every component, including a parent replaced since scanning.
        let path = absolute_without_links(path)?;
        if path == root || !path.starts_with(&root) {
            return Err("超出扫描范围".into());
        }
        let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
        if !meta.is_file() && !meta.is_dir() {
            return Err("不是普通文件或目录".into());
        }
        let modified = meta
            .modified()
            .map_err(|e| e.to_string())?
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();
        #[cfg(unix)]
        let (inode, device) = (meta.ino(), meta.dev());
        #[cfg(not(unix))]
        let (inode, device) = (0, 0);
        Ok(Self {
            id: path.to_string_lossy().into_owned(),
            name: path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            path,
            root,
            size: meta.len(),
            modified_ms: modified.as_millis() as u64,
            stamp: modified.as_nanos().to_string(),
            inode,
            device,
            directory: meta.is_dir(),
            category: category.into(),
        })
    }

    pub fn validate(&self) -> Result<(), String> {
        let current = Self::capture(&self.path, &self.root, &self.category)?;
        if self.inode != current.inode
            || self.device != current.device
            || self.size != current.size
            || self.stamp != current.stamp
            || self.directory != current.directory
        {
            return Err("文件已发生变化，请重新扫描".into());
        }
        Ok(())
    }
}

pub fn absolute_without_links(path: &Path) -> Result<PathBuf, String> {
    if !path.is_absolute() {
        return Err("需要绝对路径".into());
    }
    let mut current = PathBuf::new();
    for component in path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("不允许父目录跳转".into());
        }
        current.push(component);
        let info = fs::symlink_metadata(&current).map_err(|e| e.to_string())?;
        if info.file_type().is_symlink() {
            return Err("不操作符号链接或符号链接下的文件".into());
        }
    }
    Ok(current)
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct ScanReport {
    pub files: Vec<FileRecord>,
    pub issues: Vec<String>,
    pub cancelled: bool,
    pub truncated: bool,
}

pub fn scan(
    root: &Path,
    category: &str,
    include_hidden: bool,
    limit: usize,
    cancel: &AtomicBool,
) -> Result<ScanReport, String> {
    scan_with_settings(
        root,
        category,
        include_hidden,
        limit,
        cancel,
        &crate::settings::Settings::default(),
    )
}

pub fn scan_with_settings(
    root: &Path,
    category: &str,
    include_hidden: bool,
    limit: usize,
    cancel: &AtomicBool,
    settings: &crate::settings::Settings,
) -> Result<ScanReport, String> {
    let root = root
        .canonicalize()
        .map_err(|e| format!("{}: {e}", root.display()))?;
    if !root.is_dir() {
        return Err("请选择文件夹".into());
    }
    let mut result = ScanReport::default();
    let mut stack = vec![root.clone()];
    while let Some(dir) = stack.pop() {
        if settings.excludes(&dir) {
            continue;
        }
        if cancel.load(Ordering::Relaxed) {
            result.cancelled = true;
            break;
        }
        // Revalidate directory before traversal to avoid following replaced links.
        if let Err(e) = absolute_without_links(&dir) {
            result.issues.push(e);
            continue;
        }
        let entries = match fs::read_dir(&dir) {
            Ok(v) => v,
            Err(e) => {
                result.issues.push(format!("{}: {e}", dir.display()));
                continue;
            }
        };
        for entry in entries {
            if cancel.load(Ordering::Relaxed) {
                result.cancelled = true;
                break;
            }
            let entry = match entry {
                Ok(v) => v,
                Err(e) => {
                    result.issues.push(e.to_string());
                    continue;
                }
            };
            let path = entry.path();
            if settings.excludes(&path) {
                continue;
            }
            if !include_hidden && entry.file_name().to_string_lossy().starts_with('.') {
                continue;
            }
            let kind = match entry.file_type() {
                Ok(v) => v,
                Err(e) => {
                    result.issues.push(e.to_string());
                    continue;
                }
            };
            if kind.is_symlink() {
                continue;
            }
            if kind.is_dir() {
                if [
                    "app",
                    "photoslibrary",
                    "bundle",
                    "framework",
                    "backupbundle",
                ]
                .contains(&path.extension().and_then(|s| s.to_str()).unwrap_or(""))
                {
                    continue;
                }
                stack.push(path);
            } else if kind.is_file() {
                if result.files.len() >= limit {
                    result.truncated = true;
                    stack.clear();
                    break;
                }
                match FileRecord::capture(&path, &root, category) {
                    Ok(v) => result.files.push(v),
                    Err(e) => result.issues.push(e),
                }
            }
        }
        if result.cancelled || result.truncated {
            break;
        }
    }
    result
        .files
        .sort_by(|a, b| b.size.cmp(&a.size).then(a.path.cmp(&b.path)));
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    #[test]
    fn ignored_directory_is_not_traversed() {
        let temp = tempdir().unwrap();
        let root = temp.path().canonicalize().unwrap();
        fs::create_dir(root.join("ignored")).unwrap();
        fs::write(root.join("ignored/private"), b"secret").unwrap();
        fs::write(root.join("visible"), b"ok").unwrap();
        let settings = crate::settings::Settings {
            ignored: vec![root.join("ignored")],
        };
        let report = scan_with_settings(
            &root,
            "files",
            true,
            100,
            &AtomicBool::new(false),
            &settings,
        )
        .unwrap();
        assert_eq!(report.files.len(), 1);
        assert_eq!(report.files[0].name, "visible");
    }
    #[test]
    fn scans_real_files_and_omits_hidden_packages_links() {
        let temp = tempdir().unwrap();
        let root = temp.path().canonicalize().unwrap();
        fs::write(root.join("visible"), b"hello").unwrap();
        fs::write(root.join(".hidden"), b"private").unwrap();
        fs::create_dir(root.join("Demo.app")).unwrap();
        fs::write(root.join("Demo.app/binary"), b"app").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(root.join("visible"), root.join("link")).unwrap();
        let result = scan(&root, "files", false, 100, &AtomicBool::new(false)).unwrap();
        assert_eq!(result.files.len(), 1);
        assert_eq!(result.files[0].size, 5);
    }
    #[test]
    fn file_changes_and_parent_links_are_rejected() {
        let temp = tempdir().unwrap();
        let root = temp.path().canonicalize().unwrap();
        let path = root.join("file");
        fs::write(&path, b"before").unwrap();
        let entry = FileRecord::capture(&path, &root, "files").unwrap();
        assert!(entry.validate().is_ok());
        fs::write(&path, b"different").unwrap();
        assert!(entry.validate().is_err());
        assert!(FileRecord::capture(&root, &root, "files").is_err());
        #[cfg(unix)]
        {
            let outside = tempdir().unwrap();
            std::os::unix::fs::symlink(outside.path(), root.join("escape")).unwrap();
            fs::write(outside.path().join("file"), b"outside").unwrap();
            assert!(FileRecord::capture(&root.join("escape/file"), &root, "files").is_err());
        }
    }
    #[test]
    fn cancellation_and_limits_are_reported() {
        let temp = tempdir().unwrap();
        for i in 0..3 {
            fs::write(temp.path().join(i.to_string()), b"x").unwrap();
        }
        assert!(
            scan(temp.path(), "files", false, 1, &AtomicBool::new(false))
                .unwrap()
                .truncated
        );
        assert!(
            scan(temp.path(), "files", false, 100, &AtomicBool::new(true))
                .unwrap()
                .cancelled
        );
    }
}
