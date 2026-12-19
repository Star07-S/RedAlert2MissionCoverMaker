mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::get_asset_manifest,
            commands::read_asset,
            commands::read_project_file,
            commands::write_project_file,
            commands::write_export_files
        ])
        .run(tauri::generate_context!())
        .expect("运行红色警戒2任务封面制作器失败");
}
