use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
};

#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Settings {
    pub ignored: Vec<PathBuf>,
}
impl Settings {
    pub fn load(path: &Path) -> Result<Self, String> {
        if !path.exists() {
            return Ok(Self::default());
        }
        serde_json::from_slice(&fs::read(path).map_err(|e| e.to_string())?)
            .map_err(|e| format!("设置文件无法读取：{e}"))
    }
    pub fn excludes(&self, path: &Path) -> bool {
        self.ignored.iter().any(|p| path.starts_with(p))
    }
    pub fn protects(&self, path: &Path) -> bool {
        self.ignored
            .iter()
            .any(|p| path.starts_with(p) || p.starts_with(path))
    }
    pub fn add(&mut self, path: &Path) -> Result<(), String> {
        let path = path.canonicalize().map_err(|e| e.to_string())?;
        if !self.excludes(&path) {
            self.ignored.retain(|p| !p.starts_with(&path));
            self.ignored.push(path);
            self.ignored.sort();
        }
        Ok(())
    }
    pub fn save(&self, path: &Path) -> Result<(), String> {
        let parent = path.parent().ok_or("设置路径无效")?;
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        let temporary = path.with_extension("pending");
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
                .write_all(&serde_json::to_vec_pretty(self).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())?;
            handle.sync_all().map_err(|e| e.to_string())?;
            fs::rename(&temporary, path).map_err(|e| e.to_string())
        })();
        if result.is_err() {
            let _ = fs::remove_file(&temporary);
        }
        result
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    #[test]
    fn parent_ignore_deduplicates_children_and_persists() {
        let temp = tempdir().unwrap();
        let root = temp.path().canonicalize().unwrap();
        fs::create_dir(root.join("folder")).unwrap();
        fs::write(root.join("folder/file"), "x").unwrap();
        let mut settings = Settings::default();
        settings.add(&root.join("folder/file")).unwrap();
        settings.add(&root.join("folder")).unwrap();
        assert_eq!(settings.ignored.len(), 1);
        assert!(settings.excludes(&root.join("folder/file")));
        assert!(!settings.excludes(&root.join("folder-other")));
        assert!(settings.protects(&root));
        assert!(!settings.excludes(&root));
        let path = root.join("settings.json");
        settings.save(&path).unwrap();
        assert_eq!(Settings::load(&path).unwrap().ignored, settings.ignored);
    }
    #[test]
    fn invalid_settings_do_not_silently_disable_exclusions() {
        let temp = tempdir().unwrap();
        let path = temp.path().join("settings.json");
        fs::write(&path, "invalid").unwrap();
        assert!(Settings::load(&path).is_err());
    }
}
