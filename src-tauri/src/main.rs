#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn reduce_memory_enabled() -> bool {
    // Baca config Grove langsung (sebelum Tauri jalan) untuk menghormati
    // toggle Settings "Reduce memory when idle" (default ON).
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| {
            let home = std::env::var_os("HOME").map(std::path::PathBuf::from).unwrap_or_default();
            home.join(".config")
        });
    let text = std::fs::read_to_string(base.join("grove").join("config.json")).unwrap_or_default();
    !text.replace(' ', "").contains("\"reduceMemory\":false")
}

fn main() {
    if reduce_memory_enabled() {
        // WebKitGTK DMA-BUF renderer menyimpan buffer GPU besar di WebProcess
        // (terukur -48 MiB PSS di Vega 3 laptop Zulian); fallback SHM cukup
        // untuk UI file manager dan rendering tetap normal. Hormati override user.
        if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
            std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        }
        // Batasi arena glibc agar memori bebas lebih cepat kembali ke OS.
        if std::env::var_os("MALLOC_ARENA_MAX").is_none() {
            std::env::set_var("MALLOC_ARENA_MAX", "2");
        }
    }
    grove_lib::run()
}
