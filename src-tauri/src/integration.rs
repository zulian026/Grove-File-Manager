// integration.rs — integrasi file manager default (v1.4.2).
//
// Tiga jalur masuk dari aplikasi lain, semuanya bermuara ke antrean
// OpenAction yang diambil frontend (command take_pending_targets):
//   1. Argumen CLI: `grove [path|file://URI ...]` (Exec=grove %U).
//   2. Single-instance: invocation kedua meneruskan target ke Grove yang
//      sudah jalan lewat D-Bus io.github.zulian026.Grove, lalu keluar —
//      xdg-open tidak menumpuk jendela.
//   3. org.freedesktop.FileManager1 (ShowFolders/ShowItems/
//      ShowItemProperties) untuk tombol "Show in Folder" browser dll.
//      Grove mendaftarkan nama itu saat jalan; bila sedang dipegang file
//      manager lain (mis. Nautilus), Grove menunggu NameOwnerChanged dan
//      mengambil alih begitu nama bebas — tidak pernah merebut paksa.
//      Override service user (~/.local/share/dbus-1/services/) memastikan
//      aktivasi D-Bus berikutnya menjalankan `grove --dbus-service`.
//
// Kegagalan D-Bus apa pun hanya dicatat ke stderr; Grove tetap jalan
// sebagai aplikasi biasa. Env untuk pengujian terisolasi:
// GROVE_NO_DBUS=1, GROVE_INSTANCE_NAME, GROVE_FILEMANAGER_NAME.

use serde::Serialize;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager};

pub const INSTANCE_NAME: &str = "io.github.zulian026.Grove";
pub const INSTANCE_PATH: &str = "/io/github/zulian026/Grove";
pub const FILEMANAGER_NAME: &str = "org.freedesktop.FileManager1";
pub const FILEMANAGER_PATH: &str = "/org/freedesktop/FileManager1";

/// Satu aksi buka untuk frontend: tab folder/arsip + seleksi opsional.
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct OpenAction {
    /// "folder" | "archive"
    pub kind: String,
    pub path: String,
    pub select: Vec<String>,
    /// Path yang dialog Properties-nya dibuka sesudah tab tampil.
    pub properties: Option<String>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct OpenError {
    pub input: String,
    /// "missing" | "remote-host" | "unsupported-uri"
    pub reason: String,
}

#[derive(Serialize, Clone, Default)]
pub struct PendingTargets {
    pub actions: Vec<OpenAction>,
    pub errors: Vec<OpenError>,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum OpenMode {
    /// CLI / ShowFolders: folder dibuka, arsip dijelajahi, file lain
    /// membuka folder induk dengan file terseleksi.
    Open,
    /// ShowItems: selalu folder induk + item terseleksi.
    ShowItems,
    /// ShowItemProperties: folder induk + seleksi + dialog Properties.
    Properties,
}

impl OpenMode {
    fn as_str(&self) -> &'static str {
        match self {
            OpenMode::Open => "open",
            OpenMode::ShowItems => "items",
            OpenMode::Properties => "properties",
        }
    }
    fn from_str(s: &str) -> OpenMode {
        match s {
            "items" => OpenMode::ShowItems,
            "properties" => OpenMode::Properties,
            _ => OpenMode::Open,
        }
    }
}

pub struct IntegrationState {
    pending: Mutex<PendingTargets>,
    app: Mutex<Option<AppHandle>>,
    /// Ada permintaan tampilkan jendela utama sebelum app siap
    /// (aktivasi dingin Show*/invocation): setup tidak boleh
    /// menyembunyikan jendela dalam keadaan ini.
    raise_pending: Mutex<bool>,
    pub dbus_service: bool,
    pub portal: Arc<crate::portal::PortalState>,
}

impl IntegrationState {
    pub fn new(dbus_service: bool) -> Arc<Self> {
        Arc::new(Self {
            pending: Mutex::new(PendingTargets::default()),
            app: Mutex::new(None),
            raise_pending: Mutex::new(false),
            dbus_service,
            portal: crate::portal::PortalState::new(),
        })
    }

    /// Ambil (dan kosongkan) tanda permintaan tampil sebelum app siap.
    pub fn take_raise_pending(&self) -> bool {
        self.raise_pending
            .lock()
            .map(|mut flag| std::mem::take(&mut *flag))
            .unwrap_or(false)
    }

    pub fn set_app(&self, app: AppHandle) {
        self.portal.set_app(app.clone());
        if let Ok(mut slot) = self.app.lock() {
            *slot = Some(app);
        }
    }

    /// Antrekan aksi + bangunkan frontend + tampilkan jendela.
    pub fn enqueue(&self, actions: Vec<OpenAction>, errors: Vec<OpenError>, raise: bool) {
        if let Ok(mut pending) = self.pending.lock() {
            pending.actions.extend(actions);
            pending.errors.extend(errors);
        }
        let app = self.app.lock().ok().and_then(|slot| slot.clone());
        if raise && app.is_none() {
            if let Ok(mut flag) = self.raise_pending.lock() {
                *flag = true;
            }
        }
        if let Some(app) = app {
            let _ = app.emit("open-targets", ());
            if raise {
                raise_window(&app);
            }
        }
    }

    pub fn take_pending(&self) -> PendingTargets {
        self.pending
            .lock()
            .map(|mut p| std::mem::take(&mut *p))
            .unwrap_or_default()
    }
}

fn raise_window(app: &AppHandle) {
    // Di main thread, fire-and-forget: operasi jendela tidak boleh
    // memblokir balasan D-Bus pemanggil.
    let app2 = app.clone();
    let _ = app.run_on_main_thread(move || ensure_main_window(&app2));
}

/// Tampilkan jendela utama, buat ulang bila sudah tidak ada.
///
/// Jendela utama dari config hancur saat ditutup user, sedangkan
/// proses service (--portal-service/--dbus-service) tetap hidup
/// memegang nama D-Bus (ExitRequested dicegah). Invocation berikutnya
/// diteruskan single-instance ke proses itu; hanya show() jendela
/// yang sudah ada berarti tidak terjadi apa-apa dan Grove terasa
/// tidak bisa dibuka lagi (regresi v1.6.1). Frontend jendela baru
/// mengambil target tertunda lewat take_pending_targets saat init.
fn ensure_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        return;
    }
    eprintln!("Grove: jendela utama tidak ada, membuat ulang");
    let built = tauri::WebviewWindowBuilder::new(
        app,
        "main",
        tauri::WebviewUrl::App("index.html".into()),
    )
    .title("Grove")
    .inner_size(1280.0, 800.0)
    .min_inner_size(900.0, 600.0)
    .resizable(true)
    .build();
    match built {
        Ok(window) => {
            let _ = window.show();
            let _ = window.set_focus();
        }
        Err(e) => {
            eprintln!("Grove: jendela utama gagal dibuat ulang: {e}");
        }
    }
}

// ------------------------------------------------------------ CLI parsing

pub enum CliAction {
    Run,
    Help,
    Version,
    Error(String),
}

pub struct Cli {
    pub targets: Vec<String>,
    pub dbus_service: bool,
    pub action: CliAction,
}

pub const USAGE: &str = "\
Grove — native Linux file manager (Rust + Tauri 2)

Usage: grove [OPTIONS] [PATH|URI ...]

Arguments:
  PATH|URI ...        Folder to open, file to reveal in its parent folder,
                      or archive (zip/7z/tar/rar) to browse. Accepts plain
                      paths and file:// URIs. Multiple targets open as tabs.

Options:
      --dbus-service  Run as org.freedesktop.FileManager1 D-Bus service
                      (window appears on the first Show* call)
      --portal-service
                      Run as xdg-desktop-portal FileChooser backend
                      (window appears on the first Open/Save dialog)
  -h, --help          Print this help
  -V, --version       Print version";

pub fn parse_cli(args: &[String]) -> Cli {
    let mut targets = Vec::new();
    let mut dbus_service = false;
    let mut only_paths = false;
    for arg in args {
        if only_paths {
            targets.push(arg.clone());
            continue;
        }
        match arg.as_str() {
            "--" => only_paths = true,
            "-h" | "--help" => {
                return Cli { targets, dbus_service, action: CliAction::Help };
            }
            "-V" | "--version" => {
                return Cli { targets, dbus_service, action: CliAction::Version };
            }
            "--dbus-service" | "--gapplication-service" | "--portal-service" => {
                dbus_service = true
            }
            _ if arg.starts_with('-') && arg.len() > 1 && !Path::new(arg).exists() => {
                return Cli {
                    targets,
                    dbus_service,
                    action: CliAction::Error(format!("unknown option: {arg}")),
                };
            }
            _ => targets.push(arg.clone()),
        }
    }
    Cli { targets, dbus_service, action: CliAction::Run }
}

// ------------------------------------------------------- target resolution

/// URI file:// atau path biasa → PathBuf absolut. Host remote ditolak:
/// Grove hanya membuka file lokal.
fn input_to_path(input: &str) -> Result<PathBuf, OpenError> {
    let err = |reason: &str| OpenError { input: input.to_string(), reason: reason.to_string() };
    let raw = input.trim();
    if let Some(rest) = raw.strip_prefix("file://") {
        // file:///path, file://localhost/path, file://host/path
        let (host, path) = match rest.find('/') {
            Some(i) => (&rest[..i], &rest[i..]),
            None => (rest, "/"),
        };
        let host = crate::percent_decode(host);
        if !host.is_empty() && host != "localhost" {
            return Err(err("remote-host"));
        }
        let decoded = crate::percent_decode(path);
        return Ok(normalize(Path::new(&decoded)));
    }
    if raw.contains("://") {
        return Err(err("unsupported-uri"));
    }
    let expanded = if let Some(rest) = raw.strip_prefix("~/") {
        let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
        home.join(rest)
    } else if raw == "~" {
        std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default()
    } else {
        PathBuf::from(raw)
    };
    let absolute = if expanded.is_absolute() {
        expanded
    } else {
        std::env::current_dir().unwrap_or_default().join(expanded)
    };
    Ok(normalize(&absolute))
}

/// Rapikan "." dan ".." secara leksikal (tanpa menyentuh filesystem,
/// symlink tidak di-resolve agar path seleksi cocok dengan list_dir).
fn normalize(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            other => out.push(other.as_os_str()),
        }
    }
    if out.as_os_str().is_empty() {
        out.push("/");
    }
    out
}

fn is_archive_path(path: &Path) -> bool {
    crate::archive_kind(path) != crate::ArchiveKind::Other
}

/// Kelompokkan target mentah menjadi aksi tab. Target sefolder-induk
/// digabung seleksinya; folder dan arsip jadi tab sendiri.
pub fn resolve_targets(raw: &[String], mode: OpenMode) -> (Vec<OpenAction>, Vec<OpenError>) {
    let mut actions: Vec<OpenAction> = Vec::new();
    let mut errors: Vec<OpenError> = Vec::new();
    let push_folder = |actions: &mut Vec<OpenAction>, folder: String, select: Option<String>| {
        if let Some(existing) = actions
            .iter_mut()
            .find(|a| a.kind == "folder" && a.path == folder && a.properties.is_none())
        {
            if let Some(sel) = select {
                if !existing.select.contains(&sel) {
                    existing.select.push(sel);
                }
            }
        } else {
            actions.push(OpenAction {
                kind: "folder".into(),
                path: folder,
                select: select.into_iter().collect(),
                properties: None,
            });
        }
    };
    for input in raw {
        let path = match input_to_path(input) {
            Ok(p) => p,
            Err(e) => {
                errors.push(e);
                continue;
            }
        };
        let md = match std::fs::metadata(&path) {
            Ok(md) => md,
            Err(_) => {
                errors.push(OpenError { input: input.clone(), reason: "missing".into() });
                continue;
            }
        };
        let path_str = path.to_string_lossy().into_owned();
        let parent = path
            .parent()
            .map(|p| p.to_string_lossy().into_owned())
            .unwrap_or_else(|| "/".into());
        match mode {
            OpenMode::Open if md.is_dir() => push_folder(&mut actions, path_str, None),
            OpenMode::Open if is_archive_path(&path) => actions.push(OpenAction {
                kind: "archive".into(),
                path: path_str,
                select: Vec::new(),
                properties: None,
            }),
            OpenMode::Properties => {
                // Satu aksi properties; target berikutnya sefolder ikut terseleksi.
                if actions.iter().any(|a| a.properties.is_some()) {
                    push_folder(&mut actions, parent, Some(path_str));
                } else if path_str == "/" {
                    actions.push(OpenAction {
                        kind: "folder".into(),
                        path: "/".into(),
                        select: Vec::new(),
                        properties: Some(path_str),
                    });
                } else {
                    actions.push(OpenAction {
                        kind: "folder".into(),
                        path: parent,
                        select: vec![path_str.clone()],
                        properties: Some(path_str),
                    });
                }
            }
            _ => push_folder(&mut actions, parent, Some(path_str)),
        }
    }
    (actions, errors)
}

// ------------------------------------------------------------------- D-Bus

fn env_name(key: &str, default: &str) -> String {
    match std::env::var(key) {
        Ok(name) if name.contains('.') && !name.starts_with('.') => name,
        _ => default.to_string(),
    }
}

struct GroveIface {
    state: Arc<IntegrationState>,
}

#[zbus::interface(name = "io.github.zulian026.Grove")]
impl GroveIface {
    /// Dipanggil invocation kedua: teruskan target ke instance ini.
    fn open_targets(&self, targets: Vec<String>, mode: String) {
        let (actions, errors) = resolve_targets(&targets, OpenMode::from_str(&mode));
        self.state.enqueue(actions, errors, true);
    }

    fn raise(&self) {
        let app = self.state.app.lock().ok().and_then(|slot| slot.clone());
        match app {
            Some(app) => raise_window(&app),
            None => {
                if let Ok(mut flag) = self.state.raise_pending.lock() {
                    *flag = true;
                }
            }
        }
    }
}

struct FileManagerIface {
    state: Arc<IntegrationState>,
}

impl FileManagerIface {
    fn show(&self, uris: Vec<String>, mode: OpenMode) {
        let (actions, errors) = resolve_targets(&uris, mode);
        self.state.enqueue(actions, errors, true);
    }
}

#[zbus::interface(name = "org.freedesktop.FileManager1")]
impl FileManagerIface {
    fn show_folders(&self, uris: Vec<String>, _startup_id: String) {
        self.show(uris, OpenMode::Open);
    }
    fn show_items(&self, uris: Vec<String>, _startup_id: String) {
        self.show(uris, OpenMode::ShowItems);
    }
    fn show_item_properties(&self, uris: Vec<String>, _startup_id: String) {
        self.show(uris, OpenMode::Properties);
    }
}

pub enum Startup {
    /// Instance ini yang utama (atau D-Bus tidak tersedia): lanjut jalan.
    Primary,
    /// Target sudah diteruskan ke instance yang jalan: keluar.
    Forwarded,
}

async fn request_name(
    proxy: &zbus::fdo::DBusProxy<'_>,
    name: &str,
) -> Result<zbus::fdo::RequestNameReply, zbus::Error> {
    let well_known = zbus::names::WellKnownName::try_from(name)
        .map_err(|e| zbus::Error::Failure(e.to_string()))?;
    proxy
        .request_name(well_known, zbus::fdo::RequestNameFlags::DoNotQueue.into())
        .await
        .map_err(zbus::Error::from)
}

/// Thread integrasi: tentukan primary/forward, lalu layani D-Bus selamanya.
/// Mengembalikan keputusan startup lewat channel agar main tidak menunggu
/// lebih dari beberapa detik.
pub fn spawn(state: Arc<IntegrationState>, targets: Vec<String>) -> Startup {
    if std::env::var_os("GROVE_NO_DBUS").is_some() {
        return Startup::Primary;
    }
    let (tx, rx) = std::sync::mpsc::channel::<Startup>();
    std::thread::spawn(move || {
        let runtime = match tokio::runtime::Builder::new_current_thread().enable_all().build() {
            Ok(rt) => rt,
            Err(e) => {
                eprintln!("Grove D-Bus: runtime gagal: {e}");
                let _ = tx.send(Startup::Primary);
                return;
            }
        };
        runtime.block_on(async move {
            let conn = match zbus::Connection::session().await {
                Ok(c) => c,
                Err(e) => {
                    eprintln!("Grove D-Bus: session bus tidak tersedia: {e}");
                    let _ = tx.send(Startup::Primary);
                    return;
                }
            };
            let instance_name = env_name("GROVE_INSTANCE_NAME", INSTANCE_NAME);
            let proxy = match zbus::fdo::DBusProxy::new(&conn).await {
                Ok(p) => p,
                Err(e) => {
                    eprintln!("Grove D-Bus: {e}");
                    let _ = tx.send(Startup::Primary);
                    return;
                }
            };
            match request_name(&proxy, &instance_name).await {
                Ok(zbus::fdo::RequestNameReply::PrimaryOwner) => {}
                Ok(_) => {
                    // Grove sudah jalan: teruskan target, lalu keluar.
                    let forwarded = forward_to_primary(&conn, &instance_name, &targets).await;
                    if forwarded {
                        let _ = tx.send(Startup::Forwarded);
                        return;
                    }
                    eprintln!("Grove D-Bus: gagal meneruskan ke instance utama, jalan sendiri");
                }
                Err(e) => {
                    eprintln!("Grove D-Bus: request nama instance gagal: {e}");
                }
            }
            // Instance utama: sajikan kedua interface.
            let _ = conn
                .object_server()
                .at(INSTANCE_PATH, GroveIface { state: state.clone() })
                .await;
            let _ = conn
                .object_server()
                .at(FILEMANAGER_PATH, FileManagerIface { state: state.clone() })
                .await;
            // Backend xdg-desktop-portal FileChooser: Grove yang sudah
            // jalan memegang nama portal, jadi aktivasi D-Bus dialog
            // Open/Save langsung masuk ke instance ini.
            let _ = conn
                .object_server()
                .at(
                    crate::portal::PORTAL_PATH,
                    crate::portal::FileChooserIface::new(state.portal.clone()),
                )
                .await;
            let portal_name = env_name("GROVE_PORTAL_NAME", crate::portal::PORTAL_NAME);
            if matches!(
                request_name(&proxy, &portal_name).await,
                Ok(zbus::fdo::RequestNameReply::PrimaryOwner)
            ) {
                eprintln!("Grove D-Bus: {portal_name} aktif");
            } else {
                eprintln!("Grove D-Bus: {portal_name} sedang dipegang proses lain");
            }
            let fm_name = env_name("GROVE_FILEMANAGER_NAME", FILEMANAGER_NAME);
            let mut fm_owned = matches!(
                request_name(&proxy, &fm_name).await,
                Ok(zbus::fdo::RequestNameReply::PrimaryOwner)
            );
            if fm_owned {
                eprintln!("Grove D-Bus: {fm_name} aktif");
            } else {
                eprintln!(
                    "Grove D-Bus: {fm_name} sedang dipegang aplikasi lain; \
                     Grove mengambil alih begitu nama itu bebas"
                );
            }
            let _ = tx.send(Startup::Primary);
            // Tunggu selamanya; bila FileManager1 belum dipegang, pantau
            // NameOwnerChanged dan ambil alih saat pemilik lama keluar.
            if fm_owned {
                std::future::pending::<()>().await;
            } else {
                use futures_core::Stream;
                let mut stream = match proxy.receive_name_owner_changed().await {
                    Ok(s) => s,
                    Err(_) => {
                        std::future::pending::<()>().await;
                        return;
                    }
                };
                loop {
                    let next = std::future::poll_fn(|cx| {
                        std::pin::Pin::new(&mut stream).poll_next(cx)
                    })
                    .await;
                    let Some(signal) = next else { break };
                    let Ok(args) = signal.args() else { continue };
                    if args.name.as_str() == fm_name && args.new_owner.is_none() {
                        fm_owned = matches!(
                            request_name(&proxy, &fm_name).await,
                            Ok(zbus::fdo::RequestNameReply::PrimaryOwner)
                        );
                        if fm_owned {
                            eprintln!("Grove D-Bus: {fm_name} sekarang dipegang Grove");
                            break;
                        }
                    }
                }
                std::future::pending::<()>().await;
            }
        });
    });
    rx.recv_timeout(std::time::Duration::from_secs(3))
        .unwrap_or(Startup::Primary)
}

async fn forward_to_primary(
    conn: &zbus::Connection,
    instance_name: &str,
    targets: &[String],
) -> bool {
    let body = (targets.to_vec(), OpenMode::Open.as_str());
    let call = conn.call_method(
        Some(instance_name),
        INSTANCE_PATH,
        Some(INSTANCE_NAME),
        "OpenTargets",
        &body,
    );
    match tokio::time::timeout(std::time::Duration::from_secs(2), call).await {
        Ok(Ok(_)) => true,
        Ok(Err(e)) => {
            eprintln!("Grove D-Bus: OpenTargets gagal: {e}");
            false
        }
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    fn fixture() -> PathBuf {
        static COUNTER: AtomicU64 = AtomicU64::new(0);
        let dir = std::env::temp_dir().join(format!(
            "grove-open-{}-{}",
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("sub folder")).unwrap();
        std::fs::write(dir.join("a file.txt"), b"a").unwrap();
        std::fs::write(dir.join("b.txt"), b"b").unwrap();
        std::fs::write(dir.join("pack.zip"), b"zip").unwrap();
        dir
    }

    #[test]
    fn raise_before_app_ready_is_remembered() {
        // Aktivasi dingin: Show*/invocation masuk sebelum set_app.
        // Setup harus tahu jendela tidak boleh disembunyikan, dan
        // tandanya hanya berlaku sekali.
        let state = IntegrationState::new(true);
        assert!(!state.take_raise_pending());
        state.enqueue(Vec::new(), Vec::new(), true);
        assert!(state.take_raise_pending());
        assert!(!state.take_raise_pending());
        // Enqueue tanpa raise tidak memasang tanda.
        state.enqueue(Vec::new(), Vec::new(), false);
        assert!(!state.take_raise_pending());
    }

    #[test]
    fn cli_parse_flags_and_paths() {
        let cli = parse_cli(&["--dbus-service".into(), "/tmp".into()]);
        assert!(cli.dbus_service);
        assert_eq!(cli.targets, vec!["/tmp"]);
        let cli = parse_cli(&["--".into(), "-weird-name".into()]);
        assert_eq!(cli.targets, vec!["-weird-name"]);
        assert!(matches!(parse_cli(&["--help".into()]).action, CliAction::Help));
        assert!(matches!(parse_cli(&["--version".into()]).action, CliAction::Version));
        assert!(matches!(parse_cli(&["--nope".into()]).action, CliAction::Error(_)));
    }

    #[test]
    fn resolve_folder_file_archive_and_missing() {
        let dir = fixture();
        let sub = dir.join("sub folder").to_string_lossy().into_owned();
        let (actions, errors) = resolve_targets(&[sub.clone()], OpenMode::Open);
        assert_eq!(actions.len(), 1);
        assert_eq!(actions[0].kind, "folder");
        assert_eq!(actions[0].path, sub);
        assert!(errors.is_empty());

        let file = dir.join("a file.txt").to_string_lossy().into_owned();
        let (actions, _) = resolve_targets(&[file.clone()], OpenMode::Open);
        assert_eq!(actions[0].path, dir.to_string_lossy());
        assert_eq!(actions[0].select, vec![file]);

        let zip = dir.join("pack.zip").to_string_lossy().into_owned();
        let (actions, _) = resolve_targets(&[zip.clone()], OpenMode::Open);
        assert_eq!(actions[0].kind, "archive");
        // ShowItems tidak masuk arsip: folder induk + seleksi.
        let (actions, _) = resolve_targets(&[zip.clone()], OpenMode::ShowItems);
        assert_eq!(actions[0].kind, "folder");
        assert_eq!(actions[0].select, vec![zip]);

        let (actions, errors) =
            resolve_targets(&[dir.join("tidak-ada").to_string_lossy().into_owned()], OpenMode::Open);
        assert!(actions.is_empty());
        assert_eq!(errors[0].reason, "missing");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_uris_percent_and_host() {
        let dir = fixture();
        let uri = format!(
            "file://{}/a%20file.txt",
            dir.to_string_lossy().replace(' ', "%20")
        );
        let (actions, errors) = resolve_targets(&[uri], OpenMode::ShowItems);
        assert!(errors.is_empty(), "{errors:?}");
        assert_eq!(actions[0].select.len(), 1);
        assert!(actions[0].select[0].ends_with("a file.txt"));

        let uri = format!("file://localhost{}/b.txt", dir.to_string_lossy());
        let (actions, errors) = resolve_targets(&[uri], OpenMode::Open);
        assert!(errors.is_empty());
        assert_eq!(actions.len(), 1);

        let (_, errors) = resolve_targets(&["file://server/share/x".into()], OpenMode::Open);
        assert_eq!(errors[0].reason, "remote-host");
        let (_, errors) = resolve_targets(&["https://example.com/x".into()], OpenMode::Open);
        assert_eq!(errors[0].reason, "unsupported-uri");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_groups_same_parent_and_properties() {
        let dir = fixture();
        let a = dir.join("a file.txt").to_string_lossy().into_owned();
        let b = dir.join("b.txt").to_string_lossy().into_owned();
        let (actions, _) = resolve_targets(&[a.clone(), b.clone()], OpenMode::ShowItems);
        assert_eq!(actions.len(), 1);
        assert_eq!(actions[0].select, vec![a.clone(), b.clone()]);

        let (actions, _) = resolve_targets(&[a.clone()], OpenMode::Properties);
        assert_eq!(actions[0].properties.as_deref(), Some(a.as_str()));
        assert_eq!(actions[0].select, vec![a]);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
