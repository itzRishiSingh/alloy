use crate::ffmpeg;
use crate::formats::{
    file_ext, is_image_ext, is_media_ext, is_pdf_ext, normalize_ext, ConvertRequest,
    ConvertResult, EnvironmentStatus, ProgressEvent, PROGRESS_EVENT,
};
use crate::image_conv;
use crate::pdf_conv;
use crate::AppState;
use std::path::Path;
use tauri::{AppHandle, Emitter, State};

#[tauri::command]
pub async fn check_environment() -> Result<EnvironmentStatus, String> {
    let ffmpeg_info = ffmpeg::detect_ffmpeg();
    let pdf_engine_found = pdf_conv::pdf_engine_available();

    Ok(EnvironmentStatus {
        is_tauri: true,
        ffmpeg_found: ffmpeg_info.is_some(),
        ffmpeg_path: ffmpeg_info
            .as_ref()
            .map(|i| i.path.to_string_lossy().into_owned()),
        ffmpeg_version: ffmpeg_info.and_then(|i| i.version),
        pdf_engine_found,
    })
}

#[tauri::command]
pub async fn convert_file(
    app: AppHandle,
    state: State<'_, AppState>,
    request: ConvertRequest,
) -> Result<ConvertResult, String> {
    let id = request.id.clone();
    let input_path = Path::new(&request.input_path).to_path_buf();
    let source_ext = file_ext(&input_path);
    let target_ext = normalize_ext(&request.target_format);

    let job = state.register_job(&id).await;

    let result = if is_image_ext(&source_ext) && target_ext == "pdf" {
        let _ = app.emit(
            PROGRESS_EVENT,
            ProgressEvent::new(&id, 20.0, "Embedding image into PDF", None),
        );
        let paths = vec![request.input_path.clone()];
        let out_dir = request.output_dir.clone();
        let quality = request.options.image_quality;
        let res = tokio::task::spawn_blocking(move || {
            image_conv::merge_images_to_pdf(&paths, out_dir.as_deref(), quality)
        })
        .await
        .map_err(|e| format!("Task join error: {}", e))?;

        match res {
            Ok(out_path) => {
                let _ = app.emit(
                    PROGRESS_EVENT,
                    ProgressEvent::new(&id, 100.0, "Complete", Some(0.0)),
                );
                ConvertResult::ok(id.clone(), out_path)
            }
            Err(e) => ConvertResult::err(id.clone(), e),
        }
    } else if is_image_ext(&source_ext) && is_image_ext(&target_ext) {
        let _ = app.emit(
            PROGRESS_EVENT,
            ProgressEvent::new(&id, 25.0, "Converting image", None),
        );
        let out_dir = request.output_dir.clone();
        let opts = request.options.clone();
        let t_ext = target_ext.clone();
        let in_path = input_path.clone();
        let res = tokio::task::spawn_blocking(move || {
            image_conv::convert_image(&in_path, &t_ext, out_dir.as_deref(), &opts)
        })
        .await
        .map_err(|e| format!("Task join error: {}", e))?;

        match res {
            Ok(out_path) => {
                let _ = app.emit(
                    PROGRESS_EVENT,
                    ProgressEvent::new(&id, 100.0, "Complete", Some(0.0)),
                );
                ConvertResult::ok(id.clone(), out_path)
            }
            Err(e) => ConvertResult::err(id.clone(), e),
        }
    } else if is_pdf_ext(&source_ext) && is_image_ext(&target_ext) {
        match pdf_conv::convert_pdf_to_images(
            &app,
            &id,
            &input_path,
            &target_ext,
            request.output_dir.as_deref(),
            &request.options,
            job.clone(),
        )
        .await
        {
            Ok(paths) => ConvertResult::ok_multi(id.clone(), paths),
            Err(e) => ConvertResult::err(id.clone(), e),
        }
    } else if is_media_ext(&source_ext) && is_media_ext(&target_ext) {
        match ffmpeg::convert_media(
            &app,
            &id,
            &input_path,
            &target_ext,
            request.output_dir.as_deref(),
            &request.options,
            job.clone(),
        )
        .await
        {
            Ok(out_path) => ConvertResult::ok(id.clone(), out_path),
            Err(e) => ConvertResult::err(id.clone(), e),
        }
    } else {
        ConvertResult::err(
            id.clone(),
            format!("Unsupported conversion: {} -> {}", source_ext, target_ext),
        )
    };

    state.remove_job(&id).await;
    Ok(result)
}

#[tauri::command]
pub async fn merge_images_to_pdf(
    app: AppHandle,
    image_paths: Vec<String>,
    output_dir: Option<String>,
    quality: u8,
) -> Result<ConvertResult, String> {
    let id = uuid::Uuid::new_v4().to_string();
    let _ = app.emit(
        PROGRESS_EVENT,
        ProgressEvent::new(&id, 15.0, "Merging images to PDF", None),
    );

    let res = tokio::task::spawn_blocking(move || {
        image_conv::merge_images_to_pdf(&image_paths, output_dir.as_deref(), quality)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?;

    match res {
        Ok(out_path) => {
            let _ = app.emit(
                PROGRESS_EVENT,
                ProgressEvent::new(&id, 100.0, "Complete", Some(0.0)),
            );
            Ok(ConvertResult::ok(id, out_path))
        }
        Err(e) => Ok(ConvertResult::err(id, e)),
    }
}

#[tauri::command]
pub async fn reveal_in_folder(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(format!("Path does not exist: {}", path));
    }

    #[cfg(target_os = "windows")]
    {
        let status = std::process::Command::new("explorer")
            .arg(format!("/select,{}", target.display()))
            .status()
            .map_err(|e| format!("Failed to open Explorer: {}", e))?;
        if !status.success() {
            let _ = std::process::Command::new("explorer")
                .arg(target.parent().unwrap_or(target))
                .spawn();
        }
        Ok(())
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .status()
            .map_err(|e| format!("Failed to reveal in Finder: {}", e))?;
        Ok(())
    }

    #[cfg(target_os = "linux")]
    {
        let dir = if target.is_file() {
            target.parent().unwrap_or(target)
        } else {
            target
        };
        std::process::Command::new("xdg-open")
            .arg(dir)
            .status()
            .map_err(|e| format!("Failed to open file manager: {}", e))?;
        Ok(())
    }
}

#[tauri::command]
pub async fn cancel_conversion(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.cancel_job(&id).await;
    Ok(())
}
