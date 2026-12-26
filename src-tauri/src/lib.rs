use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::Mutex;

pub mod commands;
pub mod ffmpeg;
pub mod formats;
pub mod image_conv;
pub mod pdf_conv;

/// Tracks a running conversion job so `cancel_conversion` can stop it cleanly.
#[derive(Debug, Default)]
pub struct JobControl {
    pub cancelled: bool,
    pub child_pid: Option<u32>,
}

/// Shared Tauri state tracking active conversion jobs by request ID.
#[derive(Clone, Default)]
pub struct AppState {
    pub jobs: Arc<Mutex<HashMap<String, Arc<Mutex<JobControl>>>>>,
}

impl AppState {
    pub async fn register_job(&self, id: &str) -> Arc<Mutex<JobControl>> {
        let control = Arc::new(Mutex::new(JobControl::default()));
        let mut jobs = self.jobs.lock().await;
        jobs.insert(id.to_string(), control.clone());
        control
    }

    pub async fn remove_job(&self, id: &str) {
        let mut jobs = self.jobs.lock().await;
        jobs.remove(id);
    }

    pub async fn cancel_job(&self, id: &str) -> bool {
        let control = {
            let jobs = self.jobs.lock().await;
            jobs.get(id).cloned()
        };

        if let Some(ctrl) = control {
            let pid = {
                let mut guard = ctrl.lock().await;
                guard.cancelled = true;
                guard.child_pid
            };
            if let Some(pid) = pid {
                kill_process(pid);
            }
            true
        } else {
            false
        }
    }
}

/// Terminates an external child process (FFmpeg/pdftoppm) by PID.
pub fn kill_process(pid: u32) {
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .output();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = std::process::Command::new("kill")
            .args(["-TERM", &pid.to_string()])
            .output();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            commands::check_environment,
            commands::convert_file,
            commands::merge_images_to_pdf,
            commands::reveal_in_folder,
            commands::cancel_conversion,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Alloy");
}
