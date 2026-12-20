// portal.rs — backend xdg-desktop-portal FileChooser (v1.5.0).
//
// Dialog Open/Save/Upload aplikasi lain (browser, Vesktop, dll.) tidak
// lewat MIME inode/directory atau FileManager1, melainkan lewat
// xdg-desktop-portal: frontend portal memanggil backend
// org.freedesktop.impl.portal.FileChooser di nama bus
// org.freedesktop.impl.portal.desktop.grove, objek
// /org/freedesktop/portal/desktop. File grove.portal + service D-Bus
// (assets/, dipasang install.sh) membuat portal bisa mengaktivasi
// `grove --portal-service`; Grove yang sudah jalan mendaftarkan nama
// yang sama, jadi aktivasi tidak menumpuk proses.
//
// Setiap panggilan OpenFile/SaveFile/SaveFiles menjadi PickerRequest
// yang diantrekan (satu dialog pada satu waktu) dan ditampilkan
// frontend sebagai modal picker; hasilnya kembali lewat command
// picker_respond. Objek Request di path handle yang diberikan portal
// melayani Close() untuk membatalkan dialog itu.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager};
use zbus::zvariant::{OwnedObjectPath, OwnedValue, Value};

pub const PORTAL_NAME: &str = "org.freedesktop.impl.portal.desktop.grove";
pub const PORTAL_PATH: &str = "/org/freedesktop/portal/desktop";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct PickerFilter {
    pub name: String,
    /// (0 = glob, 1 = MIME type, pola)
    pub patterns: Vec<(u32, String)>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct PickerChoice {
    pub id: String,
    pub label: String,
    /// Kosong = checkbox ("true"/"false"); terisi = combobox.
    pub options: Vec<(String, String)>,
    pub initial: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct PickerRequest {
    pub id: u64,
    /// "open" | "save" | "save-files"
    pub kind: String,
    pub title: String,
    pub app_id: String,
    pub accept_label: Option<String>,
    pub modal: bool,
    pub multiple: bool,
    pub directory: bool,
    pub filters: Vec<PickerFilter>,
    pub current_filter: Option<PickerFilter>,
    pub choices: Vec<PickerChoice>,
    pub current_folder: Option<String>,
    pub current_name: Option<String>,
    pub current_file: Option<String>,
    /// SaveFiles: nama-nama file yang akan disimpan.
    pub files: Vec<String>,
}

#[derive(Clone, Debug)]
pub struct PickerOutcome {
    /// 0 sukses, 1 batal, 2 error (spesifikasi portal).
    pub response: u32,
    /// Path lokal terpilih (backend mengubahnya jadi file:// URI).
    pub paths: Vec<String>,
    pub choices: Vec<(String, String)>,
    pub current_filter: Option<PickerFilter>,
}

impl PickerOutcome {
    pub fn cancelled() -> Self {
        Self { response: 1, paths: Vec::new(), choices: Vec::new(), current_filter: None }
    }
}

struct Pending {
    handle: String,
    request: PickerRequest,
    tx: tokio::sync::oneshot::Sender<PickerOutcome>,
}

#[derive(Default)]
struct Inner {
    queue: VecDeque<Pending>,
    current: Option<Pending>,
}

pub struct PortalState {
    inner: Mutex<Inner>,
    app: Mutex<Option<AppHandle>>,
}

impl PortalState {
    pub fn new() -> Arc<Self> {
        Arc::new(Self { inner: Mutex::new(Inner::default()), app: Mutex::new(None) })
    }

    pub fn set_app(&self, app: AppHandle) {
        if let Ok(mut slot) = self.app.lock() {
            *slot = Some(app);
        }
    }

    fn app(&self) -> Option<AppHandle> {
        self.app.lock().ok().and_then(|slot| slot.clone())
    }

    /// Request yang sedang tampil (untuk frontend yang baru siap).
    pub fn current_request(&self) -> Option<PickerRequest> {
        self.inner
            .lock()
            .ok()
            .and_then(|inner| inner.current.as_ref().map(|p| p.request.clone()))
    }

    /// Masukkan request ke antrean; dialog berikutnya hanya tampil
    /// sesudah yang sekarang dijawab/dibatalkan.
    async fn submit(&self, handle: String, request: PickerRequest) -> PickerOutcome {
        let (tx, rx) = tokio::sync::oneshot::channel();
        let promoted = {
            let mut inner = match self.inner.lock() {
                Ok(g) => g,
                Err(_) => return PickerOutcome { response: 2, ..PickerOutcome::cancelled() },
            };
            inner.queue.push_back(Pending { handle, request, tx });
            promote(&mut inner)
        };
        if promoted {
            self.announce();
        }
        rx.await.unwrap_or(PickerOutcome { response: 2, ..PickerOutcome::cancelled() })
    }

    /// Jawaban dari frontend (command picker_respond).
    pub fn respond(&self, id: u64, outcome: PickerOutcome) -> bool {
        let (done, promoted) = {
            let mut inner = match self.inner.lock() {
                Ok(g) => g,
                Err(_) => return false,
            };
            let matches = inner.current.as_ref().map(|p| p.request.id) == Some(id);
            if !matches {
                return false;
            }
            if let Some(pending) = inner.current.take() {
                let _ = pending.tx.send(outcome);
            }
            (true, promote(&mut inner))
        };
        if promoted {
            self.announce();
        } else {
            self.maybe_hide();
        }
        done
    }

    /// Request.Close() dari portal: batalkan dialog handle itu,
    /// baik yang sedang tampil maupun yang masih antre.
    pub fn cancel_handle(&self, handle: &str) {
        let (was_current, promoted, cancelled_id) = {
            let mut inner = match self.inner.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            if inner.current.as_ref().map(|p| p.handle.as_str()) == Some(handle) {
                let pending = inner.current.take().unwrap();
                let id = pending.request.id;
                let _ = pending.tx.send(PickerOutcome::cancelled());
                (true, promote(&mut inner), Some(id))
            } else if let Some(pos) = inner.queue.iter().position(|p| p.handle == handle) {
                if let Some(pending) = inner.queue.remove(pos) {
                    let _ = pending.tx.send(PickerOutcome::cancelled());
                }
                (false, false, None)
            } else {
                (false, false, None)
            }
        };
        if was_current {
            if let (Some(app), Some(id)) = (self.app(), cancelled_id) {
                let _ = app.emit("picker-cancelled", id);
            }
            if promoted {
                self.announce();
            } else {
                self.maybe_hide();
            }
        }
    }

    /// Tampilkan jendela picker terpisah (dibuat per dialog, ditutup
    /// sesudahnya). Jendela utama Grove tidak pernah di-hide/show untuk
    /// picker: siklus hide/show jendela utama di Wayland terbukti bisa
    /// membuat jendela tidak muncul lagi. Operasi jendela dijalankan di
    /// main thread tanpa memblokir balasan D-Bus.
    fn announce(&self) {
        if let Some(app) = self.app() {
            let _ = app.emit("picker-request", ());
            let app2 = app.clone();
            let _ = app.run_on_main_thread(move || {
                if let Some(window) = app2.get_webview_window("picker") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                } else {
                    let built = tauri::WebviewWindowBuilder::new(
                        &app2,
                        "picker",
                        tauri::WebviewUrl::App("index.html?picker=1".into()),
                    )
                    .title("Grove — Choose file")
                    .inner_size(960.0, 620.0)
                    .min_inner_size(720.0, 500.0)
                    .center()
                    .resizable(true)
                    .build();
                    if let Err(e) = built {
                        eprintln!("Grove portal: jendela picker gagal dibuat: {e}");
                    }
                }
            });
        }
    }

    fn maybe_hide(&self) {
        if let Some(app) = self.app() {
            let app2 = app.clone();
            let _ = app.run_on_main_thread(move || {
                if let Some(window) = app2.get_webview_window("picker") {
                    let _ = window.destroy();
                }
            });
        }
    }
}

/// Pindahkan antrean terdepan menjadi current bila kosong.
fn promote(inner: &mut Inner) -> bool {
    if inner.current.is_none() {
        if let Some(next) = inner.queue.pop_front() {
            inner.current = Some(next);
            return true;
        }
    }
    false
}

static NEXT_ID: AtomicU64 = AtomicU64::new(1);

// ---------------------------------------------------------- options parse

fn opt_bool(options: &HashMap<String, OwnedValue>, key: &str) -> Option<bool> {
    options.get(key).and_then(|v| bool::try_from(v.clone()).ok())
}

fn opt_string(options: &HashMap<String, OwnedValue>, key: &str) -> Option<String> {
    options.get(key).and_then(|v| String::try_from(v.clone()).ok())
}

/// ay berisi path NUL-terminated.
fn bytes_to_path(bytes: &[u8]) -> Option<String> {
    let end = bytes.iter().position(|b| *b == 0).unwrap_or(bytes.len());
    let text = String::from_utf8_lossy(&bytes[..end]).into_owned();
    if text.is_empty() {
        None
    } else {
        Some(text)
    }
}

fn opt_path(options: &HashMap<String, OwnedValue>, key: &str) -> Option<String> {
    let bytes = Vec::<u8>::try_from(options.get(key)?.clone()).ok()?;
    bytes_to_path(&bytes)
}

type RawFilter = (String, Vec<(u32, String)>);

fn parse_filter(raw: RawFilter) -> PickerFilter {
    PickerFilter { name: raw.0, patterns: raw.1 }
}

fn opt_filters(options: &HashMap<String, OwnedValue>) -> Vec<PickerFilter> {
    options
        .get("filters")
        .and_then(|v| Vec::<RawFilter>::try_from(v.clone()).ok())
        .unwrap_or_default()
        .into_iter()
        .map(parse_filter)
        .collect()
}

fn opt_current_filter(options: &HashMap<String, OwnedValue>) -> Option<PickerFilter> {
    options
        .get("current_filter")
        .and_then(|v| RawFilter::try_from(v.clone()).ok())
        .map(parse_filter)
}

fn opt_choices(options: &HashMap<String, OwnedValue>) -> Vec<PickerChoice> {
    type RawChoice = (String, String, Vec<(String, String)>, String);
    options
        .get("choices")
        .and_then(|v| Vec::<RawChoice>::try_from(v.clone()).ok())
        .unwrap_or_default()
        .into_iter()
        .map(|(id, label, options, initial)| PickerChoice { id, label, options, initial })
        .collect()
}

fn opt_files(options: &HashMap<String, OwnedValue>) -> Vec<String> {
    options
        .get("files")
        .and_then(|v| Vec::<Vec<u8>>::try_from(v.clone()).ok())
        .unwrap_or_default()
        .iter()
        .filter_map(|b| bytes_to_path(b))
        .collect()
}

pub fn parse_request(
    kind: &str,
    app_id: &str,
    title: &str,
    options: &HashMap<String, OwnedValue>,
) -> PickerRequest {
    PickerRequest {
        id: NEXT_ID.fetch_add(1, Ordering::SeqCst),
        kind: kind.to_string(),
        title: title.to_string(),
        app_id: app_id.to_string(),
        accept_label: opt_string(options, "accept_label"),
        modal: opt_bool(options, "modal").unwrap_or(true),
        multiple: opt_bool(options, "multiple").unwrap_or(false),
        directory: opt_bool(options, "directory").unwrap_or(false),
        filters: opt_filters(options),
        current_filter: opt_current_filter(options),
        choices: opt_choices(options),
        current_folder: opt_path(options, "current_folder"),
        current_name: opt_string(options, "current_name"),
        current_file: opt_path(options, "current_file"),
        files: opt_files(options),
    }
}

/// Outcome → (response, results a{sv}) sesuai spesifikasi portal.
pub fn outcome_to_results(outcome: PickerOutcome) -> (u32, HashMap<String, OwnedValue>) {
    let mut results: HashMap<String, OwnedValue> = HashMap::new();
    if outcome.response != 0 {
        return (outcome.response, results);
    }
    let uris: Vec<String> = outcome
        .paths
        .iter()
        .map(|p| crate::file_uri(std::path::Path::new(p)))
        .collect();
    if let Ok(v) = OwnedValue::try_from(Value::from(uris)) {
        results.insert("uris".into(), v);
    }
    if !outcome.choices.is_empty() {
        if let Ok(v) = OwnedValue::try_from(Value::from(outcome.choices)) {
            results.insert("choices".into(), v);
        }
    }
    if let Some(filter) = outcome.current_filter {
        let raw: RawFilter = (filter.name, filter.patterns);
        if let Ok(v) = OwnedValue::try_from(Value::from(raw)) {
            results.insert("current_filter".into(), v);
        }
    }
    (0, results)
}

// ------------------------------------------------------------------- D-Bus

struct RequestIface {
    portal: Arc<PortalState>,
    handle: String,
}

#[zbus::interface(name = "org.freedesktop.impl.portal.Request")]
impl RequestIface {
    fn close(&self) {
        self.portal.cancel_handle(&self.handle);
    }
}

pub struct FileChooserIface {
    portal: Arc<PortalState>,
}

impl FileChooserIface {
    pub fn new(portal: Arc<PortalState>) -> Self {
        Self { portal }
    }

    async fn run(
        &self,
        conn: &zbus::Connection,
        handle: OwnedObjectPath,
        kind: &str,
        app_id: String,
        title: String,
        options: HashMap<String, OwnedValue>,
    ) -> (u32, HashMap<String, OwnedValue>) {
        let handle_str = handle.as_str().to_string();
        let request = parse_request(kind, &app_id, &title, &options);
        // Objek Request di path handle agar portal bisa Close().
        match conn
            .object_server()
            .at(
                handle.as_str(),
                RequestIface { portal: self.portal.clone(), handle: handle_str.clone() },
            )
            .await
        {
            Ok(true) => {}
            Ok(false) => eprintln!("Grove portal: objek Request {handle_str} sudah terdaftar"),
            Err(e) => eprintln!("Grove portal: objek Request {handle_str} gagal didaftarkan: {e}"),
        }
        let outcome = self.portal.submit(handle_str, request).await;
        let _ = conn
            .object_server()
            .remove::<RequestIface, _>(handle.as_str())
            .await;
        outcome_to_results(outcome)
    }
}

#[zbus::interface(name = "org.freedesktop.impl.portal.FileChooser")]
impl FileChooserIface {
    async fn open_file(
        &self,
        #[zbus(connection)] conn: &zbus::Connection,
        handle: OwnedObjectPath,
        app_id: String,
        _parent_window: String,
        title: String,
        options: HashMap<String, OwnedValue>,
    ) -> (u32, HashMap<String, OwnedValue>) {
        self.run(conn, handle, "open", app_id, title, options).await
    }

    async fn save_file(
        &self,
        #[zbus(connection)] conn: &zbus::Connection,
        handle: OwnedObjectPath,
        app_id: String,
        _parent_window: String,
        title: String,
        options: HashMap<String, OwnedValue>,
    ) -> (u32, HashMap<String, OwnedValue>) {
        self.run(conn, handle, "save", app_id, title, options).await
    }

    async fn save_files(
        &self,
        #[zbus(connection)] conn: &zbus::Connection,
        handle: OwnedObjectPath,
        app_id: String,
        _parent_window: String,
        title: String,
        options: HashMap<String, OwnedValue>,
    ) -> (u32, HashMap<String, OwnedValue>) {
        self.run(conn, handle, "save-files", app_id, title, options).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn owned<T: Into<Value<'static>>>(v: T) -> OwnedValue {
        OwnedValue::try_from(v.into()).unwrap()
    }

    #[test]
    fn parse_open_options() {
        let mut options: HashMap<String, OwnedValue> = HashMap::new();
        options.insert("multiple".into(), owned(true));
        options.insert("directory".into(), owned(false));
        options.insert("accept_label".into(), owned("Pilih"));
        let mut folder = b"/home/user/Downloads".to_vec();
        folder.push(0);
        options.insert("current_folder".into(), owned(folder));
        let filters: Vec<RawFilter> = vec![
            ("Images".into(), vec![(0, "*.png".into()), (1, "image/jpeg".into())]),
            ("All files".into(), vec![(0, "*".into())]),
        ];
        options.insert("filters".into(), owned(filters));
        options.insert(
            "current_filter".into(),
            owned(("Images".to_string(), vec![(0u32, "*.png".to_string())])),
        );
        let choices: Vec<(String, String, Vec<(String, String)>, String)> = vec![
            ("readonly".into(), "Read only".into(), vec![], "false".into()),
            (
                "encoding".into(),
                "Encoding".into(),
                vec![("utf8".into(), "UTF-8".into()), ("latin1".into(), "Latin-1".into())],
                "utf8".into(),
            ),
        ];
        options.insert("choices".into(), owned(choices));

        let req = parse_request("open", "org.example.App", "Open", &options);
        assert!(req.multiple);
        assert!(!req.directory);
        assert!(req.modal, "modal default true");
        assert_eq!(req.accept_label.as_deref(), Some("Pilih"));
        assert_eq!(req.current_folder.as_deref(), Some("/home/user/Downloads"));
        assert_eq!(req.filters.len(), 2);
        assert_eq!(req.filters[0].patterns[1], (1, "image/jpeg".into()));
        assert_eq!(req.current_filter.unwrap().name, "Images");
        assert_eq!(req.choices.len(), 2);
        assert!(req.choices[0].options.is_empty(), "checkbox");
        assert_eq!(req.choices[1].initial, "utf8");
    }

    #[test]
    fn parse_save_files_names() {
        let mut options: HashMap<String, OwnedValue> = HashMap::new();
        let mut a = b"laporan.pdf".to_vec();
        a.push(0);
        let mut b = b"data.csv".to_vec();
        b.push(0);
        options.insert("files".into(), owned(vec![a, b]));
        options.insert("current_name".into(), owned("baru.txt"));
        let req = parse_request("save-files", "", "Save", &options);
        assert_eq!(req.files, vec!["laporan.pdf", "data.csv"]);
        assert_eq!(req.current_name.as_deref(), Some("baru.txt"));
        // current_folder kosong/invalid tidak membuat panic.
        let mut bad: HashMap<String, OwnedValue> = HashMap::new();
        bad.insert("current_folder".into(), owned(vec![0u8]));
        assert_eq!(parse_request("open", "", "", &bad).current_folder, None);
    }

    #[test]
    fn outcome_results_mapping() {
        let (response, results) = outcome_to_results(PickerOutcome {
            response: 0,
            paths: vec!["/home/user/a b.txt".into()],
            choices: vec![("readonly".into(), "true".into())],
            current_filter: Some(PickerFilter {
                name: "Images".into(),
                patterns: vec![(0, "*.png".into())],
            }),
        });
        assert_eq!(response, 0);
        let uris = Vec::<String>::try_from(results["uris"].clone()).unwrap();
        assert_eq!(uris, vec!["file:///home/user/a%20b.txt"]);
        let choices = Vec::<(String, String)>::try_from(results["choices"].clone()).unwrap();
        assert_eq!(choices, vec![("readonly".into(), "true".into())]);
        let filter = RawFilter::try_from(results["current_filter"].clone()).unwrap();
        assert_eq!(filter.0, "Images");

        let (response, results) = outcome_to_results(PickerOutcome::cancelled());
        assert_eq!(response, 1);
        assert!(results.is_empty());
    }
}
