use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssetResourceInfo {
    manifest_text: String,
    resources_dir: String,
    manifest_path: String,
    library_dir: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportFilePayload {
    name: String,
    data_base64: String,
}

#[derive(Serialize)]
pub struct WriteExportResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    written: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    existing: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

impl WriteExportResult {
    fn ok(written: Vec<String>) -> Self {
        Self {
            ok: true,
            written: Some(written),
            reason: None,
            existing: None,
            message: None,
        }
    }

    fn exists(existing: Vec<String>) -> Self {
        Self {
            ok: false,
            written: None,
            reason: Some("exists".to_string()),
            existing: Some(existing),
            message: None,
        }
    }

    fn error(message: impl Into<String>) -> Self {
        Self {
            ok: false,
            written: None,
            reason: Some("error".to_string()),
            existing: None,
            message: Some(message.into()),
        }
    }
}

/// 开发时直接使用仓库内的 src-tauri/resources；发布时按 Tauri 的 resource dir 或 exe 同级目录查找。
fn resources_dir(app: &AppHandle) -> Result<PathBuf, String> {
    #[cfg(debug_assertions)]
    {
        let dev = Path::new(env!("CARGO_MANIFEST_DIR")).join("resources");
        if dev.join("assets.ini").is_file() {
            return Ok(dev);
        }
    }

    let mut candidates = Vec::new();
    if let Ok(resource_dir) = app.path().resource_dir() {
        // 兼容资源被复制到 $RESOURCE/resources/ 与 $RESOURCE/ 两种布局。
        candidates.push(resource_dir.join("resources"));
        candidates.push(resource_dir);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            candidates.push(parent.join("resources"));
        }
    }
    candidates
        .into_iter()
        .find(|candidate| candidate.join("assets.ini").is_file())
        .ok_or_else(|| "找不到素材清单 assets.ini，请确认应用资源目录完整".to_string())
}

fn manifest_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(resources_dir(app)?.join("assets.ini"))
}

fn library_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(resources_dir(app)?.join("library"))
}

fn mime_for_file(file: &Path) -> &'static str {
    match file
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.to_ascii_lowercase())
        .as_deref()
    {
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("bmp") => "image/bmp",
        Some("svg") => "image/svg+xml",
        _ => "application/octet-stream",
    }
}

fn atomic_write_file(target: &Path, data: &[u8]) -> Result<(), String> {
    let directory = target
        .parent()
        .ok_or_else(|| "目标路径无效".to_string())?;
    fs::create_dir_all(directory)
        .map_err(|error| format!("无法创建目录 {}：{error}", directory.display()))?;
    let file_name = target
        .file_name()
        .ok_or_else(|| "目标文件名为空".to_string())?
        .to_string_lossy()
        .to_string();
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    let temp = directory.join(format!(
        ".{file_name}.tmp-{}-{stamp}",
        std::process::id()
    ));
    if let Err(error) = fs::write(&temp, data) {
        let _ = fs::remove_file(&temp);
        return Err(format!("无法写入 {file_name}：{error}"));
    }
    if let Err(error) = fs::rename(&temp, target) {
        let message = match error.kind() {
            std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::AlreadyExists => {
                format!("无法写入 {file_name}：文件可能正被其他程序占用")
            }
            _ => format!("无法写入 {file_name}：{error}"),
        };
        let _ = fs::remove_file(&temp);
        return Err(message);
    }
    Ok(())
}

fn is_safe_file_name(name: &str) -> bool {
    if name.is_empty() || name == "." || name == ".." {
        return false;
    }
    if name
        .chars()
        .any(|c| matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0'))
    {
        return false;
    }
    if name.ends_with('.') || name.ends_with(' ') {
        return false;
    }
    let stem = name
        .split('.')
        .next()
        .unwrap_or_default()
        .to_ascii_uppercase();
    !matches!(
        stem.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "COM1" | "COM2" | "COM3" | "COM4" | "COM5" | "COM6" | "COM7" | "COM8" | "COM9" | "LPT1" | "LPT2" | "LPT3" | "LPT4" | "LPT5" | "LPT6" | "LPT7" | "LPT8" | "LPT9"
    )
}

/// 返回素材清单文本与资源目录信息，供渲染器初始化素材库。
#[tauri::command]
pub fn get_asset_manifest(app: AppHandle) -> Result<AssetResourceInfo, String> {
    let resources = resources_dir(&app)?;
    let manifest = manifest_path(&app)?;
    let library = library_dir(&app)?;
    let manifest_text = fs::read_to_string(&manifest)
        .map_err(|_| format!("找不到素材清单：{}", manifest.display()))?;
    Ok(AssetResourceInfo {
        manifest_text,
        resources_dir: resources.to_string_lossy().to_string(),
        manifest_path: manifest.to_string_lossy().to_string(),
        library_dir: library.to_string_lossy().to_string(),
    })
}

/// 读取 library/ 下的图片，返回 data URL。相对路径不允许越出素材库。
#[tauri::command]
pub async fn read_asset(app: AppHandle, relative_path: String) -> Result<String, String> {
    if relative_path.is_empty() {
        return Err("素材路径为空".to_string());
    }
    let normalized = relative_path.replace('\\', "/");
    let relative = Path::new(&normalized);
    if relative
        .components()
        .any(|component| matches!(component, Component::ParentDir | Component::RootDir | Component::Prefix(_)))
    {
        return Err("素材路径必须是素材库内的相对路径".to_string());
    }
    let base = library_dir(&app)?;
    let canonical_base = base
        .canonicalize()
        .map_err(|error| format!("素材库不存在：{error}"))?;
    let target = base.join(relative);
    let canonical_target = target
        .canonicalize()
        .map_err(|_| format!("素材文件不存在：{normalized}"))?;
    if !canonical_target.starts_with(&canonical_base) {
        return Err("素材路径超出素材库范围".to_string());
    }
    let data = fs::read(&canonical_target)
        .map_err(|error| format!("无法读取素材 {normalized}：{error}"))?;
    Ok(format!(
        "data:{};base64,{}",
        mime_for_file(&canonical_target),
        STANDARD.encode(data)
    ))
}

/// 读取用户选择的工程文件，以 base64 传回渲染器；.fmt 本身是二进制 ZIP。
#[tauri::command]
pub async fn read_project_file(file_path: String) -> Result<String, String> {
    if file_path.is_empty() {
        return Err("工程路径为空".to_string());
    }
    let data = fs::read(&file_path).map_err(|error| format!("读取工程文件失败：{error}"))?;
    Ok(STANDARD.encode(data))
}

#[tauri::command]
pub async fn write_project_file(file_path: String, data_base64: String) -> Result<(), String> {
    if file_path.is_empty() {
        return Err("工程路径为空".to_string());
    }
    let data = STANDARD
        .decode(&data_base64)
        .map_err(|error| format!("收到的工程数据无效：{error}"))?;
    atomic_write_file(Path::new(&file_path), &data)
}

/// 导出 SHP/PAL（以及可选 PNG）。先检查同名文件，再逐个原子写入。
#[tauri::command]
pub async fn write_export_files(
    directory: String,
    files: Vec<ExportFilePayload>,
    overwrite: bool,
) -> WriteExportResult {
    if directory.is_empty() {
        return WriteExportResult::error("导出目录为空");
    }
    if files.is_empty() {
        return WriteExportResult::error("没有可导出的文件");
    }
    let directory_path = Path::new(&directory);
    match fs::metadata(directory_path) {
        Ok(metadata) if metadata.is_dir() => {}
        _ => return WriteExportResult::error(format!("导出目录不存在：{directory}")),
    }

    let mut targets = Vec::with_capacity(files.len());
    for file in files {
        if !is_safe_file_name(&file.name) {
            return WriteExportResult::error(format!("文件名无效：{}", file.name));
        }
        let data = match STANDARD.decode(&file.data_base64) {
            Ok(data) => data,
            Err(_) => return WriteExportResult::error(format!("文件数据无效：{}", file.name)),
        };
        let target = directory_path.join(&file.name);
        targets.push((file.name, target, data));
    }

    let existing: Vec<String> = targets
        .iter()
        .filter(|(_, target, _)| target.exists())
        .map(|(name, _, _)| name.clone())
        .collect();
    if !existing.is_empty() && !overwrite {
        return WriteExportResult::exists(existing);
    }

    let mut written = Vec::with_capacity(targets.len());
    for (name, target, data) in &targets {
        if let Err(error) = atomic_write_file(target, data) {
            return WriteExportResult::error(error);
        }
        written.push(name.clone());
    }
    WriteExportResult::ok(written)
}
