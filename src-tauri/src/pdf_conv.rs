use crate::formats::{
    normalize_ext, resolve_output_dir, unique_output_path, ProgressEvent, TuningOptions,
    PROGRESS_EVENT,
};
use crate::JobControl;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::process::Command;
use tokio::sync::Mutex;

#[derive(Debug, Clone)]
pub enum PdfEngine {
    Pdftoppm(PathBuf),
    ImageMagick(PathBuf),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PageRange {
    All,
    Ranges(Vec<(u32, u32)>),
}

/// Detects an installed local PDF rasterizer (`pdftoppm` or ImageMagick `magick`).
pub fn detect_pdf_engine() -> Option<PdfEngine> {
    if let Some(p) = find_binary("pdftoppm", &common_pdftoppm_paths()) {
        return Some(PdfEngine::Pdftoppm(p));
    }
    if let Some(p) = find_binary("magick", &common_magick_paths()) {
        return Some(PdfEngine::ImageMagick(p));
    }
    None
}

pub fn pdf_engine_available() -> bool {
    detect_pdf_engine().is_some()
}

/// Parses a page range specification such as `"all"`, `""`, `"2"`, `"1-3"`, or `"1-3,5,7-9"`.
pub fn parse_page_range(spec: &str) -> Result<PageRange, String> {
    let trimmed = spec.trim().to_ascii_lowercase();
    if trimmed.is_empty() || trimmed == "all" {
        return Ok(PageRange::All);
    }

    let mut ranges = Vec::new();
    for part in trimmed.split(',') {
        let token = part.trim();
        if token.is_empty() {
            continue;
        }
        if let Some((start_s, end_s)) = token.split_once('-') {
            let start: u32 = start_s
                .trim()
                .parse()
                .map_err(|_| format!("Invalid page number '{}' in range '{}'", start_s.trim(), spec))?;
            let end: u32 = end_s
                .trim()
                .parse()
                .map_err(|_| format!("Invalid page number '{}' in range '{}'", end_s.trim(), spec))?;
            if start == 0 || end == 0 || start > end {
                return Err(format!("Invalid page range '{}' in '{}'", token, spec));
            }
            ranges.push((start, end));
        } else {
            let page: u32 = token
                .parse()
                .map_err(|_| format!("Invalid page number '{}' in '{}'", token, spec))?;
            if page == 0 {
                return Err("Page numbers must be 1 or greater".to_string());
            }
            ranges.push((page, page));
        }
    }

    if ranges.is_empty() {
        Ok(PageRange::All)
    } else {
        Ok(PageRange::Ranges(ranges))
    }
}

/// Converts PDF pages to PNG or JPG images using `pdftoppm` or ImageMagick `magick`.
pub async fn convert_pdf_to_images(
    app: &AppHandle,
    id: &str,
    input_path: &Path,
    target_format: &str,
    output_dir: Option<&str>,
    options: &TuningOptions,
    job: Arc<Mutex<JobControl>>,
) -> Result<Vec<PathBuf>, String> {
    if !input_path.exists() {
        return Err(format!("Input PDF not found: {}", input_path.display()));
    }

    let target = normalize_ext(target_format);
    if target != "png" && target != "jpg" {
        return Err(format!(
            "PDF export currently supports PNG and JPG targets (got '{}')",
            target_format
        ));
    }

    let engine = detect_pdf_engine().ok_or_else(|| {
        "No local PDF rasterizer found. Install Poppler (pdftoppm) or ImageMagick (magick) to convert PDF pages to images. \
        On Windows: `winget install oschwartz10612.Poppler` or `winget install ImageMagick.ImageMagick`. \
        On macOS: `brew install poppler`. On Linux: `sudo apt install poppler-utils`."
            .to_string()
    })?;

    let range = parse_page_range(&options.pdf_page_range)?;
    let dpi = options.pdf_dpi.clamp(72, 600);
    let out_dir = resolve_output_dir(input_path, output_dir)?;
    let stem = input_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("page");

    let temp_dir = std::env::temp_dir().join(format!("alloy_pdf_{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&temp_dir)
        .map_err(|e| format!("Failed to create temporary workspace: {}", e))?;

    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressEvent::new(id, 10.0, "Rendering PDF pages", None),
    );

    let render_result = match engine {
        PdfEngine::Pdftoppm(bin) => {
            run_pdftoppm(&bin, input_path, &temp_dir, &target, dpi, &range, &job).await
        }
        PdfEngine::ImageMagick(bin) => {
            run_magick(&bin, input_path, &temp_dir, &target, dpi, &range, &job).await
        }
    };

    if let Err(err) = render_result {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(err);
    }

    // Collect rendered page files sorted in natural order
    let mut rendered: Vec<PathBuf> = std::fs::read_dir(&temp_dir)
        .map_err(|e| format!("Failed to read rendered PDF output: {}", e))?
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|p| {
            p.extension()
                .and_then(|e| e.to_str())
                .map(|e| normalize_ext(e) == target)
                .unwrap_or(false)
        })
        .collect();
    rendered.sort();

    if rendered.is_empty() {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err("PDF rasterizer produced no output pages (check page range)".to_string());
    }

    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressEvent::new(id, 85.0, "Saving output images", None),
    );

    let mut final_paths = Vec::with_capacity(rendered.len());
    for (idx, src) in rendered.iter().enumerate() {
        let page_stem = if rendered.len() == 1 {
            stem.to_string()
        } else {
            format!("{}_page_{:03}", stem, idx + 1)
        };
        let dest = unique_output_path(&out_dir, &page_stem, &target);
        std::fs::copy(src, &dest)
            .map_err(|e| format!("Failed to save page image '{}': {}", dest.display(), e))?;
        final_paths.push(dest);
    }

    let _ = std::fs::remove_dir_all(&temp_dir);
    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressEvent::new(id, 100.0, "Complete", Some(0.0)),
    );

    Ok(final_paths)
}

async fn run_pdftoppm(
    bin: &Path,
    input_path: &Path,
    temp_dir: &Path,
    target: &str,
    dpi: u32,
    range: &PageRange,
    job: &Arc<Mutex<JobControl>>,
) -> Result<(), String> {
    let format_flag = if target == "png" { "-png" } else { "-jpeg" };

    let chunks: Vec<Option<(u32, u32)>> = match range {
        PageRange::All => vec![None],
        PageRange::Ranges(r) => r.iter().copied().map(Some).collect(),
    };

    for (idx, chunk) in chunks.iter().enumerate() {
        if job.lock().await.cancelled {
            return Err("Cancelled".to_string());
        }

        let prefix = temp_dir.join(format!("alloy_{:03}", idx));
        let mut cmd = Command::new(bin);
        cmd.arg(format_flag).arg("-r").arg(dpi.to_string());
        if let Some((first, last)) = chunk {
            cmd.arg("-f")
                .arg(first.to_string())
                .arg("-l")
                .arg(last.to_string());
        }
        cmd.arg(input_path).arg(&prefix);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to launch pdftoppm: {}", e))?;
        if let Some(pid) = child.id() {
            job.lock().await.child_pid = Some(pid);
        }

        let status = child
            .wait()
            .await
            .map_err(|e| format!("pdftoppm execution failed: {}", e))?;
        job.lock().await.child_pid = None;

        if job.lock().await.cancelled {
            return Err("Cancelled".to_string());
        }
        if !status.success() {
            return Err(format!("pdftoppm exited with status {}", status));
        }
    }

    Ok(())
}

async fn run_magick(
    bin: &Path,
    input_path: &Path,
    temp_dir: &Path,
    target: &str,
    dpi: u32,
    range: &PageRange,
    job: &Arc<Mutex<JobControl>>,
) -> Result<(), String> {
    if job.lock().await.cancelled {
        return Err("Cancelled".to_string());
    }

    let input_spec = match range {
        PageRange::All => input_path.to_string_lossy().into_owned(),
        PageRange::Ranges(ranges) => {
            // ImageMagick uses 0-based page indices in brackets
            let indices: Vec<String> = ranges
                .iter()
                .map(|(s, e)| {
                    if s == e {
                        format!("{}", s - 1)
                    } else {
                        format!("{}-{}", s - 1, e - 1)
                    }
                })
                .collect();
            format!("{}[{}]", input_path.display(), indices.join(","))
        }
    };

    let output_pattern = temp_dir.join(format!("alloy_%03d.{}", target));
    let mut child = Command::new(bin)
        .arg("-density")
        .arg(dpi.to_string())
        .arg(&input_spec)
        .arg(&output_pattern)
        .spawn()
        .map_err(|e| format!("Failed to launch ImageMagick: {}", e))?;

    if let Some(pid) = child.id() {
        job.lock().await.child_pid = Some(pid);
    }

    let status = child
        .wait()
        .await
        .map_err(|e| format!("ImageMagick execution failed: {}", e))?;
    job.lock().await.child_pid = None;

    if job.lock().await.cancelled {
        return Err("Cancelled".to_string());
    }
    if !status.success() {
        return Err(format!("ImageMagick exited with status {}", status));
    }

    Ok(())
}

fn find_binary(name: &str, extra_paths: &[PathBuf]) -> Option<PathBuf> {
    // Check PATH via `where` (Windows) or `which` (Unix)
    let exe_name = if cfg!(target_os = "windows") {
        format!("{}.exe", name)
    } else {
        name.to_string()
    };

    if let Some(path_env) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_env) {
            let candidate = dir.join(&exe_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    extra_paths.iter().find(|p| p.is_file()).cloned()
}

fn common_pdftoppm_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    #[cfg(target_os = "windows")]
    {
        paths.push(PathBuf::from(r"C:\Program Files\MiKTeX\miktex\bin\x64\pdftoppm.exe"));
        paths.push(PathBuf::from(r"C:\Program Files\poppler\Library\bin\pdftoppm.exe"));
        paths.push(PathBuf::from(r"C:\poppler\Library\bin\pdftoppm.exe"));
    }
    #[cfg(not(target_os = "windows"))]
    {
        paths.push(PathBuf::from("/opt/homebrew/bin/pdftoppm"));
        paths.push(PathBuf::from("/usr/local/bin/pdftoppm"));
        paths.push(PathBuf::from("/usr/bin/pdftoppm"));
    }
    paths
}

fn common_magick_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    #[cfg(target_os = "windows")]
    {
        paths.push(PathBuf::from(r"C:\Program Files\ImageMagick\magick.exe"));
    }
    #[cfg(not(target_os = "windows"))]
    {
        paths.push(PathBuf::from("/opt/homebrew/bin/magick"));
        paths.push(PathBuf::from("/usr/local/bin/magick"));
        paths.push(PathBuf::from("/usr/bin/magick"));
    }
    paths
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_page_ranges() {
        assert_eq!(parse_page_range("all").unwrap(), PageRange::All);
        assert_eq!(parse_page_range("").unwrap(), PageRange::All);
        assert_eq!(
            parse_page_range("1-3, 5, 7-9").unwrap(),
            PageRange::Ranges(vec![(1, 3), (5, 5), (7, 9)])
        );
        assert!(parse_page_range("5-2").is_err());
        assert!(parse_page_range("0").is_err());
    }
}
