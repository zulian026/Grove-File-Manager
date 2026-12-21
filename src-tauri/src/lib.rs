use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{Emitter, Manager, State};

mod integration;
mod portal;

#[derive(Serialize, Clone)]
struct Entry {
    name: String,
    path: String,
    is_dir: bool,
    size: u64,
    modified: i64,
    created: i64,
    ext: String,
    item_count: Option<u64>,
    hidden: bool,
    is_symlink: bool,
    link_target: Option<String>,
    permissions: u32,
    mime: String,
    git_branch: Option<String>,
    git_dirty: bool,
    snippet: Option<String>,
    owner: String,
}

#[derive(Serialize)]
struct Detail {
    name: String,
    path: String,
    is_dir: bool,
    size: u64,
    modified: i64,
    created: i64,
    ext: String,
    item_count: Option<u64>,
    owner: String,
    width: Option<u32>,
    height: Option<u32>,
    accessed: i64,
    group: String,
    permissions: u32,
    mime: String,
    is_symlink: bool,
    link_target: Option<String>,
}

#[derive(Serialize)]
struct Mount {
    name: String,
    path: String,
    total: u64,
    avail: u64,
}

/// Partisi/drive filesystem nyata untuk sidebar LOCATIONS (v1.6.0):
/// internal HDD/SSD + removable, termasuk yang belum ter-mount.
#[derive(Serialize, Clone)]
struct Drive {
    device: String,
    name: String,
    label: Option<String>,
    size: u64,
    fstype: String,
    mountpoint: Option<String>,
    removable: bool,
    rotational: bool,
    read_only: bool,
    model: Option<String>,
    total: u64,
    avail: u64,
}

#[derive(Serialize)]
struct HomeInfo {
    home: String,
    user: String,
    projects: String,
    downloads: String,
    documents: String,
    pictures: String,
    music: String,
    mounts: Vec<Mount>,
    total: u64,
    used: u64,
    avail: u64,
}

#[derive(Serialize)]
struct DirSize {
    size: u64,
    files: u64,
    dirs: u64,
}

#[derive(Serialize)]
struct TextPreview {
    text: String,
    truncated: bool,
    size: u64,
    secret: bool,
    var_names: Vec<String>,
}

#[derive(Serialize, Clone)]
struct AppInfo {
    name: String,
    desktop_id: String,
    exec: String,
    is_default: bool,
}

#[derive(Serialize)]
struct RenamePair {
    from: String,
    to: String,
}

#[derive(Serialize)]
struct UsageEntry {
    name: String,
    path: String,
    size: u64,
    is_dir: bool,
}

#[derive(Serialize)]
struct ClipboardFiles {
    mode: String,
    paths: Vec<String>,
}

#[derive(Serialize)]
struct TrashResult {
    original: String,
    trashed: String,
}

#[derive(Serialize, Clone)]
struct TransferProgress {
    id: String,
    done_files: u64,
    total_files: u64,
    current: String,
    bytes_done: u64,
    bytes_total: u64,
}

#[derive(Serialize, Clone)]
struct TransferDone {
    id: String,
    results: Vec<String>,
    error: Option<String>,
    cancelled: bool,
    mode: String,
}

struct TransferState {
    cancels: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>,
}

fn home_dir() -> PathBuf {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("/"))
}

fn epoch(t: SystemTime) -> i64 {
    match t.duration_since(UNIX_EPOCH) {
        Ok(d) => d.as_secs() as i64,
        Err(e) => -(e.duration().as_secs() as i64),
    }
}

fn ext_of(p: &Path) -> String {
    p.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
}

/// Existence that also sees broken symlinks (Path::exists follows links).
fn lexists(p: &Path) -> bool {
    fs::symlink_metadata(p).is_ok()
}

fn permissions_of(md: &fs::Metadata) -> u32 {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        md.permissions().mode() & 0o7777
    }
    #[cfg(not(unix))]
    {
        let _ = md;
        0
    }
}

fn mime_for_ext(ext: &str, is_dir: bool, is_symlink: bool, target_exists: bool) -> String {
    if is_dir {
        return "inode/directory".to_string();
    }
    if is_symlink && !target_exists {
        return "inode/symlink".to_string();
    }
    let mime = match ext {
        "txt" | "text" | "log" => "text/plain",
        "md" | "markdown" => "text/markdown",
        "html" | "htm" => "text/html",
        "css" => "text/css",
        "csv" => "text/csv",
        "json" | "jsonc" => "application/json",
        "xml" => "application/xml",
        "toml" => "application/toml",
        "yaml" | "yml" => "application/yaml",
        "ini" | "cfg" | "conf" => "text/plain",
        "js" | "mjs" | "cjs" => "text/javascript",
        "ts" | "tsx" | "mts" => "text/typescript",
        "jsx" => "text/javascript",
        "rs" => "text/rust",
        "py" => "text/x-python",
        "c" | "h" => "text/x-c",
        "cpp" | "cc" | "cxx" | "hpp" => "text/x-c++",
        "java" => "text/x-java",
        "go" => "text/x-go",
        "sh" | "bash" | "zsh" | "fish" => "application/x-shellscript",
        "php" => "application/x-php",
        "rb" => "text/x-ruby",
        "lua" => "text/x-lua",
        "sql" => "application/sql",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "avif" => "image/avif",
        "tif" | "tiff" => "image/tiff",
        "mp3" => "audio/mpeg",
        "wav" => "audio/x-wav",
        "ogg" | "oga" => "audio/ogg",
        "flac" => "audio/flac",
        "m4a" => "audio/mp4",
        "aac" => "audio/aac",
        "opus" => "audio/opus",
        "mp4" | "m4v" => "video/mp4",
        "mkv" => "video/x-matroska",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        "avi" => "video/x-msvideo",
        "pdf" => "application/pdf",
        "zip" => "application/zip",
        "tar" => "application/x-tar",
        "gz" | "tgz" => "application/gzip",
        "xz" | "txz" => "application/x-xz",
        "bz2" | "tbz2" => "application/x-bzip2",
        "7z" => "application/x-7z-compressed",
        "rar" => "application/vnd.rar",
        "zst" => "application/zstd",
        "doc" => "application/msword",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "xls" => "application/vnd.ms-excel",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "ppt" => "application/vnd.ms-powerpoint",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "odt" => "application/vnd.oasis.opendocument.text",
        "ods" => "application/vnd.oasis.opendocument.spreadsheet",
        "odp" => "application/vnd.oasis.opendocument.presentation",
        "epub" => "application/epub+zip",
        "exe" => "application/x-msdownload",
        "deb" => "application/vnd.debian.binary-package",
        "rpm" => "application/x-rpm",
        "appimage" => "application/x-executable",
        "iso" => "application/x-iso9660-image",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    };
    mime.to_string()
}

// ---------- git badge ----------
type GitCache = HashMap<String, (i64, u32, Option<String>, bool)>;

fn git_cache() -> &'static Mutex<GitCache> {
    static CACHE: OnceLock<Mutex<GitCache>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn git_dirty(path: &Path) -> bool {
    // `git status --porcelain` with a ~400ms budget: spawn, drain stdout on a
    // reader thread (so a huge status can't block on a full pipe), poll, kill.
    let mut child = match Command::new("git")
        .arg("-C")
        .arg(path)
        .args(["status", "--porcelain"])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
    {
        Ok(c) => c,
        Err(_) => return false,
    };
    let reader = child.stdout.take().map(|mut out| {
        std::thread::spawn(move || {
            let mut buf = Vec::new();
            let _ = out.read_to_end(&mut buf);
            buf
        })
    });
    let deadline = Instant::now() + Duration::from_millis(400);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    break;
                }
                std::thread::sleep(Duration::from_millis(1));
            }
            Err(_) => break,
        }
    }
    match reader {
        Some(r) => r
            .join()
            .map(|buf| buf.iter().any(|b| !b.is_ascii_whitespace()))
            .unwrap_or(false),
        None => false,
    }
}

/// Branch dibaca murah dari .git/HEAD. Dirty: dari cache bila hit; spawn
/// `git status` HANYA bila allow_spawn (command git_badges async sesudah
/// render) — list_dir tidak boleh menunggu proses git per repo (hitch
/// klik folder berisi banyak repo, v1.4.1).
fn git_info(path: &Path, is_dir: bool, allow_spawn: bool) -> (Option<String>, bool) {
    if !is_dir {
        return (None, false);
    }
    let git_path = path.join(".git");
    if !lexists(&git_path) {
        return (None, false);
    }
    // .git may be a directory or a file "gitdir: <path>" (worktrees/submodules)
    let gitdir = if git_path.is_dir() {
        git_path
    } else {
        match fs::read_to_string(&git_path) {
            Ok(text) => {
                let target = text
                    .trim()
                    .strip_prefix("gitdir:")
                    .map(|s| s.trim())
                    .unwrap_or("");
                if target.is_empty() {
                    return (None, false);
                }
                let t = PathBuf::from(target);
                if t.is_absolute() {
                    t
                } else {
                    path.join(t)
                }
            }
            Err(_) => return (None, false),
        }
    };
    let head = fs::read_to_string(gitdir.join("HEAD")).unwrap_or_default();
    let head = head.trim();
    let branch = if let Some(rest) = head.strip_prefix("ref:") {
        let r = rest.trim();
        Some(r.strip_prefix("refs/heads/").unwrap_or(r).to_string())
    } else if head.len() >= 7 && head.chars().all(|c| c.is_ascii_hexdigit()) {
        Some(head[..7].to_string())
    } else {
        None
    };
    // Cache dirty state keyed by path + .git/index mtime so refreshes stay cheap.
    let (idx_secs, idx_nanos) = fs::symlink_metadata(gitdir.join("index"))
        .and_then(|md| md.modified())
        .map(|t| match t.duration_since(UNIX_EPOCH) {
            Ok(d) => (d.as_secs() as i64, d.subsec_nanos()),
            Err(e) => (-(e.duration().as_secs() as i64), 0),
        })
        .unwrap_or((0, 0));
    let key = path.to_string_lossy().into_owned();
    if let Ok(cache) = git_cache().lock() {
        if let Some((secs, nanos, cached_branch, dirty)) = cache.get(&key) {
            if *secs == idx_secs && *nanos == idx_nanos && *cached_branch == branch {
                return (branch, *dirty);
            }
        }
    }
    if !allow_spawn {
        return (branch, false);
    }
    let dirty = git_dirty(path);
    if let Ok(mut cache) = git_cache().lock() {
        if cache.len() > 512 {
            cache.clear();
        }
        cache.insert(key, (idx_secs, idx_nanos, branch.clone(), dirty));
    }
    (branch, dirty)
}

fn entry_of(path: &Path) -> Option<Entry> {
    let lmd = fs::symlink_metadata(path).ok()?;
    let is_symlink = lmd.file_type().is_symlink();
    let link_target = if is_symlink {
        fs::read_link(path)
            .ok()
            .map(|t| t.to_string_lossy().into_owned())
    } else {
        None
    };
    // is_dir follows the link target; a broken link is not a dir.
    let target_md = if is_symlink {
        fs::metadata(path).ok()
    } else {
        None
    };
    let is_dir = match &target_md {
        Some(md) => md.is_dir(),
        None => !is_symlink && lmd.is_dir(),
    };
    let md = target_md.as_ref().unwrap_or(&lmd);
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned());
    let item_count = if is_dir {
        fs::read_dir(path).ok().map(|rd| rd.count() as u64)
    } else {
        None
    };
    let (git_branch, git_dirty) = git_info(path, is_dir, false);
    // A link named "x.txt (link)" has a polluted extension; fall back to the
    // target's extension so ext/mime describe the real file.
    let mut ext = ext_of(path);
    if is_symlink && (ext.is_empty() || !ext.chars().all(|c| c.is_ascii_alphanumeric())) {
        if let Some(target) = &link_target {
            let target_ext = ext_of(Path::new(target));
            if !target_ext.is_empty() {
                ext = target_ext;
            }
        }
    }
    Some(Entry {
        hidden: name.starts_with('.'),
        mime: mime_for_ext(&ext, is_dir, is_symlink, target_md.is_some() || !is_symlink),
        name,
        path: path.to_string_lossy().into_owned(),
        is_dir,
        size: if is_dir { 0 } else { md.len() },
        modified: md.modified().map(epoch).unwrap_or(0),
        created: md
            .created()
            .map(epoch)
            .unwrap_or_else(|_| md.modified().map(epoch).unwrap_or(0)),
        ext,
        item_count,
        is_symlink,
        link_target,
        permissions: permissions_of(&lmd),
        git_branch,
        git_dirty,
        snippet: None,
        owner: owner_name(path),
    })
}

fn disk_space(path: &Path) -> (u64, u64, u64) {
    // df -k -P <path> -> Filesystem 1024-blocks Used Available Capacity Mounted
    let out = Command::new("df").args(["-k", "-P"]).arg(path).output();
    if let Ok(out) = out {
        let text = String::from_utf8_lossy(&out.stdout);
        if let Some(line) = text.lines().nth(1) {
            let cols: Vec<&str> = line.split_whitespace().collect();
            if cols.len() >= 4 {
                let total = cols[1].parse::<u64>().unwrap_or(0) * 1024;
                let used = cols[2].parse::<u64>().unwrap_or(0) * 1024;
                let avail = cols[3].parse::<u64>().unwrap_or(0) * 1024;
                return (total, used, avail);
            }
        }
    }
    (0, 0, 0)
}

fn xdg_dir(env_key: &str, fallback: &str) -> String {
    let home = home_dir();
    if let Ok(v) = std::env::var(env_key) {
        if !v.is_empty() {
            return v;
        }
    }
    // parse ~/.config/user-dirs.dirs
    if let Ok(text) = fs::read_to_string(home.join(".config/user-dirs.dirs")) {
        for line in text.lines() {
            if let Some(rest) = line.strip_prefix(env_key).and_then(|r| r.strip_prefix('=')) {
                let v = rest
                    .trim()
                    .trim_matches('"')
                    .replace("$HOME", &home.to_string_lossy());
                if !v.is_empty() {
                    return v;
                }
            }
        }
    }
    home.join(fallback).to_string_lossy().into_owned()
}

fn make_mount(name: String, path: PathBuf) -> Mount {
    let (total, _used, avail) = disk_space(&path);
    Mount {
        name,
        path: path.to_string_lossy().into_owned(),
        total,
        avail,
    }
}

#[tauri::command]
fn home_info() -> HomeInfo {
    let home = home_dir();
    let user = std::env::var("USER").unwrap_or_default();
    let projects = home.join("Projects");
    let mut mounts = Vec::new();
    for base in [format!("/run/media/{}", user), "/media".to_string()] {
        if let Ok(rd) = fs::read_dir(&base) {
            for e in rd.flatten() {
                let p = e.path();
                if p.is_dir() {
                    // /media/<user>/<drive> nesting
                    let mut added = false;
                    if base == "/media" {
                        if let Ok(sub) = fs::read_dir(&p) {
                            for s in sub.flatten() {
                                if s.path().is_dir() {
                                    mounts.push(make_mount(
                                        s.file_name().to_string_lossy().into_owned(),
                                        s.path(),
                                    ));
                                    added = true;
                                }
                            }
                        }
                    }
                    if !added && base != "/media" {
                        mounts.push(make_mount(e.file_name().to_string_lossy().into_owned(), p));
                    }
                }
            }
        }
    }
    let (total, used, avail) = disk_space(&home);
    HomeInfo {
        home: home.to_string_lossy().into_owned(),
        user,
        projects: if projects.is_dir() {
            projects.to_string_lossy().into_owned()
        } else {
            home.to_string_lossy().into_owned()
        },
        downloads: xdg_dir("XDG_DOWNLOAD_DIR", "Downloads"),
        documents: xdg_dir("XDG_DOCUMENTS_DIR", "Documents"),
        pictures: xdg_dir("XDG_PICTURES_DIR", "Pictures"),
        music: xdg_dir("XDG_MUSIC_DIR", "Music"),
        mounts,
        total,
        used,
        avail,
    }
}

fn list_dir_inner(path: &str, show_hidden: bool) -> Result<Vec<Entry>, String> {
    let p = PathBuf::from(path);
    let rd = fs::read_dir(&p).map_err(|e| format!("{}: {}", path, e))?;
    let mut out = Vec::new();
    for e in rd.flatten() {
        let ep = e.path();
        let name = e.file_name().to_string_lossy().into_owned();
        if !show_hidden && name.starts_with('.') {
            continue;
        }
        if let Some(en) = entry_of(&ep) {
            out.push(en);
        }
    }
    Ok(out)
}

/// Async + spawn_blocking: command sinkron Tauri jalan di main thread dan
/// membekukan webview selama list_dir bekerja (frame hitch v1.4.1).
#[tauri::command]
async fn list_dir(path: String, show_hidden: bool) -> Result<Vec<Entry>, String> {
    tauri::async_runtime::spawn_blocking(move || list_dir_inner(&path, show_hidden))
        .await
        .unwrap_or_else(|e| Err(e.to_string()))
}

#[tauri::command]
async fn stat_paths(paths: Vec<String>) -> Vec<Entry> {
    tauri::async_runtime::spawn_blocking(move || {
        paths
            .iter()
            .filter_map(|p| entry_of(Path::new(p)))
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[derive(Serialize)]
struct GitBadge {
    path: String,
    branch: Option<String>,
    dirty: bool,
}

/// Badge dirty menyusul sesudah render: git status paralel maks 4 thread,
/// cache index-mtime tetap dipakai. Frontend menambal titik dirty di tempat.
#[tauri::command]
async fn git_badges(paths: Vec<String>) -> Vec<GitBadge> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut out: Vec<GitBadge> = Vec::new();
        for chunk in paths.chunks(4) {
            let handles: Vec<_> = chunk
                .iter()
                .map(|p| {
                    let p = p.clone();
                    std::thread::spawn(move || {
                        let (branch, dirty) = git_info(Path::new(&p), true, true);
                        GitBadge { path: p, branch, dirty }
                    })
                })
                .collect();
            for h in handles {
                if let Ok(b) = h.join() {
                    out.push(b);
                }
            }
        }
        out
    })
    .await
    .unwrap_or_default()
}

fn id_name(db_path: &str, id: u32) -> String {
    use std::collections::HashMap;
    use std::sync::{Mutex, OnceLock};
    static CACHE: OnceLock<Mutex<HashMap<(String, u32), String>>> = OnceLock::new();
    let cache = CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(map) = cache.lock() {
        if let Some(v) = map.get(&(db_path.to_string(), id)) {
            return v.clone();
        }
    }
    let found = id_name_uncached(db_path, id);
    if let Ok(mut map) = cache.lock() {
        map.insert((db_path.to_string(), id), found.clone());
    }
    found
}

fn id_name_uncached(db_path: &str, id: u32) -> String {
    if let Ok(text) = fs::read_to_string(db_path) {
        for line in text.lines() {
            let cols: Vec<&str> = line.split(':').collect();
            if cols.len() >= 3 && cols[2].parse::<u32>().ok() == Some(id) {
                return cols[0].to_string();
            }
        }
    }
    id.to_string()
}

fn owner_name(path: &Path) -> String {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if let Ok(md) = fs::symlink_metadata(path) {
            return id_name("/etc/passwd", md.uid());
        }
    }
    String::new()
}

fn group_name(path: &Path) -> String {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if let Ok(md) = fs::symlink_metadata(path) {
            return id_name("/etc/group", md.gid());
        }
    }
    String::new()
}

#[tauri::command]
fn stat_detail(path: String) -> Result<Detail, String> {
    let p = PathBuf::from(&path);
    let e = entry_of(&p).ok_or_else(|| format!("Tidak bisa membaca {}", path))?;
    let (width, height) = if !e.is_dir {
        image_dimensions(&p)
    } else {
        (None, None)
    };
    let accessed = fs::metadata(&p)
        .or_else(|_| fs::symlink_metadata(&p))
        .and_then(|md| md.accessed())
        .map(epoch)
        .unwrap_or(0);
    Ok(Detail {
        name: e.name,
        path: e.path,
        is_dir: e.is_dir,
        size: e.size,
        modified: e.modified,
        created: e.created,
        ext: e.ext,
        item_count: e.item_count,
        owner: owner_name(&p),
        width,
        height,
        accessed,
        group: group_name(&p),
        permissions: e.permissions,
        mime: e.mime,
        is_symlink: e.is_symlink,
        link_target: e.link_target,
    })
}

#[tauri::command]
fn disk_avail(path: String) -> u64 {
    disk_space(Path::new(&path)).2
}

// ---------- image dimensions (header parsers, no heavy crates) ----------
fn image_dimensions(path: &Path) -> (Option<u32>, Option<u32>) {
    let ext = ext_of(path);
    if ext == "svg" {
        if let Ok(text) = fs::read_to_string(path) {
            return svg_dimensions(&text);
        }
        return (None, None);
    }
    let mut buf = vec![0u8; 65536];
    let n = match fs::File::open(path) {
        Ok(mut f) => f.read(&mut buf).unwrap_or(0),
        Err(_) => return (None, None),
    };
    buf.truncate(n);
    parse_dimensions(&buf)
}

fn parse_dimensions(b: &[u8]) -> (Option<u32>, Option<u32>) {
    // PNG
    if b.len() >= 24 && &b[0..8] == b"\x89PNG\r\n\x1a\n" && &b[12..16] == b"IHDR" {
        let w = u32::from_be_bytes([b[16], b[17], b[18], b[19]]);
        let h = u32::from_be_bytes([b[20], b[21], b[22], b[23]]);
        return (Some(w), Some(h));
    }
    // GIF
    if b.len() >= 10 && (&b[0..6] == b"GIF87a" || &b[0..6] == b"GIF89a") {
        let w = u16::from_le_bytes([b[6], b[7]]) as u32;
        let h = u16::from_le_bytes([b[8], b[9]]) as u32;
        return (Some(w), Some(h));
    }
    // WebP
    if b.len() >= 30 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        match &b[12..16] {
            b"VP8X" => {
                let w = 1 + (b[24] as u32 | (b[25] as u32) << 8 | (b[26] as u32) << 16);
                let h = 1 + (b[27] as u32 | (b[28] as u32) << 8 | (b[29] as u32) << 16);
                return (Some(w), Some(h));
            }
            b"VP8 " if b.len() >= 30 => {
                let w = (u16::from_le_bytes([b[26], b[27]]) & 0x3fff) as u32;
                let h = (u16::from_le_bytes([b[28], b[29]]) & 0x3fff) as u32;
                return (Some(w), Some(h));
            }
            b"VP8L" if b.len() >= 25 => {
                let bits = u32::from_le_bytes([b[21], b[22], b[23], b[24]]);
                let w = (bits & 0x3fff) + 1;
                let h = ((bits >> 14) & 0x3fff) + 1;
                return (Some(w), Some(h));
            }
            _ => {}
        }
    }
    // JPEG: scan markers for SOF0/1/2
    if b.len() >= 4 && b[0] == 0xFF && b[1] == 0xD8 {
        let mut i = 2usize;
        while i + 9 < b.len() {
            if b[i] != 0xFF {
                i += 1;
                continue;
            }
            let marker = b[i + 1];
            if marker == 0xD8 || marker == 0x01 || (0xD0..=0xD7).contains(&marker) {
                i += 2;
                continue;
            }
            if i + 4 > b.len() {
                break;
            }
            let len = u16::from_be_bytes([b[i + 2], b[i + 3]]) as usize;
            if matches!(marker, 0xC0 | 0xC1 | 0xC2) && i + 9 <= b.len() {
                let h = u16::from_be_bytes([b[i + 5], b[i + 6]]) as u32;
                let w = u16::from_be_bytes([b[i + 7], b[i + 8]]) as u32;
                return (Some(w), Some(h));
            }
            if len < 2 {
                break;
            }
            i += 2 + len;
        }
    }
    (None, None)
}

fn svg_dimensions(text: &str) -> (Option<u32>, Option<u32>) {
    let head = &text[..text.len().min(4096)];
    let attr = |name: &str| -> Option<u32> {
        let pat = format!("{}=\"", name);
        let start = head.find(&pat)? + pat.len();
        let rest = &head[start..];
        let end = rest.find('"')?;
        rest[..end]
            .trim_end_matches("px")
            .parse::<f64>()
            .ok()
            .map(|v| v as u32)
    };
    if let (Some(w), Some(h)) = (attr("width"), attr("height")) {
        return (Some(w), Some(h));
    }
    if let Some(vb) = head.find("viewBox=\"") {
        let rest = &head[vb + 9..];
        if let Some(end) = rest.find('"') {
            let nums: Vec<f64> = rest[..end]
                .split(|c: char| c.is_whitespace() || c == ',')
                .filter_map(|s| s.parse().ok())
                .collect();
            if nums.len() == 4 {
                return (Some(nums[2] as u32), Some(nums[3] as u32));
            }
        }
    }
    (None, None)
}

// ---------- path helpers ----------
fn normalize_lexical(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::RootDir => out.push("/"),
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            Component::Normal(c) => out.push(c),
            Component::Prefix(p) => out.push(p.as_os_str()),
        }
    }
    if out.as_os_str().is_empty() {
        out.push(".");
    }
    out
}

fn absolutize(path: &Path) -> PathBuf {
    if path.is_absolute() {
        normalize_lexical(path)
    } else {
        let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("/"));
        normalize_lexical(&cwd.join(path))
    }
}

/// Canonical form for comparisons; broken symlinks canonicalize via parent.
fn canonical_lexical(path: &Path) -> PathBuf {
    if let Ok(c) = fs::canonicalize(path) {
        return c;
    }
    if let (Some(parent), Some(name)) = (path.parent(), path.file_name()) {
        if let Ok(c) = fs::canonicalize(parent) {
            return c.join(name);
        }
    }
    absolutize(path)
}

fn expand_tilde(input: &str) -> PathBuf {
    if input == "~" {
        home_dir()
    } else if let Some(rest) = input.strip_prefix("~/") {
        home_dir().join(rest)
    } else {
        PathBuf::from(input)
    }
}

fn which(prog: &str) -> Option<PathBuf> {
    let is_exec = |p: &Path| -> bool {
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::metadata(p)
                .map(|md| md.is_file() && md.permissions().mode() & 0o111 != 0)
                .unwrap_or(false)
        }
        #[cfg(not(unix))]
        {
            p.is_file()
        }
    };
    if prog.contains('/') {
        let p = PathBuf::from(prog);
        return if is_exec(&p) { Some(p) } else { None };
    }
    let path_var = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_var) {
        let candidate = dir.join(prog);
        if is_exec(&candidate) {
            return Some(candidate);
        }
    }
    None
}

fn command_error(what: &str, out: &std::process::Output) -> String {
    let stderr = String::from_utf8_lossy(&out.stderr);
    let stdout = String::from_utf8_lossy(&out.stdout);
    let detail = if !stderr.trim().is_empty() {
        stderr.trim()
    } else {
        stdout.trim()
    };
    // Keep only the last few lines so dialogs stay readable.
    let tail: Vec<&str> = detail.lines().rev().take(4).collect();
    let tail: Vec<&str> = tail.into_iter().rev().collect();
    if tail.is_empty() {
        format!("{} gagal (exit {})", what, out.status)
    } else {
        format!("{} gagal: {}", what, tail.join("\n"))
    }
}

// ---------- unique naming ----------
/// "name copy", "name copy 2", ... avoiding both disk and planned targets.
fn unique_copy_path(dest: &Path, is_dir: bool, planned: &HashSet<PathBuf>) -> PathBuf {
    if !lexists(dest) && !planned.contains(dest) {
        return dest.to_path_buf();
    }
    let parent = dest.parent().unwrap_or(Path::new("."));
    let stem = dest
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    let ext = dest.extension().map(|e| e.to_string_lossy().into_owned());
    for i in 1..10000 {
        let suffix = if i == 1 {
            " copy".to_string()
        } else {
            format!(" copy {}", i)
        };
        let candidate = match &ext {
            Some(e) if !is_dir => parent.join(format!("{}{}.{}", stem, suffix, e)),
            _ => parent.join(format!("{}{}", stem, suffix)),
        };
        if !lexists(&candidate) && !planned.contains(&candidate) {
            return candidate;
        }
    }
    dest.to_path_buf()
}

fn unique_path(dest: &Path) -> PathBuf {
    unique_copy_path(dest, dest.is_dir(), &HashSet::new())
}

/// "name 2.ext", "name 3.ext", ... (suffix before the extension).
fn unique_numbered_path(dest: &Path) -> PathBuf {
    if !lexists(dest) {
        return dest.to_path_buf();
    }
    let parent = dest.parent().unwrap_or(Path::new("."));
    let stem = dest
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    let ext = dest.extension().map(|e| e.to_string_lossy().into_owned());
    for i in 2..10000 {
        let candidate = match &ext {
            Some(e) => parent.join(format!("{} {}.{}", stem, i, e)),
            None => parent.join(format!("{} {}", stem, i)),
        };
        if !lexists(&candidate) {
            return candidate;
        }
    }
    dest.to_path_buf()
}

/// "name 2", "name 3", ... appended to the full name.
fn unique_appended_path(dest: &Path) -> PathBuf {
    if !lexists(dest) {
        return dest.to_path_buf();
    }
    let parent = dest.parent().unwrap_or(Path::new("."));
    let name = dest
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    for i in 2..10000 {
        let candidate = parent.join(format!("{} {}", name, i));
        if !lexists(&candidate) {
            return candidate;
        }
    }
    dest.to_path_buf()
}

fn unique_folder(parent: &Path, name: &str) -> PathBuf {
    let first = parent.join(name);
    if !lexists(&first) {
        return first;
    }
    for i in 2..10000 {
        let c = parent.join(format!("{} {}", name, i));
        if !lexists(&c) {
            return c;
        }
    }
    first
}

fn valid_name(name: &str) -> bool {
    !name.is_empty() && !name.contains('/') && name != "." && name != ".."
}

// ---------- file operations ----------
#[tauri::command]
fn create_folder(parent: String, name: String) -> Result<String, String> {
    let name = name.trim();
    if !valid_name(name) {
        return Err("Nama folder tidak valid".into());
    }
    let dest = unique_folder(Path::new(&parent), name);
    fs::create_dir_all(&dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().into_owned())
}

#[tauri::command]
fn create_file(parent: String, name: String, content: String) -> Result<String, String> {
    let name = name.trim();
    if !valid_name(name) {
        return Err("Nama file tidak valid".into());
    }
    let parent_path = PathBuf::from(&parent);
    if !parent_path.is_dir() {
        return Err(format!("Folder tujuan tidak ditemukan: {}", parent));
    }
    let mut dest = unique_numbered_path(&parent_path.join(name));
    for _ in 0..100 {
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&dest)
        {
            Ok(mut f) => {
                f.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
                return Ok(dest.to_string_lossy().into_owned());
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                dest = unique_numbered_path(&parent_path.join(name));
            }
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("Tidak bisa membuat file unik".into())
}

#[tauri::command]
fn create_symlink(path: String) -> Result<String, String> {
    let src = PathBuf::from(&path);
    if !lexists(&src) {
        return Err(format!("Path tidak ditemukan: {}", path));
    }
    let parent = src.parent().ok_or("Path tidak valid")?.to_path_buf();
    let name = src
        .file_name()
        .ok_or("Path tidak valid")?
        .to_string_lossy()
        .into_owned();
    let dest = unique_appended_path(&parent.join(format!("{} (link)", name)));
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(&src, &dest).map_err(|e| e.to_string())?;
        Ok(dest.to_string_lossy().into_owned())
    }
    #[cfg(not(unix))]
    {
        let _ = dest;
        Err("Symlink tidak didukung di platform ini".into())
    }
}

#[tauri::command]
fn rename_path(path: String, new_name: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    let new_name = new_name.trim();
    if !valid_name(new_name) {
        return Err("Nama tidak valid".into());
    }
    let dest = p.parent().ok_or("Path tidak valid")?.join(new_name);
    if lexists(&dest) && dest != p {
        return Err(format!("\"{}\" sudah ada di folder ini", new_name));
    }
    fs::rename(&p, &dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().into_owned())
}

fn copy_recursive(src: &Path, dest: &Path) -> Result<(), String> {
    let md = fs::symlink_metadata(src).map_err(|e| e.to_string())?;
    if md.file_type().is_symlink() {
        #[cfg(unix)]
        {
            let target = fs::read_link(src).map_err(|e| e.to_string())?;
            std::os::unix::fs::symlink(&target, dest).map_err(|e| e.to_string())?;
            return Ok(());
        }
        #[cfg(not(unix))]
        return Err("Symlink tidak didukung".into());
    }
    if md.is_dir() {
        fs::create_dir_all(dest).map_err(|e| e.to_string())?;
        for e in fs::read_dir(src).map_err(|e| e.to_string())?.flatten() {
            copy_recursive(&e.path(), &dest.join(e.file_name()))?;
        }
        Ok(())
    } else {
        if let Some(parent) = dest.parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::copy(src, dest).map_err(|e| e.to_string())?;
        Ok(())
    }
}

fn remove_any(p: &Path) -> Result<(), String> {
    let md = fs::symlink_metadata(p).map_err(|e| e.to_string())?;
    if md.is_dir() && !md.file_type().is_symlink() {
        fs::remove_dir_all(p).map_err(|e| e.to_string())
    } else {
        fs::remove_file(p).map_err(|e| e.to_string())
    }
}

/// Recursive delete that survives read-only trees (e.g. .git/objects pack
/// files 444 inside 555 dirs, common when a repo was trashed): adds owner
/// write (and rwx on dirs) as it descends. Symlinks are unlinked only —
/// their targets outside the tree are never chmodded or followed.
fn remove_any_force(p: &Path) -> Result<(), std::io::Error> {
    use std::os::unix::fs::PermissionsExt;
    let md = fs::symlink_metadata(p)?;
    if md.file_type().is_symlink() || !md.is_dir() {
        // file: parent dir writability is what matters for unlink, but a
        // read-only file in some setups still blocks; add owner write.
        let mode = md.permissions().mode();
        if mode & 0o200 == 0 {
            let _ = fs::set_permissions(p, fs::Permissions::from_mode(mode | 0o200));
        }
        return fs::remove_file(p);
    }
    let mode = md.permissions().mode();
    if mode & 0o700 != 0o700 {
        let _ = fs::set_permissions(p, fs::Permissions::from_mode(mode | 0o700));
    }
    let mut first_err: Option<std::io::Error> = None;
    match fs::read_dir(p) {
        Ok(rd) => {
            for e in rd.flatten() {
                if let Err(err) = remove_any_force(&e.path()) {
                    if first_err.is_none() {
                        first_err = Some(err);
                    }
                }
            }
        }
        Err(err) => first_err = Some(err),
    }
    match fs::remove_dir(p) {
        Ok(()) => Ok(()),
        Err(err) => Err(first_err.unwrap_or(err)),
    }
}

#[derive(Serialize)]
struct DeleteReport {
    deleted: usize,
    failures: Vec<String>,
}

/// Human-readable failure for one item: name + reason (+ owner/sudo hint
/// when the item belongs to someone else), never raw "os error 13".
fn delete_failure_msg(p: &Path, err: &std::io::Error) -> String {
    let name = p
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| p.to_string_lossy().into_owned());
    if err.kind() == std::io::ErrorKind::PermissionDenied {
        let owner = owner_name(p);
        let me = std::env::var("USER").unwrap_or_default();
        if !owner.is_empty() && owner != me {
            return format!(
                "\u{201c}{}\u{201d} dimiliki {} \u{2014} hapus manual: sudo rm -rf \u{201c}{}\u{201d}",
                name,
                owner,
                p.to_string_lossy()
            );
        }
        return format!("\u{201c}{}\u{201d}: izin ditolak (file/direktori read-only)", name);
    }
    format!("\u{201c}{}\u{201d}: {}", name, err)
}

#[tauri::command]
fn delete_permanent(paths: Vec<String>) -> DeleteReport {
    let (files, info) = trash_dirs();
    let mut report = DeleteReport { deleted: 0, failures: Vec::new() };
    for p in &paths {
        let path = Path::new(p);
        match remove_any_force(path) {
            Ok(()) => {
                report.deleted += 1;
                // if it lived in Trash, drop its .trashinfo too
                if path.parent() == Some(files.as_path()) {
                    if let Some(name) = path.file_name() {
                        let _ = fs::remove_file(
                            info.join(format!("{}.trashinfo", name.to_string_lossy())),
                        );
                    }
                }
            }
            Err(e) => report.failures.push(delete_failure_msg(path, &e)),
        }
    }
    report
}

#[tauri::command]
fn open_path(path: String) -> Result<(), String> {
    Command::new("xdg-open")
        .arg(&path)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn duplicate_path(path: String) -> Result<String, String> {
    let src = PathBuf::from(&path);
    let parent = src.parent().ok_or("Path tidak valid")?.to_path_buf();
    let out = copy_paths(vec![path], parent.to_string_lossy().into_owned())?;
    out.into_iter()
        .next()
        .ok_or_else(|| "Gagal menduplikat".to_string())
}

// ---------- dir size / chmod / sha256 / text preview ----------
#[tauri::command]
fn dir_size(path: String) -> Result<DirSize, String> {
    let root = PathBuf::from(&path);
    let md = fs::symlink_metadata(&root).map_err(|e| format!("{}: {}", path, e))?;
    if !md.is_dir() || md.file_type().is_symlink() {
        return Ok(DirSize {
            size: md.len(),
            files: 1,
            dirs: 0,
        });
    }
    let mut result = DirSize {
        size: 0,
        files: 0,
        dirs: 0,
    };
    let mut budget: u64 = 2_000_000;
    let mut stack = vec![root];
    while let Some(dir) = stack.pop() {
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            if budget == 0 {
                return Ok(result);
            }
            budget -= 1;
            let p = e.path();
            let emd = match fs::symlink_metadata(&p) {
                Ok(m) => m,
                Err(_) => continue,
            };
            if emd.is_dir() && !emd.file_type().is_symlink() {
                result.dirs += 1;
                stack.push(p);
            } else {
                result.files += 1;
                result.size += emd.len();
            }
        }
    }
    Ok(result)
}

#[tauri::command]
fn chmod_path(path: String, mode: u32) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&path, fs::Permissions::from_mode(mode & 0o7777))
            .map_err(|e| e.to_string())
    }
    #[cfg(not(unix))]
    {
        let _ = (path, mode);
        Err("chmod tidak didukung di platform ini".into())
    }
}

// SHA-256 (FIPS 180-4), hand-rolled over std only.
struct Sha256 {
    state: [u32; 8],
    buf: [u8; 64],
    buf_len: usize,
    total_len: u64,
}

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

impl Sha256 {
    fn new() -> Self {
        Sha256 {
            state: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
                0x5be0cd19,
            ],
            buf: [0u8; 64],
            buf_len: 0,
            total_len: 0,
        }
    }

    fn compress(&mut self, block: &[u8]) {
        debug_assert_eq!(block.len(), 64);
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                block[i * 4],
                block[i * 4 + 1],
                block[i * 4 + 2],
                block[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let (mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h) = (
            self.state[0],
            self.state[1],
            self.state[2],
            self.state[3],
            self.state[4],
            self.state[5],
            self.state[6],
            self.state[7],
        );
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(SHA256_K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);
            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }
        self.state[0] = self.state[0].wrapping_add(a);
        self.state[1] = self.state[1].wrapping_add(b);
        self.state[2] = self.state[2].wrapping_add(c);
        self.state[3] = self.state[3].wrapping_add(d);
        self.state[4] = self.state[4].wrapping_add(e);
        self.state[5] = self.state[5].wrapping_add(f);
        self.state[6] = self.state[6].wrapping_add(g);
        self.state[7] = self.state[7].wrapping_add(h);
    }

    fn update(&mut self, mut data: &[u8]) {
        self.total_len = self.total_len.wrapping_add(data.len() as u64);
        if self.buf_len > 0 {
            let take = (64 - self.buf_len).min(data.len());
            self.buf[self.buf_len..self.buf_len + take].copy_from_slice(&data[..take]);
            self.buf_len += take;
            data = &data[take..];
            if self.buf_len == 64 {
                let block = self.buf;
                self.compress(&block);
                self.buf_len = 0;
            }
        }
        while data.len() >= 64 {
            self.compress(&data[..64]);
            data = &data[64..];
        }
        if !data.is_empty() {
            self.buf[..data.len()].copy_from_slice(data);
            self.buf_len = data.len();
        }
    }

    fn finalize(mut self) -> [u8; 32] {
        let bit_len = self.total_len.wrapping_mul(8);
        self.update(&[0x80]);
        while self.buf_len != 56 {
            self.update(&[0]);
        }
        // Append length without it counting toward total_len bookkeeping:
        // feed the 8 length bytes through the buffer manually.
        self.buf[56..64].copy_from_slice(&bit_len.to_be_bytes());
        let block = self.buf;
        self.compress(&block);
        let mut out = [0u8; 32];
        for i in 0..8 {
            out[i * 4..i * 4 + 4].copy_from_slice(&self.state[i].to_be_bytes());
        }
        out
    }
}

fn sha256_hex(data: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(data);
    h.finalize().iter().map(|b| format!("{:02x}", b)).collect()
}

#[tauri::command]
fn sha256_file(path: String) -> Result<String, String> {
    let mut file = fs::File::open(&path).map_err(|e| format!("{}: {}", path, e))?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 65536];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect())
}

#[tauri::command]
fn read_text_file(path: String, max_bytes: u64, reveal: bool) -> Result<TextPreview, String> {
    let md = fs::metadata(&path).map_err(|e| format!("{}: {}", path, e))?;
    if md.is_dir() {
        return Err("Path adalah folder, bukan file teks".into());
    }
    let size = md.len();
    // Read enough for the binary sniff (8KB) even if max_bytes is smaller.
    let read_limit = max_bytes.max(8192).min(64 * 1024 * 1024);
    let mut file = fs::File::open(&path).map_err(|e| e.to_string())?;
    let mut buf = Vec::new();
    (&mut file)
        .take(read_limit)
        .read_to_end(&mut buf)
        .map_err(|e| e.to_string())?;
    if buf[..buf.len().min(8192)].contains(&0) {
        return Err("File terdeteksi biner, bukan teks".into());
    }
    let keep = (max_bytes.min(usize::MAX as u64) as usize).min(buf.len());
    let truncated = size > keep as u64;
    let raw = String::from_utf8_lossy(&buf[..keep]).into_owned();
    let file_name = Path::new(&path)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let secret = is_secret_file(&file_name);
    // Secret files are masked unless the frontend explicitly reveals them
    // after user confirmation.
    let (text, var_names) = if secret {
        let (masked, vars) = mask_secret_text(&file_name, &raw);
        if reveal {
            (raw, vars)
        } else {
            (masked, vars)
        }
    } else {
        (raw, Vec::new())
    };
    Ok(TextPreview {
        text,
        truncated,
        size,
        secret,
        var_names,
    })
}

// ---------- percent encoding (trash info, file:// URIs) ----------
fn percent_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'/' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

pub(crate) fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub(crate) fn file_uri(path: &Path) -> String {
    format!(
        "file://{}",
        percent_encode(&absolutize(path).to_string_lossy())
    )
}

// ---------- open with (desktop entries) ----------
struct DesktopApp {
    name: String,
    desktop_id: String,
    exec: String,
    mime_types: Vec<String>,
    no_display: bool,
    try_exec: Option<String>,
    is_application: bool,
}

/// Pure parser for the [Desktop Entry] group of a .desktop file.
fn parse_desktop_entry(text: &str, desktop_id: &str) -> Option<DesktopApp> {
    let mut in_entry = false;
    let mut name = String::new();
    let mut exec = String::new();
    let mut mime_types = Vec::new();
    let mut no_display = false;
    let mut try_exec = None;
    let mut is_application = false;
    for raw in text.lines() {
        let line = raw.trim();
        if line.starts_with('[') {
            in_entry = line == "[Desktop Entry]";
            continue;
        }
        if !in_entry || line.is_empty() || line.starts_with('#') {
            continue;
        }
        let (key, value) = match line.split_once('=') {
            Some((k, v)) => (k.trim(), v.trim()),
            None => continue,
        };
        match key {
            "Name" => name = value.to_string(),
            "Exec" => exec = value.to_string(),
            "MimeType" => {
                mime_types = value
                    .split(';')
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect()
            }
            "NoDisplay" | "Hidden" => {
                if value.eq_ignore_ascii_case("true") {
                    no_display = true;
                }
            }
            "TryExec" => try_exec = Some(value.to_string()),
            "Type" => is_application = value == "Application",
            _ => {}
        }
    }
    if name.is_empty() || exec.is_empty() {
        return None;
    }
    Some(DesktopApp {
        name,
        desktop_id: desktop_id.to_string(),
        exec,
        mime_types,
        no_display,
        try_exec,
        is_application,
    })
}

fn collect_desktop_apps() -> Vec<DesktopApp> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut apps = Vec::new();
    // User entries shadow system entries with the same desktop id.
    let dirs = [
        home_dir().join(".local/share/applications"),
        PathBuf::from("/usr/share/applications"),
    ];
    for base in &dirs {
        let mut stack = vec![base.clone()];
        while let Some(dir) = stack.pop() {
            let rd = match fs::read_dir(&dir) {
                Ok(r) => r,
                Err(_) => continue,
            };
            for e in rd.flatten() {
                let p = e.path();
                if p.is_dir() {
                    stack.push(p);
                    continue;
                }
                if ext_of(&p) != "desktop" {
                    continue;
                }
                let rel = p.strip_prefix(base).unwrap_or(&p);
                let desktop_id = rel.to_string_lossy().replace('/', "-");
                if !seen.insert(desktop_id.clone()) {
                    continue;
                }
                if let Ok(text) = fs::read_to_string(&p) {
                    if let Some(app) = parse_desktop_entry(&text, &desktop_id) {
                        apps.push(app);
                    }
                }
            }
        }
    }
    apps
}

/// Shell-like split of a desktop Exec line (double/single quotes, backslash).
fn split_exec(exec: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut cur = String::new();
    let mut in_single = false;
    let mut in_double = false;
    let mut escaped = false;
    let mut has_token = false;
    for c in exec.chars() {
        if escaped {
            cur.push(c);
            escaped = false;
            has_token = true;
            continue;
        }
        match c {
            '\\' if !in_single => escaped = true,
            '\'' if !in_double => {
                in_single = !in_single;
                has_token = true;
            }
            '"' if !in_single => {
                in_double = !in_double;
                has_token = true;
            }
            c if c.is_whitespace() && !in_single && !in_double => {
                if has_token {
                    tokens.push(std::mem::take(&mut cur));
                    has_token = false;
                }
            }
            _ => {
                cur.push(c);
                has_token = true;
            }
        }
    }
    if has_token {
        tokens.push(cur);
    }
    tokens
}

/// Expand desktop field codes for a single file. %f/%F -> path,
/// %u/%U -> file:// URL, %i/%c/%k (and deprecated %v/%m) dropped,
/// %% -> %. Path appended when the Exec has no file code at all.
fn expand_exec_args(exec: &str, path: &Path) -> Vec<String> {
    let path_str = absolutize(path).to_string_lossy().into_owned();
    let url = file_uri(path);
    let mut has_file_code = false;
    let mut out = Vec::new();
    for token in split_exec(exec) {
        if matches!(token.as_str(), "%i" | "%c" | "%k" | "%v" | "%m") {
            continue;
        }
        let mut arg = String::new();
        let mut chars = token.chars().peekable();
        while let Some(c) = chars.next() {
            if c != '%' {
                arg.push(c);
                continue;
            }
            match chars.next() {
                Some('f') | Some('F') => {
                    has_file_code = true;
                    arg.push_str(&path_str);
                }
                Some('u') | Some('U') => {
                    has_file_code = true;
                    arg.push_str(&url);
                }
                Some('%') => arg.push('%'),
                Some(_) | None => {} // %i/%c/%k/unknown: drop the code
            }
        }
        if !arg.is_empty() {
            out.push(arg);
        }
    }
    if !has_file_code {
        out.push(path_str);
    }
    out
}

fn xdg_mime_query(args: &[&str]) -> Option<String> {
    let out = Command::new("xdg-mime").args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if text.is_empty() {
        None
    } else {
        Some(text)
    }
}

fn mime_for_path(path: &Path) -> String {
    if path.is_dir() {
        return "inode/directory".to_string();
    }
    // Resolve symlinks so "Open with" lists apps for the target file type.
    let resolved = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    if let Some(mime) = xdg_mime_query(&["query", "filetype", &resolved.to_string_lossy()]) {
        if mime != "inode/symlink" {
            return mime;
        }
    }
    mime_for_ext(
        &ext_of(&resolved),
        false,
        path.is_symlink(),
        fs::metadata(path).is_ok(),
    )
}

fn mime_matches(declared: &str, mime: &str) -> bool {
    if declared == mime || declared == "*/*" {
        return true;
    }
    if let Some(prefix) = declared.strip_suffix("/*") {
        return mime.starts_with(prefix) && mime.as_bytes().get(prefix.len()) == Some(&b'/');
    }
    false
}

#[tauri::command]
fn open_with_apps(path: String) -> Result<Vec<AppInfo>, String> {
    let p = PathBuf::from(&path);
    if !lexists(&p) {
        return Err(format!("Path tidak ditemukan: {}", path));
    }
    let mime = mime_for_path(&p);
    let default_id = xdg_mime_query(&["query", "default", &mime]).unwrap_or_default();
    let mut apps: Vec<AppInfo> = collect_desktop_apps()
        .into_iter()
        .filter(|a| a.is_application && !a.no_display)
        .filter(|a| a.mime_types.iter().any(|m| mime_matches(m, &mime)))
        .filter(|a| match &a.try_exec {
            Some(prog) => which(prog).is_some(),
            None => true,
        })
        .map(|a| AppInfo {
            is_default: a.desktop_id == default_id,
            name: a.name,
            desktop_id: a.desktop_id,
            exec: a.exec,
        })
        .collect();
    apps.sort_by(|a, b| {
        b.is_default
            .cmp(&a.is_default)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(apps)
}

#[tauri::command]
fn open_with(path: String, desktop_id: String) -> Result<(), String> {
    let app = collect_desktop_apps()
        .into_iter()
        .find(|a| a.desktop_id == desktop_id)
        .ok_or_else(|| format!("Aplikasi {} tidak ditemukan", desktop_id))?;
    let args = expand_exec_args(&app.exec, Path::new(&path));
    let (prog, rest) = args.split_first().ok_or("Exec aplikasi kosong")?;
    Command::new(prog)
        .args(rest)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Gagal menjalankan {}: {}", app.name, e))?;
    Ok(())
}

#[tauri::command]
fn set_default_app(path: String, desktop_id: String) -> Result<(), String> {
    let mime = mime_for_path(Path::new(&path));
    let out = Command::new("xdg-mime")
        .args(["default", &desktop_id, &mime])
        .output()
        .map_err(|e| format!("xdg-mime tidak bisa dijalankan: {}", e))?;
    if out.status.success() {
        Ok(())
    } else {
        Err(command_error("xdg-mime default", &out))
    }
}

// ---------- archives ----------
#[derive(PartialEq)]
pub(crate) enum ArchiveKind {
    Zip,
    Tar,
    SevenZip,
    Rar,
    Other,
}

pub(crate) fn archive_kind(path: &Path) -> ArchiveKind {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    if name.ends_with(".zip") {
        ArchiveKind::Zip
    } else if name.ends_with(".tar")
        || name.ends_with(".tar.gz")
        || name.ends_with(".tgz")
        || name.ends_with(".tar.xz")
        || name.ends_with(".txz")
        || name.ends_with(".tar.bz2")
        || name.ends_with(".tbz2")
        || name.ends_with(".tar.zst")
    {
        ArchiveKind::Tar
    } else if name.ends_with(".7z") {
        ArchiveKind::SevenZip
    } else if name.ends_with(".rar") {
        ArchiveKind::Rar
    } else {
        ArchiveKind::Other
    }
}

fn archive_stem(path: &Path) -> String {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let lower = name.to_ascii_lowercase();
    for suffix in [".tar.gz", ".tar.xz", ".tar.bz2", ".tar.zst"] {
        if lower.ends_with(suffix) {
            return name[..name.len() - suffix.len()].to_string();
        }
    }
    Path::new(&name)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or(name)
}

#[tauri::command]
fn compress_paths(paths: Vec<String>, dest_dir: String) -> Result<String, String> {
    if paths.is_empty() {
        return Err("Tidak ada item untuk dikompres".into());
    }
    if which("7z").is_none() {
        return Err("7z tidak ditemukan di PATH, tidak bisa membuat arsip ZIP".into());
    }
    let dest = PathBuf::from(&dest_dir);
    if !dest.is_dir() {
        return Err(format!("Folder tujuan tidak ditemukan: {}", dest_dir));
    }
    let sources: Vec<PathBuf> = paths.iter().map(|p| absolutize(Path::new(p))).collect();
    for src in &sources {
        if !lexists(src) {
            return Err(format!("Path tidak ditemukan: {}", src.display()));
        }
    }
    let archive_name = if sources.len() == 1 {
        let src = &sources[0];
        let stem = if src.is_dir() {
            src.file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| "Archive".to_string())
        } else {
            src.file_stem()
                .map(|s| s.to_string_lossy().into_owned())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Archive".to_string())
        };
        format!("{}.zip", stem)
    } else {
        "Archive.zip".to_string()
    };
    let archive_path = unique_numbered_path(&absolutize(&dest).join(&archive_name));
    // Run from the shared parent with bare names when possible so the
    // archive stores clean relative paths; otherwise from "/" with
    // root-relative paths.
    let parents: Vec<PathBuf> = sources
        .iter()
        .map(|s| {
            s.parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_else(|| PathBuf::from("/"))
        })
        .collect();
    let (cwd, args): (PathBuf, Vec<String>) = if parents.iter().all(|p| *p == parents[0]) {
        (
            parents[0].clone(),
            sources
                .iter()
                .map(|s| {
                    s.file_name()
                        .map(|n| n.to_string_lossy().into_owned())
                        .unwrap_or_default()
                })
                .collect(),
        )
    } else {
        (
            PathBuf::from("/"),
            sources
                .iter()
                .map(|s| s.to_string_lossy().trim_start_matches('/').to_string())
                .collect(),
        )
    };
    let out = Command::new("7z")
        .args(["a", "-tzip", "-mx=5"])
        .arg(&archive_path)
        .arg("--")
        .args(&args)
        .current_dir(&cwd)
        .output()
        .map_err(|e| format!("Gagal menjalankan 7z: {}", e))?;
    if !out.status.success() {
        let _ = fs::remove_file(&archive_path);
        return Err(command_error("7z", &out));
    }
    Ok(archive_path.to_string_lossy().into_owned())
}

/// Full entry names inside an archive (not just the top level).
fn list_archive_entries(path: &Path) -> Result<Vec<String>, String> {
    let abs = absolutize(path);
    let lines: Vec<String> = match archive_kind(path) {
        ArchiveKind::Zip if which("unzip").is_some() => {
            let out = Command::new("unzip")
                .arg("-Z1")
                .arg(&abs)
                .output()
                .map_err(|e| format!("Gagal menjalankan unzip: {}", e))?;
            if !out.status.success() {
                return Err(command_error("unzip", &out));
            }
            String::from_utf8_lossy(&out.stdout)
                .lines()
                .map(|s| s.to_string())
                .collect()
        }
        ArchiveKind::Tar => {
            let out = Command::new("tar")
                .arg("-tf")
                .arg(&abs)
                .output()
                .map_err(|e| format!("Gagal menjalankan tar: {}", e))?;
            if !out.status.success() {
                return Err(command_error("tar", &out));
            }
            String::from_utf8_lossy(&out.stdout)
                .lines()
                .map(|s| s.to_string())
                .collect()
        }
        _ => {
            // zip without unzip, 7z, rar, anything else: 7z technical listing.
            if which("7z").is_none() {
                return Err("7z tidak ditemukan di PATH, tidak bisa membaca arsip ini".into());
            }
            let out = Command::new("7z")
                .args(["l", "-slt"])
                .arg(&abs)
                .output()
                .map_err(|e| format!("Gagal menjalankan 7z: {}", e))?;
            if !out.status.success() {
                return Err(command_error("7z", &out));
            }
            let text = String::from_utf8_lossy(&out.stdout);
            let mut entries = Vec::new();
            let mut past_separator = false;
            for line in text.lines() {
                if line.starts_with("----------") {
                    past_separator = true;
                    continue;
                }
                if past_separator {
                    if let Some(rest) = line.strip_prefix("Path = ") {
                        entries.push(rest.trim().to_string());
                    }
                }
            }
            entries
        }
    };
    Ok(lines.into_iter().filter(|s| !s.trim().is_empty()).collect())
}

#[tauri::command]
fn list_archive(path: String) -> Result<Vec<String>, String> {
    let p = PathBuf::from(&path);
    if !lexists(&p) {
        return Err(format!("Arsip tidak ditemukan: {}", path));
    }
    let entries = list_archive_entries(&p)?;
    let mut top: Vec<String> = Vec::new();
    for entry in &entries {
        let clean = entry.trim_start_matches("./").trim_start_matches('/');
        let first = clean.split('/').next().unwrap_or("").trim();
        if !first.is_empty() && first != "." && !top.iter().any(|t| t == first) {
            top.push(first.to_string());
        }
    }
    Ok(top)
}

fn is_unsafe_archive_entry(entry: &str) -> bool {
    let e = entry.trim();
    if e.starts_with('/') || e.starts_with('\\') {
        return true;
    }
    // Windows drive-absolute like C:\ or C:/
    let bytes = e.as_bytes();
    if bytes.len() >= 3 && bytes[1] == b':' && (bytes[2] == b'/' || bytes[2] == b'\\') {
        return true;
    }
    e.split(['/', '\\']).any(|part| part == "..")
}

#[tauri::command]
fn extract_archive(path: String, dest_dir: String, to_folder: bool) -> Result<String, String> {
    let archive = PathBuf::from(&path);
    if !lexists(&archive) {
        return Err(format!("Arsip tidak ditemukan: {}", path));
    }
    let dest = PathBuf::from(&dest_dir);
    fs::create_dir_all(&dest).map_err(|e| e.to_string())?;
    // Reject path traversal when the entry list is readable.
    if let Ok(entries) = list_archive_entries(&archive) {
        if let Some(bad) = entries.iter().find(|e| is_unsafe_archive_entry(e)) {
            return Err(format!(
                "Arsip ditolak: entri \"{}\" mencoba keluar dari folder tujuan",
                bad
            ));
        }
    }
    let target = if to_folder {
        let dir = unique_folder(&dest, &archive_stem(&archive));
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        dir
    } else {
        dest.clone()
    };
    let abs_archive = absolutize(&archive);
    let abs_target = absolutize(&target);
    let run_7z = |archive: &Path, target: &Path| -> Result<std::process::Output, String> {
        if which("7z").is_none() {
            return Err("7z tidak ditemukan di PATH, tidak bisa mengekstrak arsip ini".into());
        }
        Command::new("7z")
            .args(["x", "-y"])
            .arg(format!("-o{}", target.display()))
            .arg(archive)
            .output()
            .map_err(|e| format!("Gagal menjalankan 7z: {}", e))
    };
    let out = match archive_kind(&archive) {
        ArchiveKind::Zip => {
            if which("unzip").is_some() {
                Command::new("unzip")
                    .args(["-o", "-q"])
                    .arg(&abs_archive)
                    .arg("-d")
                    .arg(&abs_target)
                    .output()
                    .map_err(|e| format!("Gagal menjalankan unzip: {}", e))?
            } else {
                run_7z(&abs_archive, &abs_target)?
            }
        }
        ArchiveKind::Tar => Command::new("tar")
            .arg("-xf")
            .arg(&abs_archive)
            .arg("-C")
            .arg(&abs_target)
            .output()
            .map_err(|e| format!("Gagal menjalankan tar: {}", e))?,
        ArchiveKind::Rar => {
            if which("unrar").is_some() {
                let out = Command::new("unrar")
                    .args(["x", "-o+", "-y"])
                    .arg(&abs_archive)
                    .arg(format!("{}/", abs_target.display()))
                    .output()
                    .map_err(|e| format!("Gagal menjalankan unrar: {}", e))?;
                if out.status.success() {
                    out
                } else {
                    // Fall back to 7z before giving up.
                    match run_7z(&abs_archive, &abs_target) {
                        Ok(o) if o.status.success() => o,
                        _ => out,
                    }
                }
            } else {
                run_7z(&abs_archive, &abs_target)?
            }
        }
        ArchiveKind::SevenZip | ArchiveKind::Other => run_7z(&abs_archive, &abs_target)?,
    };
    if !out.status.success() {
        return Err(command_error("Ekstrak arsip", &out));
    }
    Ok(target.to_string_lossy().into_owned())
}

// ---------- bulk rename ----------
#[tauri::command]
fn bulk_rename(paths: Vec<String>, new_names: Vec<String>) -> Result<Vec<RenamePair>, String> {
    if paths.len() != new_names.len() {
        return Err(format!(
            "Jumlah path ({}) dan nama baru ({}) tidak sama",
            paths.len(),
            new_names.len()
        ));
    }
    let mut dests: Vec<PathBuf> = Vec::with_capacity(paths.len());
    for (path, new_name) in paths.iter().zip(new_names.iter()) {
        let name = new_name.trim();
        if !valid_name(name) {
            return Err(format!("Nama baru tidak valid: \"{}\"", new_name));
        }
        let src = PathBuf::from(path);
        if !lexists(&src) {
            return Err(format!("Path tidak ditemukan: {}", path));
        }
        let parent = src.parent().ok_or("Path tidak valid")?;
        dests.push(parent.join(name));
    }
    // Validate everything before touching the disk.
    let sources: HashSet<PathBuf> = paths.iter().map(PathBuf::from).collect();
    let mut seen_dests: HashSet<PathBuf> = HashSet::new();
    for (path, dest) in paths.iter().zip(dests.iter()) {
        if !seen_dests.insert(dest.clone()) {
            return Err(format!(
                "Dua item akan menjadi nama yang sama: \"{}\"",
                dest.file_name().unwrap_or_default().to_string_lossy()
            ));
        }
        if lexists(dest) && !sources.contains(dest) && dest != Path::new(path) {
            return Err(format!(
                "\"{}\" sudah ada dan tidak ikut di-rename",
                dest.file_name().unwrap_or_default().to_string_lossy()
            ));
        }
    }
    // Two phases via temp names so swaps (a->b, b->a) are safe.
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let stamp = COUNTER.fetch_add(1, Ordering::SeqCst);
    let mut temps: Vec<Option<PathBuf>> = Vec::with_capacity(paths.len());
    for (i, (path, dest)) in paths.iter().zip(dests.iter()).enumerate() {
        if dest == Path::new(path) {
            temps.push(None);
            continue;
        }
        let parent = dest.parent().ok_or("Path tidak valid")?;
        let mut temp = parent.join(format!(
            ".grove-rename-{}-{}-{}",
            std::process::id(),
            stamp,
            i
        ));
        let mut n = 0;
        while lexists(&temp) {
            n += 1;
            temp = parent.join(format!(
                ".grove-rename-{}-{}-{}-{}",
                std::process::id(),
                stamp,
                i,
                n
            ));
        }
        if let Err(e) = fs::rename(path, &temp) {
            // Roll back the ones already moved to temp names.
            for (j, t) in temps.iter().enumerate() {
                if let Some(t) = t {
                    let _ = fs::rename(t, &paths[j]);
                }
            }
            return Err(format!("Gagal rename {}: {}", path, e));
        }
        temps.push(Some(temp));
    }
    let mut pairs = Vec::with_capacity(paths.len());
    for (i, (path, dest)) in paths.iter().zip(dests.iter()).enumerate() {
        if let Some(temp) = &temps[i] {
            if let Err(e) = fs::rename(temp, dest) {
                return Err(format!("Gagal rename ke {}: {}", dest.display(), e));
            }
        }
        pairs.push(RenamePair {
            from: path.clone(),
            to: dest.to_string_lossy().into_owned(),
        });
    }
    Ok(pairs)
}

// ---------- transfers (sync + async with progress) ----------
#[tauri::command]
fn check_conflicts(paths: Vec<String>, dest_dir: String) -> Vec<String> {
    let dest = canonical_lexical(Path::new(&dest_dir));
    let mut conflicts = Vec::new();
    for p in &paths {
        let src = PathBuf::from(p);
        let name = match src.file_name() {
            Some(n) => n.to_string_lossy().into_owned(),
            None => continue,
        };
        let candidate = dest.join(&name);
        if lexists(&candidate) && candidate != canonical_lexical(&src) && !conflicts.contains(&name)
        {
            conflicts.push(name);
        }
    }
    conflicts
}

enum TransferTarget {
    /// Nothing to do (skip policy, or move within the same folder).
    Skip,
    /// Move within the same folder: result is the source itself.
    NoOp,
    Ready {
        target: PathBuf,
        replace: bool,
    },
}

fn resolve_transfer_target(
    src: &Path,
    dest_dir: &Path,
    mode: &str,
    policy: &str,
    planned: &HashSet<PathBuf>,
) -> Result<TransferTarget, String> {
    let name = src.file_name().ok_or("Path tidak valid")?;
    let src_abs = canonical_lexical(src);
    let dest_abs = canonical_lexical(dest_dir);
    let candidate = dest_abs.join(name);
    let src_is_real_dir = fs::symlink_metadata(src)
        .map(|md| md.is_dir() && !md.file_type().is_symlink())
        .unwrap_or(false);
    if src_is_real_dir && dest_abs.starts_with(&src_abs) {
        return Err(format!(
            "Tidak bisa {} folder ke dalam dirinya sendiri: {}",
            if mode == "move" {
                "memindahkan"
            } else {
                "menyalin"
            },
            src.display()
        ));
    }
    if candidate == src_abs {
        if mode == "move" {
            return Ok(TransferTarget::NoOp);
        }
        // Copy onto itself -> keep-both style duplicate.
        let target = unique_copy_path(&candidate, src.is_dir(), planned);
        return Ok(TransferTarget::Ready {
            target,
            replace: false,
        });
    }
    if lexists(&candidate) || planned.contains(&candidate) {
        match policy {
            "skip" => Ok(TransferTarget::Skip),
            "replace" if !planned.contains(&candidate) => {
                if src_abs.starts_with(&candidate) {
                    return Err(format!(
                        "Tidak bisa mengganti {} karena berisi item yang dipindahkan",
                        candidate.display()
                    ));
                }
                Ok(TransferTarget::Ready {
                    target: candidate,
                    replace: true,
                })
            }
            // keep_both, plus replace colliding with an earlier planned item
            _ => Ok(TransferTarget::Ready {
                target: unique_copy_path(&candidate, src.is_dir(), planned),
                replace: false,
            }),
        }
    } else {
        Ok(TransferTarget::Ready {
            target: candidate,
            replace: false,
        })
    }
}

fn validate_transfer(
    paths: &[String],
    dest_dir: &str,
    mode: &str,
    policy: &str,
) -> Result<(), String> {
    if mode != "copy" && mode != "move" {
        return Err(format!("Mode transfer tidak dikenal: {}", mode));
    }
    if !matches!(policy, "replace" | "skip" | "keep_both") {
        return Err(format!("Policy konflik tidak dikenal: {}", policy));
    }
    if !Path::new(dest_dir).is_dir() {
        return Err(format!("Folder tujuan tidak ditemukan: {}", dest_dir));
    }
    for p in paths {
        if !lexists(Path::new(p)) {
            return Err(format!("Path tidak ditemukan: {}", p));
        }
    }
    Ok(())
}

#[tauri::command]
fn transfer_sync(
    paths: Vec<String>,
    dest_dir: String,
    mode: String,
    policy: String,
) -> Result<Vec<String>, String> {
    validate_transfer(&paths, &dest_dir, &mode, &policy)?;
    let dest = PathBuf::from(&dest_dir);
    let mut planned: HashSet<PathBuf> = HashSet::new();
    let mut results = Vec::new();
    for p in &paths {
        let src = PathBuf::from(p);
        match resolve_transfer_target(&src, &dest, &mode, &policy, &planned)? {
            TransferTarget::Skip => {}
            TransferTarget::NoOp => results.push(p.clone()),
            TransferTarget::Ready { target, replace } => {
                planned.insert(target.clone());
                if replace && lexists(&target) {
                    remove_any(&target)?;
                }
                if mode == "move" {
                    if fs::rename(&src, &target).is_err() {
                        copy_recursive(&src, &target)?;
                        remove_any(&src)?;
                    }
                } else {
                    copy_recursive(&src, &target)?;
                }
                results.push(target.to_string_lossy().into_owned());
            }
        }
    }
    Ok(results)
}

#[tauri::command]
fn copy_paths(paths: Vec<String>, dest_dir: String) -> Result<Vec<String>, String> {
    transfer_sync(paths, dest_dir, "copy".into(), "keep_both".into())
}

#[tauri::command]
fn move_paths(paths: Vec<String>, dest_dir: String) -> Result<Vec<String>, String> {
    transfer_sync(paths, dest_dir, "move".into(), "keep_both".into())
}

// --- async transfer with progress + cancel ---
enum TaskKind {
    Dir,
    File(u64),
    Symlink,
}

struct TransferTask {
    src: PathBuf,
    dest: PathBuf,
    kind: TaskKind,
}

struct TransferPlanItem {
    src: PathBuf,
    target: PathBuf,
    replace: bool,
    tasks: Vec<TransferTask>,
}

fn flatten_transfer(
    src: &Path,
    dest: &Path,
    tasks: &mut Vec<TransferTask>,
    cancel: &AtomicBool,
) -> Result<(), String> {
    if cancel.load(Ordering::SeqCst) {
        return Err("cancelled".into());
    }
    let md = fs::symlink_metadata(src).map_err(|e| e.to_string())?;
    if md.file_type().is_symlink() {
        tasks.push(TransferTask {
            src: src.to_path_buf(),
            dest: dest.to_path_buf(),
            kind: TaskKind::Symlink,
        });
    } else if md.is_dir() {
        tasks.push(TransferTask {
            src: src.to_path_buf(),
            dest: dest.to_path_buf(),
            kind: TaskKind::Dir,
        });
        for e in fs::read_dir(src).map_err(|e| e.to_string())?.flatten() {
            flatten_transfer(&e.path(), &dest.join(e.file_name()), tasks, cancel)?;
        }
    } else {
        tasks.push(TransferTask {
            src: src.to_path_buf(),
            dest: dest.to_path_buf(),
            kind: TaskKind::File(md.len()),
        });
    }
    Ok(())
}

fn copy_file_chunked(
    src: &Path,
    dest: &Path,
    cancel: &AtomicBool,
    on_chunk: &mut dyn FnMut(u64),
) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let mut input = fs::File::open(src).map_err(|e| e.to_string())?;
    let mut output = fs::File::create(dest).map_err(|e| e.to_string())?;
    let mut buf = vec![0u8; 256 * 1024];
    loop {
        if cancel.load(Ordering::SeqCst) {
            drop(output);
            let _ = fs::remove_file(dest);
            return Err("cancelled".into());
        }
        let n = input.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        output.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        on_chunk(n as u64);
    }
    if let Ok(md) = fs::metadata(src) {
        let _ = fs::set_permissions(dest, md.permissions());
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn run_transfer(
    app: &tauri::AppHandle,
    id: &str,
    paths: Vec<String>,
    dest_dir: String,
    mode: &str,
    policy: &str,
    cancel: &AtomicBool,
) -> (Vec<String>, Option<String>, bool) {
    let dest = PathBuf::from(&dest_dir);
    let mut planned: HashSet<PathBuf> = HashSet::new();
    let mut items: Vec<TransferPlanItem> = Vec::new();
    let mut results: Vec<String> = Vec::new();
    // Planning pass: resolve targets, flatten, count totals up front.
    for p in &paths {
        let src = PathBuf::from(p);
        match resolve_transfer_target(&src, &dest, mode, policy, &planned) {
            Ok(TransferTarget::Skip) => {}
            Ok(TransferTarget::NoOp) => results.push(p.clone()),
            Ok(TransferTarget::Ready { target, replace }) => {
                planned.insert(target.clone());
                let mut tasks = Vec::new();
                if let Err(e) = flatten_transfer(&src, &target, &mut tasks, cancel) {
                    let cancelled = e == "cancelled";
                    return (results, if cancelled { None } else { Some(e) }, cancelled);
                }
                items.push(TransferPlanItem {
                    src,
                    target,
                    replace,
                    tasks,
                });
            }
            Err(e) => return (results, Some(e), false),
        }
    }
    let total_files: u64 = items
        .iter()
        .flat_map(|i| i.tasks.iter())
        .filter(|t| !matches!(t.kind, TaskKind::Dir))
        .count() as u64;
    let bytes_total: u64 = items
        .iter()
        .flat_map(|i| i.tasks.iter())
        .map(|t| match t.kind {
            TaskKind::File(size) => size,
            _ => 0,
        })
        .sum();
    let mut done_files: u64 = 0;
    let mut bytes_done: u64 = 0;
    let mut last_emit = Instant::now() - Duration::from_millis(200);
    let mut emit = |current: &str, force: bool, done_files: u64, bytes_done: u64| {
        if force || last_emit.elapsed() >= Duration::from_millis(100) {
            last_emit = Instant::now();
            let _ = app.emit(
                "transfer-progress",
                TransferProgress {
                    id: id.to_string(),
                    done_files,
                    total_files,
                    current: current.to_string(),
                    bytes_done,
                    bytes_total,
                },
            );
        }
    };
    emit("", true, 0, 0);
    for item in &items {
        if cancel.load(Ordering::SeqCst) {
            return (results, None, true);
        }
        if item.replace && lexists(&item.target) {
            if let Err(e) = remove_any(&item.target) {
                return (results, Some(e), false);
            }
        }
        let mut item_error: Option<String> = None;
        for task in &item.tasks {
            if cancel.load(Ordering::SeqCst) {
                return (results, None, true);
            }
            let current = task
                .src
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default();
            let result = match &task.kind {
                TaskKind::Dir => fs::create_dir_all(&task.dest).map_err(|e| e.to_string()),
                TaskKind::Symlink => {
                    if let Some(parent) = task.dest.parent() {
                        let _ = fs::create_dir_all(parent);
                    }
                    if lexists(&task.dest) {
                        let _ = remove_any(&task.dest);
                    }
                    #[cfg(unix)]
                    {
                        fs::read_link(&task.src)
                            .map_err(|e| e.to_string())
                            .and_then(|target| {
                                std::os::unix::fs::symlink(&target, &task.dest)
                                    .map_err(|e| e.to_string())
                            })
                    }
                    #[cfg(not(unix))]
                    {
                        Err("Symlink tidak didukung".to_string())
                    }
                }
                TaskKind::File(_) => {
                    let mut chunk_bytes = bytes_done;
                    let mut on_chunk = |n: u64| {
                        chunk_bytes += n;
                        emit(&current, false, done_files, chunk_bytes);
                    };
                    let r = copy_file_chunked(&task.src, &task.dest, cancel, &mut on_chunk);
                    bytes_done = chunk_bytes;
                    r
                }
            };
            match result {
                Ok(()) => {
                    if !matches!(task.kind, TaskKind::Dir) {
                        done_files += 1;
                        emit(&current, true, done_files, bytes_done);
                    }
                }
                Err(e) => {
                    if e == "cancelled" {
                        return (results, None, true);
                    }
                    item_error = Some(e);
                    break;
                }
            }
        }
        if let Some(e) = item_error {
            return (results, Some(e), false);
        }
        // Async move is always copy + delete so progress stays real.
        if mode == "move" && item.src != item.target {
            if let Err(e) = remove_any(&item.src) {
                return (results, Some(e), false);
            }
        }
        results.push(item.target.to_string_lossy().into_owned());
    }
    emit("", true, done_files, bytes_done);
    (results, None, false)
}

#[tauri::command]
fn start_transfer(
    app: tauri::AppHandle,
    state: State<'_, TransferState>,
    paths: Vec<String>,
    dest_dir: String,
    mode: String,
    policy: String,
) -> Result<String, String> {
    validate_transfer(&paths, &dest_dir, &mode, &policy)?;
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let n = COUNTER.fetch_add(1, Ordering::SeqCst);
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let id = format!("transfer-{}-{}-{}", std::process::id(), millis, n);
    let cancel = Arc::new(AtomicBool::new(false));
    if let Ok(mut map) = state.cancels.lock() {
        map.insert(id.clone(), cancel.clone());
    }
    let cancels = state.cancels.clone();
    let thread_id = id.clone();
    std::thread::spawn(move || {
        let (results, error, cancelled) =
            run_transfer(&app, &thread_id, paths, dest_dir, &mode, &policy, &cancel);
        let _ = app.emit(
            "transfer-done",
            TransferDone {
                id: thread_id.clone(),
                results,
                error,
                cancelled,
                mode,
            },
        );
        if let Ok(mut map) = cancels.lock() {
            map.remove(&thread_id);
        }
    });
    Ok(id)
}

#[tauri::command]
fn cancel_transfer(state: State<'_, TransferState>, id: String) -> bool {
    if let Ok(map) = state.cancels.lock() {
        if let Some(flag) = map.get(&id) {
            flag.store(true, Ordering::SeqCst);
            return true;
        }
    }
    false
}

// ---------- search ----------
#[tauri::command]
fn search_files(root: String, query: String, show_hidden: bool) -> Vec<Entry> {
    search_advanced(root, query, show_hidden, true, false)
}

fn is_text_ext(ext: &str) -> bool {
    matches!(
        ext,
        "" | "txt"
            | "text"
            | "md"
            | "markdown"
            | "rst"
            | "log"
            | "json"
            | "jsonc"
            | "toml"
            | "yaml"
            | "yml"
            | "xml"
            | "html"
            | "htm"
            | "css"
            | "csv"
            | "tsv"
            | "ini"
            | "cfg"
            | "conf"
            | "env"
            | "rs"
            | "py"
            | "js"
            | "mjs"
            | "cjs"
            | "ts"
            | "tsx"
            | "jsx"
            | "c"
            | "h"
            | "cpp"
            | "cc"
            | "hpp"
            | "java"
            | "go"
            | "sh"
            | "bash"
            | "zsh"
            | "fish"
            | "php"
            | "rb"
            | "lua"
            | "sql"
            | "kt"
            | "swift"
            | "vue"
            | "svelte"
            | "lock"
            | "gitignore"
            | "dockerignore"
    )
}

fn content_snippet(path: &Path, query_lower: &str) -> Option<String> {
    // Never search inside secret files (.env, keys, credentials, ...).
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    if is_secret_file(&name) {
        return None;
    }
    let md = fs::metadata(path).ok()?;
    if !md.is_file() || md.len() >= 1024 * 1024 {
        return None;
    }
    let bytes = fs::read(path).ok()?;
    if bytes[..bytes.len().min(8192)].contains(&0) {
        return None;
    }
    let text = String::from_utf8_lossy(&bytes);
    for line in text.lines() {
        if line.to_lowercase().contains(query_lower) {
            let trimmed = line.trim();
            let snippet: String = trimmed.chars().take(160).collect();
            return Some(snippet);
        }
    }
    None
}

#[tauri::command]
fn search_advanced(
    root: String,
    query: String,
    show_hidden: bool,
    subfolders: bool,
    content: bool,
) -> Vec<Entry> {
    let q = query.trim().to_lowercase();
    let mut out = Vec::new();
    if q.is_empty() {
        return out;
    }
    fn walk(
        dir: &Path,
        q: &str,
        show_hidden: bool,
        subfolders: bool,
        content: bool,
        depth: usize,
        out: &mut Vec<Entry>,
    ) {
        if out.len() >= 500 {
            return;
        }
        let rd = match fs::read_dir(dir) {
            Ok(r) => r,
            Err(_) => return,
        };
        for e in rd.flatten() {
            if out.len() >= 500 {
                return;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            if !show_hidden && name.starts_with('.') {
                continue;
            }
            let p = e.path();
            let name_match = name.to_lowercase().contains(q);
            let mut snippet = None;
            if content && !p.is_dir() && is_text_ext(&ext_of(&p)) {
                snippet = content_snippet(&p, q);
            }
            if name_match || snippet.is_some() {
                if let Some(mut en) = entry_of(&p) {
                    en.snippet = snippet;
                    out.push(en);
                }
            }
            if subfolders && depth < 6 && p.is_dir() && !p.is_symlink() {
                walk(&p, q, show_hidden, subfolders, content, depth + 1, out);
            }
        }
    }
    walk(
        Path::new(&root),
        &q,
        show_hidden,
        subfolders,
        content,
        0,
        &mut out,
    );
    out
}

// ---------- disk usage ----------
fn recursive_size_budget(path: &Path, budget: &mut u64) -> u64 {
    let md = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => return 0,
    };
    if !md.is_dir() || md.file_type().is_symlink() {
        return md.len();
    }
    let mut total = 0u64;
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            if *budget == 0 {
                return total;
            }
            *budget -= 1;
            let p = e.path();
            if let Ok(emd) = fs::symlink_metadata(&p) {
                if emd.is_dir() && !emd.file_type().is_symlink() {
                    stack.push(p);
                } else {
                    total += emd.len();
                }
            }
        }
    }
    total
}

#[tauri::command]
fn disk_usage(path: String) -> Result<Vec<UsageEntry>, String> {
    let root = PathBuf::from(&path);
    let rd = fs::read_dir(&root).map_err(|e| format!("{}: {}", path, e))?;
    // Shared entry budget across all children so huge trees can't hang the UI.
    let mut budget: u64 = 500_000;
    let mut out = Vec::new();
    for e in rd.flatten() {
        let p = e.path();
        let is_dir = p.is_dir();
        let size = recursive_size_budget(&p, &mut budget);
        out.push(UsageEntry {
            name: e.file_name().to_string_lossy().into_owned(),
            path: p.to_string_lossy().into_owned(),
            size,
            is_dir,
        });
    }
    out.sort_by(|a, b| b.size.cmp(&a.size).then_with(|| a.name.cmp(&b.name)));
    Ok(out)
}

// ---------- clipboard (wl-copy / wl-paste) ----------
fn wl_copy(content: &str, mime_type: Option<&str>) -> Result<(), String> {
    if which("wl-copy").is_none() {
        return Err("wl-copy tidak ditemukan di PATH".into());
    }
    let mut cmd = Command::new("wl-copy");
    if let Some(t) = mime_type {
        cmd.args(["--type", t]);
    }
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Gagal menjalankan wl-copy: {}", e))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(content.as_bytes())
            .map_err(|e| e.to_string())?;
    }
    // wl-copy forks to serve the selection; give the parent a moment to
    // exit, but don't kill a still-running process (it owns the clipboard).
    let deadline = Instant::now() + Duration::from_millis(600);
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                return if status.success() {
                    Ok(())
                } else {
                    Err(format!("wl-copy gagal (exit {})", status))
                };
            }
            Ok(None) => {
                if Instant::now() >= deadline {
                    return Ok(());
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            Err(_) => return Ok(()),
        }
    }
}

#[tauri::command]
fn clipboard_write_files(paths: Vec<String>, cut: bool) -> Result<(), String> {
    let mut content = String::from(if cut { "cut" } else { "copy" });
    for p in &paths {
        content.push('\n');
        content.push_str(&file_uri(Path::new(p)));
    }
    content.push('\n');
    wl_copy(&content, Some("x-special/gnome-copied-files"))
}

/// Parse x-special/gnome-copied-files payload: "copy|cut" line, then URIs.
fn parse_clipboard_files(text: &str) -> ClipboardFiles {
    let mut lines = text.lines();
    let mode = match lines.next().map(|s| s.trim()) {
        Some("copy") => "copy",
        Some("cut") => "cut",
        _ => {
            return ClipboardFiles {
                mode: String::new(),
                paths: Vec::new(),
            }
        }
    };
    let mut paths = Vec::new();
    for line in lines {
        let line = line.trim();
        if let Some(rest) = line.strip_prefix("file://") {
            // file:///path or file://localhost/path
            let path_part = if rest.starts_with('/') {
                rest
            } else if let Some(idx) = rest.find('/') {
                &rest[idx..]
            } else {
                continue;
            };
            paths.push(percent_decode(path_part));
        }
    }
    if paths.is_empty() {
        return ClipboardFiles {
            mode: String::new(),
            paths,
        };
    }
    ClipboardFiles {
        mode: mode.to_string(),
        paths,
    }
}

#[tauri::command]
fn clipboard_read_files() -> Result<ClipboardFiles, String> {
    if which("wl-paste").is_none() {
        return Ok(ClipboardFiles {
            mode: String::new(),
            paths: Vec::new(),
        });
    }
    let out = Command::new("wl-paste")
        .args(["--type", "x-special/gnome-copied-files"])
        .output();
    match out {
        Ok(out) if out.status.success() => {
            Ok(parse_clipboard_files(&String::from_utf8_lossy(&out.stdout)))
        }
        _ => Ok(ClipboardFiles {
            mode: String::new(),
            paths: Vec::new(),
        }),
    }
}

#[tauri::command]
fn clipboard_write_text(text: String) -> Result<(), String> {
    wl_copy(&text, None)
}

// ---------- terminal / editor / executable / eject ----------
fn dir_of(path: &Path) -> PathBuf {
    if path.is_dir() {
        path.to_path_buf()
    } else {
        path.parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("/"))
    }
}

#[tauri::command]
fn open_terminal(path: String) -> Result<String, String> {
    let dir = dir_of(Path::new(&path));
    let mut candidates: Vec<Vec<String>> = Vec::new();
    if let Ok(term) = std::env::var("TERMINAL") {
        let tokens = split_exec(term.trim());
        if !tokens.is_empty() {
            candidates.push(tokens);
        }
    }
    for name in [
        "kitty",
        "alacritty",
        "foot",
        "wezterm",
        "gnome-terminal",
        "konsole",
        "xterm",
    ] {
        candidates.push(vec![name.to_string()]);
    }
    for tokens in candidates {
        let prog = &tokens[0];
        if which(prog).is_none() {
            continue;
        }
        let base = Path::new(prog)
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| prog.clone());
        let dir_str = dir.to_string_lossy().into_owned();
        let mut args: Vec<String> = tokens[1..].to_vec();
        match base.as_str() {
            "kitty" => args.extend(["--directory".into(), dir_str]),
            "alacritty" => args.extend(["--working-directory".into(), dir_str]),
            "foot" => args.extend(["-D".into(), dir_str]),
            "wezterm" => args.extend(["start".into(), "--cwd".into(), dir_str]),
            "gnome-terminal" => args.extend(["--working-directory".into(), dir_str]),
            "konsole" => args.extend(["--workdir".into(), dir_str]),
            _ => {}
        }
        Command::new(prog)
            .args(&args)
            .current_dir(&dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Gagal menjalankan {}: {}", base, e))?;
        return Ok(base);
    }
    Err("Tidak ada terminal yang ditemukan (kitty/alacritty/foot/wezterm/gnome-terminal/konsole/xterm)".into())
}

#[tauri::command]
fn open_editor(path: String) -> Result<String, String> {
    for name in ["code", "codium"] {
        if which(name).is_some() {
            Command::new(name)
                .arg(&path)
                .current_dir(dir_of(Path::new(&path)))
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .map_err(|e| format!("Gagal menjalankan {}: {}", name, e))?;
            return Ok(name.to_string());
        }
    }
    Err("Editor VS Code (code/codium) tidak ditemukan di PATH".into())
}

#[tauri::command]
fn run_executable(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !lexists(&p) {
        return Err(format!("Path tidak ditemukan: {}", path));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let executable = fs::metadata(&p)
            .map(|md| md.is_file() && md.permissions().mode() & 0o111 != 0)
            .unwrap_or(false);
        if !executable {
            return Err(format!("{} bukan file yang bisa dieksekusi", path));
        }
    }
    Command::new(&p)
        .current_dir(dir_of(&p))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Gagal menjalankan {}: {}", path, e))?;
    Ok(())
}

#[tauri::command]
fn eject_mount(path: String) -> Result<String, String> {
    let out = Command::new("findmnt")
        .args(["-no", "SOURCE", "--target", &path])
        .output()
        .map_err(|e| format!("findmnt tidak bisa dijalankan: {}", e))?;
    let device = String::from_utf8_lossy(&out.stdout)
        .lines()
        .next()
        .unwrap_or("")
        .trim()
        .replace("\\x20", " ");
    if device.is_empty() {
        return Err(format!("Tidak ditemukan device untuk {}", path));
    }
    let out = Command::new("udisksctl")
        .args(["unmount", "-b", &device])
        .output()
        .map_err(|e| format!("udisksctl tidak bisa dijalankan: {}", e))?;
    if out.status.success() {
        let msg = String::from_utf8_lossy(&out.stdout).trim().to_string();
        Ok(if msg.is_empty() {
            format!("Berhasil eject {}", device)
        } else {
            msg
        })
    } else {
        Err(command_error("udisksctl unmount", &out))
    }
}

// ---------- v1.6.0: drives (HDD internal + removable) ----------
// Sumber daftar: `lsblk --json` (util-linux, selalu ada di Linux desktop),
// mount/unmount/eject lewat udisksctl (polkit user, tanpa sudo). Partisi
// sistem (EFI, MSR, swap, recovery, root/home) disembunyikan: yang tampil
// hanya filesystem yang relevan untuk file user, termasuk yang belum
// ter-mount — HDD internal yang tidak ada di fstab sebelumnya tidak
// pernah tampil sama sekali di Grove.

const DRIVE_FILESYSTEMS: &[&str] = &[
    "ntfs", "ntfs3", "vfat", "exfat", "ext2", "ext3", "ext4", "btrfs", "xfs",
    "f2fs", "hfsplus", "apfs", "udf", "iso9660", "crypto_LUKS",
];

fn is_system_mountpoint(mp: &str) -> bool {
    mp == "/"
        || mp == "/home"
        || mp.starts_with("/boot")
        || mp.starts_with("/efi")
        || mp.starts_with("/var/")
        || mp.starts_with("/usr")
        || mp.starts_with("/etc")
        || mp.starts_with("/root")
        || mp.starts_with("/srv")
        || mp.starts_with("/opt")
        || mp.starts_with("/snap")
        || mp.starts_with("/nix")
}

fn drive_display_name(label: Option<&str>, size: u64) -> String {
    if let Some(l) = label.map(str::trim).filter(|l| !l.is_empty()) {
        return l.to_string();
    }
    // Gaya gio/Nautilus untuk volume tanpa label: "118 GB Volume".
    let gb = (size as f64 / 1_000_000_000.0).round();
    if size >= 1_000_000_000 {
        format!("{} GB Volume", gb as u64)
    } else {
        format!("{} MB Volume", (size as f64 / 1_000_000.0).round() as u64)
    }
}

#[derive(Clone, Default)]
struct DriveParent {
    model: Option<String>,
    tran: Option<String>,
    rota: bool,
    hotplug: bool,
    rm: bool,
}

fn parse_lsblk_drives(text: &str) -> Vec<Drive> {
    let Ok(v) = serde_json::from_str::<serde_json::Value>(text) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    if let Some(devs) = v.get("blockdevices").and_then(|d| d.as_array()) {
        for d in devs {
            walk_block_device(d, &DriveParent::default(), &mut out);
        }
    }
    // Internal dulu (HDD/SSD tetap), lalu removable; dalam grup urut nama.
    out.sort_by(|a, b| {
        a.removable
            .cmp(&b.removable)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.device.cmp(&b.device))
    });
    out
}

fn walk_block_device(
    node: &serde_json::Value,
    parent: &DriveParent,
    out: &mut Vec<Drive>,
) {
    let get_str = |k: &str| node.get(k).and_then(|x| x.as_str()).map(str::to_string);
    let get_bool = |k: &str| node.get(k).and_then(|x| x.as_bool()).unwrap_or(false);
    let ty = get_str("type").unwrap_or_default();
    let mut ctx = parent.clone();
    if ty == "disk" {
        ctx.model = get_str("model").map(|m| m.trim().to_string()).filter(|m| !m.is_empty());
        ctx.tran = get_str("tran");
        ctx.rota = get_bool("rota");
        ctx.hotplug = get_bool("hotplug");
        ctx.rm = get_bool("rm");
    }
    if ty == "part" || ty == "disk" || ty == "crypt" {
        if let Some(d) = drive_from_node(node, &ctx) {
            out.push(d);
        }
    }
    if let Some(children) = node.get("children").and_then(|c| c.as_array()) {
        for c in children {
            walk_block_device(c, &ctx, out);
        }
    }
}

fn drive_from_node(node: &serde_json::Value, ctx: &DriveParent) -> Option<Drive> {
    let get_str = |k: &str| node.get(k).and_then(|x| x.as_str()).map(str::to_string);
    let get_bool = |k: &str| node.get(k).and_then(|x| x.as_bool()).unwrap_or(false);
    let fstype = get_str("fstype")?;
    if !DRIVE_FILESYSTEMS.contains(&fstype.as_str()) {
        return None; // swap, tanpa filesystem (MSR), raid member, dll.
    }
    let size = node.get("size").and_then(|x| x.as_u64()).unwrap_or(0);
    if size < 100_000_000 {
        return None; // partisi kecil sistem
    }
    let parttype = get_str("parttypename").unwrap_or_default().to_lowercase();
    if parttype.contains("efi") || parttype.contains("recovery") {
        return None;
    }
    let label = get_str("label").filter(|l| !l.trim().is_empty());
    if label
        .as_deref()
        .map(|l| l.eq_ignore_ascii_case("recovery"))
        .unwrap_or(false)
    {
        return None;
    }
    let mountpoints: Vec<String> = node
        .get("mountpoints")
        .and_then(|m| m.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(str::to_string))
                .filter(|m| !m.is_empty() && m != "[SWAP]")
                .collect()
        })
        .unwrap_or_default();
    // Root/home adalah "Local disk", bukan drive terpisah di sidebar.
    if mountpoints.iter().any(|m| m == "/" || m == "/home") {
        return None;
    }
    let mountpoint = mountpoints
        .iter()
        .find(|m| {
            m.starts_with("/run/media/") || m.starts_with("/media/") || m.starts_with("/mnt")
        })
        .cloned()
        .or_else(|| mountpoints.iter().find(|m| !is_system_mountpoint(m)).cloned());
    if !mountpoints.is_empty() && mountpoint.is_none() {
        return None; // hanya ter-mount di lokasi sistem (mis. /boot)
    }
    let device = get_str("path")
        .or_else(|| get_str("name").map(|n| format!("/dev/{}", n)))?;
    let removable = ctx.rm
        || ctx.hotplug
        || get_bool("hotplug")
        || get_bool("rm")
        || ctx.tran.as_deref() == Some("usb");
    let (total, avail) = match &mountpoint {
        Some(mp) => {
            let (t, _u, a) = disk_space(Path::new(mp));
            (t, a)
        }
        None => (0, 0),
    };
    Some(Drive {
        name: drive_display_name(label.as_deref(), size),
        device,
        label,
        size,
        fstype,
        mountpoint,
        removable,
        rotational: ctx.rota || get_bool("rota"),
        read_only: get_bool("ro"),
        model: ctx.model.clone(),
        total,
        avail,
    })
}

fn list_drives_inner() -> Vec<Drive> {
    let out = Command::new("lsblk")
        .args([
            "--json", "-b", "-o",
            "NAME,PATH,TYPE,SIZE,FSTYPE,LABEL,MOUNTPOINTS,MODEL,ROTA,TRAN,HOTPLUG,RM,RO,PARTTYPENAME",
        ])
        .output();
    match out {
        Ok(out) if out.status.success() => {
            parse_lsblk_drives(&String::from_utf8_lossy(&out.stdout))
        }
        _ => Vec::new(),
    }
}

#[tauri::command]
async fn list_drives() -> Vec<Drive> {
    tauri::async_runtime::spawn_blocking(list_drives_inner)
        .await
        .unwrap_or_default()
}

/// Hanya device yang benar-benar ada di daftar drive Grove yang boleh
/// di-mount/unmount/eject — frontend tidak bisa menunjuk device sembarang.
fn known_drive(device: &str) -> Result<Drive, String> {
    list_drives_inner()
        .into_iter()
        .find(|d| d.device == device)
        .ok_or_else(|| format!("Drive {} tidak ditemukan", device))
}

fn humanize_udisks_error(what: &str, out: &std::process::Output) -> String {
    let text = format!(
        "{} {}",
        String::from_utf8_lossy(&out.stderr),
        String::from_utf8_lossy(&out.stdout)
    )
    .to_lowercase();
    if text.contains("not authorized") || text.contains("interactive authentication") {
        return format!(
            "{} ditolak: butuh otorisasi administrator (polkit) dan tidak ada agen otorisasi yang menjawab.",
            what
        );
    }
    if text.contains("busy") || text.contains("in use") || text.contains("target is busy") {
        return format!(
            "{} gagal: drive sedang dipakai aplikasi lain. Tutup file/folder dari drive itu lalu coba lagi.",
            what
        );
    }
    if text.contains("already mounted") {
        return format!("{}: drive sudah ter-mount.", what);
    }
    if text.contains("not mounted") {
        return format!("{}: drive belum ter-mount.", what);
    }
    if text.contains("unknown filesystem") || text.contains("no such") && text.contains("filesystem") {
        return format!(
            "{} gagal: filesystem tidak dikenali sistem (driver belum terpasang?).",
            what
        );
    }
    command_error(&format!("udisksctl {}", what.to_lowercase()), out)
}

/// "Mounted /dev/sda2 at /run/media/zyan/New Volume" -> mountpoint.
fn parse_udisks_mount_output(text: &str) -> Option<String> {
    let line = text.lines().find(|l| l.contains(" at "))?;
    let mp = line.rsplit(" at ").next()?.trim().trim_end_matches('.');
    if mp.starts_with('/') {
        Some(mp.to_string())
    } else {
        None
    }
}

fn mount_drive_inner(device: &str) -> Result<String, String> {
    let drive = known_drive(device)?;
    if let Some(mp) = drive.mountpoint {
        return Ok(mp);
    }
    let out = Command::new("udisksctl")
        .args(["mount", "-b", device])
        .output()
        .map_err(|e| format!("udisksctl tidak bisa dijalankan: {}", e))?;
    if !out.status.success() {
        return Err(humanize_udisks_error("Mount", &out));
    }
    if let Some(mp) = parse_udisks_mount_output(&String::from_utf8_lossy(&out.stdout)) {
        return Ok(mp);
    }
    // Fallback: tanya ulang daftar drive.
    known_drive(device)?
        .mountpoint
        .ok_or_else(|| "Mount berhasil tetapi mountpoint tidak ditemukan".to_string())
}

#[tauri::command]
async fn mount_drive(device: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || mount_drive_inner(&device))
        .await
        .unwrap_or_else(|e| Err(e.to_string()))
}

fn unmount_drive_inner(device: &str) -> Result<String, String> {
    let drive = known_drive(device)?;
    if drive.mountpoint.is_none() {
        return Ok(format!("{} sudah tidak ter-mount", drive.name));
    }
    let out = Command::new("udisksctl")
        .args(["unmount", "-b", device])
        .output()
        .map_err(|e| format!("udisksctl tidak bisa dijalankan: {}", e))?;
    if out.status.success() {
        Ok(format!("{} di-unmount", drive.name))
    } else {
        Err(humanize_udisks_error("Unmount", &out))
    }
}

#[tauri::command]
async fn unmount_drive(device: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || unmount_drive_inner(&device))
        .await
        .unwrap_or_else(|e| Err(e.to_string()))
}

/// /dev/sda2 -> /dev/sda, /dev/nvme0n1p2 -> /dev/nvme0n1, /dev/mmcblk0p1 -> /dev/mmcblk0
fn parent_disk_device(device: &str) -> String {
    let name = device.rsplit('/').next().unwrap_or(device);
    let base = if let Some(idx) = name.rfind('p') {
        // nvme0n1p2 / mmcblk0p1: 'p' sesudah digit, sisa sesudahnya digit semua
        let (head, tail) = name.split_at(idx);
        if head.chars().last().map(|c| c.is_ascii_digit()).unwrap_or(false)
            && tail[1..].chars().all(|c| c.is_ascii_digit())
            && tail.len() > 1
            && (head.starts_with("nvme") || head.starts_with("mmcblk") || head.starts_with("loop"))
        {
            head.to_string()
        } else {
            name.trim_end_matches(|c: char| c.is_ascii_digit()).to_string()
        }
    } else {
        name.trim_end_matches(|c: char| c.is_ascii_digit()).to_string()
    };
    format!("/dev/{}", base)
}

fn eject_drive_inner(device: &str) -> Result<String, String> {
    let drive = known_drive(device)?;
    if !drive.removable {
        return Err(format!(
            "{} adalah drive internal; gunakan Unmount, bukan Eject.",
            drive.name
        ));
    }
    if drive.mountpoint.is_some() {
        unmount_drive_inner(device)?;
    }
    let parent = parent_disk_device(device);
    let out = Command::new("udisksctl")
        .args(["power-off", "-b", &parent])
        .output()
        .map_err(|e| format!("udisksctl tidak bisa dijalankan: {}", e))?;
    if out.status.success() {
        Ok(format!("{} dikeluarkan; aman dicabut", drive.name))
    } else {
        Err(humanize_udisks_error("Eject", &out))
    }
}

#[tauri::command]
async fn eject_drive(device: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || eject_drive_inner(&device))
        .await
        .unwrap_or_else(|e| Err(e.to_string()))
}

// ---------- path bar: resolve / complete / signature ----------
#[tauri::command]
fn resolve_path(input: String, cwd: String) -> Result<String, String> {
    let input = input.trim();
    if input.is_empty() {
        return Err("Path kosong".into());
    }
    let expanded = expand_tilde(input);
    let resolved = if expanded.is_absolute() {
        normalize_lexical(&expanded)
    } else {
        let base = expand_tilde(cwd.trim());
        let base = if base.is_absolute() {
            base
        } else if cwd.trim().is_empty() {
            std::env::current_dir().unwrap_or_else(|_| home_dir())
        } else {
            absolutize(&base)
        };
        normalize_lexical(&base.join(&expanded))
    };
    if lexists(&resolved) {
        Ok(resolved.to_string_lossy().into_owned())
    } else {
        Err(format!("Path tidak ditemukan: {}", resolved.display()))
    }
}

#[tauri::command]
fn complete_path(input: String, cwd: String) -> Vec<String> {
    let expanded = expand_tilde(input.trim());
    let (parent, prefix) = if input.trim().ends_with('/') || input.trim().is_empty() {
        (expanded.clone(), String::new())
    } else {
        match expanded.parent() {
            Some(p) => (
                p.to_path_buf(),
                expanded
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_default(),
            ),
            None => (PathBuf::new(), expanded.to_string_lossy().into_owned()),
        }
    };
    let parent_abs = if parent.is_absolute() {
        normalize_lexical(&parent)
    } else {
        let base = expand_tilde(cwd.trim());
        let base = if base.is_absolute() {
            base
        } else if cwd.trim().is_empty() {
            std::env::current_dir().unwrap_or_else(|_| home_dir())
        } else {
            absolutize(&base)
        };
        normalize_lexical(&base.join(&parent))
    };
    let mut suggestions = Vec::new();
    if let Ok(rd) = fs::read_dir(&parent_abs) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if !prefix.starts_with('.') && name.starts_with('.') {
                continue;
            }
            if name.starts_with(&prefix) && e.path().is_dir() {
                suggestions.push(format!("{}/", parent_abs.join(&name).display()));
            }
        }
    }
    suggestions.sort();
    suggestions.truncate(12);
    suggestions
}

/// Signature isi direktori untuk auto-refresh polling. Dipanggil tiap 2 dtk
/// saat jendela fokus, jadi harus murah di folder ribuan file: satu lstat
/// per entri (mtime+size), jenis entri dari DirEntry::file_type() tanpa
/// syscall, tanpa alokasi String per item dan tanpa sort — hash per entri
/// digabung komutatif (wrapping_add) sehingga urutan read_dir tidak
/// berpengaruh, ditambah jumlah entri agar tambah/hapus selalu terdeteksi.
fn dir_signature_of(path: &Path) -> String {
    use std::os::unix::ffi::OsStrExt;
    let rd = match fs::read_dir(path) {
        Ok(r) => r,
        Err(_) => return String::new(),
    };
    fn fnv(mut h: u64, bytes: &[u8]) -> u64 {
        for &b in bytes {
            h ^= b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
        h
    }
    let mut acc: u64 = 0;
    let mut count: u64 = 0;
    for e in rd.flatten() {
        count += 1;
        // 0=file, 1=dir, 2=symlink, 3=lainnya/gagal — dari d_type readdir,
        // tanpa stat tambahan (sebelumnya p.is_dir() men-stat lagi per item).
        let kind: u8 = match e.file_type() {
            Ok(ft) if ft.is_dir() => 1,
            Ok(ft) if ft.is_symlink() => 2,
            Ok(ft) if ft.is_file() => 0,
            _ => 3,
        };
        let (mtime_ns, size) = fs::symlink_metadata(e.path())
            .map(|md| {
                let ns = md
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_nanos() as u64)
                    .unwrap_or(0);
                (ns, if kind == 1 { 0 } else { md.len() })
            })
            .unwrap_or((0, 0));
        let mut h: u64 = 0xcbf29ce484222325;
        h = fnv(h, e.file_name().as_os_str().as_bytes());
        h = fnv(h, &[0xff, kind]);
        h = fnv(h, &mtime_ns.to_le_bytes());
        h = fnv(h, &size.to_le_bytes());
        // Campur bit tinggi agar entri mirip tidak saling meniadakan.
        acc = acc.wrapping_add(h ^ h.rotate_left(32));
    }
    let mut hash = acc ^ count.wrapping_mul(0x9e3779b97f4a7c15);
    hash ^= hash >> 33;
    hash = hash.wrapping_mul(0xff51afd7ed558ccd);
    hash ^= hash >> 33;
    format!("{:016x}", hash)
}

#[tauri::command]
fn dir_signature(path: String) -> String {
    dir_signature_of(Path::new(&path))
}

// ---------- trash (freedesktop) ----------
fn trash_dirs() -> (PathBuf, PathBuf) {
    let data = std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| home_dir().join(".local/share"));
    let base = data.join("Trash");
    (base.join("files"), base.join("info"))
}

fn trash_info_content(original: &Path) -> String {
    trash_info_content_for(&original.to_string_lossy())
}

fn trash_info_content_for(original_display: &str) -> String {
    // DeletionDate local time via `date` to avoid chrono dependency
    let date = Command::new("date")
        .arg("+%Y-%m-%dT%H:%M:%S")
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();
    format!(
        "[Trash Info]\nPath={}\nDeletionDate={}\n",
        percent_encode(original_display),
        date
    )
}

fn current_uid() -> u32 {
    if let Ok(text) = fs::read_to_string("/proc/self/status") {
        for line in text.lines() {
            if let Some(rest) = line.strip_prefix("Uid:") {
                if let Some(first) = rest.split_whitespace().next() {
                    if let Ok(uid) = first.parse() {
                        return uid;
                    }
                }
            }
        }
    }
    1000
}

/// Mountpoint terpanjang yang memuat path, dari isi /proc/mounts.
/// Path di /proc/mounts ter-escape oktal (spasi = \040).
fn mount_root_from_mounts(mounts_text: &str, path: &Path) -> Option<PathBuf> {
    let mut best: Option<PathBuf> = None;
    for line in mounts_text.lines() {
        let mut cols = line.split_whitespace();
        let _source = cols.next()?;
        let Some(mp_raw) = cols.next() else { continue };
        let mp = mp_raw
            .replace("\\040", " ")
            .replace("\\011", "\t")
            .replace("\\012", "\n")
            .replace("\\134", "\\");
        let mp_path = PathBuf::from(&mp);
        if path == mp_path || path.starts_with(&mp_path) {
            if best
                .as_ref()
                .map(|b| mp.len() > b.to_string_lossy().len())
                .unwrap_or(true)
            {
                best = Some(mp_path);
            }
        }
    }
    best
}

fn mount_root_of(path: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string("/proc/mounts").ok()?;
    mount_root_from_mounts(&text, path)
}

/// Trash freedesktop per-drive: file di drive lain masuk
/// <mount>/.Trash-<uid>/{files,info} dengan Path= relatif terhadap root
/// mount (spesifikasi freedesktop), bukan disalin lintas filesystem ke
/// trash home. Bila folder itu tidak bisa dibuat (read-only), fallback
/// ke trash home agar operasi tetap jalan.
fn trash_target_for(src: &Path) -> (PathBuf, PathBuf, String) {
    let home_trash = trash_dirs();
    let Some(root) = mount_root_of(src) else {
        return (home_trash.0, home_trash.1, src.to_string_lossy().into_owned());
    };
    // Filesystem yang sama dengan home (termasuk root) -> trash home,
    // rename tetap satu filesystem. Drive lain -> trash per-drive.
    let root_str = root.to_string_lossy();
    let user_drive_mount = root_str.starts_with("/run/media/")
        || root_str.starts_with("/media/")
        || root_str.starts_with("/mnt/");
    if !user_drive_mount
        || mount_root_of(&home_dir()).as_deref() == Some(root.as_path())
    {
        return (home_trash.0, home_trash.1, src.to_string_lossy().into_owned());
    }
    let base = root.join(format!(".Trash-{}", current_uid()));
    let files = base.join("files");
    let info = base.join("info");
    if fs::create_dir_all(&files).is_ok() && fs::create_dir_all(&info).is_ok() {
        let rel = src
            .strip_prefix(&root)
            .map(|r| r.to_string_lossy().into_owned())
            .unwrap_or_else(|_| src.to_string_lossy().into_owned());
        (files, info, rel)
    } else {
        (home_trash.0, home_trash.1, src.to_string_lossy().into_owned())
    }
}

/// Semua trash yang terlihat: home + .Trash-<uid> di drive ter-mount.
fn all_trash_dirs() -> Vec<(PathBuf, PathBuf)> {
    let mut out = vec![trash_dirs()];
    for d in list_drives_inner() {
        if let Some(mp) = d.mountpoint {
            let base = Path::new(&mp).join(format!(".Trash-{}", current_uid()));
            let pair = (base.join("files"), base.join("info"));
            if pair.0.is_dir() && !out.contains(&pair) {
                out.push(pair);
            }
        }
    }
    out
}

fn trash_one(src: &Path) -> Result<PathBuf, String> {
    let (files, info, original_display) = trash_target_for(src);
    fs::create_dir_all(&files).map_err(|e| e.to_string())?;
    fs::create_dir_all(&info).map_err(|e| e.to_string())?;
    let name = src
        .file_name()
        .ok_or("Path tidak valid")?
        .to_string_lossy()
        .into_owned();
    let mut dest = files.join(&name);
    let mut n = 1;
    while lexists(&dest)
        || lexists(&info.join(format!(
            "{}.trashinfo",
            dest.file_name().unwrap().to_string_lossy()
        )))
    {
        n += 1;
        let stem = Path::new(&name)
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| name.clone());
        let ext = Path::new(&name)
            .extension()
            .map(|e| e.to_string_lossy().into_owned());
        let candidate = match &ext {
            Some(e) if !src.is_dir() => format!("{}.{}.{}", stem, n, e),
            _ => format!("{}.{}", name, n),
        };
        dest = files.join(candidate);
    }
    let info_path = info.join(format!(
        "{}.trashinfo",
        dest.file_name().unwrap().to_string_lossy()
    ));
    fs::write(&info_path, trash_info_content_for(&original_display)).map_err(|e| e.to_string())?;
    if fs::rename(src, &dest).is_err() {
        copy_recursive(src, &dest)?;
        remove_any(src)?;
    }
    Ok(dest)
}

#[tauri::command]
fn trash_paths(paths: Vec<String>) -> Result<Vec<TrashResult>, String> {
    let mut results = Vec::with_capacity(paths.len());
    for p in &paths {
        let trashed = trash_one(Path::new(p))?;
        results.push(TrashResult {
            original: p.clone(),
            trashed: trashed.to_string_lossy().into_owned(),
        });
    }
    Ok(results)
}

#[tauri::command]
fn list_trash() -> Vec<Entry> {
    let mut out = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for (files, _) in all_trash_dirs() {
        if let Ok(rd) = fs::read_dir(&files) {
            for e in rd.flatten() {
                if seen.insert(e.path()) {
                    if let Some(en) = entry_of(&e.path()) {
                        out.push(en);
                    }
                }
            }
        }
    }
    out
}

fn trash_original(trash_name: &str) -> Option<PathBuf> {
    let (_, info) = trash_dirs();
    trash_original_in(&info, trash_name, None)
}

/// Info trash dicari di folder info sejajar item-nya; Path= relatif
/// (trash per-drive) diselesaikan terhadap root mount drive itu.
fn trash_original_in(info: &Path, trash_name: &str, mount_root: Option<&Path>) -> Option<PathBuf> {
    let text = fs::read_to_string(info.join(format!("{}.trashinfo", trash_name))).ok()?;
    for line in text.lines() {
        if let Some(rest) = line.strip_prefix("Path=") {
            let decoded = percent_decode(rest.trim());
            let p = PathBuf::from(&decoded);
            return Some(if p.is_absolute() {
                p
            } else if let Some(root) = mount_root {
                root.join(p)
            } else {
                home_dir().join(p)
            });
        }
    }
    None
}

fn trash_info_dir_for_item(src: &Path) -> (PathBuf, Option<PathBuf>) {
    // <root>/.Trash-<uid>/files/<item> -> info sejajar, root = <root>
    if let Some(files_dir) = src.parent() {
        if files_dir.file_name().map(|n| n == "files").unwrap_or(false) {
            if let Some(base) = files_dir.parent() {
                let info = base.join("info");
                let mount_root = if base
                    .file_name()
                    .map(|n| n.to_string_lossy().starts_with(".Trash-"))
                    .unwrap_or(false)
                {
                    base.parent().map(|p| p.to_path_buf())
                } else {
                    None
                };
                return (info, mount_root);
            }
        }
    }
    (trash_dirs().1, None)
}

#[tauri::command]
fn restore_trash(paths: Vec<String>) -> Result<Vec<String>, String> {
    let mut done = Vec::new();
    for p in &paths {
        let src = PathBuf::from(p);
        let name = src
            .file_name()
            .ok_or("Path tidak valid")?
            .to_string_lossy()
            .into_owned();
        let (info, mount_root) = trash_info_dir_for_item(&src);
        let original = trash_original_in(&info, &name, mount_root.as_deref())
            .ok_or_else(|| format!("Info trash {} tidak ditemukan", name))?;
        if let Some(parent) = original.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let dest = unique_path(&original);
        if fs::rename(&src, &dest).is_err() {
            copy_recursive(&src, &dest)?;
            remove_any_force(&src).map_err(|e| delete_failure_msg(&src, &e))?;
        }
        let _ = fs::remove_file(info.join(format!("{}.trashinfo", name)));
        done.push(dest.to_string_lossy().into_owned());
    }
    Ok(done)
}

fn empty_trash_in(files: &Path, info: &Path) -> DeleteReport {
    empty_trash_with(files, info, &remove_any_force)
}

fn empty_trash_with(
    files: &Path,
    info: &Path,
    remover: &dyn Fn(&Path) -> Result<(), std::io::Error>,
) -> DeleteReport {
    use std::os::unix::fs::PermissionsExt;
    // The Trash dirs themselves may have lost owner-write; restore it.
    for dir in [files, info] {
        if let Ok(md) = fs::metadata(dir) {
            let mode = md.permissions().mode();
            if mode & 0o700 != 0o700 {
                let _ = fs::set_permissions(dir, fs::Permissions::from_mode(mode | 0o700));
            }
        }
    }
    let mut report = DeleteReport { deleted: 0, failures: Vec::new() };
    if let Ok(rd) = fs::read_dir(files) {
        for e in rd.flatten() {
            let p = e.path();
            match remover(&p) {
                Ok(()) => {
                    report.deleted += 1;
                    let _ = fs::remove_file(
                        info.join(format!("{}.trashinfo", e.file_name().to_string_lossy())),
                    );
                }
                // keep going: one bad item must not block the rest, and its
                // .trashinfo stays so the item remains listed/restorable
                Err(err) => report.failures.push(delete_failure_msg(&p, &err)),
            }
        }
    }
    // sweep orphan .trashinfo files whose item is already gone
    if let Ok(rd) = fs::read_dir(info) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if let Some(stem) = name.strip_suffix(".trashinfo") {
                if !lexists(&files.join(stem)) {
                    let _ = remover(&e.path());
                }
            }
        }
    }
    report
}

#[tauri::command]
fn empty_trash() -> DeleteReport {
    let mut total = DeleteReport { deleted: 0, failures: Vec::new() };
    for (files, info) in all_trash_dirs() {
        let r = empty_trash_in(&files, &info);
        total.deleted += r.deleted;
        total.failures.extend(r.failures);
    }
    total
}

// ---------- v1.2.0: thumbnails ----------
use std::net::{TcpListener, TcpStream, UdpSocket};

#[derive(Serialize, Clone)]
struct ThumbResult {
    thumb: Option<String>,
    /// Data URL JPEG thumbnail. Frontend memakai ini, bukan asset
    /// protocol: di WebKitGTK laptop Zulian img asset:// untuk file
    /// cache gagal dimuat (ikon tanda tanya) walau cache tergenerate.
    thumb_data: Option<String>,
    duration: Option<f64>,
}

fn base64_encode(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        out.push(T[(b[0] >> 2) as usize] as char);
        out.push(T[(((b[0] & 3) << 4) | (b[1] >> 4)) as usize] as char);
        out.push(if chunk.len() > 1 {
            T[(((b[1] & 15) << 2) | (b[2] >> 6)) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            T[(b[2] & 63) as usize] as char
        } else {
            '='
        });
    }
    out
}

fn data_url(mime: &str, bytes: &[u8]) -> String {
    format!("data:{};base64,{}", mime, base64_encode(bytes))
}

fn thumb_result(cache_file: &Path, duration: Option<f64>) -> ThumbResult {
    let thumb_data = fs::read(cache_file)
        .ok()
        .filter(|b| !b.is_empty())
        .map(|b| data_url("image/jpeg", &b));
    ThumbResult {
        thumb: Some(cache_file.to_string_lossy().into_owned()),
        thumb_data,
        duration,
    }
}

#[derive(Serialize)]
struct ThumbCacheInfo {
    bytes: u64,
    files: u64,
}

fn grove_cache_dir(sub: &str) -> PathBuf {
    let base = std::env::var_os("XDG_CACHE_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| home_dir().join(".cache"));
    base.join("grove").join(sub)
}

fn thumb_cache_dir() -> PathBuf {
    grove_cache_dir("thumbs")
}

/// Stable cache key: same path+mtime+size -> same key, any change -> new key.
fn thumb_cache_key(path: &Path, mtime_secs: i64, mtime_nanos: u32, size: u64) -> String {
    sha256_hex(
        format!(
            "v256\0{}\0{}\0{}\0{}",
            absolutize(path).to_string_lossy(),
            mtime_secs,
            mtime_nanos,
            size
        )
        .as_bytes(),
    )
}

/// Pure eviction plan: oldest (smallest mtime) first until total <= limit.
fn plan_eviction(files: &[(PathBuf, u64, i64)], limit: u64) -> Vec<PathBuf> {
    let mut total: u64 = files.iter().map(|f| f.1).sum();
    if total <= limit {
        return Vec::new();
    }
    let mut sorted: Vec<&(PathBuf, u64, i64)> = files.iter().collect();
    sorted.sort_by(|a, b| a.2.cmp(&b.2).then_with(|| a.0.cmp(&b.0)));
    let mut out = Vec::new();
    for f in sorted {
        if total <= limit {
            break;
        }
        total = total.saturating_sub(f.1);
        out.push(f.0.clone());
    }
    out
}

fn evict_thumb_cache_in(dir: &Path, limit: u64) -> u64 {
    let mut files: Vec<(PathBuf, u64, i64)> = Vec::new();
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().map(|x| x == "jpg").unwrap_or(false) {
                if let Ok(md) = e.metadata() {
                    files.push((p, md.len(), md.modified().map(epoch).unwrap_or(0)));
                }
            }
        }
    }
    let mut freed = 0u64;
    for p in plan_eviction(&files, limit) {
        if let Ok(md) = fs::metadata(&p) {
            freed += md.len();
        }
        let _ = fs::remove_file(&p);
        let _ = fs::remove_file(p.with_extension("dur"));
    }
    freed
}

const THUMB_CACHE_LIMIT: u64 = 200 * 1024 * 1024;

fn ffprobe_duration(path: &Path) -> Option<f64> {
    if which("ffprobe").is_none() {
        return None;
    }
    let out = Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
        ])
        .arg(path)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    String::from_utf8_lossy(&out.stdout)
        .trim()
        .parse::<f64>()
        .ok()
        .filter(|d| d.is_finite() && *d >= 0.0)
}

fn run_quiet(cmd: &mut Command) -> bool {
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

fn get_thumbnail_impl(path: &str) -> ThumbResult {
    get_thumbnail_impl_in(path, &thumb_cache_dir())
}

fn get_thumbnail_impl_in(path: &str, cache_dir: &Path) -> ThumbResult {
    let none = ThumbResult {
        thumb: None,
        thumb_data: None,
        duration: None,
    };
    let p = PathBuf::from(path);
    let md = match fs::metadata(&p) {
        Ok(m) if m.is_file() => m,
        _ => return none,
    };
    let ext = ext_of(&p);
    let is_video = matches!(ext.as_str(), "mp4" | "mkv" | "webm" | "mov" | "avi" | "m4v");
    let is_image = matches!(
        ext.as_str(),
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "avif" | "tif" | "tiff" | "svg" | "ico"
    );
    let is_pdf = ext == "pdf";
    if !is_video && !is_image && !is_pdf {
        return none;
    }
    let (mtime_secs, mtime_nanos) = md
        .modified()
        .map(|t| match t.duration_since(UNIX_EPOCH) {
            Ok(d) => (d.as_secs() as i64, d.subsec_nanos()),
            Err(e) => (-(e.duration().as_secs() as i64), 0),
        })
        .unwrap_or((0, 0));
    let dir = cache_dir.to_path_buf();
    if fs::create_dir_all(&dir).is_err() {
        return none;
    }
    let key = thumb_cache_key(&p, mtime_secs, mtime_nanos, md.len());
    let cache_file = dir.join(format!("{}.jpg", key));
    let dur_file = dir.join(format!("{}.dur", key));
    let mut duration: Option<f64> = None;
    if is_video {
        duration = fs::read_to_string(&dur_file)
            .ok()
            .and_then(|s| s.trim().parse::<f64>().ok());
        if duration.is_none() {
            duration = ffprobe_duration(&p);
        }
    }
    if cache_file.is_file() {
        // Cache rusak/kosong tidak boleh menelan thumbnail selamanya:
        // hanya sajikan JPEG yang header-nya valid, selain itu generate ulang.
        let valid = fs::read(&cache_file)
            .map(|b| b.len() > 2 && b[0] == 0xFF && b[1] == 0xD8)
            .unwrap_or(false);
        if valid {
            return thumb_result(&cache_file, duration);
        }
        let _ = fs::remove_file(&cache_file);
    }
    // Generate into a unique temp file, then rename so a partial file is
    // never served as a cache hit.
    static THUMB_COUNTER: AtomicU64 = AtomicU64::new(0);
    let n = THUMB_COUNTER.fetch_add(1, Ordering::SeqCst);
    let tmp = dir.join(format!(".tmp-{}-{}.jpg", std::process::id(), n));
    let ok = if is_image {
        if which("magick").is_none() {
            false
        } else {
            let input = if ext == "gif" {
                format!("{}[0]", p.to_string_lossy())
            } else {
                p.to_string_lossy().into_owned()
            };
            run_quiet(
                Command::new("magick")
                    .arg(input)
                    .args([
                        "-thumbnail",
                        "256x256",
                        "-background",
                        "white",
                        "-flatten",
                        "-quality",
                        "85",
                    ])
                    .arg(&tmp),
            )
        }
    } else if is_video {
        if which("ffmpeg").is_none() {
            false
        } else {
            let seek = duration.map(|d| (d * 0.1).min(1.0)).unwrap_or(1.0);
            let grab = |at: f64| -> bool {
                run_quiet(
                    Command::new("ffmpeg")
                        .args(["-y", "-v", "error", "-ss", &format!("{:.3}", at), "-i"])
                        .arg(&p)
                        .args([
                            "-frames:v",
                            "1",
                            "-vf",
                            "scale=min(256\\,iw):-2",
                            "-q:v",
                            "4",
                        ])
                        .arg(&tmp),
                ) && fs::metadata(&tmp).map(|m| m.len()).unwrap_or(0) > 0
            };
            grab(seek) || grab(0.0)
        }
    } else {
        // PDF first page via pdftoppm, downscaled with magick when present.
        if which("pdftoppm").is_none() {
            false
        } else {
            let prefix = dir.join(format!(".tmp-pdf-{}-{}", std::process::id(), n));
            let rendered = run_quiet(
                Command::new("pdftoppm")
                    .args(["-jpeg", "-r", "60", "-f", "1", "-l", "1", "-singlefile"])
                    .arg(&p)
                    .arg(&prefix),
            );
            let page = prefix.with_extension("jpg");
            if !rendered || !page.is_file() {
                let _ = fs::remove_file(&page);
                false
            } else if which("magick").is_some()
                && run_quiet(
                    Command::new("magick")
                        .arg(&page)
                        .args(["-thumbnail", "256x256", "-quality", "85"])
                        .arg(&tmp),
                )
            {
                let _ = fs::remove_file(&page);
                true
            } else {
                fs::rename(&page, &tmp).is_ok()
            }
        }
    };
    if !ok || fs::metadata(&tmp).map(|m| m.len()).unwrap_or(0) == 0 {
        let _ = fs::remove_file(&tmp);
        return ThumbResult {
            thumb: None,
            thumb_data: None,
            duration,
        };
    }
    if fs::rename(&tmp, &cache_file).is_err() {
        let _ = fs::remove_file(&tmp);
        // Another caller may have won the race; serve theirs if present.
        if cache_file.is_file() {
            return thumb_result(&cache_file, duration);
        }
        return ThumbResult {
            thumb: None,
            thumb_data: None,
            duration,
        };
    }
    if let Some(d) = duration {
        let _ = fs::write(&dur_file, format!("{:.3}", d));
    }
    // Size check only occasionally (every 32 generations) to keep hits cheap.
    if n % 32 == 31 {
        evict_thumb_cache_in(&dir, THUMB_CACHE_LIMIT);
    }
    thumb_result(&cache_file, duration)
}

#[tauri::command]
async fn get_thumbnail(path: String) -> ThumbResult {
    tauri::async_runtime::spawn_blocking(move || get_thumbnail_impl(&path))
        .await
        .unwrap_or(ThumbResult {
            thumb: None,
            thumb_data: None,
            duration: None,
        })
}

/// Pratinjau gambar sebagai data URL (Details/Gallery/Quick Look dan
/// fallback img yang gagal dimuat lewat asset protocol).
fn get_image_preview_impl(path: &str, max_size: u32) -> Option<String> {
    let p = PathBuf::from(path);
    let md = fs::metadata(&p).ok()?;
    if !md.is_file() {
        return None;
    }
    let ext = ext_of(&p);
    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "avif" => "image/avif",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        _ => return None,
    };
    let max_size = max_size.clamp(64, 2048);
    // SVG dan file kecil: kirim asli. Selain itu downscale via magick.
    if ext == "svg" || md.len() <= 512 * 1024 {
        if md.len() > 8 * 1024 * 1024 {
            return None;
        }
        return fs::read(&p).ok().map(|b| data_url(mime, &b));
    }
    if which("magick").is_none() {
        return None;
    }
    let dir = thumb_cache_dir();
    fs::create_dir_all(&dir).ok()?;
    static PREVIEW_COUNTER: AtomicU64 = AtomicU64::new(0);
    let n = PREVIEW_COUNTER.fetch_add(1, Ordering::SeqCst);
    let tmp = dir.join(format!(".tmp-preview-{}-{}.jpg", std::process::id(), n));
    let input = if ext == "gif" {
        format!("{}[0]", p.to_string_lossy())
    } else {
        p.to_string_lossy().into_owned()
    };
    let ok = run_quiet(
        Command::new("magick")
            .arg(input)
            .args([
                "-thumbnail",
                &format!("{max_size}x{max_size}"),
                "-background",
                "white",
                "-flatten",
                "-quality",
                "88",
            ])
            .arg(&tmp),
    );
    let out = if ok {
        fs::read(&tmp)
            .ok()
            .filter(|b| !b.is_empty())
            .map(|b| data_url("image/jpeg", &b))
    } else {
        None
    };
    let _ = fs::remove_file(&tmp);
    out
}

#[tauri::command]
async fn get_image_preview(path: String, max_size: Option<u32>) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        get_image_preview_impl(&path, max_size.unwrap_or(1024))
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
fn thumb_cache_info() -> ThumbCacheInfo {
    let dir = thumb_cache_dir();
    let mut bytes = 0u64;
    let mut files = 0u64;
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().map(|x| x == "jpg").unwrap_or(false) {
                if let Ok(md) = e.metadata() {
                    bytes += md.len();
                    files += 1;
                }
            }
        }
    }
    ThumbCacheInfo { bytes, files }
}

#[tauri::command]
fn clear_thumb_cache() -> String {
    let dir = thumb_cache_dir();
    let info = thumb_cache_info();
    let mut removed = 0u64;
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            if fs::remove_file(e.path()).is_ok() {
                removed += 1;
            }
        }
    }
    let _ = removed;
    format!(
        "Cache thumbnail dibersihkan: {} file ({:.1} MB)",
        info.files,
        info.bytes as f64 / (1024.0 * 1024.0)
    )
}

// ---------- v1.2.0: archive browser ----------
#[derive(Serialize, Clone)]
struct ArchiveEntry {
    path: String,
    name: String,
    is_dir: bool,
    size: u64,
    modified: i64,
}

/// Normalize an in-archive path; None for traversal/absolute/empty entries.
fn normalize_archive_path(raw: &str) -> Option<String> {
    let s = raw.trim().replace('\\', "/");
    if s.is_empty() || s.starts_with('/') {
        return None;
    }
    let bytes = s.as_bytes();
    if bytes.len() >= 2 && bytes[1] == b':' && bytes[0].is_ascii_alphabetic() {
        return None; // Windows drive-absolute/relative
    }
    let mut parts: Vec<&str> = Vec::new();
    for part in s.split('/') {
        match part {
            "" | "." => {}
            ".." => return None,
            p => parts.push(p),
        }
    }
    if parts.is_empty() {
        None
    } else {
        Some(parts.join("/"))
    }
}

fn is_safe_archive_item(item: &str) -> bool {
    normalize_archive_path(item).is_some() && !is_unsafe_archive_entry(item)
}

/// "2026-12-18 10:11:12" (optional fractional secs) -> epoch seconds (UTC
/// approximation; only used for display/sorting inside the archive view).
fn parse_archive_date(s: &str) -> i64 {
    let s = s.trim();
    let mut it = s.splitn(2, ' ');
    let date = it.next().unwrap_or("");
    let time = it.next().unwrap_or("0:0:0");
    let d: Vec<i64> = date.split('-').filter_map(|x| x.parse().ok()).collect();
    let t: Vec<i64> = time
        .split(':')
        .map(|x| x.split('.').next().unwrap_or("0").parse().unwrap_or(0))
        .collect();
    if d.len() != 3 {
        return 0;
    }
    let (mut y, m, day) = (d[0], d[1], d[2]);
    // days-from-civil (Howard Hinnant's algorithm)
    if m <= 2 {
        y -= 1;
    }
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    let (hh, mm, ss) = (
        t.first().copied().unwrap_or(0),
        t.get(1).copied().unwrap_or(0),
        t.get(2).copied().unwrap_or(0),
    );
    days * 86400 + hh * 3600 + mm * 60 + ss
}

/// Parse `7z l -slt` technical listing (entries live after the ---- line).
fn parse_7z_slt(text: &str) -> Vec<ArchiveEntry> {
    let mut out = Vec::new();
    let mut past_separator = false;
    let mut cur: HashMap<String, String> = HashMap::new();
    let flush = |cur: &mut HashMap<String, String>, out: &mut Vec<ArchiveEntry>| {
        if let Some(raw) = cur.get("Path").cloned() {
            let folder_flag = cur.get("Folder").map(|v| v.trim() == "+").unwrap_or(false);
            let attr_dir = cur
                .get("Attributes")
                .map(|v| v.trim_start().starts_with('D'))
                .unwrap_or(false);
            let is_dir = folder_flag || attr_dir || raw.ends_with('/') || raw.ends_with('\\');
            if let Some(path) = normalize_archive_path(&raw) {
                let name = path.rsplit('/').next().unwrap_or(&path).to_string();
                out.push(ArchiveEntry {
                    path,
                    name,
                    is_dir,
                    size: cur
                        .get("Size")
                        .and_then(|v| v.trim().parse::<u64>().ok())
                        .unwrap_or(0),
                    modified: cur
                        .get("Modified")
                        .map(|v| parse_archive_date(v))
                        .unwrap_or(0),
                });
            }
        }
        cur.clear();
    };
    for line in text.lines() {
        if line.starts_with("----------") {
            past_separator = true;
            continue;
        }
        if !past_separator {
            continue;
        }
        if line.trim().is_empty() {
            flush(&mut cur, &mut out);
            continue;
        }
        if let Some((k, v)) = line.split_once(" = ") {
            cur.insert(k.trim().to_string(), v.trim().to_string());
        }
    }
    flush(&mut cur, &mut out);
    out
}

/// Parse `tar -tvf --time-style=+%s` lines: mode owner/group size epoch name
/// (name may contain spaces; symlink/hardlink suffixes are stripped).
fn parse_tar_tv(text: &str) -> Vec<ArchiveEntry> {
    let mut out = Vec::new();
    for line in text.lines() {
        // Scan the first four whitespace-separated fields; the rest of the
        // line is the member name (which may itself contain spaces).
        let mut idx = 0usize;
        let bytes = line.as_bytes();
        let mut cols: Vec<&str> = Vec::new();
        while cols.len() < 4 && idx < bytes.len() {
            while idx < bytes.len() && bytes[idx].is_ascii_whitespace() {
                idx += 1;
            }
            let start = idx;
            while idx < bytes.len() && !bytes[idx].is_ascii_whitespace() {
                idx += 1;
            }
            if start < idx {
                cols.push(&line[start..idx]);
            }
        }
        while idx < bytes.len() && bytes[idx].is_ascii_whitespace() {
            idx += 1;
        }
        if cols.len() < 4 || idx >= line.len() {
            continue;
        }
        let mode = cols[0];
        let size: u64 = cols[2].parse().unwrap_or(0);
        let modified: i64 = cols[3].parse().unwrap_or(0);
        let mut name = line[idx..].trim().to_string();
        if let Some(pos) = name.find(" -> ") {
            name.truncate(pos);
        }
        if let Some(pos) = name.find(" link to ") {
            name.truncate(pos);
        }
        let is_dir = mode.starts_with('d') || name.ends_with('/');
        if let Some(path) = normalize_archive_path(&name) {
            let leaf = path.rsplit('/').next().unwrap_or(&path).to_string();
            out.push(ArchiveEntry {
                path,
                name: leaf,
                is_dir,
                size: if is_dir { 0 } else { size },
                modified,
            });
        }
    }
    out
}

/// Dedupe by path (explicit entries win) and synthesize implicit folders.
fn finalize_archive_entries(entries: Vec<ArchiveEntry>) -> Vec<ArchiveEntry> {
    let mut map: HashMap<String, ArchiveEntry> = HashMap::new();
    for e in entries {
        map.entry(e.path.clone()).or_insert(e);
    }
    let paths: Vec<(String, i64)> = map.values().map(|e| (e.path.clone(), e.modified)).collect();
    for (path, modified) in paths {
        let mut prefix = String::new();
        let parts: Vec<&str> = path.split('/').collect();
        for part in &parts[..parts.len().saturating_sub(1)] {
            if !prefix.is_empty() {
                prefix.push('/');
            }
            prefix.push_str(part);
            map.entry(prefix.clone()).or_insert(ArchiveEntry {
                path: prefix.clone(),
                name: part.to_string(),
                is_dir: true,
                size: 0,
                modified,
            });
        }
    }
    let mut out: Vec<ArchiveEntry> = map.into_values().collect();
    out.sort_by(|a, b| a.path.cmp(&b.path));
    out
}

fn archive_entries_impl(path: &Path) -> Result<Vec<ArchiveEntry>, String> {
    if !lexists(path) {
        return Err(format!("Arsip tidak ditemukan: {}", path.display()));
    }
    let abs = absolutize(path);
    // Tar family: GNU tar lists the real contents (7z would only show the
    // inner .tar for .tar.gz), so tar first, 7z as fallback.
    if archive_kind(path) == ArchiveKind::Tar {
        let out = Command::new("tar")
            .args(["-tvf"])
            .arg(&abs)
            .arg("--time-style=+%s")
            .output();
        if let Ok(out) = out {
            if out.status.success() {
                let entries = parse_tar_tv(&String::from_utf8_lossy(&out.stdout));
                if !entries.is_empty() {
                    return Ok(finalize_archive_entries(entries));
                }
            }
        }
        // fall through to 7z
    }
    if which("7z").is_none() {
        return Err("7z tidak ditemukan di PATH, tidak bisa membaca arsip ini".into());
    }
    let out = Command::new("7z")
        .args(["l", "-slt"])
        .arg(&abs)
        .output()
        .map_err(|e| format!("Gagal menjalankan 7z: {}", e))?;
    if !out.status.success() {
        return Err(command_error("7z", &out));
    }
    Ok(finalize_archive_entries(parse_7z_slt(
        &String::from_utf8_lossy(&out.stdout),
    )))
}

#[tauri::command]
async fn archive_entries(path: String) -> Result<Vec<ArchiveEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || archive_entries_impl(Path::new(&path)))
        .await
        .map_err(|e| e.to_string())?
}

/// Extract selected items into an empty staging dir. Returns normalized items.
fn extract_items_to_staging(
    archive: &Path,
    items: &[String],
    staging: &Path,
) -> Result<Vec<String>, String> {
    let mut normalized: Vec<String> = Vec::new();
    for item in items {
        match normalize_archive_path(item) {
            Some(n) if is_safe_archive_item(item) => {
                if !normalized.contains(&n) {
                    normalized.push(n);
                }
            }
            _ => {
                return Err(format!(
                    "Item arsip ditolak (path tidak aman): \"{}\"",
                    item
                ))
            }
        }
    }
    if normalized.is_empty() {
        return Err("Tidak ada item arsip yang dipilih".into());
    }
    fs::create_dir_all(staging).map_err(|e| e.to_string())?;
    let abs_archive = absolutize(archive);
    let entries = archive_entries_impl(archive).unwrap_or_default();
    let dir_items: HashSet<&str> = entries
        .iter()
        .filter(|e| e.is_dir)
        .map(|e| e.path.as_str())
        .collect();
    let out = if archive_kind(archive) == ArchiveKind::Tar {
        // Map normalized -> raw member names (members may carry ./ prefix).
        let raw_list = list_archive_entries(archive).unwrap_or_default();
        let mut members: Vec<String> = Vec::new();
        for raw in &raw_list {
            if let Some(n) = normalize_archive_path(raw) {
                let wanted = normalized
                    .iter()
                    .any(|item| n == *item || n.starts_with(&format!("{}/", item)));
                if wanted && !members.contains(raw) {
                    members.push(raw.clone());
                }
            }
        }
        if members.is_empty() {
            members = normalized.clone();
        }
        Command::new("tar")
            .arg("-xf")
            .arg(&abs_archive)
            .arg("-C")
            .arg(staging)
            .arg("--")
            .args(&members)
            .output()
            .map_err(|e| format!("Gagal menjalankan tar: {}", e))?
    } else {
        if which("7z").is_none() {
            return Err("7z tidak ditemukan di PATH, tidak bisa mengekstrak arsip ini".into());
        }
        // Enumerate explicit entries under the selection: implicit folders
        // have no entry of their own, so "folder" / "folder/*" patterns
        // alone could miss nested files depending on 7z wildcard rules.
        let mut patterns: Vec<String> = Vec::new();
        for entry in &entries {
            let wanted = normalized
                .iter()
                .any(|item| entry.path == *item || entry.path.starts_with(&format!("{}/", item)));
            if wanted && !patterns.contains(&entry.path) {
                patterns.push(entry.path.clone());
            }
        }
        if patterns.is_empty() {
            for item in &normalized {
                patterns.push(item.clone());
                if dir_items.contains(item.as_str()) {
                    patterns.push(format!("{}/*", item));
                }
            }
        }
        Command::new("7z")
            .args(["x", "-y"])
            .arg(format!("-o{}", staging.display()))
            .arg(&abs_archive)
            .arg("--")
            .args(&patterns)
            .output()
            .map_err(|e| format!("Gagal menjalankan 7z: {}", e))?
    };
    if !out.status.success() {
        return Err(command_error("Ekstrak item arsip", &out));
    }
    // Safety sweep: drop symlinks whose target escapes the staging dir so a
    // crafted archive can never plant a link out of the destination.
    let staging_canon = fs::canonicalize(staging).unwrap_or_else(|_| absolutize(staging));
    let mut stack = vec![staging.to_path_buf()];
    while let Some(dir) = stack.pop() {
        if let Ok(rd) = fs::read_dir(&dir) {
            for e in rd.flatten() {
                let p = e.path();
                if let Ok(md) = fs::symlink_metadata(&p) {
                    if md.file_type().is_symlink() {
                        let escapes = fs::canonicalize(&p)
                            .map(|c| !c.starts_with(&staging_canon))
                            .unwrap_or(true);
                        if escapes {
                            let _ = fs::remove_file(&p);
                        }
                    } else if md.is_dir() {
                        stack.push(p);
                    }
                }
            }
        }
    }
    Ok(normalized)
}

fn staging_dir(label: &str) -> PathBuf {
    static STAGE_COUNTER: AtomicU64 = AtomicU64::new(0);
    let n = STAGE_COUNTER.fetch_add(1, Ordering::SeqCst);
    grove_cache_dir("extract-stage").join(format!("{}-{}-{}", label, std::process::id(), n))
}

#[tauri::command]
async fn archive_extract_items(
    path: String,
    items: Vec<String>,
    dest_dir: String,
) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let archive = PathBuf::from(&path);
        if !lexists(&archive) {
            return Err(format!("Arsip tidak ditemukan: {}", path));
        }
        let dest = PathBuf::from(&dest_dir);
        fs::create_dir_all(&dest).map_err(|e| e.to_string())?;
        let dest_canon = fs::canonicalize(&dest).map_err(|e| e.to_string())?;
        let staging = staging_dir("items");
        let result = (|| -> Result<Vec<String>, String> {
            let normalized = extract_items_to_staging(&archive, &items, &staging)?;
            let mut results = Vec::new();
            for item in &normalized {
                let src = staging.join(item);
                if !lexists(&src) {
                    return Err(format!("Item tidak ditemukan di arsip: \"{}\"", item));
                }
                let wanted = dest.join(item);
                if let Some(parent) = wanted.parent() {
                    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
                    // Parent chain must stay inside dest (no symlink escape).
                    let parent_canon = fs::canonicalize(parent).map_err(|e| e.to_string())?;
                    if !parent_canon.starts_with(&dest_canon) {
                        return Err(format!(
                            "Tujuan \"{}\" keluar dari folder tujuan",
                            item
                        ));
                    }
                }
                let is_dir = src.is_dir() && !src.is_symlink();
                let target = unique_copy_path(&wanted, is_dir, &HashSet::new());
                if fs::rename(&src, &target).is_err() {
                    copy_recursive(&src, &target)?;
                    let _ = remove_any_force(&src);
                }
                results.push(target.to_string_lossy().into_owned());
            }
            Ok(results)
        })();
        let _ = remove_any_force(&staging);
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn archive_preview(path: String, item: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let archive = PathBuf::from(&path);
        if !lexists(&archive) {
            return Err(format!("Arsip tidak ditemukan: {}", path));
        }
        let normalized = normalize_archive_path(&item)
            .filter(|_| is_safe_archive_item(&item))
            .ok_or_else(|| format!("Item arsip ditolak (path tidak aman): \"{}\"", item))?;
        let entries = archive_entries_impl(&archive)?;
        let entry = entries
            .iter()
            .find(|e| e.path == normalized)
            .ok_or_else(|| format!("Item tidak ditemukan di arsip: \"{}\"", item))?;
        if entry.is_dir {
            return Err("Item adalah folder, tidak bisa dipratinjau".into());
        }
        const PREVIEW_LIMIT: u64 = 20 * 1024 * 1024;
        if entry.size > PREVIEW_LIMIT {
            return Err(format!(
                "File terlalu besar untuk pratinjau ({:.1} MB, batas 20 MB)",
                entry.size as f64 / (1024.0 * 1024.0)
            ));
        }
        let md = fs::metadata(&archive).map_err(|e| e.to_string())?;
        let key = sha256_hex(
            format!(
                "{}\0{}\0{}\0{}",
                absolutize(&archive).to_string_lossy(),
                md.modified().map(epoch).unwrap_or(0),
                md.len(),
                normalized
            )
            .as_bytes(),
        );
        let leaf = normalized.rsplit('/').next().unwrap_or("preview").to_string();
        let out_dir = grove_cache_dir("archive-preview").join(&key);
        let out_file = out_dir.join(&leaf);
        if out_file.is_file() {
            return Ok(out_file.to_string_lossy().into_owned());
        }
        fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;
        let staging = staging_dir("preview");
        let result = (|| -> Result<String, String> {
            extract_items_to_staging(&archive, &[normalized.clone()], &staging)?;
            let src = staging.join(&normalized);
            if !src.is_file() {
                return Err(format!("Item tidak ditemukan di arsip: \"{}\"", item));
            }
            if fs::metadata(&src).map(|m| m.len()).unwrap_or(0) > PREVIEW_LIMIT {
                return Err("File terlalu besar untuk pratinjau (batas 20 MB)".into());
            }
            if fs::rename(&src, &out_file).is_err() {
                fs::copy(&src, &out_file).map_err(|e| e.to_string())?;
            }
            Ok(out_file.to_string_lossy().into_owned())
        })();
        let _ = remove_any_force(&staging);
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- v1.2.0: finder (duplicates / largest) ----------
#[derive(Serialize, Clone)]
struct FinderProgress {
    phase: String,
    done: u64,
    total: u64,
    current: String,
}

#[derive(Serialize, Clone)]
struct MediaProgress {
    percent: f64,
    current: String,
}

#[derive(Serialize)]
struct DupFile {
    path: String,
    modified: i64,
}

#[derive(Serialize)]
struct DupGroup {
    size: u64,
    wasted: u64,
    files: Vec<DupFile>,
}

static FINDER_CANCEL: AtomicBool = AtomicBool::new(false);
static MEDIA_CANCEL: AtomicBool = AtomicBool::new(false);

fn finder_cancelled() -> bool {
    FINDER_CANCEL.load(Ordering::SeqCst)
}

#[tauri::command]
fn cancel_finder() -> bool {
    FINDER_CANCEL.store(true, Ordering::SeqCst);
    true
}

#[tauri::command]
fn cancel_media() -> bool {
    MEDIA_CANCEL.store(true, Ordering::SeqCst);
    if let Ok(pid) = media_pid().lock() {
        if let Some(pid) = *pid {
            let _ = Command::new("kill")
                .args(["-TERM", &pid.to_string()])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }
    }
    true
}

fn media_pid() -> &'static Mutex<Option<u32>> {
    static PID: OnceLock<Mutex<Option<u32>>> = OnceLock::new();
    PID.get_or_init(|| Mutex::new(None))
}

fn dev_of(path: &Path) -> Option<u64> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        fs::metadata(path).ok().map(|md| md.dev())
    }
    #[cfg(not(unix))]
    {
        let _ = path;
        None
    }
}

/// Recursive regular-file walk: skips symlinks, hidden per flag, and does
/// not descend into other mounts (different device id than root).
fn collect_files(
    root: &Path,
    show_hidden: bool,
    mut progress: impl FnMut(u64, &Path),
) -> Result<Vec<(PathBuf, u64, i64)>, String> {
    if !root.is_dir() {
        return Err(format!("Folder tidak ditemukan: {}", root.display()));
    }
    let root_dev = dev_of(root);
    let mut out: Vec<(PathBuf, u64, i64)> = Vec::new();
    let mut stack: Vec<PathBuf> = vec![root.to_path_buf()];
    let mut visited: u64 = 0;
    while let Some(dir) = stack.pop() {
        if finder_cancelled() {
            return Err("cancelled".into());
        }
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            visited += 1;
            if visited % 200 == 0 {
                if finder_cancelled() {
                    return Err("cancelled".into());
                }
                progress(out.len() as u64, &dir);
            }
            let name = e.file_name().to_string_lossy().into_owned();
            if !show_hidden && name.starts_with('.') {
                continue;
            }
            let p = e.path();
            let md = match fs::symlink_metadata(&p) {
                Ok(m) => m,
                Err(_) => continue,
            };
            if md.file_type().is_symlink() {
                continue;
            }
            if md.is_dir() {
                if let (Some(rd_dev), Some(d_dev)) = (root_dev, dev_of(&p)) {
                    if rd_dev != d_dev {
                        continue;
                    }
                }
                stack.push(p);
            } else if md.is_file() {
                out.push((p, md.len(), md.modified().map(epoch).unwrap_or(0)));
            }
        }
    }
    progress(out.len() as u64, root);
    Ok(out)
}

fn hash_file_limited(path: &Path, limit: Option<u64>) -> Option<String> {
    let mut file = fs::File::open(path).ok()?;
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 65536];
    let mut remaining = limit.unwrap_or(u64::MAX);
    while remaining > 0 {
        if finder_cancelled() {
            return None;
        }
        let want = (buf.len() as u64).min(remaining) as usize;
        match file.read(&mut buf[..want]) {
            Ok(0) => break,
            Ok(n) => {
                hasher.update(&buf[..n]);
                remaining -= n as u64;
            }
            Err(_) => return None,
        }
    }
    Some(
        hasher
            .finalize()
            .iter()
            .map(|b| format!("{:02x}", b))
            .collect(),
    )
}

fn find_duplicates_impl(
    root: &Path,
    show_hidden: bool,
    mut progress: impl FnMut(&str, u64, u64, &Path),
) -> Result<Vec<DupGroup>, String> {
    let files = collect_files(root, show_hidden, |done, cur| {
        progress("scan", done, 0, cur)
    })?;
    let mut by_size: HashMap<u64, Vec<(PathBuf, i64)>> = HashMap::new();
    for (p, size, modified) in files {
        if size > 0 {
            by_size.entry(size).or_default().push((p, modified));
        }
    }
    let candidates: u64 = by_size
        .values()
        .filter(|v| v.len() > 1)
        .map(|v| v.len() as u64)
        .sum();
    let mut done: u64 = 0;
    let mut groups: Vec<DupGroup> = Vec::new();
    for (size, same_size) in by_size {
        if same_size.len() < 2 {
            continue;
        }
        // Stage 1: hash first 64KB. Stage 2: full SHA-256 of survivors.
        let mut by_partial: HashMap<String, Vec<(PathBuf, i64)>> = HashMap::new();
        for (p, modified) in same_size {
            if finder_cancelled() {
                return Err("cancelled".into());
            }
            done += 1;
            progress("hash", done, candidates, &p);
            if let Some(h) = hash_file_limited(&p, Some(65536)) {
                by_partial.entry(h).or_default().push((p, modified));
            }
        }
        for (_partial, same_partial) in by_partial {
            if same_partial.len() < 2 {
                continue;
            }
            let mut by_full: HashMap<String, Vec<(PathBuf, i64)>> = HashMap::new();
            for (p, modified) in same_partial {
                if finder_cancelled() {
                    return Err("cancelled".into());
                }
                progress("hash", done, candidates, &p);
                if let Some(h) = hash_file_limited(&p, None) {
                    by_full.entry(h).or_default().push((p, modified));
                }
            }
            for (_full, mut dupes) in by_full {
                if dupes.len() < 2 {
                    continue;
                }
                dupes.sort_by(|a, b| a.0.cmp(&b.0));
                let wasted = size * (dupes.len() as u64 - 1);
                groups.push(DupGroup {
                    size,
                    wasted,
                    files: dupes
                        .into_iter()
                        .map(|(p, modified)| DupFile {
                            path: p.to_string_lossy().into_owned(),
                            modified,
                        })
                        .collect(),
                });
            }
        }
    }
    groups.sort_by(|a, b| b.wasted.cmp(&a.wasted).then_with(|| b.size.cmp(&a.size)));
    Ok(groups)
}

#[tauri::command]
async fn find_duplicates(
    app: tauri::AppHandle,
    root: String,
    show_hidden: bool,
) -> Result<Vec<DupGroup>, String> {
    FINDER_CANCEL.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        let mut last_emit = Instant::now() - Duration::from_millis(200);
        find_duplicates_impl(Path::new(&root), show_hidden, |phase, done, total, cur| {
            if last_emit.elapsed() >= Duration::from_millis(100) {
                last_emit = Instant::now();
                let _ = app.emit(
                    "finder-progress",
                    FinderProgress {
                        phase: phase.to_string(),
                        done,
                        total,
                        current: cur.to_string_lossy().into_owned(),
                    },
                );
            }
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn largest_files(
    app: tauri::AppHandle,
    root: String,
    show_hidden: bool,
    limit: Option<u64>,
) -> Result<Vec<Entry>, String> {
    FINDER_CANCEL.store(false, Ordering::SeqCst);
    let limit = limit.unwrap_or(100).clamp(1, 1000) as usize;
    tauri::async_runtime::spawn_blocking(move || {
        let mut last_emit = Instant::now() - Duration::from_millis(200);
        let mut files = collect_files(Path::new(&root), show_hidden, |done, cur| {
            if last_emit.elapsed() >= Duration::from_millis(100) {
                last_emit = Instant::now();
                let _ = app.emit(
                    "finder-progress",
                    FinderProgress {
                        phase: "scan".to_string(),
                        done,
                        total: 0,
                        current: cur.to_string_lossy().into_owned(),
                    },
                );
            }
        })?;
        files.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
        files.truncate(limit);
        Ok(files
            .iter()
            .filter_map(|(p, _, _)| entry_of(p))
            .collect::<Vec<Entry>>())
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- v1.2.0: image / video tools ----------
#[tauri::command]
async fn image_tool(
    app: tauri::AppHandle,
    paths: Vec<String>,
    op: String,
    value: Option<String>,
) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if which("magick").is_none() {
            return Err("ImageMagick (magick) tidak ditemukan di PATH".into());
        }
        if paths.is_empty() {
            return Err("Tidak ada gambar yang dipilih".into());
        }
        let value_num: Option<u32> = value
            .as_deref()
            .and_then(|v| v.trim().parse::<u32>().ok());
        let total = paths.len() as f64;
        let mut results: Vec<String> = Vec::new();
        let mut errors: Vec<String> = Vec::new();
        for (i, path) in paths.iter().enumerate() {
            let _ = app.emit(
                "media-progress",
                MediaProgress {
                    percent: (i as f64 / total) * 100.0,
                    current: path.clone(),
                },
            );
            let src = PathBuf::from(path);
            if !src.is_file() {
                errors.push(format!("{}: file tidak ditemukan", path));
                continue;
            }
            let parent = src.parent().map(|p| p.to_path_buf()).unwrap_or_default();
            let stem = src
                .file_stem()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_else(|| "image".to_string());
            let ext = ext_of(&src);
            let keep_ext = if matches!(
                ext.as_str(),
                "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "tif" | "tiff" | "avif"
            ) {
                ext.clone()
            } else {
                "jpg".to_string()
            };
            let (out_name, args): (String, Vec<String>) = match op.as_str() {
                "convert_png" => (format!("{}-converted.png", stem), vec![]),
                "convert_jpg" => (
                    format!("{}-converted.jpg", stem),
                    vec![
                        "-background".into(),
                        "white".into(),
                        "-flatten".into(),
                        "-quality".into(),
                        "90".into(),
                    ],
                ),
                "convert_webp" => (
                    format!("{}-converted.webp", stem),
                    vec!["-quality".into(), "90".into()],
                ),
                "resize_percent" => {
                    let v = value_num.unwrap_or(50).clamp(1, 1000);
                    (
                        format!("{}-{}pct.{}", stem, v, keep_ext),
                        vec!["-resize".into(), format!("{}%", v)],
                    )
                }
                "resize_width" => {
                    let v = value_num.unwrap_or(1280).clamp(1, 20000);
                    (
                        format!("{}-{}w.{}", stem, v, keep_ext),
                        vec!["-resize".into(), format!("{}x", v)],
                    )
                }
                "rotate90" | "rotate180" | "rotate270" => {
                    let deg = &op["rotate".len()..];
                    (
                        format!("{}-rotated.{}", stem, keep_ext),
                        vec!["-rotate".into(), deg.to_string()],
                    )
                }
                "compress" => {
                    let q = value_num.unwrap_or(80).clamp(1, 100);
                    let out_ext = if ext == "webp" { "webp" } else { "jpg" };
                    let mut a = vec!["-strip".to_string()];
                    if out_ext == "jpg" {
                        a.extend(["-background".into(), "white".into(), "-flatten".into()]);
                    }
                    a.extend(["-quality".into(), q.to_string()]);
                    (format!("{}-compressed.{}", stem, out_ext), a)
                }
                _ => return Err(format!("Operasi gambar tidak dikenal: {}", op)),
            };
            let dest = unique_numbered_path(&parent.join(&out_name));
            let out = Command::new("magick")
                .arg(&src)
                .arg("-auto-orient")
                .args(&args)
                .arg(&dest)
                .stdin(Stdio::null())
                .output();
            match out {
                Ok(out) if out.status.success() && dest.is_file() => {
                    results.push(dest.to_string_lossy().into_owned());
                }
                Ok(out) => {
                    let _ = fs::remove_file(&dest);
                    errors.push(format!("{}: {}", path, command_error("magick", &out)));
                }
                Err(e) => errors.push(format!("{}: {}", path, e)),
            }
            let _ = app.emit(
                "media-progress",
                MediaProgress {
                    percent: ((i + 1) as f64 / total) * 100.0,
                    current: path.clone(),
                },
            );
        }
        if errors.is_empty() {
            Ok(results)
        } else {
            Err(format!(
                "{} berhasil, {} gagal: {}",
                results.len(),
                errors.len(),
                errors.join("; ")
            ))
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Parse ffmpeg status "time=HH:MM:SS.xx" into seconds.
fn parse_ffmpeg_time(line: &str) -> Option<f64> {
    let pos = line.find("time=")?;
    let rest = &line[pos + 5..];
    let token: String = rest
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == ':' || *c == '.' || *c == '-')
        .collect();
    let negative = token.starts_with('-');
    let token = token.trim_start_matches('-');
    let parts: Vec<&str> = token.split(':').collect();
    if parts.len() != 3 {
        return None;
    }
    let h: f64 = parts[0].parse().ok()?;
    let m: f64 = parts[1].parse().ok()?;
    let s: f64 = parts[2].parse().ok()?;
    let total = h * 3600.0 + m * 60.0 + s;
    Some(if negative { -total } else { total })
}

#[tauri::command]
async fn video_tool(
    app: tauri::AppHandle,
    path: String,
    op: String,
) -> Result<String, String> {
    MEDIA_CANCEL.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        if which("ffmpeg").is_none() {
            return Err("ffmpeg tidak ditemukan di PATH".into());
        }
        let src = PathBuf::from(&path);
        if !src.is_file() {
            return Err(format!("File tidak ditemukan: {}", path));
        }
        let parent = src.parent().map(|p| p.to_path_buf()).unwrap_or_default();
        let stem = src
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| "video".to_string());
        let duration = ffprobe_duration(&src).unwrap_or(0.0);
        let (out_name, pre_args, args, progress_total): (
            String,
            Vec<String>,
            Vec<String>,
            f64,
        ) = match op.as_str() {
            "compress720" => (
                format!("{}-720p.mp4", stem),
                vec![],
                vec![
                    "-vf".into(),
                    "scale=-2:trunc(min(720\\,ih)/2)*2".into(),
                    "-c:v".into(),
                    "libx264".into(),
                    "-preset".into(),
                    "medium".into(),
                    "-crf".into(),
                    "23".into(),
                    "-c:a".into(),
                    "aac".into(),
                    "-b:a".into(),
                    "128k".into(),
                    "-movflags".into(),
                    "+faststart".into(),
                ],
                duration,
            ),
            "compress480" => (
                format!("{}-480p.mp4", stem),
                vec![],
                vec![
                    "-vf".into(),
                    "scale=-2:trunc(min(480\\,ih)/2)*2".into(),
                    "-c:v".into(),
                    "libx264".into(),
                    "-preset".into(),
                    "medium".into(),
                    "-crf".into(),
                    "23".into(),
                    "-c:a".into(),
                    "aac".into(),
                    "-b:a".into(),
                    "96k".into(),
                    "-movflags".into(),
                    "+faststart".into(),
                ],
                duration,
            ),
            "vertical" => (
                format!("{}-vertical.mp4", stem),
                vec![],
                vec![
                    "-vf".into(),
                    "crop=min(iw\\,ih*9/16):min(ih\\,iw*16/9),scale=1080:1920".into(),
                    "-c:v".into(),
                    "libx264".into(),
                    "-preset".into(),
                    "medium".into(),
                    "-crf".into(),
                    "23".into(),
                    "-c:a".into(),
                    "aac".into(),
                    "-b:a".into(),
                    "128k".into(),
                    "-movflags".into(),
                    "+faststart".into(),
                ],
                duration,
            ),
            "audio_mp3" => (
                format!("{}.mp3", stem),
                vec![],
                vec![
                    "-vn".into(),
                    "-c:a".into(),
                    "libmp3lame".into(),
                    "-q:a".into(),
                    "2".into(),
                ],
                duration,
            ),
            "gif" => (
                format!("{}-clip.gif", stem),
                vec![],
                vec![
                    "-t".into(),
                    "5".into(),
                    "-vf".into(),
                    "fps=12,scale=480:-2:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse"
                        .into(),
                ],
                duration.min(5.0),
            ),
            "frame_png" => (
                format!("{}-frame.png", stem),
                vec!["-ss".into(), "1".into()],
                vec!["-frames:v".into(), "1".into()],
                0.0,
            ),
            _ => return Err(format!("Operasi video tidak dikenal: {}", op)),
        };
        if MEDIA_CANCEL.load(Ordering::SeqCst) {
            return Err("cancelled".into());
        }
        let dest = unique_numbered_path(&parent.join(&out_name));
        let mut child = Command::new("ffmpeg")
            .args(["-y", "-v", "info", "-nostdin"])
            .args(&pre_args)
            .arg("-i")
            .arg(&src)
            .args(&args)
            .arg(&dest)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Gagal menjalankan ffmpeg: {}", e))?;
        if let Ok(mut pid) = media_pid().lock() {
            *pid = Some(child.id());
        }
        let mut tail: Vec<String> = Vec::new();
        if let Some(stderr) = child.stderr.take() {
            use std::io::BufRead;
            let mut reader = std::io::BufReader::new(stderr);
            let mut chunk: Vec<u8> = Vec::new();
            loop {
                chunk.clear();
                // ffmpeg progress lines end with \r, log lines with \n.
                let n = match reader.read_until(b'\r', &mut chunk) {
                    Ok(n) => n,
                    Err(_) => break,
                };
                if n == 0 {
                    break;
                }
                for piece in chunk.split(|b| *b == b'\n') {
                    let line = String::from_utf8_lossy(piece).trim().to_string();
                    if line.is_empty() {
                        continue;
                    }
                    if let Some(t) = parse_ffmpeg_time(&line) {
                        if progress_total > 0.0 {
                            let percent = (t / progress_total * 100.0).clamp(0.0, 100.0);
                            let _ = app.emit(
                                "media-progress",
                                MediaProgress {
                                    percent,
                                    current: path.clone(),
                                },
                            );
                        }
                    } else {
                        tail.push(line);
                        if tail.len() > 6 {
                            tail.remove(0);
                        }
                    }
                }
            }
        }
        let status = child.wait().map_err(|e| e.to_string())?;
        if let Ok(mut pid) = media_pid().lock() {
            *pid = None;
        }
        if MEDIA_CANCEL.load(Ordering::SeqCst) {
            let _ = fs::remove_file(&dest);
            return Err("cancelled".into());
        }
        if !status.success() || !dest.is_file() {
            let _ = fs::remove_file(&dest);
            let detail = tail.join("\n");
            return Err(if detail.is_empty() {
                format!("ffmpeg gagal (exit {})", status)
            } else {
                format!("ffmpeg gagal: {}", detail)
            });
        }
        let _ = app.emit(
            "media-progress",
            MediaProgress {
                percent: 100.0,
                current: path.clone(),
            },
        );
        Ok(dest.to_string_lossy().into_owned())
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- v1.2.0: network / GVFS ----------
#[derive(Serialize, Clone)]
struct GvfsMount {
    name: String,
    path: String,
    uri: String,
    kind: String,
}

#[derive(Serialize, Clone)]
struct PhoneMount {
    name: String,
    path: String,
    uri: String,
}

#[derive(Serialize)]
struct NetworkStatus {
    mtp: bool,
    smb: bool,
    dav: bool,
    mounts: Vec<GvfsMount>,
    phones: Vec<PhoneMount>,
}

fn gvfs_backend_names() -> HashSet<String> {
    let mut names = HashSet::new();
    if let Ok(rd) = fs::read_dir("/usr/share/gvfs/mounts") {
        for e in rd.flatten() {
            names.insert(e.file_name().to_string_lossy().into_owned());
        }
    }
    names
}

fn gvfs_dir() -> PathBuf {
    #[cfg(unix)]
    let uid = {
        use std::os::unix::fs::MetadataExt;
        fs::metadata(home_dir()).map(|md| md.uid()).unwrap_or(1000)
    };
    #[cfg(not(unix))]
    let uid = 1000u32;
    PathBuf::from(format!("/run/user/{}/gvfs", uid))
}

fn uri_scheme(uri: &str) -> String {
    uri.split("://").next().unwrap_or("").to_ascii_lowercase()
}

/// Parse `gio mount -l`: Mount(n): name -> uri, then indented
/// default_location=file:///run/user/<uid>/gvfs/... lines.
fn parse_gio_mounts(text: &str, gvfs_root: &Path) -> Vec<GvfsMount> {
    let mut mounts = Vec::new();
    let mut current: Option<(String, String)> = None;
    for line in text.lines() {
        if line.starts_with("Mount(") {
            if let Some(rest) = line.splitn(2, "): ").nth(1) {
                if let Some((name, uri)) = rest.rsplit_once(" -> ") {
                    current = Some((name.trim().to_string(), uri.trim().to_string()));
                    continue;
                }
            }
            current = None;
        } else if let Some(loc) = line.trim().strip_prefix("default_location=") {
            if let Some((name, uri)) = current.take() {
                let path = percent_decode(loc.trim().strip_prefix("file://").unwrap_or(loc.trim()));
                let p = PathBuf::from(&path);
                if p.starts_with(gvfs_root) && p.is_dir() {
                    mounts.push(GvfsMount {
                        kind: uri_scheme(&uri),
                        name,
                        path,
                        uri,
                    });
                }
            }
        }
    }
    mounts
}

fn network_status_impl() -> NetworkStatus {
    let backends = gvfs_backend_names();
    let mtp = backends.contains("mtp.mount");
    let smb = backends.contains("smb.mount");
    let dav = backends.iter().any(|n| n.starts_with("dav"));
    let root = gvfs_dir();
    let mut mounts: Vec<GvfsMount> = Vec::new();
    if which("gio").is_some() {
        if let Ok(out) = Command::new("gio").args(["mount", "-l"]).output() {
            if out.status.success() {
                mounts = parse_gio_mounts(&String::from_utf8_lossy(&out.stdout), &root);
            }
        }
    }
    // Fallback/merge: scan the gvfs dir itself for anything gio missed.
    if let Ok(rd) = fs::read_dir(&root) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_dir() {
                continue;
            }
            let path_str = p.to_string_lossy().into_owned();
            if mounts.iter().any(|m| m.path == path_str) {
                continue;
            }
            let dirname = e.file_name().to_string_lossy().into_owned();
            let kind = dirname
                .split(':')
                .next()
                .unwrap_or("")
                .trim_end_matches("-share")
                .to_string();
            mounts.push(GvfsMount {
                name: dirname.clone(),
                path: path_str,
                uri: String::new(),
                kind,
            });
        }
    }
    mounts.sort_by(|a, b| a.name.cmp(&b.name));
    let phones = mounts
        .iter()
        .filter(|m| m.kind == "mtp" || m.uri.starts_with("mtp://"))
        .map(|m| PhoneMount {
            name: m.name.clone(),
            path: m.path.clone(),
            uri: m.uri.clone(),
        })
        .collect();
    NetworkStatus {
        mtp,
        smb,
        dav,
        mounts,
        phones,
    }
}

#[tauri::command]
async fn network_status() -> NetworkStatus {
    tauri::async_runtime::spawn_blocking(network_status_impl)
        .await
        .unwrap_or(NetworkStatus {
            mtp: false,
            smb: false,
            dav: false,
            mounts: Vec::new(),
            phones: Vec::new(),
        })
}

#[tauri::command]
async fn connect_server(uri: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let uri = uri.trim().to_string();
        let scheme = uri_scheme(&uri);
        if !matches!(scheme.as_str(), "smb" | "dav" | "davs" | "ftp" | "ftps" | "sftp")
            || !uri.contains("://")
            || uri.chars().any(|c| c.is_whitespace() || c.is_control())
        {
            return Err(format!(
                "URI server tidak valid (skema harus smb/dav/davs/ftp/ftps/sftp): {}",
                uri
            ));
        }
        let backends = gvfs_backend_names();
        if !backends.is_empty() {
            let missing = match scheme.as_str() {
                "smb" => !backends.contains("smb.mount"),
                "dav" | "davs" => !backends.iter().any(|n| n.starts_with("dav")),
                "ftp" | "ftps" => !backends.contains("ftp.mount"),
                "sftp" => !backends.contains("sftp.mount"),
                _ => false,
            };
            if missing {
                return Err(format!(
                    "Backend GVFS untuk {} belum terpasang di sistem (paket gvfs-{} tidak ada), jadi server {} belum bisa dihubungkan",
                    scheme, scheme, scheme
                ));
            }
        }
        if which("gio").is_none() {
            return Err("gio tidak ditemukan di PATH".into());
        }
        // Already mounted?
        let norm = uri.trim_end_matches('/');
        for m in network_status_impl().mounts {
            let m_norm = m.uri.trim_end_matches('/');
            if !m_norm.is_empty() && (m_norm == norm || norm.starts_with(m_norm)) {
                return Ok(m.path);
            }
        }
        let mut child = Command::new("gio")
            .arg("mount")
            .arg(&uri)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("Gagal menjalankan gio mount: {}", e))?;
        let mut readers = Vec::new();
        if let Some(mut out) = child.stdout.take() {
            readers.push(std::thread::spawn(move || {
                let mut buf = Vec::new();
                let _ = out.read_to_end(&mut buf);
                buf
            }));
        }
        if let Some(mut err) = child.stderr.take() {
            readers.push(std::thread::spawn(move || {
                let mut buf = Vec::new();
                let _ = err.read_to_end(&mut buf);
                buf
            }));
        }
        let deadline = Instant::now() + Duration::from_secs(60);
        let status = loop {
            match child.try_wait() {
                Ok(Some(s)) => break Some(s),
                Ok(None) => {
                    if Instant::now() >= deadline {
                        let _ = child.kill();
                        let _ = child.wait();
                        break None;
                    }
                    std::thread::sleep(Duration::from_millis(100));
                }
                Err(e) => return Err(format!("gio mount gagal: {}", e)),
            }
        };
        let mut output = String::new();
        for r in readers {
            if let Ok(buf) = r.join() {
                output.push_str(&String::from_utf8_lossy(&buf));
            }
        }
        match status {
            None => {
                return Err(
                    "gio mount timeout 60 detik — server tidak menjawab atau menunggu kredensial. Periksa alamat server dan coba lagi (password tidak disimpan Grove)"
                        .into(),
                )
            }
            Some(s) if !s.success() => {
                let detail = output.trim();
                return Err(if detail.is_empty() {
                    format!(
                        "Gagal menghubungkan {} (gio mount exit {}). Mungkin butuh password/kredensial atau server menolak",
                        uri, s
                    )
                } else {
                    format!("Gagal menghubungkan {}: {}", uri, detail)
                });
            }
            _ => {}
        }
        // Find the fresh mount path (gio mount is async in the daemon).
        for _ in 0..50 {
            for m in network_status_impl().mounts {
                let m_norm = m.uri.trim_end_matches('/');
                if !m_norm.is_empty() && (m_norm == norm || norm.starts_with(m_norm)) {
                    return Ok(m.path);
                }
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        // Last resort: newest gvfs dir whose name matches the scheme.
        let prefix = match scheme.as_str() {
            "smb" => "smb-share",
            "dav" | "davs" => "dav",
            "ftp" | "ftps" => "ftp",
            _ => "sftp",
        };
        let mut best: Option<(i64, PathBuf)> = None;
        if let Ok(rd) = fs::read_dir(gvfs_dir()) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().into_owned();
                if name.starts_with(prefix) && e.path().is_dir() {
                    let mtime = e
                        .metadata()
                        .and_then(|md| md.modified())
                        .map(epoch)
                        .unwrap_or(0);
                    if best.as_ref().map(|(t, _)| mtime > *t).unwrap_or(true) {
                        best = Some((mtime, e.path()));
                    }
                }
            }
        }
        match best {
            Some((_, p)) => Ok(p.to_string_lossy().into_owned()),
            None => Err(format!(
                "Terhubung ke {}, tetapi path mount GVFS tidak ditemukan",
                uri
            )),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn disconnect_mount(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if which("gio").is_none() {
            return Err("gio tidak ditemukan di PATH".into());
        }
        let out = Command::new("gio")
            .args(["mount", "-u"])
            .arg(&path)
            .output()
            .map_err(|e| format!("Gagal menjalankan gio mount -u: {}", e))?;
        if out.status.success() {
            Ok(format!("Mount dilepas: {}", path))
        } else {
            Err(command_error("gio mount -u", &out))
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- v1.2.0: LAN share server ----------
#[derive(Serialize)]
struct ShareInfo {
    url: String,
    qr_png: Option<String>,
    port: u16,
}

struct ShareState {
    stop: Arc<AtomicBool>,
    port: u16,
}

fn share_state() -> &'static Mutex<Option<ShareState>> {
    static STATE: OnceLock<Mutex<Option<ShareState>>> = OnceLock::new();
    STATE.get_or_init(|| Mutex::new(None))
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn http_respond(
    stream: &mut TcpStream,
    status: &str,
    content_type: &str,
    body: &[u8],
    head_only: bool,
    extra_headers: &str,
) {
    let header = format!(
        "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n{}\r\n",
        status,
        content_type,
        body.len(),
        extra_headers
    );
    let _ = stream.write_all(header.as_bytes());
    if !head_only {
        let _ = stream.write_all(body);
    }
    let _ = stream.flush();
}

fn http_serve_file(stream: &mut TcpStream, file: &Path, head_only: bool, attachment: bool) {
    let md = match fs::metadata(file) {
        Ok(m) if m.is_file() => m,
        _ => {
            http_respond(stream, "404 Not Found", "text/plain", b"404", head_only, "");
            return;
        }
    };
    let name = file
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "file".to_string());
    let disposition = if attachment {
        format!(
            "Content-Disposition: attachment; filename*=UTF-8''{}\r\n",
            percent_encode(&name)
        )
    } else {
        String::new()
    };
    let header = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n{}\r\n",
        mime_for_ext(&ext_of(file), false, false, true),
        md.len(),
        disposition
    );
    if stream.write_all(header.as_bytes()).is_err() || head_only {
        let _ = stream.flush();
        return;
    }
    if let Ok(mut f) = fs::File::open(file) {
        let mut buf = vec![0u8; 65536];
        loop {
            match f.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    if stream.write_all(&buf[..n]).is_err() {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
    }
    let _ = stream.flush();
}

fn share_listing_html(root: &Path, rel: &str, dir: &Path) -> String {
    let title = if rel.is_empty() {
        root.file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "Grove Share".to_string())
    } else {
        rel.to_string()
    };
    let mut rows = String::new();
    if !rel.is_empty() {
        rows.push_str("<li><a href=\"/\">..</a></li>");
    }
    let mut entries: Vec<(String, bool, u64)> = Vec::new();
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') {
                continue;
            }
            let md = fs::symlink_metadata(e.path()).ok();
            let is_dir = e.path().is_dir();
            let size = md.map(|m| if is_dir { 0 } else { m.len() }).unwrap_or(0);
            entries.push((name, is_dir, size));
        }
    }
    entries.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.to_lowercase().cmp(&b.0.to_lowercase())));
    for (name, is_dir, size) in entries {
        let rel_path = if rel.is_empty() {
            name.clone()
        } else {
            format!("{}/{}", rel, name)
        };
        let href = format!("/{}", percent_encode(&rel_path));
        let label = if is_dir {
            format!("{}/", html_escape(&name))
        } else {
            html_escape(&name)
        };
        let size_label = if is_dir {
            String::new()
        } else {
            format!(" <small>({} byte)</small>", size)
        };
        rows.push_str(&format!(
            "<li><a href=\"{}\">{}</a>{}</li>",
            href, label, size_label
        ));
    }
    format!(
        "<!DOCTYPE html><html lang=\"id\"><head><meta charset=\"utf-8\">\
<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\
<title>{}</title><style>body{{font-family:system-ui,sans-serif;margin:2rem}}\
li{{margin:.4rem 0}}a{{color:#0e7c66}}</style></head><body>\
<h1>{}</h1><ul>{}</ul><p><small>Dibagikan read-only oleh Grove di jaringan lokal.</small></p></body></html>",
        html_escape(&title),
        html_escape(&title),
        rows
    )
}

fn handle_share_conn(mut stream: TcpStream, root: &Path) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(10)));
    let mut buf = [0u8; 8192];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let request = String::from_utf8_lossy(&buf[..n]).into_owned();
    let mut parts = request.lines().next().unwrap_or("").split_whitespace();
    let method = parts.next().unwrap_or("");
    let target = parts.next().unwrap_or("/");
    if method != "GET" && method != "HEAD" {
        http_respond(
            &mut stream,
            "405 Method Not Allowed",
            "text/plain",
            b"405",
            false,
            "",
        );
        return;
    }
    let head_only = method == "HEAD";
    let raw_path = target.split('?').next().unwrap_or("/");
    let decoded = percent_decode(raw_path);
    // Single-file share: only "/" (and "/<filename>") serves the file.
    if root.is_file() {
        let name = root
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        if decoded == "/" || decoded == format!("/{}", name) {
            http_serve_file(&mut stream, root, head_only, true);
        } else {
            http_respond(&mut stream, "404 Not Found", "text/plain", b"404", head_only, "");
        }
        return;
    }
    // Folder share: resolve inside root, rejecting traversal and symlink
    // escapes via canonical path comparison.
    let rel = decoded.trim_start_matches('/');
    if rel.split('/').any(|part| part == "..") {
        http_respond(&mut stream, "403 Forbidden", "text/plain", b"403", head_only, "");
        return;
    }
    let root_canon = match fs::canonicalize(root) {
        Ok(c) => c,
        Err(_) => {
            http_respond(&mut stream, "404 Not Found", "text/plain", b"404", head_only, "");
            return;
        }
    };
    let candidate = if rel.is_empty() {
        root.to_path_buf()
    } else {
        root.join(rel)
    };
    let canon = match fs::canonicalize(&candidate) {
        Ok(c) => c,
        Err(_) => {
            http_respond(&mut stream, "404 Not Found", "text/plain", b"404", head_only, "");
            return;
        }
    };
    if !canon.starts_with(&root_canon) {
        http_respond(&mut stream, "403 Forbidden", "text/plain", b"403", head_only, "");
        return;
    }
    if canon.is_dir() {
        let html = share_listing_html(root, rel.trim_end_matches('/'), &canon);
        http_respond(
            &mut stream,
            "200 OK",
            "text/html; charset=utf-8",
            html.as_bytes(),
            head_only,
            "",
        );
    } else {
        http_serve_file(&mut stream, &canon, head_only, false);
    }
}

/// Bind + spawn the share thread. Returns (port, stop flag).
fn start_share_server(root: PathBuf) -> Result<(u16, Arc<AtomicBool>), String> {
    let listener = TcpListener::bind(("0.0.0.0", 0))
        .map_err(|e| format!("Gagal membuka port share: {}", e))?;
    let port = listener
        .local_addr()
        .map(|a| a.port())
        .map_err(|e| e.to_string())?;
    let stop = Arc::new(AtomicBool::new(false));
    let stop_thread = stop.clone();
    std::thread::spawn(move || {
        for conn in listener.incoming() {
            if stop_thread.load(Ordering::SeqCst) {
                break;
            }
            match conn {
                Ok(stream) => {
                    let root = root.clone();
                    std::thread::spawn(move || handle_share_conn(stream, &root));
                }
                Err(_) => break,
            }
        }
    });
    Ok((port, stop))
}

fn stop_share_server(stop: &AtomicBool, port: u16) {
    stop.store(true, Ordering::SeqCst);
    // Dummy connection wakes the blocking accept() so the thread can exit.
    let _ = TcpStream::connect(("127.0.0.1", port));
}

fn lan_ip() -> String {
    if let Ok(sock) = UdpSocket::bind(("0.0.0.0", 0)) {
        if sock.connect(("8.8.8.8", 80)).is_ok() {
            if let Ok(addr) = sock.local_addr() {
                let ip = addr.ip().to_string();
                if ip != "0.0.0.0" {
                    return ip;
                }
            }
        }
    }
    if let Ok(out) = Command::new("hostname").arg("-I").output() {
        if let Some(first) = String::from_utf8_lossy(&out.stdout).split_whitespace().next() {
            return first.to_string();
        }
    }
    "127.0.0.1".to_string()
}

#[tauri::command]
fn share_start(path: String) -> Result<ShareInfo, String> {
    let root = PathBuf::from(&path);
    if !lexists(&root) {
        return Err(format!("Path tidak ditemukan: {}", path));
    }
    let root = absolutize(&root);
    // A new share replaces the old one.
    if let Ok(mut state) = share_state().lock() {
        if let Some(old) = state.take() {
            stop_share_server(&old.stop, old.port);
        }
    }
    let (port, stop) = start_share_server(root)?;
    if let Ok(mut state) = share_state().lock() {
        *state = Some(ShareState {
            stop,
            port,
        });
    }
    let url = format!("http://{}:{}/", lan_ip(), port);
    let qr_png = if which("qrencode").is_some() {
        let dir = grove_cache_dir("");
        let _ = fs::create_dir_all(&dir);
        let qr = dir.join("share-qr.png");
        let ok = run_quiet(
            Command::new("qrencode")
                .arg("-o")
                .arg(&qr)
                .args(["-s", "8"])
                .arg(&url),
        );
        if ok && qr.is_file() {
            Some(qr.to_string_lossy().into_owned())
        } else {
            None
        }
    } else {
        None
    };
    Ok(ShareInfo { url, qr_png, port })
}

#[tauri::command]
fn share_stop() -> String {
    if let Ok(mut state) = share_state().lock() {
        if let Some(old) = state.take() {
            stop_share_server(&old.stop, old.port);
            return "Share dihentikan".to_string();
        }
    }
    "Tidak ada share aktif".to_string()
}

// ---------- v1.3.0: secret files (.env aman) ----------
fn is_secret_file(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower == ".env"
        || lower.starts_with(".env.")
        || lower == ".envrc"
        || lower == ".npmrc"
        || lower.ends_with(".pem")
        || lower.ends_with(".key")
        || lower.ends_with(".p12")
        || lower.starts_with("id_rsa")
        || lower.starts_with("id_ed25519")
        || lower.starts_with("credentials")
}

fn is_private_key_file(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if lower.ends_with(".pub") {
        return false;
    }
    lower.ends_with(".pem")
        || lower.ends_with(".key")
        || lower.ends_with(".p12")
        || lower.starts_with("id_rsa")
        || lower.starts_with("id_ed25519")
}

/// Mask a secret file's text: `KEY=value` becomes `KEY=••••` and only the
/// variable names are returned. Private-key files are hidden wholesale.
fn mask_secret_text(name: &str, text: &str) -> (String, Vec<String>) {
    if is_private_key_file(name) {
        return ("[private key hidden]".to_string(), Vec::new());
    }
    let mut var_names: Vec<String> = Vec::new();
    let mut out_lines: Vec<String> = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            out_lines.push(line.to_string());
            continue;
        }
        let indent_len = line.len() - line.trim_start().len();
        let indent = &line[..indent_len];
        let body = trimmed.strip_prefix("export ").unwrap_or(trimmed);
        let export_prefix = if trimmed.starts_with("export ") {
            "export "
        } else {
            ""
        };
        match body.find('=') {
            Some(eq) => {
                let key = body[..eq].trim();
                let key_ok = !key.is_empty()
                    && key.chars().all(|c| {
                        c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-' | '/' | ':' | '@')
                    });
                if key_ok {
                    if !var_names.iter().any(|v| v == key) {
                        var_names.push(key.to_string());
                    }
                    out_lines.push(format!("{}{}{}=••••", indent, export_prefix, key));
                } else {
                    out_lines.push("••••".to_string());
                }
            }
            None => out_lines.push("••••".to_string()),
        }
    }
    (out_lines.join("\n"), var_names)
}

// ---------- v1.3.0: git panel ----------
#[derive(Serialize, Clone)]
struct GitChange {
    path: String,
    orig_path: Option<String>,
    index_status: String,
    worktree_status: String,
    kind: String,
}

#[derive(Serialize, Clone)]
struct GitStatus {
    root: String,
    branch: String,
    upstream: Option<String>,
    ahead: u32,
    behind: u32,
    changes: Vec<GitChange>,
    user_name: Option<String>,
    user_email: Option<String>,
}

#[derive(Serialize, Clone)]
struct GitBranch {
    name: String,
    current: bool,
}

#[derive(Serialize, Clone)]
struct GitCommit {
    hash: String,
    short: String,
    subject: String,
    author: String,
    relative: String,
    timestamp: i64,
}

fn git_cmd(root: &Path) -> Command {
    let mut cmd = Command::new("git");
    cmd.arg("-C")
        .arg(root)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("LC_ALL", "C")
        .stdin(Stdio::null());
    cmd
}

fn git_root_of(path: &Path) -> Option<PathBuf> {
    let dir = if path.is_file() {
        path.parent().map(|p| p.to_path_buf())?
    } else {
        path.to_path_buf()
    };
    let out = git_cmd(&dir)
        .args(["rev-parse", "--show-toplevel"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let root = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if root.is_empty() {
        None
    } else {
        Some(PathBuf::from(root))
    }
}

fn combined_output(out: &std::process::Output) -> String {
    let stdout = String::from_utf8_lossy(&out.stdout);
    let stderr = String::from_utf8_lossy(&out.stderr);
    let mut s = stdout.trim_end().to_string();
    if !stderr.trim().is_empty() {
        if !s.is_empty() {
            s.push('\n');
        }
        s.push_str(stderr.trim_end());
    }
    s
}

/// Run git in `root`; Ok(combined output) on success, Err(combined) otherwise.
fn git_text(root: &Path, args: &[&str], what: &str) -> Result<String, String> {
    let out = git_cmd(root)
        .args(args)
        .output()
        .map_err(|e| format!("Gagal menjalankan git: {}", e))?;
    let text = combined_output(&out);
    if out.status.success() {
        Ok(text)
    } else if text.trim().is_empty() {
        Err(format!("{} gagal (exit {})", what, out.status))
    } else {
        Err(text)
    }
}

fn git_config_value(root: &Path, key: &str) -> Option<String> {
    let out = git_cmd(root).args(["config", "--get", key]).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let v = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if v.is_empty() {
        None
    } else {
        Some(v)
    }
}

fn git_kind(x: char, y: char) -> String {
    let kind = if x == 'U' || y == 'U' || (x == 'A' && y == 'A') || (x == 'D' && y == 'D') {
        "conflicted"
    } else if x == '?' && y == '?' {
        "untracked"
    } else if x == 'R' || y == 'R' {
        "renamed"
    } else if x == 'C' || y == 'C' {
        "copied"
    } else if x == 'A' || y == 'A' {
        "added"
    } else if x == 'D' || y == 'D' {
        "deleted"
    } else if x == 'T' || y == 'T' {
        "typechange"
    } else {
        "modified"
    };
    kind.to_string()
}

/// Parse `git status --porcelain=v2 --branch -z` output.
/// Returns (branch, upstream, ahead, behind, changes).
fn parse_porcelain_v2(data: &[u8]) -> (String, Option<String>, u32, u32, Vec<GitChange>) {
    let mut branch = String::new();
    let mut upstream: Option<String> = None;
    let mut ahead: u32 = 0;
    let mut behind: u32 = 0;
    let mut changes: Vec<GitChange> = Vec::new();
    let records: Vec<&[u8]> = data.split(|b| *b == 0).collect();
    let mut i = 0usize;
    while i < records.len() {
        let rec = String::from_utf8_lossy(records[i]).into_owned();
        i += 1;
        if rec.is_empty() {
            continue;
        }
        if let Some(header) = rec.strip_prefix("# ") {
            if let Some(v) = header.strip_prefix("branch.head ") {
                branch = v.trim().to_string();
            } else if let Some(v) = header.strip_prefix("branch.upstream ") {
                upstream = Some(v.trim().to_string());
            } else if let Some(v) = header.strip_prefix("branch.ab ") {
                for tok in v.split_whitespace() {
                    if let Some(n) = tok.strip_prefix('+') {
                        ahead = n.parse().unwrap_or(0);
                    } else if let Some(n) = tok.strip_prefix('-') {
                        behind = n.parse().unwrap_or(0);
                    }
                }
            }
            continue;
        }
        let mut chars = rec.chars();
        let tag = chars.next().unwrap_or(' ');
        match tag {
            '?' => {
                let path = rec[2.min(rec.len())..].to_string();
                changes.push(GitChange {
                    path,
                    orig_path: None,
                    index_status: "?".to_string(),
                    worktree_status: "?".to_string(),
                    kind: "untracked".to_string(),
                });
            }
            '!' => {} // ignored: skip
            '1' | '2' | 'u' => {
                // Field counts before the path: ordinary 8, rename 9, unmerged 10.
                let fields = match tag {
                    '1' => 9,
                    '2' => 10,
                    _ => 11,
                };
                let parts: Vec<&str> = rec.splitn(fields, ' ').collect();
                if parts.len() < fields {
                    continue;
                }
                let xy = parts[1];
                let mut xy_chars = xy.chars();
                let x = xy_chars.next().unwrap_or('.');
                let y = xy_chars.next().unwrap_or('.');
                let path = parts[fields - 1].to_string();
                let orig_path = if tag == '2' {
                    // Rename: original path is the next NUL-separated record.
                    let orig = if i < records.len() {
                        let o = String::from_utf8_lossy(records[i]).into_owned();
                        i += 1;
                        Some(o)
                    } else {
                        None
                    };
                    orig
                } else {
                    None
                };
                let kind = if tag == 'u' {
                    "conflicted".to_string()
                } else {
                    git_kind(x, y)
                };
                changes.push(GitChange {
                    path,
                    orig_path,
                    index_status: x.to_string(),
                    worktree_status: y.to_string(),
                    kind,
                });
            }
            _ => {}
        }
    }
    (branch, upstream, ahead, behind, changes)
}

/// (added lines, deleted lines, files) from a unified diff.
#[allow(dead_code)] // dipakai unit test; siap untuk statistik diff di UI
fn diff_stats(text: &str) -> (u64, u64, u64) {
    let (mut add, mut del, mut files) = (0u64, 0u64, 0u64);
    for line in text.lines() {
        if line.starts_with("diff --git ") {
            files += 1;
        } else if line.starts_with('+') && !line.starts_with("+++") {
            add += 1;
        } else if line.starts_with('-') && !line.starts_with("---") {
            del += 1;
        }
    }
    (add, del, files)
}

fn truncate_text(text: String, limit: usize) -> String {
    if text.len() <= limit {
        return text;
    }
    let mut end = limit;
    while end > 0 && !text.is_char_boundary(end) {
        end -= 1;
    }
    format!(
        "{}\n... [terpotong / truncated at {} KB]",
        &text[..end],
        limit / 1024
    )
}

fn valid_branch_name(name: &str) -> bool {
    !name.is_empty()
        && !name.starts_with('-')
        && !name.starts_with('/')
        && !name.ends_with('/')
        && !name.ends_with('.')
        && !name.ends_with(".lock")
        && !name.contains("..")
        && !name.contains("//")
        && !name.contains("@{")
        && name != "@"
        && !name.chars().any(|c| {
            c.is_whitespace()
                || c.is_control()
                || matches!(c, '~' | '^' | ':' | '?' | '*' | '[' | '\\')
        })
}

fn valid_commit_hash(hash: &str) -> bool {
    (4..=64).contains(&hash.len()) && hash.chars().all(|c| c.is_ascii_hexdigit())
}

fn require_git_root(path: &str) -> Result<PathBuf, String> {
    git_root_of(Path::new(path))
        .ok_or_else(|| format!("Bukan folder git (tidak ada repository): {}", path))
}

#[tauri::command]
fn git_status(path: String) -> Result<Option<GitStatus>, String> {
    let root = match git_root_of(Path::new(&path)) {
        Some(r) => r,
        None => return Ok(None),
    };
    let out = git_cmd(&root)
        .args(["status", "--porcelain=v2", "--branch", "-z"])
        .output()
        .map_err(|e| format!("Gagal menjalankan git: {}", e))?;
    if !out.status.success() {
        return Err(combined_output(&out));
    }
    let (branch, upstream, ahead, behind, changes) = parse_porcelain_v2(&out.stdout);
    Ok(Some(GitStatus {
        root: root.to_string_lossy().into_owned(),
        branch,
        upstream,
        ahead,
        behind,
        changes,
        user_name: git_config_value(&root, "user.name"),
        user_email: git_config_value(&root, "user.email"),
    }))
}

#[tauri::command]
fn git_diff(path: String, file: Option<String>, staged: bool) -> Result<String, String> {
    let root = require_git_root(&path)?;
    if let Some(f) = &file {
        if !staged {
            // Untracked file: plain `git diff` shows nothing, diff vs /dev/null.
            let tracked = git_cmd(&root)
                .args(["ls-files", "--error-unmatch", "--"])
                .arg(f)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map(|s| s.success())
                .unwrap_or(false);
            if !tracked {
                let abs = if Path::new(f).is_absolute() {
                    PathBuf::from(f)
                } else {
                    root.join(f)
                };
                if abs.is_file() {
                    let out = git_cmd(&root)
                        .args(["diff", "--no-index", "--", "/dev/null"])
                        .arg(&abs)
                        .output()
                        .map_err(|e| format!("Gagal menjalankan git: {}", e))?;
                    // --no-index exits 1 when files differ; that is the diff.
                    if out.status.code() == Some(0) || out.status.code() == Some(1) {
                        return Ok(truncate_text(
                            String::from_utf8_lossy(&out.stdout).into_owned(),
                            200 * 1024,
                        ));
                    }
                    return Err(combined_output(&out));
                }
            }
        }
    }
    let mut cmd = git_cmd(&root);
    cmd.arg("diff");
    if staged {
        cmd.arg("--cached");
    }
    if let Some(f) = &file {
        cmd.arg("--").arg(f);
    }
    let out = cmd
        .output()
        .map_err(|e| format!("Gagal menjalankan git: {}", e))?;
    if !out.status.success() {
        return Err(combined_output(&out));
    }
    Ok(truncate_text(
        String::from_utf8_lossy(&out.stdout).into_owned(),
        200 * 1024,
    ))
}

#[tauri::command]
fn git_stage(path: String, files: Vec<String>) -> Result<String, String> {
    let root = require_git_root(&path)?;
    if files.is_empty() {
        return Err("Tidak ada file yang dipilih untuk di-stage".into());
    }
    let mut cmd = git_cmd(&root);
    cmd.args(["add", "--"]);
    for f in &files {
        cmd.arg(f);
    }
    let out = cmd.output().map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(combined_output(&out))
    } else {
        Err(combined_output(&out))
    }
}

#[tauri::command]
fn git_unstage(path: String, files: Vec<String>) -> Result<String, String> {
    let root = require_git_root(&path)?;
    if files.is_empty() {
        return Err("Tidak ada file yang dipilih untuk di-unstage".into());
    }
    let mut cmd = git_cmd(&root);
    cmd.args(["restore", "--staged", "--"]);
    for f in &files {
        cmd.arg(f);
    }
    let out = cmd.output().map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(combined_output(&out))
    } else {
        Err(combined_output(&out))
    }
}

#[tauri::command]
fn git_stage_all(path: String) -> Result<String, String> {
    let root = require_git_root(&path)?;
    git_text(&root, &["add", "-A"], "git add -A")
}

#[tauri::command]
fn git_discard(path: String, file: String) -> Result<String, String> {
    let root = require_git_root(&path)?;
    let tracked = git_cmd(&root)
        .args(["ls-files", "--error-unmatch", "--"])
        .arg(&file)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false);
    if !tracked {
        return Err(format!(
            "File '{}' belum ter-track (untracked), tidak bisa di-discard. Hapus manual bila memang tidak diperlukan.",
            file
        ));
    }
    if !Path::new(&file).is_absolute() {
        let in_head = git_cmd(&root)
            .args(["cat-file", "-e"])
            .arg(format!("HEAD:{}", file))
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        if !in_head {
            return Err(format!(
                "File '{}' baru di-stage dan belum ada di HEAD, tidak bisa di-discard. Unstage dulu.",
                file
            ));
        }
    }
    let out = git_cmd(&root)
        .args(["checkout", "HEAD", "--"])
        .arg(&file)
        .output()
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(combined_output(&out))
    } else {
        Err(combined_output(&out))
    }
}

#[tauri::command]
fn git_commit(path: String, message: String) -> Result<String, String> {
    let root = require_git_root(&path)?;
    let message = message.trim();
    if message.is_empty() {
        return Err("Pesan commit kosong".into());
    }
    if git_config_value(&root, "user.name").is_none()
        || git_config_value(&root, "user.email").is_none()
    {
        return Err(
            "Identitas git belum diatur. Jalankan: git config --global user.name \"Nama\" dan git config --global user.email \"email@contoh.com\""
                .into(),
        );
    }
    let staged = git_cmd(&root)
        .args(["diff", "--cached", "--quiet"])
        .status()
        .map(|s| s.code() == Some(1))
        .unwrap_or(false);
    if !staged {
        return Err("Tidak ada perubahan yang di-stage untuk di-commit".into());
    }
    git_text(&root, &["commit", "-m", message], "git commit")
}

#[tauri::command]
fn git_branches(path: String) -> Result<Vec<GitBranch>, String> {
    let root = require_git_root(&path)?;
    let text = git_text(
        &root,
        &["branch", "--format=%(refname:short)%09%(HEAD)"],
        "git branch",
    )?;
    let mut out = Vec::new();
    for line in text.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let mut parts = line.splitn(2, '\t');
        let name = parts.next().unwrap_or("").trim().to_string();
        let current = parts.next().map(|s| s.trim() == "*").unwrap_or(false);
        if !name.is_empty() {
            out.push(GitBranch { name, current });
        }
    }
    Ok(out)
}

#[tauri::command]
fn git_checkout(path: String, branch: String) -> Result<String, String> {
    let root = require_git_root(&path)?;
    if !valid_branch_name(&branch) {
        return Err(format!("Nama branch tidak valid: {}", branch));
    }
    git_text(&root, &["checkout", &branch], "git checkout")
}

#[tauri::command]
fn git_create_branch(path: String, name: String) -> Result<String, String> {
    let root = require_git_root(&path)?;
    if !valid_branch_name(&name) {
        return Err(format!("Nama branch tidak valid: {}", name));
    }
    git_text(&root, &["checkout", "-b", &name], "git checkout -b")
}

#[tauri::command]
fn git_log(path: String, limit: u32) -> Result<Vec<GitCommit>, String> {
    let root = require_git_root(&path)?;
    let limit = limit.clamp(1, 200);
    let out = git_cmd(&root)
        .arg("log")
        .arg(format!("-{}", limit))
        .arg("--pretty=format:%H%x1f%h%x1f%s%x1f%an%x1f%cr%x1f%ct")
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = combined_output(&out);
        // Fresh repo without any commit yet: empty log, not an error.
        if err.contains("does not have any commits")
            || err.contains("bad default revision")
            || err.contains("unknown revision")
            || err.contains("ambiguous argument 'HEAD'")
        {
            return Ok(Vec::new());
        }
        return Err(err);
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut commits = Vec::new();
    for line in text.lines() {
        let parts: Vec<&str> = line.split('\u{1f}').collect();
        if parts.len() < 6 {
            continue;
        }
        commits.push(GitCommit {
            hash: parts[0].to_string(),
            short: parts[1].to_string(),
            subject: parts[2].to_string(),
            author: parts[3].to_string(),
            relative: parts[4].to_string(),
            timestamp: parts[5].trim().parse().unwrap_or(0),
        });
    }
    Ok(commits)
}

#[tauri::command]
fn git_show(path: String, hash: String) -> Result<String, String> {
    let root = require_git_root(&path)?;
    if !valid_commit_hash(&hash) {
        return Err(format!("Hash commit tidak valid: {}", hash));
    }
    let out = git_cmd(&root)
        .args(["show", &hash])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(combined_output(&out));
    }
    Ok(truncate_text(
        String::from_utf8_lossy(&out.stdout).into_owned(),
        200 * 1024,
    ))
}

/// Run a command capturing stdout+stderr, killing it after `secs`.
fn run_with_timeout(
    cmd: &mut Command,
    secs: u64,
    what: &str,
) -> Result<std::process::Output, String> {
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Gagal menjalankan {}: {}", what, e))?;
    let out_thread = child.stdout.take().map(|mut s| {
        std::thread::spawn(move || {
            let mut buf = Vec::new();
            let _ = s.read_to_end(&mut buf);
            buf
        })
    });
    let err_thread = child.stderr.take().map(|mut s| {
        std::thread::spawn(move || {
            let mut buf = Vec::new();
            let _ = s.read_to_end(&mut buf);
            buf
        })
    });
    let deadline = Instant::now() + Duration::from_secs(secs);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(format!(
                        "{} melewati batas waktu {} detik dan dihentikan",
                        what, secs
                    ));
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(e) => return Err(e.to_string()),
        }
    };
    let stdout = out_thread.and_then(|t| t.join().ok()).unwrap_or_default();
    let stderr = err_thread.and_then(|t| t.join().ok()).unwrap_or_default();
    Ok(std::process::Output {
        status,
        stdout,
        stderr,
    })
}

fn git_pull_push(path: &str, verb: &str) -> Result<String, String> {
    let root = require_git_root(path)?;
    let mut cmd = git_cmd(&root);
    cmd.arg(verb);
    let out = run_with_timeout(&mut cmd, 120, &format!("git {}", verb))?;
    let text = combined_output(&out);
    if out.status.success() {
        Ok(if text.is_empty() {
            format!("git {} selesai", verb)
        } else {
            text
        })
    } else if text.is_empty() {
        Err(format!("git {} gagal (exit {})", verb, out.status))
    } else {
        Err(text)
    }
}

#[tauri::command]
async fn git_pull(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || git_pull_push(&path, "pull"))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn git_push(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || git_pull_push(&path, "push"))
        .await
        .map_err(|e| e.to_string())?
}

// ---------- v1.3.0: project detection + runner ----------
#[cfg(unix)]
extern "C" {
    fn setsid() -> i32;
}
#[derive(Serialize, Clone)]
struct ProjectAction {
    id: String,
    label: String,
    display: String,
}

#[derive(Serialize, Clone)]
struct ProjectInfo {
    kind: String,
    label: String,
    root: String,
    actions: Vec<ProjectAction>,
}

/// Internal action with the real argv. The frontend only ever sends an
/// action id; the command line is rebuilt here from detection.
struct InternalAction {
    id: String,
    label: String,
    display: String,
    program: String,
    args: Vec<String>,
}

fn pa(id: &str, label: &str, display: &str, program: &str, args: &[&str]) -> InternalAction {
    InternalAction {
        id: id.to_string(),
        label: label.to_string(),
        display: display.to_string(),
        program: program.to_string(),
        args: args.iter().map(|s| s.to_string()).collect(),
    }
}

/// Scripts from a package.json/composer.json text, common ones first.
fn parse_package_scripts(json: &str) -> Vec<(String, String)> {
    let value: serde_json::Value = match serde_json::from_str(json) {
        Ok(v) => v,
        Err(_) => return Vec::new(),
    };
    let scripts = match value.get("scripts").and_then(|s| s.as_object()) {
        Some(s) => s,
        None => return Vec::new(),
    };
    let mut all: Vec<(String, String)> = scripts
        .iter()
        .map(|(k, v)| (k.clone(), v.as_str().unwrap_or("").to_string()))
        .collect();
    const PRIORITY: [&str; 6] = ["dev", "start", "build", "test", "lint", "preview"];
    all.sort_by_key(|(name, _)| {
        PRIORITY
            .iter()
            .position(|p| p == name)
            .unwrap_or(PRIORITY.len())
    });
    all
}

/// Makefile targets (not variables, not .PHONY, not patterns),
/// run/dev/build/test/clean first.
fn parse_makefile_targets(text: &str) -> Vec<String> {
    let mut targets: Vec<String> = Vec::new();
    for line in text.lines() {
        if line.starts_with([' ', '\t', '#']) || line.trim().is_empty() {
            continue;
        }
        let colon = match line.find(':') {
            Some(c) => c,
            None => continue,
        };
        // `VAR := value` is a variable, not a target.
        if line[colon + 1..].starts_with('=') {
            continue;
        }
        let lhs = line[..colon].trim();
        if lhs.contains('=') {
            continue;
        }
        for word in lhs.split_whitespace() {
            let valid = !word.starts_with('.')
                && !word.contains('%')
                && !word.contains('$')
                && word
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | '/'));
            if valid && !targets.iter().any(|t| t == word) {
                targets.push(word.to_string());
            }
        }
    }
    const PRIORITY: [&str; 5] = ["run", "dev", "build", "test", "clean"];
    targets.sort_by_key(|name| {
        PRIORITY
            .iter()
            .position(|p| p == name)
            .unwrap_or(PRIORITY.len())
    });
    targets
}

fn detect_project_kind(names: &HashSet<String>) -> Option<&'static str> {
    let has = |n: &str| names.contains(n);
    if has("Cargo.toml") {
        Some("rust")
    } else if has("package.json") {
        Some("node")
    } else if has("project.godot") {
        Some("godot")
    } else if has("go.mod") {
        Some("go")
    } else if has("pom.xml") || has("build.gradle") || has("build.gradle.kts") {
        Some("java")
    } else if has("composer.json") {
        Some("composer")
    } else if has("Gemfile") {
        Some("ruby")
    } else if has("pyproject.toml")
        || has("requirements.txt")
        || has("setup.py")
        || has("manage.py")
        || has("main.py")
        || has("app.py")
    {
        Some("python")
    } else if has("Makefile") || has("makefile") || has("GNUmakefile") {
        Some("make")
    } else {
        None
    }
}

fn project_label(kind: &str) -> &'static str {
    match kind {
        "rust" => "Rust (Cargo)",
        "node" => "Node.js",
        "python" => "Python",
        "godot" => "Godot",
        "go" => "Go",
        "java" => "Java",
        "composer" => "Composer (PHP)",
        "ruby" => "Ruby",
        "make" => "Make",
        _ => "Project",
    }
}

fn project_detection(path: &Path) -> Option<(ProjectInfo, Vec<InternalAction>)> {
    if !path.is_dir() {
        return None;
    }
    let mut names: HashSet<String> = HashSet::new();
    if let Ok(rd) = fs::read_dir(path) {
        for e in rd.flatten() {
            names.insert(e.file_name().to_string_lossy().into_owned());
        }
    }
    let kind = detect_project_kind(&names)?;
    let has = |n: &str| names.contains(n);
    let read = |n: &str| fs::read_to_string(path.join(n)).unwrap_or_default();
    let mut actions: Vec<InternalAction> = Vec::new();
    match kind {
        "rust" => {
            for (id, label) in [
                ("run", "Run"),
                ("build", "Build"),
                ("test", "Test"),
                ("check", "Check"),
            ] {
                actions.push(pa(
                    id,
                    label,
                    &format!("cargo {}", id),
                    "cargo",
                    &[id],
                ));
            }
        }
        "node" => {
            let pm = if has("pnpm-lock.yaml") {
                "pnpm"
            } else if has("yarn.lock") {
                "yarn"
            } else if has("bun.lockb") || has("bun.lock") {
                "bun"
            } else {
                "npm"
            };
            actions.push(pa(
                "install",
                "Install",
                &format!("{} install", pm),
                pm,
                &["install"],
            ));
            for (name, _) in parse_package_scripts(&read("package.json"))
                .into_iter()
                .take(12)
            {
                let (display, args): (String, Vec<String>) = if pm == "yarn" {
                    (format!("yarn {}", name), vec![name.clone()])
                } else {
                    (
                        format!("{} run {}", pm, name),
                        vec!["run".to_string(), name.clone()],
                    )
                };
                actions.push(InternalAction {
                    id: format!("script:{}", name),
                    label: name,
                    display,
                    program: pm.to_string(),
                    args,
                });
            }
        }
        "python" => {
            if has("requirements.txt") {
                actions.push(pa(
                    "install",
                    "Install deps",
                    "pip install -r requirements.txt",
                    "pip",
                    &["install", "-r", "requirements.txt"],
                ));
            }
            if has("manage.py") {
                actions.push(pa(
                    "runserver",
                    "Run server",
                    "python3 manage.py runserver",
                    "python3",
                    &["manage.py", "runserver"],
                ));
            }
            if has("main.py") {
                actions.push(pa(
                    "run-main",
                    "Run main.py",
                    "python3 main.py",
                    "python3",
                    &["main.py"],
                ));
            }
            if has("app.py") {
                actions.push(pa(
                    "run-app",
                    "Run app.py",
                    "python3 app.py",
                    "python3",
                    &["app.py"],
                ));
            }
            let mentions_pytest = read("requirements.txt").to_lowercase().contains("pytest")
                || read("pyproject.toml").to_lowercase().contains("pytest");
            if has("tests") || has("test") || mentions_pytest {
                actions.push(pa("pytest", "Pytest", "pytest", "pytest", &[]));
            }
        }
        "godot" => {
            let local = home_dir().join(".local/bin/godot");
            let program = if local.is_file() {
                local.to_string_lossy().into_owned()
            } else {
                "godot".to_string()
            };
            actions.push(pa(
                "run",
                "Run",
                "godot --path .",
                &program,
                &["--path", "."],
            ));
            actions.push(pa(
                "editor",
                "Editor",
                "godot --editor --path .",
                &program,
                &["--editor", "--path", "."],
            ));
        }
        "go" => {
            actions.push(pa("run", "Run", "go run ./...", "go", &["run", "./..."]));
            actions.push(pa(
                "build",
                "Build",
                "go build ./...",
                "go",
                &["build", "./..."],
            ));
            actions.push(pa("test", "Test", "go test ./...", "go", &["test", "./..."]));
        }
        "java" => {
            if has("pom.xml") {
                actions.push(pa(
                    "package",
                    "Package",
                    "mvn package",
                    "mvn",
                    &["package"],
                ));
                actions.push(pa("test", "Test", "mvn test", "mvn", &["test"]));
            } else if has("gradlew") {
                let gradlew = path.join("gradlew").to_string_lossy().into_owned();
                actions.push(pa(
                    "build",
                    "Build",
                    "./gradlew build",
                    &gradlew,
                    &["build"],
                ));
                actions.push(pa("test", "Test", "./gradlew test", &gradlew, &["test"]));
            } else {
                actions.push(pa("build", "Build", "gradle build", "gradle", &["build"]));
                actions.push(pa("test", "Test", "gradle test", "gradle", &["test"]));
            }
        }
        "composer" => {
            actions.push(pa(
                "install",
                "Install",
                "composer install",
                "composer",
                &["install"],
            ));
            for (name, _) in parse_package_scripts(&read("composer.json"))
                .into_iter()
                .take(12)
            {
                actions.push(InternalAction {
                    id: format!("script:{}", name),
                    label: name.clone(),
                    display: format!("composer run {}", name),
                    program: "composer".to_string(),
                    args: vec!["run".to_string(), name],
                });
            }
        }
        "ruby" => {
            actions.push(pa(
                "install",
                "Bundle install",
                "bundle install",
                "bundle",
                &["install"],
            ));
            if has("Rakefile") {
                actions.push(pa(
                    "rake",
                    "Rake",
                    "bundle exec rake",
                    "bundle",
                    &["exec", "rake"],
                ));
            }
        }
        "make" => {
            let makefile = ["Makefile", "makefile", "GNUmakefile"]
                .iter()
                .find(|n| has(n))
                .copied()
                .unwrap_or("Makefile");
            for target in parse_makefile_targets(&read(makefile))
                .into_iter()
                .take(12)
            {
                actions.push(InternalAction {
                    id: format!("target:{}", target),
                    label: target.clone(),
                    display: format!("make {}", target),
                    program: "make".to_string(),
                    args: vec![target],
                });
            }
        }
        _ => {}
    }
    let info = ProjectInfo {
        kind: kind.to_string(),
        label: project_label(kind).to_string(),
        root: path.to_string_lossy().into_owned(),
        actions: actions
            .iter()
            .map(|a| ProjectAction {
                id: a.id.clone(),
                label: a.label.clone(),
                display: a.display.clone(),
            })
            .collect(),
    };
    Some((info, actions))
}

#[tauri::command]
fn detect_project(path: String) -> Option<ProjectInfo> {
    project_detection(Path::new(&path)).map(|(info, _)| info)
}

#[derive(Serialize, Clone)]
struct RunOutput {
    run_id: String,
    line: String,
    stream: String,
}

#[derive(Serialize, Clone)]
struct RunExit {
    run_id: String,
    code: Option<i32>,
}

fn run_pids() -> &'static Mutex<HashMap<String, u32>> {
    static PIDS: OnceLock<Mutex<HashMap<String, u32>>> = OnceLock::new();
    PIDS.get_or_init(|| Mutex::new(HashMap::new()))
}

/// PATH enriched with the usual per-user tool dirs (nvm node, cargo, local).
fn enriched_path() -> String {
    let mut dirs: Vec<PathBuf> = Vec::new();
    let nvm = home_dir().join(".nvm/versions/node");
    if let Ok(rd) = fs::read_dir(&nvm) {
        let mut versions: Vec<PathBuf> = rd.flatten().map(|e| e.path()).collect();
        versions.sort();
        if let Some(latest) = versions.last() {
            let bin = latest.join("bin");
            if bin.is_dir() {
                dirs.push(bin);
            }
        }
    }
    for extra in [".cargo/bin", ".local/bin"] {
        let dir = home_dir().join(extra);
        if dir.is_dir() {
            dirs.push(dir);
        }
    }
    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            dirs.push(dir);
        }
    }
    let mut seen: HashSet<String> = HashSet::new();
    let mut parts: Vec<String> = Vec::new();
    for dir in dirs {
        let s = dir.to_string_lossy().into_owned();
        if seen.insert(s.clone()) {
            parts.push(s);
        }
    }
    parts.join(":")
}

fn run_project_impl(
    app: &tauri::AppHandle,
    path: &str,
    action_id: &str,
    run_id: &str,
) -> Result<(), String> {
    let (_, actions) = project_detection(Path::new(path))
        .ok_or_else(|| format!("Bukan folder project yang dikenali: {}", path))?;
    let action = actions
        .iter()
        .find(|a| a.id == action_id)
        .ok_or_else(|| format!("Aksi project tidak dikenal: {}", action_id))?;
    let mut cmd = Command::new(&action.program);
    cmd.args(&action.args)
        .current_dir(path)
        .env("PATH", enriched_path())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        // Own session/process group so stop_run can kill the whole tree.
        unsafe {
            cmd.pre_exec(|| {
                if setsid() < 0 {
                    return Err(std::io::Error::last_os_error());
                }
                Ok(())
            });
        }
    }
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Gagal menjalankan '{}': {}", action.display, e))?;
    if let Ok(mut pids) = run_pids().lock() {
        pids.insert(run_id.to_string(), child.id());
    }
    let spawn_reader = |stream: Option<Box<dyn Read + Send>>, name: &'static str| {
        let app = app.clone();
        let run_id = run_id.to_string();
        stream.map(|s| {
            std::thread::spawn(move || {
                use std::io::BufRead;
                let mut reader = std::io::BufReader::new(s);
                let mut chunk: Vec<u8> = Vec::new();
                loop {
                    chunk.clear();
                    match reader.read_until(b'\n', &mut chunk) {
                        Ok(0) | Err(_) => break,
                        Ok(_) => {
                            let line = String::from_utf8_lossy(&chunk)
                                .trim_end_matches(['\n', '\r'])
                                .to_string();
                            let _ = app.emit(
                                "run-output",
                                RunOutput {
                                    run_id: run_id.clone(),
                                    line,
                                    stream: name.to_string(),
                                },
                            );
                        }
                    }
                }
            })
        })
    };
    let out_thread = spawn_reader(
        child
            .stdout
            .take()
            .map(|s| Box::new(s) as Box<dyn Read + Send>),
        "stdout",
    );
    let err_thread = spawn_reader(
        child
            .stderr
            .take()
            .map(|s| Box::new(s) as Box<dyn Read + Send>),
        "stderr",
    );
    let status = child.wait();
    if let Some(t) = out_thread {
        let _ = t.join();
    }
    if let Some(t) = err_thread {
        let _ = t.join();
    }
    if let Ok(mut pids) = run_pids().lock() {
        pids.remove(run_id);
    }
    let code = status.map(|s| s.code()).unwrap_or(None);
    let _ = app.emit(
        "run-exit",
        RunExit {
            run_id: run_id.to_string(),
            code,
        },
    );
    Ok(())
}

#[tauri::command]
async fn run_project_action(
    app: tauri::AppHandle,
    path: String,
    action_id: String,
    run_id: String,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        match run_project_impl(&app, &path, &action_id, &run_id) {
            Ok(()) => Ok(()),
            Err(e) => {
                let _ = app.emit(
                    "run-exit",
                    RunExit {
                        run_id: run_id.clone(),
                        code: None,
                    },
                );
                Err(e)
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn stop_run(run_id: String) -> bool {
    let pid = match run_pids().lock() {
        Ok(pids) => pids.get(&run_id).copied(),
        Err(_) => None,
    };
    let pid = match pid {
        Some(p) if p > 1 => p,
        _ => return false,
    };
    let _ = Command::new("kill")
        .args(["-TERM", &format!("-{}", pid)])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(2000));
        let still = run_pids()
            .lock()
            .map(|pids| pids.get(&run_id).copied() == Some(pid))
            .unwrap_or(false);
        if still {
            let _ = Command::new("kill")
                .args(["-KILL", &format!("-{}", pid)])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
        }
    });
    true
}

// ---------- v1.3.0: build folders ----------
#[derive(Serialize, Clone)]
struct BuildFolder {
    path: String,
    name: String,
    size: u64,
    tracked: bool,
}

#[derive(Serialize, Clone)]
struct BuildFolderSize {
    name: String,
    size: u64,
}

fn is_build_dir_name(name: &str) -> bool {
    matches!(
        name,
        "node_modules"
            | "target"
            | ".next"
            | "dist"
            | "build"
            | ".venv"
            | "venv"
            | "__pycache__"
            | ".gradle"
            | "vendor"
            | ".godot"
    )
}

/// Tracked decision from `git ls-files -- <path>` output.
fn tracked_from_ls_files(output: &str) -> bool {
    !output.trim().is_empty()
}

fn build_folder_size(path: &Path) -> u64 {
    let mut budget: u64 = 4_000_000;
    recursive_size_budget(path, &mut budget)
}

fn build_folders_impl(root: &Path, show_hidden: bool) -> Vec<BuildFolder> {
    let mut found: Vec<BuildFolder> = Vec::new();
    // (dir, depth of dir relative to root); children of root are depth 1.
    let mut stack: Vec<(PathBuf, usize)> = vec![(root.to_path_buf(), 0)];
    while let Some((dir, depth)) = stack.pop() {
        if depth >= 5 {
            continue;
        }
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if name == ".git" {
                continue;
            }
            let p = e.path();
            let md = match fs::symlink_metadata(&p) {
                Ok(m) => m,
                Err(_) => continue,
            };
            if !md.is_dir() || md.file_type().is_symlink() {
                continue;
            }
            if is_build_dir_name(&name) {
                // Build folders are reported even when hidden (.next, .venv,
                // ...); show_hidden only gates descending into other
                // hidden folders. Never descend into a build folder.
                found.push(BuildFolder {
                    size: build_folder_size(&p),
                    path: p.to_string_lossy().into_owned(),
                    name,
                    tracked: false,
                });
            } else if show_hidden || !name.starts_with('.') {
                stack.push((p, depth + 1));
            }
        }
    }
    found.sort_by(|a, b| b.size.cmp(&a.size).then_with(|| a.path.cmp(&b.path)));
    // Mark folders that contain git-tracked files (never suggest deleting
    // those blindly). Cap the per-folder git calls.
    if let Some(git_root) = git_root_of(root) {
        for folder in found.iter_mut().take(200) {
            if let Ok(rel) = Path::new(&folder.path).strip_prefix(&git_root) {
                if rel.as_os_str().is_empty() {
                    continue;
                }
                if let Ok(out) = git_cmd(&git_root)
                    .args(["ls-files", "--"])
                    .arg(rel)
                    .output()
                {
                    folder.tracked =
                        tracked_from_ls_files(&String::from_utf8_lossy(&out.stdout));
                }
            }
        }
    }
    found
}

#[tauri::command]
async fn build_folders(path: String, show_hidden: bool) -> Vec<BuildFolder> {
    tauri::async_runtime::spawn_blocking(move || {
        build_folders_impl(Path::new(&path), show_hidden)
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
async fn build_folder_sizes(path: String) -> Vec<BuildFolderSize> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut out: Vec<BuildFolderSize> = Vec::new();
        if let Ok(rd) = fs::read_dir(Path::new(&path)) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().into_owned();
                if !is_build_dir_name(&name) {
                    continue;
                }
                let p = e.path();
                let is_real_dir = fs::symlink_metadata(&p)
                    .map(|md| md.is_dir() && !md.file_type().is_symlink())
                    .unwrap_or(false);
                if is_real_dir {
                    out.push(BuildFolderSize {
                        size: build_folder_size(&p),
                        name,
                    });
                }
            }
        }
        out.sort_by(|a, b| b.size.cmp(&a.size).then_with(|| a.name.cmp(&b.name)));
        out
    })
    .await
    .unwrap_or_default()
}

// ---------- v1.3.0: code search (ripgrep) ----------
#[derive(Serialize, Clone)]
struct CodeHit {
    path: String,
    rel: String,
    line: u32,
    text: String,
}

static CODE_SEARCH_CANCEL: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn cancel_code_search() -> bool {
    CODE_SEARCH_CANCEL.store(true, Ordering::SeqCst);
    true
}

fn code_search_impl(
    root: &Path,
    query: &str,
    case_sensitive: bool,
    whole_word: bool,
    regex: bool,
    preset: Option<&str>,
    show_hidden: bool,
) -> Result<Vec<CodeHit>, String> {
    let (pattern, use_regex, use_case) = if preset == Some("todo") {
        ("TODO|FIXME|HACK|XXX".to_string(), true, false)
    } else {
        (query.to_string(), regex, case_sensitive)
    };
    if pattern.trim().is_empty() {
        return Ok(Vec::new());
    }
    if which("rg").is_none() {
        return Err("ripgrep (rg) tidak ditemukan di PATH".into());
    }
    let mut cmd = Command::new("rg");
    cmd.args([
        "--json",
        "--no-messages",
        "--max-filesize",
        "5M",
        "--glob",
        "!.git/**",
        "--glob",
        "!**/.env*",
        "--glob",
        "!**/*.pem",
        "--glob",
        "!**/*.key",
        "--glob",
        "!**/*.p12",
        "--glob",
        "!**/id_rsa*",
        "--glob",
        "!**/id_ed25519*",
        "--glob",
        "!**/credentials*",
        "--glob",
        "!**/.npmrc",
    ]);
    if !use_case {
        cmd.arg("-i");
    }
    if whole_word {
        cmd.arg("-w");
    }
    if !use_regex {
        cmd.arg("-F");
    }
    if show_hidden {
        cmd.arg("--hidden");
    }
    cmd.arg("-e").arg(&pattern).arg(root);
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Gagal menjalankan rg: {}", e))?;
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    let out_thread = child.stdout.take().map(|s| {
        std::thread::spawn(move || {
            use std::io::BufRead;
            let reader = std::io::BufReader::new(s);
            for line in reader.lines() {
                match line {
                    Ok(l) => {
                        if tx.send(l).is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        })
    });
    let err_thread = child.stderr.take().map(|mut s| {
        std::thread::spawn(move || {
            let mut buf = String::new();
            let _ = s.read_to_string(&mut buf);
            buf
        })
    });
    let mut hits: Vec<CodeHit> = Vec::new();
    let deadline = Instant::now() + Duration::from_secs(30);
    let mut stopped_early = false;
    loop {
        if CODE_SEARCH_CANCEL.load(Ordering::SeqCst) || Instant::now() >= deadline {
            stopped_early = true;
            let _ = child.kill();
            break;
        }
        match rx.recv_timeout(Duration::from_millis(200)) {
            Ok(line) => {
                let value: serde_json::Value = match serde_json::from_str(&line) {
                    Ok(v) => v,
                    Err(_) => continue,
                };
                if value.get("type").and_then(|t| t.as_str()) != Some("match") {
                    continue;
                }
                let data = match value.get("data") {
                    Some(d) => d,
                    None => continue,
                };
                let hit_path = data
                    .get("path")
                    .and_then(|p| p.get("text"))
                    .and_then(|t| t.as_str())
                    .unwrap_or("")
                    .to_string();
                let line_no = data
                    .get("line_number")
                    .and_then(|n| n.as_u64())
                    .unwrap_or(0) as u32;
                let text = data
                    .get("lines")
                    .and_then(|l| l.get("text"))
                    .and_then(|t| t.as_str())
                    .unwrap_or("")
                    .trim_end_matches(['\n', '\r'])
                    .to_string();
                let text: String = text.chars().take(400).collect();
                let rel = Path::new(&hit_path)
                    .strip_prefix(root)
                    .map(|r| r.to_string_lossy().into_owned())
                    .unwrap_or_else(|_| hit_path.clone());
                hits.push(CodeHit {
                    path: hit_path,
                    rel,
                    line: line_no,
                    text,
                });
                if hits.len() >= 500 {
                    stopped_early = true;
                    let _ = child.kill();
                    break;
                }
            }
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => continue,
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }
    let status = child.wait().ok();
    if let Some(t) = out_thread {
        let _ = t.join();
    }
    let stderr = err_thread
        .and_then(|t| t.join().ok())
        .unwrap_or_default();
    if !stopped_early
        && hits.is_empty()
        && status.map(|s| s.code()) == Some(Some(2))
        && !stderr.trim().is_empty()
    {
        let detail: Vec<&str> = stderr.lines().take(3).collect();
        return Err(format!("rg: {}", detail.join("\n")));
    }
    Ok(hits)
}

#[tauri::command]
async fn code_search(
    path: String,
    query: String,
    case_sensitive: bool,
    whole_word: bool,
    regex: bool,
    preset: Option<String>,
    show_hidden: bool,
) -> Result<Vec<CodeHit>, String> {
    CODE_SEARCH_CANCEL.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || {
        code_search_impl(
            Path::new(&path),
            &query,
            case_sensitive,
            whole_word,
            regex,
            preset.as_deref(),
            show_hidden,
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- v1.3.0: smart folders ----------
#[derive(serde::Deserialize, Clone, Default)]
struct SmartSpec {
    #[serde(default)]
    root: String,
    #[serde(default)]
    extensions: Vec<String>,
    #[serde(default)]
    category: Option<String>,
    #[serde(default)]
    keyword: String,
    #[serde(default)]
    content_keyword: String,
    #[serde(default)]
    min_size: u64,
    #[serde(default)]
    modified_days: u32,
    #[serde(default)]
    tag_paths: Vec<String>,
    #[serde(default)]
    show_hidden: bool,
}

static SMART_CANCEL: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn cancel_smart() -> bool {
    SMART_CANCEL.store(true, Ordering::SeqCst);
    true
}

/// Extension lists mirror the frontend categoryOf() exactly.
fn category_exts(category: &str) -> Option<&'static [&'static str]> {
    match category {
        "images" => Some(&["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"]),
        "videos" => Some(&["mp4", "mkv", "webm", "mov", "avi", "m4v"]),
        "audio" => Some(&["mp3", "wav", "flac", "ogg", "m4a", "aac", "opus"]),
        "documents" => Some(&[
            "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "md", "markdown",
            "csv", "odt", "rtf",
        ]),
        "archives" => Some(&["zip", "tar", "gz", "tgz", "xz", "bz2", "7z", "rar"]),
        _ => None,
    }
}

/// Pure name/ext/size/time filter for smart folders. Content and tag
/// filtering happen in the walk (they need the filesystem).
fn smart_matches(
    name: &str,
    is_dir: bool,
    ext: &str,
    size: u64,
    modified: i64,
    now: i64,
    spec: &SmartSpec,
) -> bool {
    if !spec.extensions.is_empty() {
        if is_dir {
            return false;
        }
        let wanted = spec
            .extensions
            .iter()
            .any(|e| e.trim_start_matches('.').to_ascii_lowercase() == ext);
        if !wanted {
            return false;
        }
    }
    if let Some(category) = spec.category.as_deref() {
        if category == "folders" {
            if !is_dir {
                return false;
            }
        } else if let Some(exts) = category_exts(category) {
            if is_dir || !exts.contains(&ext) {
                return false;
            }
        }
        // Unknown category: no filter.
    }
    if !spec.keyword.trim().is_empty()
        && !name
            .to_lowercase()
            .contains(&spec.keyword.trim().to_lowercase())
    {
        return false;
    }
    if size < spec.min_size {
        return false;
    }
    if spec.modified_days > 0 {
        let cutoff = now - (spec.modified_days as i64) * 86_400;
        if modified < cutoff {
            return false;
        }
    }
    true
}

fn smart_folder_impl(spec: &SmartSpec) -> Vec<Entry> {
    let root = PathBuf::from(&spec.root);
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let tag_set: HashSet<&str> = spec.tag_paths.iter().map(|s| s.as_str()).collect();
    let content_q = spec.content_keyword.trim().to_lowercase();
    let mut out: Vec<Entry> = Vec::new();
    let mut stack: Vec<(PathBuf, usize)> = vec![(root, 0)];
    while let Some((dir, depth)) = stack.pop() {
        if out.len() >= 2000 || SMART_CANCEL.load(Ordering::SeqCst) {
            break;
        }
        if depth >= 8 {
            continue;
        }
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for e in rd.flatten() {
            if out.len() >= 2000 || SMART_CANCEL.load(Ordering::SeqCst) {
                break;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            if !spec.show_hidden && name.starts_with('.') {
                continue;
            }
            let p = e.path();
            let lmd = match fs::symlink_metadata(&p) {
                Ok(m) => m,
                Err(_) => continue,
            };
            let is_symlink = lmd.file_type().is_symlink();
            let is_dir = p.is_dir();
            if is_dir && matches!(name.as_str(), ".git" | "node_modules" | "target") {
                continue;
            }
            let md = if is_symlink {
                fs::metadata(&p).unwrap_or_else(|_| lmd.clone())
            } else {
                lmd.clone()
            };
            let size = if is_dir { 0 } else { md.len() };
            let modified = md.modified().map(epoch).unwrap_or(0);
            let ext = ext_of(&p);
            if smart_matches(&name, is_dir, &ext, size, modified, now, spec) {
                let path_str = p.to_string_lossy().into_owned();
                let tag_ok = tag_set.is_empty() || tag_set.contains(path_str.as_str());
                if tag_ok {
                    let mut snippet = None;
                    let content_ok = if content_q.is_empty() {
                        true
                    } else if is_dir || !is_text_ext(&ext) {
                        false
                    } else {
                        // content_snippet already skips secret + >=1MB files.
                        snippet = content_snippet(&p, &content_q);
                        snippet.is_some()
                    };
                    if content_ok {
                        if let Some(mut entry) = entry_of(&p) {
                            entry.snippet = snippet;
                            out.push(entry);
                        }
                    }
                }
            }
            if is_dir && !is_symlink {
                stack.push((p, depth + 1));
            }
        }
    }
    out.sort_by(|a, b| b.modified.cmp(&a.modified).then_with(|| a.path.cmp(&b.path)));
    out
}

#[tauri::command]
async fn smart_folder_results(spec: SmartSpec) -> Vec<Entry> {
    SMART_CANCEL.store(false, Ordering::SeqCst);
    tauri::async_runtime::spawn_blocking(move || smart_folder_impl(&spec))
        .await
        .unwrap_or_default()
}

// ---------- v1.3.0: automation rules ----------
#[derive(serde::Deserialize, Clone, Default)]
struct RuleSpec {
    #[serde(default)]
    watch_dir: String,
    #[serde(default)]
    extensions: Vec<String>,
    #[serde(default)]
    name_contains: String,
    #[serde(default)]
    min_size: u64,
    #[serde(default)]
    action: String,
    #[serde(default)]
    rename_pattern: String,
    #[serde(default)]
    dest_dir: Option<String>,
    // Tag name/value is owned by the frontend config; accept any JSON shape.
    #[serde(default)]
    #[allow(dead_code)]
    tag: Option<serde_json::Value>,
}

#[derive(Serialize, Clone)]
struct AutomationResult {
    path: String,
    action: String,
    result_path: Option<String>,
    ok: bool,
    message: String,
}

fn rule_matches(name: &str, ext: &str, size: u64, rule: &RuleSpec) -> bool {
    if !rule.extensions.is_empty()
        && !rule
            .extensions
            .iter()
            .any(|e| e.trim_start_matches('.').to_ascii_lowercase() == ext)
    {
        return false;
    }
    if !rule.name_contains.trim().is_empty()
        && !name
            .to_lowercase()
            .contains(&rule.name_contains.trim().to_lowercase())
    {
        return false;
    }
    size >= rule.min_size
}

/// Reject move/copy destinations inside (or equal to) the watched folder:
/// the next poll would match the moved files again forever.
fn validate_rule_dirs(watch_dir: &Path, dest_dir: &Path) -> Result<(), String> {
    let watch = canonical_lexical(watch_dir);
    let dest = canonical_lexical(dest_dir);
    if dest == watch || dest.starts_with(&watch) {
        return Err(format!(
            "Folder tujuan ({}) berada di dalam folder pantauan ({}), akan menyebabkan loop",
            dest_dir.display(),
            watch_dir.display()
        ));
    }
    Ok(())
}

fn automation_matched(rule: &RuleSpec) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    if let Ok(rd) = fs::read_dir(Path::new(&rule.watch_dir)) {
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_file() {
                continue;
            }
            let name = e.file_name().to_string_lossy().into_owned();
            let size = fs::metadata(&p).map(|md| md.len()).unwrap_or(0);
            if rule_matches(&name, &ext_of(&p), size, rule) {
                out.push(p);
            }
        }
    }
    out.sort();
    out
}

#[tauri::command]
fn automation_preview(rule: RuleSpec) -> Vec<String> {
    automation_matched(&rule)
        .iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

#[tauri::command]
fn automation_apply(rule: RuleSpec) -> Result<Vec<AutomationResult>, String> {
    let action = rule.action.trim().to_ascii_lowercase();
    if !matches!(action.as_str(), "move" | "copy" | "rename" | "tag") {
        return Err(format!("Aksi automation tidak dikenal: {}", rule.action));
    }
    let watch = PathBuf::from(&rule.watch_dir);
    if !watch.is_dir() {
        return Err(format!("Folder pantauan tidak ditemukan: {}", rule.watch_dir));
    }
    let dest_dir: Option<PathBuf> = match action.as_str() {
        "move" | "copy" => {
            let dest = rule
                .dest_dir
                .as_deref()
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
                .ok_or("Folder tujuan (dest_dir) wajib untuk move/copy")?;
            let dest = expand_tilde(dest);
            validate_rule_dirs(&watch, &dest)?;
            fs::create_dir_all(&dest)
                .map_err(|e| format!("Gagal membuat folder tujuan: {}", e))?;
            Some(dest)
        }
        "rename" => {
            if rule.rename_pattern.trim().is_empty() {
                return Err("Pola rename (rename_pattern) wajib untuk rename".into());
            }
            None
        }
        _ => None,
    };
    let matched = automation_matched(&rule);
    let mut results: Vec<AutomationResult> = Vec::new();
    for (idx, src) in matched.iter().enumerate() {
        let src_str = src.to_string_lossy().into_owned();
        let result = (|| -> Result<PathBuf, String> {
            match action.as_str() {
                "move" | "copy" => {
                    let dest_dir = dest_dir.as_ref().unwrap();
                    let name = src
                        .file_name()
                        .map(|n| n.to_string_lossy().into_owned())
                        .unwrap_or_default();
                    let dest = unique_path(&dest_dir.join(&name));
                    if action == "copy" {
                        copy_recursive(src, &dest)?;
                    } else if fs::rename(src, &dest).is_err() {
                        // Cross-device fallback.
                        copy_recursive(src, &dest)?;
                        remove_any(src)?;
                    }
                    Ok(dest)
                }
                "rename" => {
                    let stem = src
                        .file_stem()
                        .map(|s| s.to_string_lossy().into_owned())
                        .unwrap_or_default();
                    let ext = ext_of(src);
                    let mut new_name = rule
                        .rename_pattern
                        .replace("{name}", &stem)
                        .replace("{ext}", &ext)
                        .replace("{n}", &(idx + 1).to_string());
                    if !rule.rename_pattern.contains("{ext}")
                        && !ext.is_empty()
                        && !new_name.to_lowercase().ends_with(&format!(".{}", ext))
                    {
                        new_name = format!("{}.{}", new_name, ext);
                    }
                    if !valid_name(&new_name) {
                        return Err(format!("Nama hasil rename tidak valid: {}", new_name));
                    }
                    let dest = unique_path(&watch.join(&new_name));
                    if dest != *src {
                        fs::rename(src, &dest).map_err(|e| e.to_string())?;
                    }
                    Ok(dest)
                }
                // tag: backend never writes the frontend config; the
                // frontend adds the tag for each ok result path.
                _ => Ok(src.clone()),
            }
        })();
        match result {
            Ok(dest) => results.push(AutomationResult {
                path: src_str,
                action: action.clone(),
                result_path: Some(dest.to_string_lossy().into_owned()),
                ok: true,
                message: match action.as_str() {
                    "move" => "dipindahkan".to_string(),
                    "copy" => "disalin".to_string(),
                    "rename" => "diganti nama".to_string(),
                    _ => "siap diberi tag".to_string(),
                },
            }),
            Err(e) => results.push(AutomationResult {
                path: src_str,
                action: action.clone(),
                result_path: None,
                ok: false,
                message: e,
            }),
        }
    }
    Ok(results)
}

// ---------- idle memory trim ----------
#[cfg(target_os = "linux")]
extern "C" { fn malloc_trim(pad: usize) -> i32; }
fn trim_allocator() {
    #[cfg(target_os = "linux")]
    unsafe { malloc_trim(0); }
}
#[tauri::command]
fn trim_memory() { trim_allocator(); }

// ---------- config ----------
fn config_path() -> PathBuf {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| home_dir().join(".config"));
    base.join("grove").join("config.json")
}

#[tauri::command]
fn load_config() -> String {
    fs::read_to_string(config_path()).unwrap_or_else(|_| "{}".to_string())
}

#[tauri::command]
fn save_config(json: String) -> Result<(), String> {
    let p = config_path();
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&p, json).map_err(|e| e.to_string())
}

#[tauri::command]
fn take_pending_targets(
    state: State<'_, Arc<integration::IntegrationState>>,
) -> integration::PendingTargets {
    state.take_pending()
}

/// Dialog portal FileChooser yang sedang menunggu jawaban (bila ada).
#[tauri::command]
fn take_picker_request(
    state: State<'_, Arc<integration::IntegrationState>>,
) -> Option<portal::PickerRequest> {
    state.portal.current_request()
}

#[derive(serde::Deserialize)]
struct PickerAnswer {
    id: u64,
    response: u32,
    paths: Vec<String>,
    choices: Vec<(String, String)>,
    current_filter: Option<portal::PickerFilter>,
}

#[tauri::command]
fn picker_respond(
    state: State<'_, Arc<integration::IntegrationState>>,
    answer: PickerAnswer,
) -> bool {
    state.portal.respond(
        answer.id,
        portal::PickerOutcome {
            response: answer.response,
            paths: answer.paths,
            choices: answer.choices,
            current_filter: answer.current_filter,
        },
    )
}

pub fn run() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let cli = integration::parse_cli(&args);
    match &cli.action {
        integration::CliAction::Help => {
            println!("{}", integration::USAGE);
            return;
        }
        integration::CliAction::Version => {
            println!("grove {}", env!("CARGO_PKG_VERSION"));
            return;
        }
        integration::CliAction::Error(msg) => {
            eprintln!("grove: {msg}\n\n{}", integration::USAGE);
            std::process::exit(2);
        }
        integration::CliAction::Run => {}
    }
    let integration_state = integration::IntegrationState::new(cli.dbus_service);
    // Single-instance + FileManager1. Bila Grove sudah jalan, target
    // diteruskan ke instance itu dan proses ini keluar.
    if matches!(
        integration::spawn(integration_state.clone(), cli.targets.clone()),
        integration::Startup::Forwarded
    ) {
        return;
    }
    if !cli.targets.is_empty() {
        let (actions, errors) =
            integration::resolve_targets(&cli.targets, integration::OpenMode::Open);
        integration_state.enqueue(actions, errors, false);
    }
    let setup_state = integration_state.clone();
    let window_state = integration_state.clone();
    let app = tauri::Builder::default()
        .on_window_event(move |window, event| {
            // Picker ditutup dari luar (tombol X / Mod+Q): batalkan
            // request portal yang tampil dan lanjutkan antrean, jangan
            // biarkan pemanggil (Brave) freeze menunggu selamanya.
            // Hanya CloseRequested: Destroyed menyusul sesudahnya dan
            // akan membatalkan request berikutnya yang baru dipromosikan.
            // Jendela hilang tanpa CloseRequested ditangkap watchdog.
            if window.label() == "picker"
                && matches!(event, tauri::WindowEvent::CloseRequested { .. })
            {
                window_state.portal.picker_window_closed();
            }
        })
        .manage(TransferState {
            cancels: Arc::new(Mutex::new(HashMap::new())),
        })
        .manage(integration_state.clone())
        .setup(move |app| {
            setup_state.set_app(app.handle().clone());
            // Mode service D-Bus: jendela baru tampil saat Show* pertama.
            // Kecuali permintaan tampil sudah masuk sebelum app siap
            // (aktivasi dingin): jendela harus langsung terlihat.
            if setup_state.dbus_service && !setup_state.take_raise_pending() {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            home_info,
            list_dir,
            stat_paths,
            git_badges,
            stat_detail,
            disk_avail,
            create_folder,
            create_file,
            create_symlink,
            rename_path,
            bulk_rename,
            copy_paths,
            move_paths,
            duplicate_path,
            delete_permanent,
            open_path,
            open_with_apps,
            open_with,
            set_default_app,
            trash_paths,
            list_trash,
            restore_trash,
            empty_trash,
            search_files,
            search_advanced,
            load_config,
            save_config,
            dir_size,
            chmod_path,
            sha256_file,
            read_text_file,
            compress_paths,
            list_archive,
            extract_archive,
            check_conflicts,
            transfer_sync,
            start_transfer,
            cancel_transfer,
            disk_usage,
            clipboard_write_files,
            clipboard_read_files,
            clipboard_write_text,
            open_terminal,
            open_editor,
            run_executable,
            eject_mount,
            list_drives,
            mount_drive,
            unmount_drive,
            eject_drive,
            resolve_path,
            complete_path,
            dir_signature,
            get_thumbnail,
            get_image_preview,
            thumb_cache_info,
            clear_thumb_cache,
            archive_entries,
            archive_extract_items,
            archive_preview,
            find_duplicates,
            largest_files,
            cancel_finder,
            image_tool,
            video_tool,
            cancel_media,
            network_status,
            connect_server,
            disconnect_mount,
            share_start,
            share_stop,
            git_status,
            git_diff,
            git_stage,
            git_unstage,
            git_stage_all,
            git_discard,
            git_commit,
            git_branches,
            git_checkout,
            git_create_branch,
            git_log,
            git_show,
            git_pull,
            git_push,
            detect_project,
            run_project_action,
            stop_run,
            build_folders,
            build_folder_sizes,
            code_search,
            cancel_code_search,
            smart_folder_results,
            cancel_smart,
            automation_preview,
            automation_apply,
            trim_memory,
            take_pending_targets,
            take_picker_request,
            picker_respond
        ])
        .build(tauri::generate_context!())
        .expect("error while building Grove");
    let exit_state = integration_state.clone();
    app.run(move |_app, event| {
        // Mode service D-Bus: menutup jendela utama bukan berarti
        // keluar — Grove tetap memegang nama portal/FileManager1.
        // Di mode biasa pun jangan keluar selagi request picker
        // menunggu, agar pemanggil tidak ditinggal menggantung.
        if let tauri::RunEvent::ExitRequested { api, .. } = event {
            if exit_state.dbus_service || exit_state.portal.has_pending() {
                api.prevent_exit();
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir_unique(label: &str) -> PathBuf {
        static COUNTER: AtomicU64 = AtomicU64::new(0);
        let n = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir =
            std::env::temp_dir().join(format!("grove-test-{}-{}-{}", label, std::process::id(), n));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn trashinfo_format_and_roundtrip() {
        let content = trash_info_content(Path::new("/home/user/My Files/a b.txt"));
        assert!(content
            .starts_with("[Trash Info]\nPath=/home/user/My%20Files/a%20b.txt\nDeletionDate="));
        assert_eq!(
            percent_decode("/home/user/My%20Files/a%20b.txt"),
            "/home/user/My Files/a b.txt"
        );
    }

    #[test]
    fn empty_trash_readonly_tree() {
        use std::os::unix::fs::PermissionsExt;
        let base = temp_dir_unique("trash-ro");
        let files = base.join("files");
        let info = base.join("info");
        // trashed repo with read-only .git objects (444 files, 555 dirs)
        let repo = files.join("repo");
        let objects = repo.join(".git/objects/pack");
        fs::create_dir_all(&objects).unwrap();
        fs::create_dir_all(&info).unwrap();
        fs::write(objects.join("pack-abc.pack"), b"pack").unwrap();
        fs::write(repo.join("README.md"), b"hi").unwrap();
        fs::write(info.join("repo.trashinfo"), "[Trash Info]\nPath=/x/repo\n").unwrap();
        fs::write(files.join("plain.txt"), b"x").unwrap();
        fs::write(info.join("plain.txt.trashinfo"), "[Trash Info]\nPath=/x/plain.txt\n").unwrap();
        // symlink to outside must be unlinked, target untouched
        let outside = base.join("outside.txt");
        fs::write(&outside, b"keep").unwrap();
        std::os::unix::fs::symlink(&outside, files.join("link.txt")).unwrap();
        for p in [
            objects.join("pack-abc.pack"),
            repo.join("README.md"),
        ] {
            fs::set_permissions(&p, fs::Permissions::from_mode(0o444)).unwrap();
        }
        for d in [&objects, &repo.join(".git/objects"), &repo.join(".git"), &repo] {
            fs::set_permissions(d, fs::Permissions::from_mode(0o555)).unwrap();
        }
        let report = empty_trash_in(&files, &info);
        assert_eq!(report.deleted, 3, "failures: {:?}", report.failures);
        assert!(report.failures.is_empty(), "{:?}", report.failures);
        assert_eq!(fs::read_dir(&files).unwrap().count(), 0);
        assert_eq!(fs::read_dir(&info).unwrap().count(), 0);
        assert_eq!(fs::read(&outside).unwrap(), b"keep");
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn empty_trash_partial_failure_continues() {
        let base = temp_dir_unique("trash-partial");
        let files = base.join("files");
        let info = base.join("info");
        fs::create_dir_all(&files).unwrap();
        fs::create_dir_all(&info).unwrap();
        for name in ["good1.txt", "bad", "good2.txt"] {
            fs::write(files.join(name), b"x").unwrap();
            fs::write(info.join(format!("{}.trashinfo", name)), "[Trash Info]\n").unwrap();
        }
        // "bad" always fails with PermissionDenied; others must still go,
        // and bad's .trashinfo must stay so it remains listed/restorable.
        let remover = |p: &Path| -> Result<(), std::io::Error> {
            if p.file_name().map(|n| n == "bad").unwrap_or(false) {
                Err(std::io::Error::from(std::io::ErrorKind::PermissionDenied))
            } else {
                remove_any_force(p)
            }
        };
        let report = empty_trash_with(&files, &info, &remover);
        assert_eq!(report.deleted, 2);
        assert_eq!(report.failures.len(), 1);
        assert!(report.failures[0].contains("bad"), "{}", report.failures[0]);
        assert!(!report.failures[0].contains("os error"), "{}", report.failures[0]);
        assert!(files.join("bad").exists());
        assert!(info.join("bad.trashinfo").exists());
        assert!(!files.join("good1.txt").exists() && !files.join("good2.txt").exists());
        // empty on missing dirs is a no-op success
        let report = empty_trash_in(&base.join("nope-files"), &base.join("nope-info"));
        assert_eq!(report.deleted, 0);
        assert!(report.failures.is_empty());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn unique_name_conflict() {
        let dir = temp_dir_unique("unique");
        fs::write(dir.join("Valley.png"), b"x").unwrap();
        assert_eq!(
            unique_path(&dir.join("Valley.png")).file_name().unwrap(),
            "Valley copy.png"
        );
        fs::write(dir.join("Valley copy.png"), b"x").unwrap();
        assert_eq!(
            unique_path(&dir.join("Valley.png")).file_name().unwrap(),
            "Valley copy 2.png"
        );
        fs::create_dir_all(dir.join("Untitled folder")).unwrap();
        assert_eq!(
            unique_folder(&dir, "Untitled folder").file_name().unwrap(),
            "Untitled folder 2"
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn file_ops_roundtrip() {
        let base = temp_dir_unique("ops");
        fs::create_dir_all(base.join("data")).unwrap();
        std::env::set_var("XDG_DATA_HOME", base.join("data"));
        let work = base.join("work");
        fs::create_dir_all(&work).unwrap();
        // create folder (auto-suffix on conflict)
        let created = create_folder(
            work.to_string_lossy().into_owned(),
            "Untitled folder".into(),
        )
        .unwrap();
        assert!(Path::new(&created).is_dir());
        let created2 = create_folder(
            work.to_string_lossy().into_owned(),
            "Untitled folder".into(),
        )
        .unwrap();
        assert!(created2.ends_with("Untitled folder 2"));
        // rename
        fs::write(work.join("a.txt"), b"hello").unwrap();
        let renamed = rename_path(
            work.join("a.txt").to_string_lossy().into_owned(),
            "b.txt".into(),
        )
        .unwrap();
        assert!(Path::new(&renamed).exists());
        // copy with conflict -> "b copy.txt"
        let copied =
            copy_paths(vec![renamed.clone()], work.to_string_lossy().into_owned()).unwrap();
        assert!(copied[0].ends_with("b copy.txt"));
        // trash + restore (trash_paths now reports original/trashed pairs)
        let trashed_pairs = trash_paths(vec![renamed.clone()]).unwrap();
        assert_eq!(trashed_pairs.len(), 1);
        assert_eq!(trashed_pairs[0].original, renamed);
        assert!(trashed_pairs[0].trashed.ends_with("b.txt"));
        assert!(!Path::new(&renamed).exists());
        let trashed = list_trash();
        assert_eq!(trashed.len(), 1);
        assert_eq!(trashed[0].name, "b.txt");
        let restored = restore_trash(vec![trashed[0].path.clone()]).unwrap();
        assert_eq!(restored[0], renamed);
        assert_eq!(fs::read_to_string(&renamed).unwrap(), "hello");
        assert!(list_trash().is_empty());
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn png_dimensions() {
        let mut b = Vec::new();
        b.extend_from_slice(b"\x89PNG\r\n\x1a\n");
        b.extend_from_slice(&[0, 0, 0, 13]);
        b.extend_from_slice(b"IHDR");
        b.extend_from_slice(&3840u32.to_be_bytes());
        b.extend_from_slice(&2432u32.to_be_bytes());
        assert_eq!(parse_dimensions(&b), (Some(3840), Some(2432)));
        assert_eq!(
            svg_dimensions("<svg width=\"800\" height=\"600\">"),
            (Some(800), Some(600))
        );
        assert_eq!(
            svg_dimensions("<svg viewBox=\"0 0 640 480\">"),
            (Some(640), Some(480))
        );
    }

    #[test]
    fn sha256_known_vectors() {
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        // 56-byte message exercises the padding edge (length spills to a new block)
        assert_eq!(
            sha256_hex(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
        let dir = temp_dir_unique("sha");
        fs::write(dir.join("abc.txt"), b"abc").unwrap();
        assert_eq!(
            sha256_file(dir.join("abc.txt").to_string_lossy().into_owned()).unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        fs::write(dir.join("empty"), b"").unwrap();
        assert_eq!(
            sha256_file(dir.join("empty").to_string_lossy().into_owned()).unwrap(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn exec_field_codes() {
        let p = Path::new("/home/user/My Files/a b.txt");
        assert_eq!(
            expand_exec_args("gedit %f", p),
            vec!["gedit", "/home/user/My Files/a b.txt"]
        );
        assert_eq!(
            expand_exec_args("browser %u", p),
            vec!["browser", "file:///home/user/My%20Files/a%20b.txt"]
        );
        assert_eq!(
            expand_exec_args("app --file=%F %i %c %k", p),
            vec!["app", "--file=/home/user/My Files/a b.txt"]
        );
        assert_eq!(
            expand_exec_args("\"/opt/My App/run\" --flag", p),
            vec!["/opt/My App/run", "--flag", "/home/user/My Files/a b.txt"]
        );
        assert_eq!(expand_exec_args("app %% %U", p)[1], "%");
    }

    #[test]
    fn desktop_entry_parse() {
        let text = "[Desktop Entry]\nType=Application\nName=Text Editor\nName[id]=Editor Teks\nExec=gedit %U\nMimeType=text/plain;text/markdown;\nNoDisplay=false\nTryExec=gedit\n\n[Desktop Action new]\nName=New Window\nExec=gedit --new-window\n";
        let app = parse_desktop_entry(text, "gedit.desktop").unwrap();
        assert_eq!(app.name, "Text Editor");
        assert_eq!(app.exec, "gedit %U");
        assert_eq!(app.mime_types, vec!["text/plain", "text/markdown"]);
        assert!(!app.no_display);
        assert!(app.is_application);
        assert_eq!(app.try_exec.as_deref(), Some("gedit"));
        assert!(parse_desktop_entry("[Desktop Entry]\nName=X\n", "x.desktop").is_none());
        assert!(mime_matches("image/*", "image/png"));
        assert!(!mime_matches("image/*", "text/plain"));
    }

    #[test]
    fn bulk_rename_swap_and_conflict() {
        let dir = temp_dir_unique("bulk");
        fs::write(dir.join("a.txt"), b"aaa").unwrap();
        fs::write(dir.join("b.txt"), b"bbb").unwrap();
        let pairs = bulk_rename(
            vec![
                dir.join("a.txt").to_string_lossy().into_owned(),
                dir.join("b.txt").to_string_lossy().into_owned(),
            ],
            vec!["b.txt".into(), "a.txt".into()],
        )
        .unwrap();
        assert_eq!(pairs.len(), 2);
        assert_eq!(fs::read_to_string(dir.join("a.txt")).unwrap(), "bbb");
        assert_eq!(fs::read_to_string(dir.join("b.txt")).unwrap(), "aaa");
        // Conflict with a file that is not part of the rename: rejected, untouched.
        fs::write(dir.join("c.txt"), b"ccc").unwrap();
        let err = bulk_rename(
            vec![dir.join("a.txt").to_string_lossy().into_owned()],
            vec!["c.txt".into()],
        );
        assert!(err.is_err());
        assert_eq!(fs::read_to_string(dir.join("a.txt")).unwrap(), "bbb");
        // Duplicate destinations rejected too.
        assert!(bulk_rename(
            vec![
                dir.join("a.txt").to_string_lossy().into_owned(),
                dir.join("b.txt").to_string_lossy().into_owned(),
            ],
            vec!["same.txt".into(), "same.txt".into()],
        )
        .is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn compress_list_extract_roundtrip() {
        if which("7z").is_none() || which("unzip").is_none() {
            return; // tool missing on this machine: skip, don't fail
        }
        let dir = temp_dir_unique("archive");
        let src = dir.join("paket");
        fs::create_dir_all(src.join("sub")).unwrap();
        fs::write(src.join("satu.txt"), b"satu").unwrap();
        fs::write(src.join("sub/dua.txt"), b"dua").unwrap();
        let archive = compress_paths(
            vec![src.to_string_lossy().into_owned()],
            dir.to_string_lossy().into_owned(),
        )
        .unwrap();
        assert!(archive.ends_with("paket.zip"));
        assert_eq!(list_archive(archive.clone()).unwrap(), vec!["paket"]);
        let out_dir = dir.join("hasil");
        fs::create_dir_all(&out_dir).unwrap();
        let extracted =
            extract_archive(archive, out_dir.to_string_lossy().into_owned(), true).unwrap();
        assert_eq!(
            fs::read_to_string(Path::new(&extracted).join("paket/sub/dua.txt")).unwrap(),
            "dua"
        );
        assert!(is_unsafe_archive_entry("../evil.txt"));
        assert!(is_unsafe_archive_entry("/etc/passwd"));
        assert!(!is_unsafe_archive_entry("paket/sub/dua.txt"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn transfer_sync_policies() {
        let dir = temp_dir_unique("transfer");
        let src_dir = dir.join("src");
        let dest_dir = dir.join("dest");
        fs::create_dir_all(&src_dir).unwrap();
        fs::create_dir_all(&dest_dir).unwrap();
        fs::write(src_dir.join("x.txt"), b"baru").unwrap();
        fs::write(dest_dir.join("x.txt"), b"lama").unwrap();
        let src = src_dir.join("x.txt").to_string_lossy().into_owned();
        let dest = dest_dir.to_string_lossy().into_owned();
        assert_eq!(
            check_conflicts(vec![src.clone()], dest.clone()),
            vec!["x.txt"]
        );
        // skip: nothing copied, old content stays
        let r = transfer_sync(
            vec![src.clone()],
            dest.clone(),
            "copy".into(),
            "skip".into(),
        )
        .unwrap();
        assert!(r.is_empty());
        assert_eq!(fs::read_to_string(dest_dir.join("x.txt")).unwrap(), "lama");
        // keep_both: "x copy.txt"
        let r = transfer_sync(
            vec![src.clone()],
            dest.clone(),
            "copy".into(),
            "keep_both".into(),
        )
        .unwrap();
        assert!(r[0].ends_with("x copy.txt"));
        assert_eq!(
            fs::read_to_string(dest_dir.join("x copy.txt")).unwrap(),
            "baru"
        );
        // replace: old content overwritten
        let r = transfer_sync(
            vec![src.clone()],
            dest.clone(),
            "copy".into(),
            "replace".into(),
        )
        .unwrap();
        assert!(r[0].ends_with("x.txt"));
        assert_eq!(fs::read_to_string(dest_dir.join("x.txt")).unwrap(), "baru");
        // move into same folder is a no-op
        let r = transfer_sync(
            vec![src.clone()],
            src_dir.to_string_lossy().into_owned(),
            "move".into(),
            "replace".into(),
        )
        .unwrap();
        assert_eq!(r, vec![src.clone()]);
        assert!(Path::new(&src).exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_and_complete_path() {
        let dir = temp_dir_unique("resolve");
        fs::create_dir_all(dir.join("Dokumen")).unwrap();
        fs::create_dir_all(dir.join("Downloads")).unwrap();
        let cwd = dir.to_string_lossy().into_owned();
        assert_eq!(
            resolve_path("Dokumen".into(), cwd.clone()).unwrap(),
            dir.join("Dokumen").to_string_lossy().into_owned()
        );
        assert_eq!(
            resolve_path("./Dokumen/../Downloads".into(), cwd.clone()).unwrap(),
            dir.join("Downloads").to_string_lossy().into_owned()
        );
        assert!(resolve_path("tidak-ada".into(), cwd.clone()).is_err());
        assert_eq!(
            resolve_path("~".into(), cwd.clone()).unwrap(),
            home_dir().to_string_lossy().into_owned()
        );
        let suggestions = complete_path("Do".into(), cwd);
        assert_eq!(suggestions.len(), 2);
        assert!(suggestions.iter().all(|s| s.ends_with('/')));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn search_content_snippet() {
        let dir = temp_dir_unique("search");
        fs::create_dir_all(dir.join("sub")).unwrap();
        fs::write(
            dir.join("catatan.txt"),
            "baris pertama\nFrekuensi Resonansi gelas naik\nbaris lain\n",
        )
        .unwrap();
        fs::write(dir.join("sub/resonansi.md"), "tanpa kata kunci isi\n").unwrap();
        let root = dir.to_string_lossy().into_owned();
        let hits = search_advanced(root.clone(), "resonansi".into(), false, true, true);
        assert_eq!(hits.len(), 2);
        let content_hit = hits.iter().find(|e| e.name == "catatan.txt").unwrap();
        assert!(content_hit
            .snippet
            .as_deref()
            .unwrap_or("")
            .contains("Resonansi"));
        // Without content search only the filename matches.
        let hits = search_advanced(root.clone(), "resonansi".into(), false, true, false);
        assert_eq!(hits.len(), 1);
        // Without subfolders the nested file is not found.
        let hits = search_advanced(root, "resonansi".into(), false, false, true);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].name, "catatan.txt");
        let _ = fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn symlink_entry_and_create() {
        let dir = temp_dir_unique("symlink");
        fs::create_dir_all(dir.join("folder")).unwrap();
        fs::write(dir.join("asli.txt"), b"isi").unwrap();
        let link = create_symlink(dir.join("asli.txt").to_string_lossy().into_owned()).unwrap();
        assert!(link.ends_with("asli.txt (link)"));
        let en = entry_of(Path::new(&link)).unwrap();
        assert!(en.is_symlink);
        assert!(!en.is_dir);
        assert_eq!(en.mime, "text/plain");
        assert!(en.link_target.is_some());
        // Symlink to a folder reports is_dir following the target.
        std::os::unix::fs::symlink(dir.join("folder"), dir.join("link-folder")).unwrap();
        let en = entry_of(&dir.join("link-folder")).unwrap();
        assert!(en.is_symlink && en.is_dir);
        assert_eq!(en.mime, "inode/directory");
        // Broken symlink is still listed.
        std::os::unix::fs::symlink(dir.join("hilang"), dir.join("rusak")).unwrap();
        let en = entry_of(&dir.join("rusak")).unwrap();
        assert!(en.is_symlink && !en.is_dir);
        assert_eq!(en.mime, "inode/symlink");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn create_file_unique_and_text_preview() {
        let dir = temp_dir_unique("create");
        let parent = dir.to_string_lossy().into_owned();
        let first = create_file(parent.clone(), "catatan.txt".into(), "halo".into()).unwrap();
        assert!(first.ends_with("catatan.txt"));
        let second = create_file(parent.clone(), "catatan.txt".into(), "lagi".into()).unwrap();
        assert!(second.ends_with("catatan 2.txt"));
        let preview = read_text_file(first, 2, false).unwrap();
        assert_eq!(preview.text, "ha");
        assert!(preview.truncated);
        assert_eq!(preview.size, 4);
        fs::write(dir.join("bin.dat"), [0x50u8, 0x00, 0x01]).unwrap();
        assert!(read_text_file(dir.join("bin.dat").to_string_lossy().into_owned(), 1024, false).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn git_branch_badge() {
        let dir = temp_dir_unique("git");
        let repo = dir.join("repo");
        fs::create_dir_all(repo.join(".git")).unwrap();
        fs::write(repo.join(".git/HEAD"), "ref: refs/heads/main\n").unwrap();
        let en = entry_of(&repo).unwrap();
        assert_eq!(en.git_branch.as_deref(), Some("main"));
        let plain = dir.join("biasa");
        fs::create_dir_all(&plain).unwrap();
        let en = entry_of(&plain).unwrap();
        assert!(en.git_branch.is_none());
        assert!(!en.git_dirty);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn git_badge_dirty_async_path() {
        // entry_of (jalur list_dir) tidak spawn git: branch tampil, dirty
        // dari cache saja. git_info allow_spawn=true yang menentukan dirty.
        let dir = temp_dir_unique("gitbadge");
        let repo = dir.join("repo");
        fs::create_dir_all(&repo).unwrap();
        let ok = Command::new("git")
            .args(["init", "-q", "-b", "main"])
            .arg(&repo)
            .status()
            .map(|st| st.success())
            .unwrap_or(false);
        if !ok {
            let _ = fs::remove_dir_all(&dir);
            return;
        }
        fs::write(repo.join("a.txt"), "halo").unwrap();
        let en = entry_of(&repo).unwrap();
        assert_eq!(en.git_branch.as_deref(), Some("main"));
        assert!(!en.git_dirty, "list_dir tidak boleh menunggu git status");
        let (branch, dirty) = git_info(&repo, true, true);
        assert_eq!(branch.as_deref(), Some("main"));
        assert!(dirty, "repo dengan file untracked harus dirty");
        // sesudah terisi cache, entry_of ikut menampilkan dirty
        let en = entry_of(&repo).unwrap();
        assert!(en.git_dirty);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn clipboard_files_parse() {
        let parsed = parse_clipboard_files(
            "cut\nfile:///home/user/a%20b.txt\nfile://localhost/home/user/c.txt\n",
        );
        assert_eq!(parsed.mode, "cut");
        assert_eq!(parsed.paths, vec!["/home/user/a b.txt", "/home/user/c.txt"]);
        let parsed = parse_clipboard_files("teks biasa saja");
        assert_eq!(parsed.mode, "");
        assert!(parsed.paths.is_empty());
    }

    #[test]
    fn dir_size_and_usage() {
        let dir = temp_dir_unique("usage");
        fs::create_dir_all(dir.join("sub")).unwrap();
        fs::write(dir.join("a.bin"), vec![0u8; 100]).unwrap();
        fs::write(dir.join("sub/b.bin"), vec![0u8; 50]).unwrap();
        let size = dir_size(dir.to_string_lossy().into_owned()).unwrap();
        assert_eq!(size.size, 150);
        assert_eq!(size.files, 2);
        assert_eq!(size.dirs, 1);
        let usage = disk_usage(dir.to_string_lossy().into_owned()).unwrap();
        assert_eq!(usage[0].name, "a.bin");
        assert_eq!(usage[0].size, 100);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn video_thumbnail_generated() {
        if which("ffmpeg").is_none() {
            return;
        }
        let dir = temp_dir_unique("vthumb");
        let vid = dir.join("tes.mp4");
        let ok = Command::new("ffmpeg")
            .args([
                "-y", "-v", "error", "-f", "lavfi", "-i",
                "testsrc2=duration=3:size=320x180:rate=12",
                "-c:v", "libx264", "-pix_fmt", "yuv420p",
            ])
            .arg(&vid)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        assert!(ok && vid.is_file());
        let r = get_thumbnail_impl(&vid.to_string_lossy());
        assert!(r.thumb.is_some(), "video thumbnail must be generated");
        assert!(r.duration.map(|d| d > 2.0).unwrap_or(false));
        if let Some(t) = &r.thumb {
            let _ = fs::remove_file(t);
            let _ = fs::remove_file(Path::new(t).with_extension("dur"));
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn thumb_cache_key_stable_and_mtime_sensitive() {
        let p = Path::new("/home/user/Pictures/foto.jpg");
        let a = thumb_cache_key(p, 1700000000, 123, 4567);
        let b = thumb_cache_key(p, 1700000000, 123, 4567);
        assert_eq!(a, b);
        assert_ne!(a, thumb_cache_key(p, 1700000001, 123, 4567));
        assert_ne!(a, thumb_cache_key(p, 1700000000, 124, 4567));
        assert_ne!(a, thumb_cache_key(p, 1700000000, 123, 4568));
        assert_ne!(
            a,
            thumb_cache_key(Path::new("/home/user/Pictures/lain.jpg"), 1700000000, 123, 4567)
        );
    }

    #[test]
    fn thumb_eviction_oldest_first() {
        let dir = temp_dir_unique("thumb-evict");
        let mut files: Vec<(PathBuf, u64, i64)> = Vec::new();
        for (name, size, mtime) in [("a.jpg", 100u64, 1000i64), ("b.jpg", 100, 2000), ("c.jpg", 100, 3000)] {
            let p = dir.join(name);
            fs::write(&p, vec![0u8; size as usize]).unwrap();
            // Stamp mtimes so eviction order is deterministic.
            let _ = Command::new("touch")
                .args(["-d", &format!("@{}", mtime)])
                .arg(&p)
                .status();
            files.push((p, size, mtime));
        }
        // Pure plan: 300 total, limit 150 -> evict two oldest.
        let plan = plan_eviction(&files, 150);
        assert_eq!(plan.len(), 2);
        assert!(plan[0].ends_with("a.jpg") && plan[1].ends_with("b.jpg"));
        assert!(plan_eviction(&files, 300).is_empty());
        // Integration: evict in the real dir down to the limit.
        let freed = evict_thumb_cache_in(&dir, 150);
        assert_eq!(freed, 200);
        assert!(!dir.join("a.jpg").exists());
        assert!(!dir.join("b.jpg").exists());
        assert!(dir.join("c.jpg").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn thumb_data_url_and_corrupt_cache_regenerates() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(data_url("image/png", b"foo"), "data:image/png;base64,Zm9v");
        if which("magick").is_none() {
            return;
        }
        let dir = temp_dir_unique("thumb-data");
        let cache = dir.join("cache");
        // Nama spasi + bullet seperti folder RINCI Zulian.
        let img = dir.join("Massal • Kuning.png");
        let ok = Command::new("magick")
            .args(["-size", "120x80", "gradient:red-blue"])
            .arg(&img)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        assert!(ok);
        let r = get_thumbnail_impl_in(&img.to_string_lossy(), &cache);
        let data = r.thumb_data.expect("thumb_data harus ada");
        assert!(data.starts_with("data:image/jpeg;base64,/9j/"), "data URL JPEG");
        // Rusak file cache: panggilan berikutnya generate ulang, bukan
        // menyajikan cache rusak selamanya.
        let cache_file = PathBuf::from(r.thumb.unwrap());
        fs::write(&cache_file, b"bukan jpeg").unwrap();
        let r2 = get_thumbnail_impl_in(&img.to_string_lossy(), &cache);
        assert!(r2
            .thumb_data
            .map(|d| d.starts_with("data:image/jpeg;base64,/9j/"))
            .unwrap_or(false));
        // Preview gambar kecil + SVG sebagai data URL.
        let pv = get_image_preview_impl(&img.to_string_lossy(), 1024).unwrap();
        assert!(pv.starts_with("data:image/png;base64,"));
        let svg = dir.join("ikon.svg");
        fs::write(&svg, "<svg xmlns='http://www.w3.org/2000/svg'></svg>").unwrap();
        assert!(get_image_preview_impl(&svg.to_string_lossy(), 1024)
            .unwrap()
            .starts_with("data:image/svg+xml;base64,"));
        assert!(get_image_preview_impl(&dir.join("x.txt").to_string_lossy(), 1024).is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn parse_7z_slt_with_implicit_folders() {
        let text = "\
7-Zip [64] 23.01 : Copyright (c) 1999-2023 Igor Pavlov
Scanning the drive for archives:
1 file, 1234 bytes
Listing archive: /tmp/paket.zip
--
Path = /tmp/paket.zip
Type = zip
Physical Size = 1234
----------
Path = paket/sub/dua.txt
Folder = -
Size = 42
Modified = 2026-12-18 10:11:12
Attributes = A_ -rw-r--r--

Path = paket/satu.txt
Folder = -
Size = 7
Modified = 2026-12-18 10:10:00

Path = kosong
Folder = +
Size = 0
Modified = 2026-12-18 09:00:00
";
        let entries = finalize_archive_entries(parse_7z_slt(text));
        let paths: Vec<&str> = entries.iter().map(|e| e.path.as_str()).collect();
        assert_eq!(
            paths,
            vec!["kosong", "paket", "paket/satu.txt", "paket/sub", "paket/sub/dua.txt"]
        );
        let dua = entries.iter().find(|e| e.path == "paket/sub/dua.txt").unwrap();
        assert_eq!(dua.name, "dua.txt");
        assert!(!dua.is_dir);
        assert_eq!(dua.size, 42);
        assert!(dua.modified > 0);
        assert!(entries.iter().find(|e| e.path == "paket").unwrap().is_dir);
        assert!(entries.iter().find(|e| e.path == "paket/sub").unwrap().is_dir);
        assert!(entries.iter().find(|e| e.path == "kosong").unwrap().is_dir);
    }

    #[test]
    fn archive_traversal_rejected() {
        assert_eq!(normalize_archive_path("./a/b.txt").as_deref(), Some("a/b.txt"));
        assert_eq!(normalize_archive_path("a//b/").as_deref(), Some("a/b"));
        assert!(normalize_archive_path("../evil.txt").is_none());
        assert!(normalize_archive_path("a/../../evil.txt").is_none());
        assert!(normalize_archive_path("/etc/passwd").is_none());
        assert!(normalize_archive_path("C:\\evil.txt").is_none());
        assert!(normalize_archive_path("").is_none());
        assert!(is_safe_archive_item("folder/file.txt"));
        assert!(!is_safe_archive_item("../file.txt"));
        assert!(!is_safe_archive_item("/file.txt"));
        // Traversal entries in a listing are dropped, not displayed.
        let text = "----------\nPath = ../evil.txt\nFolder = -\nSize = 1\n\nPath = ok.txt\nFolder = -\nSize = 2\n";
        let entries = finalize_archive_entries(parse_7z_slt(text));
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].path, "ok.txt");
    }

    #[test]
    fn duplicate_grouping_temp_dir() {
        FINDER_CANCEL.store(false, Ordering::SeqCst);
        let dir = temp_dir_unique("dupes");
        fs::create_dir_all(dir.join("sub")).unwrap();
        fs::write(dir.join("a.bin"), b"isi-yang-sama-persis").unwrap();
        fs::write(dir.join("sub/b.bin"), b"isi-yang-sama-persis").unwrap();
        // Same size, different content: must not group with a/b.
        fs::write(dir.join("c.bin"), b"isi-yang-beda-persis").unwrap();
        fs::write(dir.join("unik.txt"), b"x").unwrap();
        fs::write(dir.join("kosong.bin"), b"").unwrap();
        let groups = find_duplicates_impl(&dir, false, |_, _, _, _| {}).unwrap();
        assert_eq!(groups.len(), 1, "groups: {}", groups.len());
        assert_eq!(groups[0].files.len(), 2);
        assert_eq!(groups[0].size, 20);
        assert_eq!(groups[0].wasted, 20);
        let names: Vec<&str> = groups[0]
            .files
            .iter()
            .map(|f| f.path.rsplit('/').next().unwrap())
            .collect();
        assert!(names.contains(&"a.bin") && names.contains(&"b.bin"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn ffmpeg_time_parse() {
        assert_eq!(
            parse_ffmpeg_time("frame=  100 fps=25 time=00:01:23.45 bitrate=1k"),
            Some(83.45)
        );
        assert_eq!(parse_ffmpeg_time("time=01:00:00.00"), Some(3600.0));
        assert_eq!(parse_ffmpeg_time("time=00:00:05.5"), Some(5.5));
        assert_eq!(parse_ffmpeg_time("tidak ada waktu"), None);
    }

    #[test]
    fn share_server_only_serves_selected_root() {
        let base = temp_dir_unique("share");
        let root = base.join("dibagikan");
        fs::create_dir_all(root.join("sub")).unwrap();
        fs::write(root.join("halo.txt"), b"isi-halo").unwrap();
        fs::write(root.join("sub/dalam.txt"), b"isi-dalam").unwrap();
        fs::write(base.join("rahasia.txt"), b"jangan-bocor").unwrap();
        // Symlink inside root pointing outside must not be served.
        std::os::unix::fs::symlink(base.join("rahasia.txt"), root.join("tautan.txt")).unwrap();
        let (port, stop) = start_share_server(root.clone()).unwrap();
        let get = |target: &str| -> String {
            // Retry: under parallel test load the server thread can be
            // scheduled late and the first write may hit a broken pipe.
            for _ in 0..5 {
                if let Ok(mut s) = TcpStream::connect(("127.0.0.1", port)) {
                    let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
                    if write!(s, "GET {} HTTP/1.1\r\nHost: localhost\r\n\r\n", target).is_ok() {
                        let mut resp = String::new();
                        let _ = s.read_to_string(&mut resp);
                        if !resp.is_empty() {
                            return resp;
                        }
                    }
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            String::new()
        };
        let ok = get("/halo.txt");
        assert!(ok.starts_with("HTTP/1.1 200"), "{}", &ok[..ok.len().min(80)]);
        assert!(ok.contains("isi-halo"));
        assert!(get("/sub/dalam.txt").contains("isi-dalam"));
        assert!(get("/").contains("halo.txt"));
        let traversal = get("/../rahasia.txt");
        assert!(
            traversal.starts_with("HTTP/1.1 403") || traversal.starts_with("HTTP/1.1 404"),
            "{}",
            &traversal[..traversal.len().min(80)]
        );
        assert!(!traversal.contains("jangan-bocor"));
        let encoded = get("/%2e%2e/rahasia.txt");
        assert!(!encoded.contains("jangan-bocor"));
        let link = get("/tautan.txt");
        assert!(!link.contains("jangan-bocor"), "symlink keluar harus ditolak");
        assert!(get("/tidak-ada.txt").starts_with("HTTP/1.1 404"));
        stop_share_server(&stop, port);
        let _ = fs::remove_dir_all(&base);
    }


    #[test]
    fn porcelain_v2_rename_spaces_untracked_branch() {
        let mut data: Vec<u8> = Vec::new();
        let mut rec = |s: &str| {
            data.extend_from_slice(s.as_bytes());
            data.push(0);
        };
        rec("# branch.oid abc123");
        rec("# branch.head main");
        rec("# branch.upstream origin/main");
        rec("# branch.ab +2 -1");
        rec("1 .M N... 100644 100644 100644 abc abc file with spaces.txt");
        rec("1 A. N... 100644 100644 100644 abc abc added.txt");
        rec("1 .D N... 100644 100644 100644 abc abc deleted.txt");
        rec("2 R. N... 100644 100644 100644 abc abc R100 new name.txt");
        rec("old name.txt");
        rec("u UU N... 100644 100644 100644 100644 abc abc abc conflict.txt");
        rec("? untracked file.txt");
        rec("! ignored.log");
        let (branch, upstream, ahead, behind, changes) = parse_porcelain_v2(&data);
        assert_eq!(branch, "main");
        assert_eq!(upstream.as_deref(), Some("origin/main"));
        assert_eq!((ahead, behind), (2, 1));
        assert_eq!(changes.len(), 6, "ignored harus dilewati: {:?}", changes.len());
        assert_eq!(changes[0].path, "file with spaces.txt");
        assert_eq!(changes[0].kind, "modified");
        assert_eq!(changes[0].index_status, ".");
        assert_eq!(changes[0].worktree_status, "M");
        assert_eq!(changes[1].kind, "added");
        assert_eq!(changes[2].kind, "deleted");
        assert_eq!(changes[3].kind, "renamed");
        assert_eq!(changes[3].path, "new name.txt");
        assert_eq!(changes[3].orig_path.as_deref(), Some("old name.txt"));
        assert_eq!(changes[4].kind, "conflicted");
        assert_eq!(changes[5].kind, "untracked");
        assert_eq!(changes[5].path, "untracked file.txt");
    }

    #[test]
    fn diff_stats_counts() {
        let diff = "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new\n+lagi\ndiff --git a/y b/y\n--- a/y\n+++ b/y\n-tambah\n";
        assert_eq!(diff_stats(diff), (2, 2, 2));
        assert_eq!(diff_stats(""), (0, 0, 0));
    }

    #[test]
    fn package_scripts_priority_order() {
        let json = r#"{"scripts":{"zzz":"x","build":"vite build","dev":"vite","custom":"node x.js","test":"vitest"}}"#;
        let scripts = parse_package_scripts(json);
        let names: Vec<&str> = scripts.iter().map(|(n, _)| n.as_str()).collect();
        assert_eq!(names[0], "dev");
        assert_eq!(names[1], "build");
        assert_eq!(names[2], "test");
        assert!(names.contains(&"custom") && names.contains(&"zzz"));
        assert!(parse_package_scripts("bukan json").is_empty());
        assert!(parse_package_scripts("{}").is_empty());
    }

    #[test]
    fn makefile_targets_parse() {
        let text = "CC := gcc\nCFLAGS = -O2\n.PHONY: all clean\nall: build\nbuild:\n\t$(CC) main.c\ntest: build\n\t./a.out\nclean:\n\trm -f a.out\n%.o: %.c\n\t$(CC) -c $<\nrun: all\n\t./a.out\n";
        let targets = parse_makefile_targets(text);
        assert_eq!(targets[0], "run");
        assert!(targets.contains(&"build".to_string()));
        assert!(targets.contains(&"test".to_string()));
        assert!(targets.contains(&"clean".to_string()));
        assert!(targets.contains(&"all".to_string()));
        assert!(!targets.contains(&"CC".to_string()));
        assert!(!targets.contains(&"CFLAGS".to_string()));
        assert!(!targets.iter().any(|t| t.contains('%') || t.starts_with('.')));
    }

    #[test]
    fn build_dir_name_and_tracked_decision() {
        assert!(is_build_dir_name("node_modules"));
        assert!(is_build_dir_name(".next"));
        assert!(is_build_dir_name("__pycache__"));
        assert!(!is_build_dir_name("src"));
        assert!(!is_build_dir_name(".git"));
        assert!(tracked_from_ls_files("dist/index.js\n"));
        assert!(!tracked_from_ls_files(""));
        assert!(!tracked_from_ls_files("  \n"));
    }

    #[test]
    fn smart_matches_filters() {
        let now = 1_700_000_000i64;
        let mut spec = SmartSpec {
            extensions: vec![".JPG".to_string(), "png".to_string()],
            keyword: "foto".to_string(),
            min_size: 100,
            modified_days: 7,
            ..Default::default()
        };
        assert!(smart_matches("Foto Liburan.jpg", false, "jpg", 500, now - 100, now, &spec));
        assert!(!smart_matches("Foto Liburan.gif", false, "gif", 500, now, now, &spec));
        assert!(!smart_matches("lain.jpg", false, "jpg", 500, now, now, &spec));
        assert!(!smart_matches("foto.jpg", false, "jpg", 50, now, now, &spec));
        assert!(!smart_matches("foto.jpg", false, "jpg", 500, now - 8 * 86_400, now, &spec));
        assert!(!smart_matches("foto", true, "", 0, now, now, &spec));
        spec.extensions.clear();
        spec.keyword.clear();
        spec.min_size = 0;
        spec.modified_days = 0;
        spec.category = Some("folders".to_string());
        assert!(smart_matches("dokumen", true, "", 0, now, now, &spec));
        assert!(!smart_matches("a.pdf", false, "pdf", 10, now, now, &spec));
        spec.category = Some("images".to_string());
        assert!(smart_matches("a.png", false, "png", 10, now, now, &spec));
        assert!(!smart_matches("a.mp4", false, "mp4", 10, now, now, &spec));
    }

    #[test]
    fn rule_matches_and_loop_validation() {
        let rule = RuleSpec {
            extensions: vec!["pdf".to_string()],
            name_contains: "laporan".to_string(),
            min_size: 10,
            ..Default::default()
        };
        assert!(rule_matches("Laporan Akhir.pdf", "pdf", 100, &rule));
        assert!(!rule_matches("Laporan Akhir.docx", "docx", 100, &rule));
        assert!(!rule_matches("catatan.pdf", "pdf", 100, &rule));
        assert!(!rule_matches("laporan.pdf", "pdf", 5, &rule));
        let watch = Path::new("/tmp/grove-watch-uji");
        assert!(validate_rule_dirs(watch, Path::new("/tmp/grove-watch-uji/arsip")).is_err());
        assert!(validate_rule_dirs(watch, watch).is_err());
        assert!(validate_rule_dirs(watch, Path::new("/tmp/grove-arsip-uji")).is_ok());
    }

    #[test]
    fn mask_secret_never_leaks_values() {
        let text = "# komentar\nAPI_KEY=sk-rahasia-123\nexport TOKEN = abcdef\nKOSONG=\nbaris-tanpa-sama-dengan-rahasia\n";
        let (masked, vars) = mask_secret_text(".env", text);
        assert!(!masked.contains("sk-rahasia-123"), "{}", masked);
        assert!(!masked.contains("abcdef"), "{}", masked);
        assert!(!masked.contains("baris-tanpa-sama-dengan-rahasia"), "{}", masked);
        assert!(masked.contains("API_KEY=••••"));
        assert!(masked.contains("export TOKEN=••••"));
        assert_eq!(vars, vec!["API_KEY", "TOKEN", "KOSONG"]);
        let (masked, vars) = mask_secret_text(
            "id_rsa",
            "-----BEGIN OPENSSH PRIVATE KEY-----\nAAAArahasia\n-----END OPENSSH PRIVATE KEY-----",
        );
        assert_eq!(masked, "[private key hidden]");
        assert!(vars.is_empty());
        let (masked, vars) = mask_secret_text(
            ".npmrc",
            "//registry.npmjs.org/:_authToken=npm_rahasia\n",
        );
        assert!(!masked.contains("npm_rahasia"));
        assert_eq!(vars.len(), 1);
    }

    #[test]
    fn secret_file_detection() {
        for name in [
            ".env",
            ".env.local",
            ".env.production",
            "server.pem",
            "tls.key",
            "id_rsa",
            "id_rsa.pub",
            "id_ed25519",
            "credentials.json",
            ".npmrc",
            "cert.p12",
        ] {
            assert!(is_secret_file(name), "{}", name);
        }
        for name in ["main.rs", "README.md", "env.example.txt", "monkey.png"] {
            assert!(!is_secret_file(name), "{}", name);
        }
        assert!(is_private_key_file("id_rsa"));
        assert!(!is_private_key_file("id_rsa.pub"));
        assert!(!is_private_key_file(".env"));
    }

    #[test]
    fn project_kind_priority_and_branch_validation() {
        let names: HashSet<String> = ["Cargo.toml", "Makefile"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        assert_eq!(detect_project_kind(&names), Some("rust"));
        let names: HashSet<String> = ["package.json", "Makefile"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        assert_eq!(detect_project_kind(&names), Some("node"));
        let names: HashSet<String> = ["Makefile"].iter().map(|s| s.to_string()).collect();
        assert_eq!(detect_project_kind(&names), Some("make"));
        let names: HashSet<String> = ["README.md"].iter().map(|s| s.to_string()).collect();
        assert_eq!(detect_project_kind(&names), None);
        assert!(valid_branch_name("feature/login-baru"));
        assert!(!valid_branch_name("-rf"));
        assert!(!valid_branch_name("ada spasi"));
        assert!(!valid_branch_name("a..b"));
        assert!(valid_commit_hash("abc1234"));
        assert!(!valid_commit_hash("xyz; rm -rf"));
        assert!(!valid_commit_hash("ab"));
    }

    #[test]
    fn dir_signature_detects_changes() {
        let base = temp_dir_unique("dirsig");
        let a = base.join("a.txt");
        let b = base.join("b.txt");
        fs::write(&a, b"hello").unwrap();
        fs::write(&b, b"world!").unwrap();
        fs::create_dir(base.join("sub")).unwrap();
        let sig0 = dir_signature_of(&base);
        assert!(!sig0.is_empty());
        // Stabil saat tidak ada perubahan (urutan read_dir tidak berpengaruh:
        // gabungan hash komutatif).
        assert_eq!(dir_signature_of(&base), sig0);
        // Resize terdeteksi.
        fs::write(&a, b"hello, longer").unwrap();
        let sig1 = dir_signature_of(&base);
        assert_ne!(sig1, sig0, "resize harus mengubah signature");
        // Retime (mtime saja, ukuran sama) terdeteksi.
        let ok = Command::new("touch")
            .args(["-d", "@1700000000"])
            .arg(&b)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
        assert!(ok, "touch untuk retime harus jalan");
        let sig2 = dir_signature_of(&base);
        assert_ne!(sig2, sig1, "retime harus mengubah signature");
        // Rename terdeteksi.
        fs::rename(&b, base.join("b-renamed.txt")).unwrap();
        let sig3 = dir_signature_of(&base);
        assert_ne!(sig3, sig2, "rename harus mengubah signature");
        // Tambah file terdeteksi.
        fs::write(base.join("c.txt"), b"x").unwrap();
        let sig4 = dir_signature_of(&base);
        assert_ne!(sig4, sig3, "tambah file harus mengubah signature");
        // Hapus file terdeteksi.
        fs::remove_file(base.join("c.txt")).unwrap();
        assert_ne!(dir_signature_of(&base), sig4, "hapus file harus mengubah signature");
        // Folder tidak ada → string kosong (perilaku lama dipertahankan).
        assert_eq!(dir_signature_of(&base.join("tidak-ada")), "");
        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn parse_lsblk_drives_hides_system_shows_hdd() {
        // Bentuk nyata laptop: HDD SATA 1TB 2 partisi NTFS belum mount,
        // NVMe root btrfs + /boot vfat, loop waydroid, zram swap, USB.
        let json = r#"{"blockdevices":[
          {"name":"loop0","path":"/dev/loop0","type":"loop","size":2582528000,"fstype":"ext4","label":"/","mountpoints":["/var/lib/waydroid/rootfs"],"rota":false,"hotplug":false,"rm":false,"ro":true},
          {"name":"sda","path":"/dev/sda","type":"disk","size":1000204886016,"fstype":null,"label":null,"mountpoints":[],"model":"WDC WD10SPZX-80Z10T2","rota":true,"tran":"sata","hotplug":false,"rm":false,"ro":false,"children":[
            {"name":"sda1","path":"/dev/sda1","type":"part","size":16777216,"fstype":null,"label":null,"mountpoints":[],"rota":true,"parttypename":"Microsoft reserved"},
            {"name":"sda2","path":"/dev/sda2","type":"part","size":882325323776,"fstype":"ntfs","label":"New Volume","mountpoints":[],"rota":true,"parttypename":"Microsoft basic data"},
            {"name":"sda3","path":"/dev/sda3","type":"part","size":117860990976,"fstype":"ntfs","label":null,"mountpoints":[],"rota":true,"parttypename":"Microsoft basic data"}
          ]},
          {"name":"zram0","path":"/dev/zram0","type":"disk","size":6150946816,"fstype":"swap","label":"zram0","mountpoints":["[SWAP]"],"rota":false},
          {"name":"nvme0n1","path":"/dev/nvme0n1","type":"disk","size":128035676160,"fstype":null,"mountpoints":[],"model":"V-GEN 128GB","rota":false,"tran":"nvme","children":[
            {"name":"nvme0n1p1","path":"/dev/nvme0n1p1","type":"part","size":4294967296,"fstype":"vfat","label":null,"mountpoints":["/boot"],"parttypename":"EFI System"},
            {"name":"nvme0n1p2","path":"/dev/nvme0n1p2","type":"part","size":123000000000,"fstype":"btrfs","label":null,"mountpoints":["/","/home","/var/log"]}
          ]},
          {"name":"sdb","path":"/dev/sdb","type":"disk","size":32000000000,"fstype":null,"mountpoints":[],"model":"USB Flash","rota":false,"tran":"usb","hotplug":true,"rm":true,"children":[
            {"name":"sdb1","path":"/dev/sdb1","type":"part","size":31900000000,"fstype":"exfat","label":"FLASH","mountpoints":["/run/media/user/FLASH"],"hotplug":true,"rm":true}
          ]}
        ]}"#;
        let drives = parse_lsblk_drives(json);
        let names: Vec<&str> = drives.iter().map(|d| d.name.as_str()).collect();
        assert_eq!(names, vec!["118 GB Volume", "New Volume", "FLASH"]);
        let hdd = &drives[1];
        assert_eq!(hdd.device, "/dev/sda2");
        assert_eq!(hdd.fstype, "ntfs");
        assert!(hdd.mountpoint.is_none());
        assert!(!hdd.removable && hdd.rotational);
        assert_eq!(hdd.model.as_deref(), Some("WDC WD10SPZX-80Z10T2"));
        let usb = &drives[2];
        assert!(usb.removable);
        assert_eq!(usb.mountpoint.as_deref(), Some("/run/media/user/FLASH"));
        assert!(parse_lsblk_drives("bukan json").is_empty());
        assert_eq!(drive_display_name(None, 500_000_000), "500 MB Volume");
        assert_eq!(drive_display_name(Some(" Data "), 1), "Data");
    }

    #[test]
    fn udisks_mount_output_and_parent_disk() {
        assert_eq!(
            parse_udisks_mount_output("Mounted /dev/sda2 at /run/media/zyan/New Volume\n"),
            Some("/run/media/zyan/New Volume".to_string())
        );
        assert_eq!(parse_udisks_mount_output("gagal"), None);
        assert_eq!(parent_disk_device("/dev/sda2"), "/dev/sda");
        assert_eq!(parent_disk_device("/dev/nvme0n1p2"), "/dev/nvme0n1");
        assert_eq!(parent_disk_device("/dev/mmcblk0p1"), "/dev/mmcblk0");
        assert_eq!(parent_disk_device("/dev/sdb"), "/dev/sdb");
    }

    #[test]
    fn mount_root_longest_prefix_and_trash_info() {
        let mounts = "/dev/nvme0n1p2 / btrfs rw 0 0\n/dev/sda2 /run/media/zyan/New\\040Volume ntfs3 rw 0 0\n";
        assert_eq!(
            mount_root_from_mounts(mounts, Path::new("/run/media/zyan/New Volume/Film/a.mkv")),
            Some(PathBuf::from("/run/media/zyan/New Volume"))
        );
        assert_eq!(
            mount_root_from_mounts(mounts, Path::new("/home/zyan/x")),
            Some(PathBuf::from("/"))
        );
        let (info, root) = trash_info_dir_for_item(Path::new(
            "/run/media/zyan/New Volume/.Trash-1000/files/a.txt",
        ));
        assert_eq!(info, PathBuf::from("/run/media/zyan/New Volume/.Trash-1000/info"));
        assert_eq!(root, Some(PathBuf::from("/run/media/zyan/New Volume")));
    }
}
