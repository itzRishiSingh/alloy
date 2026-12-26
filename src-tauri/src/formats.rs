use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Exact event name emitted to the frontend during conversions.
pub const PROGRESS_EVENT: &str = "alloy://progress";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentStatus {
    pub is_tauri: bool,
    pub ffmpeg_found: bool,
    pub ffmpeg_path: Option<String>,
    pub ffmpeg_version: Option<String>,
    pub pdf_engine_found: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TuningOptions {
    #[serde(default = "default_image_quality")]
    pub image_quality: u8,
    #[serde(default)]
    pub max_width: Option<u32>,
    #[serde(default = "default_audio_bitrate")]
    pub audio_bitrate: String,
    #[serde(default = "default_video_crf")]
    pub video_crf: u8,
    #[serde(default = "default_video_resolution")]
    pub video_resolution: String,
    #[serde(default = "default_mp3_to_mp4_mode")]
    pub mp3_to_mp4_mode: String,
    #[serde(default)]
    pub cover_art_path: Option<String>,
    #[serde(default = "default_background_color")]
    pub background_color: String,
    #[serde(default = "default_pdf_dpi")]
    pub pdf_dpi: u32,
    #[serde(default = "default_pdf_page_range")]
    pub pdf_page_range: String,
    #[serde(default)]
    pub merge_to_pdf: bool,
}

impl Default for TuningOptions {
    fn default() -> Self {
        Self {
            image_quality: default_image_quality(),
            max_width: None,
            audio_bitrate: default_audio_bitrate(),
            video_crf: default_video_crf(),
            video_resolution: default_video_resolution(),
            mp3_to_mp4_mode: default_mp3_to_mp4_mode(),
            cover_art_path: None,
            background_color: default_background_color(),
            pdf_dpi: default_pdf_dpi(),
            pdf_page_range: default_pdf_page_range(),
            merge_to_pdf: false,
        }
    }
}

fn default_image_quality() -> u8 {
    90
}
fn default_audio_bitrate() -> String {
    "192k".to_string()
}
fn default_video_crf() -> u8 {
    23
}
fn default_video_resolution() -> String {
    "original".to_string()
}
fn default_mp3_to_mp4_mode() -> String {
    "black".to_string()
}
fn default_background_color() -> String {
    "#000000".to_string()
}
fn default_pdf_dpi() -> u32 {
    200
}
fn default_pdf_page_range() -> String {
    "all".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertRequest {
    pub id: String,
    pub input_path: String,
    pub target_format: String,
    #[serde(default)]
    pub output_dir: Option<String>,
    #[serde(default)]
    pub options: TuningOptions,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertResult {
    pub id: String,
    pub success: bool,
    pub output_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_paths: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

impl ConvertResult {
    pub fn ok(id: String, output_path: PathBuf) -> Self {
        let output_size = std::fs::metadata(&output_path).ok().map(|m| m.len());
        Self {
            id,
            success: true,
            output_path: Some(output_path.to_string_lossy().into_owned()),
            output_paths: None,
            output_size,
            error: None,
        }
    }

    pub fn ok_multi(id: String, paths: Vec<PathBuf>) -> Self {
        let total_size: u64 = paths
            .iter()
            .filter_map(|p| std::fs::metadata(p).ok().map(|m| m.len()))
            .sum();
        let primary = paths.first().map(|p| p.to_string_lossy().into_owned());
        let all = paths
            .into_iter()
            .map(|p| p.to_string_lossy().into_owned())
            .collect();
        Self {
            id,
            success: true,
            output_path: primary,
            output_paths: Some(all),
            output_size: Some(total_size),
            error: None,
        }
    }

    pub fn err(id: String, message: impl Into<String>) -> Self {
        Self {
            id,
            success: false,
            output_path: None,
            output_paths: None,
            output_size: None,
            error: Some(message.into()),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    pub id: String,
    pub progress: f64,
    pub stage: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub eta_seconds: Option<f64>,
}

impl ProgressEvent {
    pub fn new(id: &str, progress: f64, stage: impl Into<String>, eta_seconds: Option<f64>) -> Self {
        Self {
            id: id.to_string(),
            progress: progress.clamp(0.0, 100.0),
            stage: stage.into(),
            eta_seconds,
        }
    }
}

/// Normalizes a format/extension string to lowercase without leading dot.
pub fn normalize_ext(ext: &str) -> String {
    let clean = ext.trim().trim_start_matches('.').to_ascii_lowercase();
    if clean == "jpeg" {
        "jpg".to_string()
    } else {
        clean
    }
}

pub fn file_ext(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .map(normalize_ext)
        .unwrap_or_default()
}

pub fn is_image_ext(ext: &str) -> bool {
    matches!(
        normalize_ext(ext).as_str(),
        "png" | "jpg" | "webp" | "gif" | "bmp" | "tiff" | "tif" | "ico"
    )
}

pub fn is_audio_ext(ext: &str) -> bool {
    matches!(normalize_ext(ext).as_str(), "mp3" | "wav" | "flac" | "m4a")
}

pub fn is_video_ext(ext: &str) -> bool {
    matches!(normalize_ext(ext).as_str(), "mp4" | "mkv" | "mov" | "webm")
}

pub fn is_media_ext(ext: &str) -> bool {
    is_audio_ext(ext) || is_video_ext(ext)
}

pub fn is_pdf_ext(ext: &str) -> bool {
    normalize_ext(ext) == "pdf"
}

/// Computes a unique output path that never overwrites an existing file.
/// Appends ` (1)`, ` (2)`, etc. before the extension when needed.
pub fn unique_output_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let clean_ext = ext.trim().trim_start_matches('.').to_ascii_lowercase();
    let candidate = dir.join(format!("{}.{}", stem, clean_ext));
    if !candidate.exists() {
        return candidate;
    }

    let mut counter: u32 = 1;
    loop {
        let next = dir.join(format!("{} ({}).{}", stem, counter, clean_ext));
        if !next.exists() {
            return next;
        }
        counter += 1;
    }
}

/// Resolves the output directory from an explicit override or the input file's parent directory.
pub fn resolve_output_dir(input_path: &Path, output_dir: Option<&str>) -> Result<PathBuf, String> {
    if let Some(dir) = output_dir.map(str::trim).filter(|s| !s.is_empty()) {
        let path = PathBuf::from(dir);
        if !path.exists() {
            std::fs::create_dir_all(&path)
                .map_err(|e| format!("Failed to create output directory '{}': {}", dir, e))?;
        }
        return Ok(path);
    }

    input_path
        .parent()
        .map(Path::to_path_buf)
        .ok_or_else(|| format!("Cannot determine parent directory for '{}'", input_path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unique_path_appends_suffix_when_exists() {
        let temp = std::env::temp_dir().join(format!("alloy_test_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&temp).unwrap();

        let p0 = unique_output_path(&temp, "photo", "png");
        assert_eq!(p0.file_name().unwrap(), "photo.png");
        std::fs::write(&p0, b"a").unwrap();

        let p1 = unique_output_path(&temp, "photo", "png");
        assert_eq!(p1.file_name().unwrap(), "photo (1).png");
        std::fs::write(&p1, b"b").unwrap();

        let p2 = unique_output_path(&temp, "photo", "png");
        assert_eq!(p2.file_name().unwrap(), "photo (2).png");

        let _ = std::fs::remove_dir_all(&temp);
    }
}
