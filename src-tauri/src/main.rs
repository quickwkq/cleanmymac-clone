#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use cleanmac_core::{analysis, catalog, operations, FileRecord, ScanReport};
use serde::Serialize;
use std::{
    collections::HashSet,
    path::PathBuf,
    process::Command,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc, Mutex,
    },
};

#[derive(Clone, Serialize, Default)]
struct ScanResponse {
    session: u64,
    report: ScanReport,
    duplicates: Vec<analysis::DuplicateGroup>,
    similar: Vec<Vec<String>>,
    duplicates_checked: bool,
    similar_checked: bool,
    space: Vec<analysis::SpaceNode>,
}
#[derive(Default)]
struct Session {
    result: ScanResponse,
    plan: Option<(u64, Vec<FileRecord>)>,
}
#[derive(Default)]
struct Engine {
    session: Mutex<Session>,
    cancel: AtomicBool,
    busy: AtomicBool,
    sequence: AtomicU64,
}
struct Busy(Arc<Engine>);
impl Drop for Busy {
    fn drop(&mut self) {
        self.0.busy.store(false, Ordering::SeqCst);
    }
}
fn enter(engine: &Arc<Engine>) -> Result<Busy, String> {
    engine
        .busy
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .map_err(|_| "另一项操作正在进行")?;
    Ok(Busy(engine.clone()))
}
fn home() -> Result<PathBuf, String> {
    dirs::home_dir()
        .ok_or("找不到用户目录".into())
        .and_then(|p| p.canonicalize().map_err(|e| e.to_string()))
}
fn history_path() -> Result<PathBuf, String> {
    Ok(home()?.join("Library/Application Support/CleanMac/activity.json"))
}

#[tauri::command]
async fn scan_module(
    engine: tauri::State<'_, Arc<Engine>>,
    module: String,
    path: Option<String>,
) -> Result<ScanResponse, String> {
    let engine = engine.inner().clone();
    let guard = enter(&engine)?;
    engine.cancel.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        let home = home()?;
        let mut output = ScanResponse::default();
        let root = if let Some(path) = path {
            PathBuf::from(path)
                .canonicalize()
                .map_err(|e| e.to_string())?
        } else {
            home.join("Downloads")
        };
        match module.as_str() {
            "smart" => {
                for rule in ["cache", "logs", "downloads"] {
                    match catalog::scan_rule(&home, rule, &engine.cancel) {
                        Ok(mut report) => {
                            output.report.files.append(&mut report.files);
                            output.report.issues.append(&mut report.issues);
                            output.report.truncated |= report.truncated;
                            output.report.cancelled |= report.cancelled;
                        }
                        Err(e) => output.report.issues.push(format!("{rule}: {e}")),
                    }
                    if engine.cancel.load(Ordering::SeqCst) {
                        break;
                    }
                }
                output.report.issues.push(
                    "智能检查目前覆盖缓存、日志和下载文件；未执行恶意软件检查、更新或系统维护。"
                        .into(),
                );
            }
            "applications" => {
                for app in catalog::applications(
                    &[PathBuf::from("/Applications"), home.join("Applications")],
                    &home,
                )? {
                    let parent = app.path.parent().ok_or("无效应用路径")?;
                    match FileRecord::capture(&app.path, parent, &app.bundle_id) {
                        Ok(mut file) => {
                            file.name = format!("{} {}", app.name, app.version);
                            output.report.files.push(file);
                        }
                        Err(e) => output.report.issues.push(e),
                    }
                    for path in app.related {
                        match FileRecord::capture(&path, &home, &app.bundle_id) {
                            Ok(file) => output.report.files.push(file),
                            Err(e) => output.report.issues.push(e),
                        }
                    }
                }
            }
            "files" | "duplicates" | "similar" | "space" => {
                output.report =
                    cleanmac_core::scan(&root, "files", false, 100_000, &engine.cancel)?;
            }
            rule => {
                output.report = catalog::scan_rule(&home, rule, &engine.cancel)?;
            }
        }
        if (module == "duplicates" || module == "smart") && !output.report.cancelled {
            let report = analysis::duplicates(&output.report.files, &engine.cancel)?;
            output.duplicates = report.groups;
            output.report.issues.extend(report.issues);
            output.duplicates_checked = true;
        }
        if module == "similar" {
            output.similar_checked = true;
            let mut hashes: Vec<(u64, String)> = vec![];
            for file in &output.report.files {
                if engine.cancel.load(Ordering::SeqCst) {
                    output.report.cancelled = true;
                    break;
                }
                if !["png", "jpg", "jpeg", "webp"].contains(
                    &file
                        .path
                        .extension()
                        .and_then(|v| v.to_str())
                        .unwrap_or("")
                        .to_lowercase()
                        .as_str(),
                ) {
                    continue;
                }
                if hashes.len() >= 2000 {
                    output.report.truncated = true;
                    break;
                }
                match analysis::image_hash(&file.path) {
                    Ok(hash) => hashes.push((hash, file.id.clone())),
                    Err(e) => output.report.issues.push(format!("{}: {e}", file.name)),
                }
            }
            let mut used = HashSet::new();
            for i in 0..hashes.len() {
                if used.contains(&i) {
                    continue;
                }
                let mut group = vec![hashes[i].1.clone()];
                for j in i + 1..hashes.len() {
                    if !used.contains(&j) && analysis::hash_distance(hashes[i].0, hashes[j].0) <= 6
                    {
                        used.insert(j);
                        group.push(hashes[j].1.clone());
                    }
                }
                if group.len() > 1 {
                    output.similar.push(group);
                }
            }
        }
        output.space = analysis::space_map(&root, &output.report.files);
        output.session = engine.sequence.fetch_add(1, Ordering::SeqCst) + 1;
        *engine.session.lock().map_err(|e| e.to_string())? = Session {
            result: output.clone(),
            plan: None,
        };
        Ok(output)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn cancel_scan(engine: tauri::State<'_, Arc<Engine>>) {
    engine.cancel.store(true, Ordering::SeqCst);
}

#[derive(Serialize)]
struct PlanResponse {
    token: u64,
    files: Vec<FileRecord>,
}
#[tauri::command]
fn prepare_trash(
    engine: tauri::State<'_, Arc<Engine>>,
    session: u64,
    ids: Vec<String>,
) -> Result<PlanResponse, String> {
    let _guard = enter(engine.inner())?;
    let mut state = engine.session.lock().map_err(|e| e.to_string())?;
    if state.result.session != session {
        return Err("扫描结果已过期".into());
    }
    operations::preserve_duplicate_copy(&state.result.duplicates, &ids)?;
    let files = operations::plan(&state.result.report.files, &ids, &home()?)?;
    let token = engine.sequence.fetch_add(1, Ordering::SeqCst) + 1;
    state.plan = Some((token, files.clone()));
    Ok(PlanResponse { token, files })
}
#[tauri::command]
async fn commit_trash(
    engine: tauri::State<'_, Arc<Engine>>,
    token: u64,
) -> Result<Vec<operations::ActivityEvent>, String> {
    let engine = engine.inner().clone();
    let guard = enter(&engine)?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        let mut state = engine.session.lock().map_err(|e| e.to_string())?;
        let (expected, files) = state.plan.take().ok_or("没有待确认的清理计划")?;
        if token != expected {
            return Err("清理计划已过期".into());
        }
        let history = history_path()?;
        operations::read_history(&history)?;
        // Running app bundles and their related resources are refused together.
        let processes = Command::new("/bin/ps")
            .args(["-axo", "command="])
            .output()
            .map_err(|e| e.to_string())?;
        if !processes.status.success() {
            return Err("无法检查运行中的应用，请稍后重试".into());
        }
        let running = String::from_utf8_lossy(&processes.stdout);
        for app in state
            .result
            .report
            .files
            .iter()
            .filter(|f| f.path.extension().and_then(|s| s.to_str()) == Some("app"))
        {
            if files.iter().any(|f| f.category == app.category)
                && running.contains(&app.path.to_string_lossy().to_string())
            {
                return Err(format!("请先退出 {}", app.name));
            }
        }
        let events = operations::execute(&files, &home()?, |path| {
            trash::delete(path).map_err(|e| e.to_string())
        });
        let moved: HashSet<_> = events
            .iter()
            .filter(|e| e.success)
            .map(|e| e.path.clone())
            .collect();
        state
            .result
            .report
            .files
            .retain(|f| !moved.contains(&f.path));
        for group in &mut state.result.duplicates {
            group.ids.retain(|id| !moved.contains(&PathBuf::from(id)));
        }
        if let Err(e) = operations::save_history(&history, &events) {
            return Err(format!(
                "文件操作已执行，但历史保存失败：{e}。请在 Finder 废纸篓检查结果并重新扫描。"
            ));
        }
        Ok(events)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn activity() -> Result<Vec<operations::ActivityEvent>, String> {
    operations::read_history(&history_path()?)
}
#[tauri::command]
fn cleanup_rules() -> Vec<catalog::Rule> {
    catalog::rules()
}
#[tauri::command]
fn background_items() -> Result<Vec<catalog::LaunchItem>, String> {
    Ok(catalog::launch_items(&[
        home()?.join("Library/LaunchAgents"),
        PathBuf::from("/Library/LaunchAgents"),
        PathBuf::from("/Library/LaunchDaemons"),
    ]))
}
#[tauri::command]
fn reveal_file(engine: tauri::State<'_, Arc<Engine>>, id: String) -> Result<(), String> {
    let state = engine.session.lock().map_err(|e| e.to_string())?;
    let file = state
        .result
        .report
        .files
        .iter()
        .find(|f| f.id == id)
        .ok_or("未知项目")?;
    Command::new("/usr/bin/open")
        .arg("-R")
        .arg(&file.path)
        .status()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn run_maintenance(
    engine: tauri::State<'_, Arc<Engine>>,
    id: String,
) -> Result<String, String> {
    let script = operations::maintenance_script(&id)?.to_string();
    let guard = enter(engine.inner())?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        output(Command::new("/usr/bin/osascript").args(["-e", &script]))
    })
    .await
    .map_err(|e| e.to_string())?
}
fn output(command: &mut Command) -> Result<String, String> {
    let result = command.output().map_err(|e| e.to_string())?;
    let stdout = String::from_utf8_lossy(&result.stdout).to_string();
    if result.status.success() {
        Ok(if stdout.trim().is_empty() {
            "任务已执行。".into()
        } else {
            stdout
        })
    } else {
        Err(format!(
            "{}\n{}",
            stdout,
            String::from_utf8_lossy(&result.stderr)
        ))
    }
}
#[tauri::command]
async fn malware_scan(
    engine: tauri::State<'_, Arc<Engine>>,
    path: String,
) -> Result<String, String> {
    let guard = enter(engine.inner())?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        let binary = ["/opt/homebrew/bin/clamscan", "/usr/local/bin/clamscan"]
            .iter()
            .find(|p| std::path::Path::new(p).is_file())
            .ok_or("未安装 ClamAV。请安装并更新病毒库后重试；当前没有完成安全检查。")?;
        let path = PathBuf::from(path)
            .canonicalize()
            .map_err(|e| e.to_string())?;
        let result = Command::new(binary)
            .args(["--recursive", "--infected", "--no-summary", "--"])
            .arg(path)
            .output()
            .map_err(|e| e.to_string())?;
        let report = format!(
            "{}\n{}",
            String::from_utf8_lossy(&result.stdout),
            String::from_utf8_lossy(&result.stderr)
        );
        match result.status.code() {
            Some(0) => Ok(format!(
                "本次 ClamAV 扫描未检出威胁；不代表设备完全安全。\n{report}"
            )),
            Some(1) => Ok(format!(
                "ClamAV 报告疑似威胁，请核实；本工具尚不自动隔离。\n{report}"
            )),
            _ => Err(format!("扫描未完成：{report}")),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn check_updates() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let brew = ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"]
            .iter()
            .find(|p| std::path::Path::new(p).is_file())
            .ok_or("未找到 Homebrew；此入口仅检查通过 Homebrew 管理的应用。")?;
        output(Command::new(brew).args(["outdated", "--cask", "--greedy", "--json=v2"]))
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
fn open_settings(section: String) -> Result<(), String> {
    let url = match section.as_str() {
        "privacy" => "x-apple.systempreferences:com.apple.preference.security?Privacy",
        "login" => "x-apple.systempreferences:com.apple.LoginItems-Settings.extension",
        "updates" => "x-apple.systempreferences:com.apple.Software-Update-Settings.extension",
        _ => return Err("未知设置页面".into()),
    };
    let status = Command::new("/usr/bin/open")
        .arg(url)
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("无法打开系统设置".into())
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Arc::new(Engine::default()))
        .invoke_handler(tauri::generate_handler![
            scan_module,
            cancel_scan,
            prepare_trash,
            commit_trash,
            activity,
            cleanup_rules,
            background_items,
            reveal_file,
            run_maintenance,
            malware_scan,
            check_updates,
            open_settings
        ])
        .run(tauri::generate_context!())
        .expect("CleanMac failed to launch");
}
