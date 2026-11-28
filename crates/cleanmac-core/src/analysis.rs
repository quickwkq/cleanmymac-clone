use crate::FileRecord;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    fs::File,
    io::{BufReader, Read},
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};

#[derive(Debug, Clone, Serialize)]
pub struct DuplicateGroup {
    pub ids: Vec<String>,
    pub redundant_bytes: u64,
}
#[derive(Debug, Clone, Serialize, Default)]
pub struct DuplicateReport {
    pub groups: Vec<DuplicateGroup>,
    pub issues: Vec<String>,
}

fn digest(path: &Path, cancel: &AtomicBool) -> Result<Vec<u8>, String> {
    let mut reader = BufReader::new(File::open(path).map_err(|e| e.to_string())?);
    let mut hash = Sha256::new();
    let mut buffer = [0u8; 65536];
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err("已取消".into());
        }
        let n = reader.read(&mut buffer).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hash.update(&buffer[..n]);
    }
    Ok(hash.finalize().to_vec())
}
fn equal(a: &Path, b: &Path, cancel: &AtomicBool) -> Result<bool, String> {
    let mut a = BufReader::new(File::open(a).map_err(|e| e.to_string())?);
    let mut b = BufReader::new(File::open(b).map_err(|e| e.to_string())?);
    let mut lhs = [0u8; 65536];
    let mut rhs = [0u8; 65536];
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err("已取消".into());
        }
        let n = a.read(&mut lhs).map_err(|e| e.to_string())?;
        let m = b.read(&mut rhs).map_err(|e| e.to_string())?;
        if n != m || lhs[..n] != rhs[..m] {
            return Ok(false);
        }
        if n == 0 {
            return Ok(true);
        }
    }
}

pub fn duplicates(files: &[FileRecord], cancel: &AtomicBool) -> Result<DuplicateReport, String> {
    let mut sizes: BTreeMap<u64, Vec<&FileRecord>> = BTreeMap::new();
    let mut seen = HashSet::new();
    for file in files.iter().filter(|f| !f.directory && f.size > 0) {
        if file.inode != 0 && !seen.insert((file.device, file.inode)) {
            continue;
        }
        sizes.entry(file.size).or_default().push(file);
    }
    let mut report = DuplicateReport::default();
    for candidates in sizes.values().filter(|v| v.len() > 1) {
        let mut hashes: BTreeMap<Vec<u8>, Vec<Vec<&FileRecord>>> = BTreeMap::new();
        for file in candidates {
            if cancel.load(Ordering::Relaxed) {
                return Err("已取消".into());
            }
            let result = (|| {
                file.validate()?;
                let hash = digest(&file.path, cancel)?;
                file.validate()?;
                let collisions = hashes.entry(hash).or_default();
                for group in collisions.iter_mut() {
                    group[0].validate()?;
                    if equal(&file.path, &group[0].path, cancel)? {
                        group.push(file);
                        return Ok::<(), String>(());
                    }
                }
                collisions.push(vec![file]);
                Ok(())
            })();
            if let Err(e) = result {
                report.issues.push(format!("{}: {e}", file.path.display()));
            }
        }
        for groups in hashes.values() {
            for group in groups.iter().filter(|g| g.len() > 1) {
                report.groups.push(DuplicateGroup {
                    ids: group.iter().map(|f| f.id.clone()).collect(),
                    redundant_bytes: group[0].size * (group.len() as u64 - 1),
                });
            }
        }
    }
    report
        .groups
        .sort_by_key(|g| std::cmp::Reverse(g.redundant_bytes));
    Ok(report)
}

#[derive(Debug, Clone, Serialize)]
pub struct SpaceNode {
    pub path: PathBuf,
    pub name: String,
    pub size: u64,
    pub count: usize,
}
pub fn space_map(root: &Path, files: &[FileRecord]) -> Vec<SpaceNode> {
    let mut nodes: BTreeMap<PathBuf, SpaceNode> = BTreeMap::new();
    for file in files {
        if let Ok(relative) = file.path.strip_prefix(root) {
            if let Some(first) = relative.components().next() {
                let path = root.join(first);
                let name = first.as_os_str().to_string_lossy().into_owned();
                let node = nodes.entry(path.clone()).or_insert(SpaceNode {
                    path,
                    name,
                    size: 0,
                    count: 0,
                });
                node.size += file.size;
                node.count += 1;
            }
        }
    }
    let mut nodes: Vec<_> = nodes.into_values().collect();
    nodes.sort_by_key(|n| std::cmp::Reverse(n.size));
    nodes
}

pub fn image_hash(path: &Path) -> Result<u64, String> {
    let mut reader = image::ImageReader::open(path)
        .map_err(|e| e.to_string())?
        .with_guessed_format()
        .map_err(|e| e.to_string())?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(16000);
    limits.max_image_height = Some(16000);
    limits.max_alloc = Some(128 * 1024 * 1024);
    reader.limits(limits);
    let image = reader
        .decode()
        .map_err(|e| e.to_string())?
        .resize_exact(9, 8, image::imageops::FilterType::Triangle)
        .into_luma8();
    let mut hash = 0u64;
    for y in 0..8 {
        for x in 0..8 {
            if image.get_pixel(x, y)[0] > image.get_pixel(x + 1, y)[0] {
                hash |= 1 << (y * 8 + x);
            }
        }
    }
    Ok(hash)
}
pub fn hash_distance(a: u64, b: u64) -> u32 {
    (a ^ b).count_ones()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scan;
    use std::fs;
    use tempfile::tempdir;
    #[test]
    fn duplicate_detection_compares_content_and_excludes_hardlinks() {
        let tmp = tempdir().unwrap();
        fs::write(tmp.path().join("a"), b"same").unwrap();
        fs::write(tmp.path().join("b"), b"same").unwrap();
        fs::write(tmp.path().join("c"), b"diff").unwrap();
        fs::hard_link(tmp.path().join("a"), tmp.path().join("hardlink")).unwrap();
        let files = scan(tmp.path(), "files", false, 100, &AtomicBool::new(false))
            .unwrap()
            .files;
        let groups = duplicates(&files, &AtomicBool::new(false)).unwrap();
        assert_eq!(groups.groups.len(), 1);
        assert_eq!(groups.groups[0].ids.len(), 2);
        assert_eq!(groups.groups[0].redundant_bytes, 4);
    }
    #[test]
    fn duplicate_scan_reports_deleted_input() {
        let tmp = tempdir().unwrap();
        for name in ["a", "b"] {
            fs::write(tmp.path().join(name), b"same").unwrap();
        }
        let files = scan(tmp.path(), "files", false, 100, &AtomicBool::new(false))
            .unwrap()
            .files;
        fs::remove_file(tmp.path().join("a")).unwrap();
        let report = duplicates(&files, &AtomicBool::new(false)).unwrap();
        assert_eq!(report.issues.len(), 1);
        assert!(report.groups.is_empty());
    }
    #[test]
    fn space_map_aggregates_direct_children() {
        let tmp = tempdir().unwrap();
        fs::create_dir(tmp.path().join("dir")).unwrap();
        fs::write(tmp.path().join("dir/a"), b"abc").unwrap();
        fs::write(tmp.path().join("dir/b"), b"defg").unwrap();
        let files = scan(tmp.path(), "files", false, 100, &AtomicBool::new(false))
            .unwrap()
            .files;
        let nodes = space_map(&tmp.path().canonicalize().unwrap(), &files);
        assert_eq!(nodes.len(), 1);
        assert_eq!(nodes[0].size, 7);
        assert_eq!(nodes[0].count, 2);
    }
    #[test]
    fn image_comparison_is_bounded() {
        assert_eq!(hash_distance(0, u64::MAX), 64);
        assert_eq!(hash_distance(123, 123), 0);
        let tmp = tempdir().unwrap();
        let path = tmp.path().join("sample.png");
        image::GrayImage::from_fn(18, 16, |x, _| image::Luma([(255 - x * 10) as u8]))
            .save(&path)
            .unwrap();
        assert_eq!(image_hash(&path).unwrap(), u64::MAX);
        fs::write(&path, b"invalid image").unwrap();
        assert!(image_hash(&path).is_err());
    }
}
