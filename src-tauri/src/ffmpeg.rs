use crate::formats::{
    file_ext, is_audio_ext, is_video_ext, normalize_ext, resolve_output_dir, unique_output_path,
    ProgressEvent, TuningOptions, PROGRESS_EVENT,
};
use crate::JobControl;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::Mutex;

#[derive(Debug, Clone)]
pub struct FfmpegInfo {
    pub path: PathBuf,
    pub version: Option<String>,
    pub ffprobe_path: Option<PathBuf>,
}

/// Auto-detects the system `ffmpeg` binary via PATH and common OS installation directories.
pub fn detect_ffmpeg() -> Option<FfmpegInfo> {
    let path = find_ffmpeg_binary()?;
    let version = read_ffmpeg_version(&path);
    let ffprobe_path = find_ffprobe_binary(&path);
    Some(FfmpegInfo {
        path,
        version,
        ffprobe_path,
    })
}

fn find_ffmpeg_binary() -> Option<PathBuf> {
    find_in_path("ffmpeg").or_else(|| {
        common_ffmpeg_locations()
            .into_iter()
            .find(|p| p.is_file())
    })
}

fn find_ffprobe_binary(ffmpeg_path: &Path) -> Option<PathBuf> {
    let probe_name = if cfg!(target_os = "windows") {
        "ffprobe.exe"
    } else {
        "ffprobe"
    };

    if let Some(parent) = ffmpeg_path.parent() {
        let sibling = parent.join(probe_name);
        if sibling.is_file() {
            return Some(sibling);
        }
    }
    find_in_path("ffprobe")
}

fn find_in_path(name: &str) -> Option<PathBuf> {
    let exe_name = if cfg!(target_os = "windows") {
        format!("{}.exe", name)
    } else {
        name.to_string()
    };

    let path_env = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_env) {
        let candidate = dir.join(&exe_name);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn common_ffmpeg_locations() -> Vec<PathBuf> {
    let mut locations = Vec::new();
    #[cfg(target_os = "windows")]
    {
        locations.push(PathBuf::from(r"C:\ffmpeg\bin\ffmpeg.exe"));
        locations.push(PathBuf::from(r"C:\Program Files\ffmpeg\bin\ffmpeg.exe"));
        locations.push(PathBuf::from(r"C:\ProgramData\chocolatey\bin\ffmpeg.exe"));
        if let Some(profile) = std::env::var_os("USERPROFILE") {
            let base = PathBuf::from(profile);
            locations.push(base.join(r"scoop\shims\ffmpeg.exe"));
            locations.push(base.join(r"ffmpeg\bin\ffmpeg.exe"));
        }
        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            let links = PathBuf::from(local).join(r"Microsoft\WinGet\Links\ffmpeg.exe");
            locations.push(links);
        }
    }
    #[cfg(target_os = "macos")]
    {
        locations.push(PathBuf::from("/opt/homebrew/bin/ffmpeg"));
        locations.push(PathBuf::from("/usr/local/bin/ffmpeg"));
    }
    #[cfg(target_os = "linux")]
    {
        locations.push(PathBuf::from("/usr/bin/ffmpeg"));
        locations.push(PathBuf::from("/usr/local/bin/ffmpeg"));
        locations.push(PathBuf::from("/snap/bin/ffmpeg"));
    }
    locations
}

fn read_ffmpeg_version(ffmpeg_path: &Path) -> Option<String> {
    let output = std::process::Command::new(ffmpeg_path)
        .arg("-version")
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let first_line = stdout.lines().next()?;
    // Typical: "ffmpeg version 7.1-essentials_build-www.gyan.dev Copyright ..."
    let parts: Vec<&str> = first_line.split_whitespace().collect();
    if parts.len() >= 3 && parts[0].eq_ignore_ascii_case("ffmpeg") && parts[1] == "version" {
        Some(parts[2].to_string())
    } else {
        Some(first_line.trim().to_string())
    }
}

/// Probes total media duration in seconds using `ffprobe`.
pub async fn probe_duration(ffprobe_path: &Path, input_path: &Path) -> Option<f64> {
    let output = Command::new(ffprobe_path)
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
        ])
        .arg(input_path)
        .output()
        .await
        .ok()?;

    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    text.trim().parse::<f64>().ok().filter(|&d| d > 0.0)
}

/// Converts an audio or video file using the system `ffmpeg` binary and streams `alloy://progress`.
pub async fn convert_media(
    app: &AppHandle,
    id: &str,
    input_path: &Path,
    target_format: &str,
    output_dir: Option<&str>,
    options: &TuningOptions,
    job: Arc<Mutex<JobControl>>,
) -> Result<PathBuf, String> {
    if !input_path.exists() {
        return Err(format!("Input file not found: {}", input_path.display()));
    }

    let info = detect_ffmpeg().ok_or_else(|| {
        "FFmpeg was not found on this system. Install FFmpeg to convert audio and video files. \
        On Windows: `winget install Gyan.FFmpeg`. On macOS: `brew install ffmpeg`. On Linux: `sudo apt install ffmpeg`."
            .to_string()
    })?;

    let source_ext = file_ext(input_path);
    let target_ext = normalize_ext(target_format);
    let out_dir = resolve_output_dir(input_path, output_dir)?;
    let stem = input_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("converted");
    let out_path = unique_output_path(&out_dir, stem, &target_ext);

    let duration_secs = if let Some(ref probe) = info.ffprobe_path {
        probe_duration(probe, input_path).await
    } else {
        None
    };

    let args = build_ffmpeg_args(input_path, &out_path, &source_ext, &target_ext, options)?;

    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressEvent::new(id, 0.0, "Starting FFmpeg", None),
    );

    if job.lock().await.cancelled {
        return Err("Cancelled".to_string());
    }

    let mut cmd = Command::new(&info.path);
    cmd.args(&args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .stdin(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start FFmpeg: {}", e))?;

    if let Some(pid) = child.id() {
        job.lock().await.child_pid = Some(pid);
    }

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let started = Instant::now();

    if let Some(out) = stdout {
        let mut lines = BufReader::new(out).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            if job.lock().await.cancelled {
                let _ = child.kill().await;
                let _ = std::fs::remove_file(&out_path);
                return Err("Cancelled".to_string());
            }

            if let Some(val) = line
                .strip_prefix("out_time_us=")
                .or_else(|| line.strip_prefix("out_time_ms="))
            {
                if let (Ok(us), Some(total_secs)) = (val.trim().parse::<f64>(), duration_secs) {
                    if total_secs > 0.0 && us >= 0.0 {
                        let current_secs = us / 1_000_000.0;
                        let pct = ((current_secs / total_secs) * 100.0).clamp(0.0, 99.0);
                        let elapsed = started.elapsed().as_secs_f64();
                        let eta = if pct > 1.0 && elapsed > 0.2 {
                            Some(((elapsed * (100.0 - pct)) / pct).max(0.0))
                        } else {
                            None
                        };
                        let _ = app.emit(
                            PROGRESS_EVENT,
                            ProgressEvent::new(id, pct, "Converting", eta),
                        );
                    }
                }
            } else if line.trim() == "progress=end" {
                let _ = app.emit(
                    PROGRESS_EVENT,
                    ProgressEvent::new(id, 99.0, "Finalizing", Some(0.0)),
                );
            }
        }
    }

    let status = child
        .wait()
        .await
        .map_err(|e| format!("FFmpeg wait error: {}", e))?;
    job.lock().await.child_pid = None;

    if job.lock().await.cancelled {
        let _ = std::fs::remove_file(&out_path);
        return Err("Cancelled".to_string());
    }

    if !status.success() {
        let _ = std::fs::remove_file(&out_path);
        let mut stderr_msg = String::new();
        if let Some(err) = stderr {
            let mut lines = BufReader::new(err).lines();
            let mut collected = Vec::new();
            while let Ok(Some(line)) = lines.next_line().await {
                if !line.trim().is_empty() {
                    collected.push(line);
                }
            }
            stderr_msg = collected
                .into_iter()
                .rev()
                .take(4)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect::<Vec<_>>()
                .join(" | ");
        }
        return Err(if stderr_msg.is_empty() {
            format!("FFmpeg failed with exit status {}", status)
        } else {
            format!("FFmpeg error: {}", stderr_msg)
        });
    }

    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressEvent::new(id, 100.0, "Complete", Some(0.0)),
    );

    Ok(out_path)
}

/// Builds the complete FFmpeg argument list for any supported audio/video conversion.
pub fn build_ffmpeg_args(
    input_path: &Path,
    output_path: &Path,
    source_ext: &str,
    target_ext: &str,
    options: &TuningOptions,
) -> Result<Vec<String>, String> {
    let mut args = vec![
        "-y".to_string(),
        "-nostats".to_string(),
        "-loglevel".to_string(),
        "error".to_string(),
        "-progress".to_string(),
        "pipe:1".to_string(),
    ];

    let input_str = input_path.to_string_lossy().into_owned();
    let output_str = output_path.to_string_lossy().into_owned();
    let bitrate = sanitize_bitrate(&options.audio_bitrate);
    let crf = options.video_crf.clamp(16, 40).to_string();

    // Case 1: Audio -> Video (including MP3 -> MP4 black/color screen or cover art)
    if is_audio_ext(source_ext) && is_video_ext(target_ext) {
        let (width, height) = resolution_dims(&options.video_resolution);
        let color = normalize_ffmpeg_color(&options.background_color);
        let use_cover = options.mp3_to_mp4_mode.eq_ignore_ascii_case("cover")
            && options
                .cover_art_path
                .as_deref()
                .map(|p| Path::new(p).is_file())
                .unwrap_or(false);

        if use_cover {
            let cover = options.cover_art_path.as_deref().unwrap_or_default();
            args.extend([
                "-loop".to_string(),
                "1".to_string(),
                "-i".to_string(),
                cover.to_string(),
                "-i".to_string(),
                input_str,
                "-vf".to_string(),
                format!(
                    "scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color={color}",
                    w = width,
                    h = height,
                    color = color
                ),
            ]);
        } else {
            args.extend([
                "-f".to_string(),
                "lavfi".to_string(),
                "-i".to_string(),
                format!("color=c={}:s={}x{}:r=25", color, width, height),
                "-i".to_string(),
                input_str,
            ]);
        }

        if target_ext == "webm" {
            args.extend([
                "-c:v".to_string(),
                "libvpx-vp9".to_string(),
                "-crf".to_string(),
                crf,
                "-b:v".to_string(),
                "0".to_string(),
                "-c:a".to_string(),
                "libopus".to_string(),
                "-b:a".to_string(),
                bitrate,
            ]);
        } else {
            args.extend([
                "-c:v".to_string(),
                "libx264".to_string(),
                "-tune".to_string(),
                "stillimage".to_string(),
                "-crf".to_string(),
                crf,
                "-pix_fmt".to_string(),
                "yuv420p".to_string(),
                "-c:a".to_string(),
                "aac".to_string(),
                "-b:a".to_string(),
                bitrate,
            ]);
            if target_ext == "mp4" || target_ext == "mov" {
                args.extend(["-movflags".to_string(), "+faststart".to_string()]);
            }
        }

        args.push("-shortest".to_string());
        args.push(output_str);
        return Ok(args);
    }

    // Standard single-input conversion
    args.extend(["-i".to_string(), input_str]);

    // Case 2: Any media -> Audio
    if is_audio_ext(target_ext) {
        args.push("-vn".to_string());
        match target_ext {
            "mp3" => {
                args.extend([
                    "-c:a".to_string(),
                    "libmp3lame".to_string(),
                    "-b:a".to_string(),
                    bitrate,
                ]);
            }
            "wav" => {
                args.extend(["-c:a".to_string(), "pcm_s16le".to_string()]);
            }
            "flac" => {
                args.extend(["-c:a".to_string(), "flac".to_string()]);
            }
            "m4a" => {
                args.extend([
                    "-c:a".to_string(),
                    "aac".to_string(),
                    "-b:a".to_string(),
                    bitrate,
                ]);
            }
            _ => return Err(format!("Unsupported audio target format: {}", target_ext)),
        }
        args.push(output_str);
        return Ok(args);
    }

    // Case 3: Video -> Video
    if is_video_ext(target_ext) {
        if let Some(scale_h) = resolution_height(&options.video_resolution) {
            args.extend(["-vf".to_string(), format!("scale=-2:{}", scale_h)]);
        }

        match target_ext {
            "mp4" | "mov" => {
                args.extend([
                    "-c:v".to_string(),
                    "libx264".to_string(),
                    "-crf".to_string(),
                    crf,
                    "-pix_fmt".to_string(),
                    "yuv420p".to_string(),
                    "-c:a".to_string(),
                    "aac".to_string(),
                    "-b:a".to_string(),
                    bitrate,
                    "-movflags".to_string(),
                    "+faststart".to_string(),
                ]);
            }
            "mkv" => {
                args.extend([
                    "-c:v".to_string(),
                    "libx264".to_string(),
                    "-crf".to_string(),
                    crf,
                    "-c:a".to_string(),
                    "aac".to_string(),
                    "-b:a".to_string(),
                    bitrate,
                ]);
            }
            "webm" => {
                args.extend([
                    "-c:v".to_string(),
                    "libvpx-vp9".to_string(),
                    "-crf".to_string(),
                    crf,
                    "-b:v".to_string(),
                    "0".to_string(),
                    "-c:a".to_string(),
                    "libopus".to_string(),
                    "-b:a".to_string(),
                    bitrate,
                ]);
            }
            _ => return Err(format!("Unsupported video target format: {}", target_ext)),
        }
        args.push(output_str);
        return Ok(args);
    }

    Err(format!(
        "Unsupported FFmpeg conversion: {} -> {}",
        source_ext, target_ext
    ))
}

fn sanitize_bitrate(bitrate: &str) -> String {
    let trimmed = bitrate.trim().to_ascii_lowercase();
    if matches!(trimmed.as_str(), "128k" | "192k" | "256k" | "320k") {
        trimmed
    } else {
        "192k".to_string()
    }
}

fn resolution_height(res: &str) -> Option<u32> {
    match res.trim().to_ascii_lowercase().as_str() {
        "1080p" => Some(1080),
        "720p" => Some(720),
        "480p" => Some(480),
        _ => None,
    }
}

fn resolution_dims(res: &str) -> (u32, u32) {
    match res.trim().to_ascii_lowercase().as_str() {
        "1080p" => (1920, 1080),
        "480p" => (854, 480),
        _ => (1280, 720),
    }
}

fn normalize_ffmpeg_color(color: &str) -> String {
    let trimmed = color.trim();
    if trimmed.is_empty() {
        return "black".to_string();
    }
    if let Some(hex) = trimmed.strip_prefix('#') {
        if hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return format!("0x{}", hex);
        }
    }
    if trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric())
    {
        return trimmed.to_ascii_lowercase();
    }
    "black".to_string()
}
