# Grove

[English](README.md) · [Bahasa Indonesia](README.id.md)

File manager native Linux (Rust + Tauri 2, UI vanilla HTML/CSS/JS tanpa npm/CDN),
desain mengikuti referensi Grove (sidebar Library/Favorites/Locations, grid/list,
panel Details, tema dark/light/system hijau teal). Versi 1.4.1 (badge git async, tanpa frame hitch) di atas 1.4.0 (paket visual: aksen, kepadatan, rubber band, skeleton, drag ghost, empty state) di atas 1.3.3 (polling/timer hemat) dan 1.3.1 (optimasi memori idle) di atas 1.3.0 "developer": panel Git penuh, deteksi project + run dengan
panel Output, badge & clean folder build, code search ripgrep, smart
folders, aturan otomatis, dan pratinjau .env tersensor. Di atas v1.2
"cepat & media" (virtual scrolling, thumbnail cache, column/gallery,
arsip tanpa extract, duplicate/largest finder, tools gambar/video).

## Fitur

- **Tabs & navigasi**: tabs multi-folder persisten (Ctrl+T/W/Tab, Alt+1..9, klik
  tengah, klik kanan tab), path bar editable Ctrl+L + autocomplete, dual pane F3
  (F5 copy / F6 move antar pane, divider bisa digeser), bookmarks custom
  (Ctrl+D), auto-refresh polling, sidebar toggle selalu di topbar + Ctrl+B.
- **Preview & info**: Quick Look Space (gambar/video/audio/teks/Markdown/PDF/
  folder, panah kiri-kanan), Properties Ctrl+I (MIME, ukuran rekursif folder,
  permissions rwx bisa chmod, symlink target, SHA-256), Open With dari file
  `.desktop` + set default via xdg-mime, Details+ (ukuran folder, MIME,
  permissions, badge symlink & git).
- **Operasi file**: compress ZIP (via 7z) / extract zip-tar-7z-rar dengan cek
  konflik, bulk rename berpola + preview, undo Ctrl+Z (stack 30), dialog konflik
  Replace/Skip/Keep both, progress transfer async + cancel, New
  folder/text/Markdown/custom, create symlink, drag internal antar
  folder/tab/bookmark/pane (Ctrl=copy), clipboard sistem Wayland
  (`x-special/gnome-copied-files`), Open Terminal Here, Open in VS Code (bila
  ada), Run executable dengan konfirmasi.
- **Search & organisasi**: search nama + isi file teks, filter chip kategori/
  ukuran/tanggal, group by type/date/size, zoom ikon Ctrl++/−/0 + slider, kolom
  list bisa di-resize + kolom Permissions/Owner opsional, Select by
  pattern/type/invert, Tags view di sidebar (rename/hapus global), disk usage
  dialog dari Storage, eject mount (udisksctl), git badge branch + dirty.
- **Pengaturan**: Settings Ctrl+, (tema dark/light/system, bahasa
  English/Indonesia, default view, ukuran ikon, show hidden, confirm trash,
  single-click open, restore tabs), command palette Ctrl+Shift+P, shortcuts
  ?/F1, toast notifikasi, Trash Restore All/Empty, Recent Clear history.
- **Cepat & media (v1.2)**: virtual scrolling grid/list (folder 5.000+ item,
  DOM hanya baris terlihat), lazy thumbnail antrean maks 4, thumbnail cache
  `~/.cache/grove/thumbs/` maks 200 MB LRU (gambar downscale, video via ffmpeg
  + badge durasi, PDF via pdftoppm; clear di Settings), view Columns (Miller)
  dan Gallery (pratinjau besar + strip) selain Grid/List (Ctrl+1..4), jelajah
  arsip zip/7z/tar tanpa extract (preview + extract item terpilih, anti path
  traversal), Find duplicates (hash bertahap, centang lalu trash + undo) dan
  Largest files, tools gambar (convert PNG/JPG/WebP, resize, rotate, compress
  via ImageMagick) dan video (compress 720p/480p, vertikal 9:16 1080x1920,
  extract MP3, GIF, frame PNG via ffmpeg, progress + cancel), Connect phone
  (MTP gvfs), Connect to server SMB/WebDAV/FTP/SFTP (gio mount, password tidak
  disimpan; backend gvfs-smb/gvfs-mtp/gvfs-dnssd perlu dipasang via pacman bila
  belum ada), Share on local network (HTTP sementara read-only + QR qrencode),
  bahasa Indonesia 100% string UI, view/sort/zoom diingat per folder, animasi
  transisi (bisa dimatikan).
- **Developer (v1.3)**: panel Git Ctrl+Shift+G (status porcelain v2,
  diff berwarna, stage/unstage/discard, commit dengan cek identitas,
  branch/checkout/buat branch, log 30 + diff commit, pull/push async
  `GIT_TERMINAL_PROMPT=0` — kredensial dari helper/SSH sistem, Grove tidak
  meminta/menyimpan password; semua operasi hanya atas klik), deteksi
  project Rust/Node (pm dari lockfile + scripts)/Python/Godot/Go/Java/
  Composer/Ruby/Makefile dengan chip + tombol Run/Build/Test dan panel
  Output streaming (Stop membunuh process group, PATH memuat nvm node +
  ~/.cargo/bin + ~/.local/bin; perintah dibangun backend dari deteksi,
  bukan input bebas), badge ukuran folder build (node_modules/target/.next/
  dist/build/.venv/__pycache__/.gradle/vendor/.godot) + dialog Clean build
  folders (Move to Trash + undo; folder build ter-track git tidak bisa
  dipilih), Code search Ctrl+Shift+F via ripgrep (hormati .gitignore,
  case/whole word/regex, preset TODO/FIXME/HACK/XXX, file rahasia
  dikecualikan), Smart Folders di sidebar (simpan pencarian: ekstensi/
  kategori/kata kunci/isi/ukuran/umur/tag; contoh bawaan PDFs, Videos this
  week, Files over 500 MB), Automation rules di Settings (pantau folder
  selama Grove terbuka, file stabil >5 dtk; move/copy/tag/rename, log +
  undo per entri, Run now dengan preview; default OFF, tujuan di dalam
  folder pantau ditolak), file rahasia (.env*, *.pem, *.key, id_rsa*,
  credentials*) pratinjaunya tersensor (Copy variable names, Reveal hanya
  setelah konfirmasi eksplisit per file per sesi; search isi
  mengecualikannya).
- Trash freedesktop (restore dari `.trashinfo`, Empty tahan read-only), Recent,
  Starred, ikon folder satu warna hijau Grove, nama folder prioritas atas
  badge git.
- Config persisten di `~/.config/grove/config.json`.

## Shortcut utama

Ctrl+T/W/Tab tabs · Ctrl+L path bar · F3 dual pane · F5/F6 copy/move antar pane ·
Ctrl+D bookmark · Space Quick Look · Ctrl+I properties · Ctrl+Z undo ·
Ctrl+K search · Ctrl+B sidebar · Ctrl+, settings · Ctrl+Shift+P command palette ·
?/F1 shortcuts · Ctrl+Shift+N new folder · F2 rename · Delete trash ·
Ctrl+H hidden · Ctrl++/−/0 zoom · Ctrl+1..4 Grid/List/Columns/Gallery ·
Ctrl+Shift+G panel Git · Ctrl+Shift+F code search.

## Build (di laptop)

```sh
export PATH="$HOME/.cargo/bin:$PATH"
cd src-tauri && cargo tauri build --no-bundle
# binary: src-tauri/target/release/grove
cargo test --lib   # unit test backend
```

Jangan `cargo build` biasa — frontend tidak tersemat (layar putih localhost:1420).
Pasang tanpa sudo: binary ke `~/.local/bin/grove`, `assets/grove.desktop` ke
`~/.local/share/applications/`, `assets/grove.png` ke `~/.local/share/icons/`.
Tool sistem yang dipakai bila ada: ffmpeg/ffprobe, pdftoppm, ImageMagick,
qrencode, gio/gvfs, 7z/unzip/tar/unrar, wl-copy/wl-paste, git, ripgrep (rg),
xdg-mime, udisksctl, kitty/alacritty/dll untuk terminal.

## Performa & memori idle (v1.3.1)

- Renderer WebKitGTK memakai fallback SHM (`WEBKIT_DISABLE_DMABUF_RENDERER=1`,
  hanya bila env belum diatur user) — di Vega 3 ini memangkas ±48 MiB PSS
  WebProcess. `MALLOC_ARENA_MAX=2` membatasi arena glibc.
- Toggle Settings "Reduce memory when idle" (default ON; renderer ringan
  berlaku penuh setelah restart). Setelah 60 dtk tanpa interaksi atau jendela
  hidden: cache thumbnail di luar viewport, log/diff/smart/build-size cache
  dilepas dan backend memanggil `malloc_trim`.
- Cap cache frontend: thumbnail 600, registry entri 8.000, scroll memory 100,
  log Output 2.000 baris/tab. Thumbnail disk 256px (sebelumnya 320px).
- Polling auto-refresh berhenti saat hidden, 2→10 dtk saat tidak fokus;
  status Git hanya di-refresh saat panel Git terbuka.

## Performa polling & timer (v1.3.3)

- Polling `dir_signature` (2 dtk) hanya jalan saat jendela fokus dan belum
  idle-trim; saat tidak fokus/idle nol panggilan, perubahan eksternal
  ditangkap refresh sekali saat window focus / aktivitas pertama.
- `dir_signature` dipangkas: satu lstat per entri (jenis dari
  `DirEntry::file_type()`), tanpa alokasi String/sort — hash per entri
  digabung komutatif. Folder 5.000 file di laptop: ±25 ms → ±11 ms per
  panggilan (CPU polling fokus ±1,3% → ±0,6% satu core; tidak fokus ~0).
- Interval automation hanya hidup bila ada rule enabled
  (`syncAutomationTimer`); idle trim single-shot `setTimeout` 60 dtk
  (bukan interval 15 dtk) — setelah trim tidak ada timer yang bangun
  sampai aktivitas berikutnya.
- Uji: `node tests/timer-harness.mjs` (polling blur/idle, focus refresh
  sekali, automation timer on/off, idle single-shot) dan
  `node tests/menu-harness.mjs`.

## Uji dropdown/menu (v1.3.2)

`node tests/menu-harness.mjs` — headless Chrome + mock Tauri invoke yang
mengklik semua dropdown klik-kiri (New/Sort/Select/menu .../Details/project
actions), konteks menu + submenu, dan select native dialog; keluar non-nol
bila ada yang gagal. Override Chrome dengan `CHROME=/path/ke/chrome`.

## Visual (v1.4.0)

- **Warna aksen** di Settings: Grove (bawaan), Teal, Biru, Ungu, Oranye,
  Merah — hanya aksen UI (seleksi, tombol primer, tab aktif, fokus, logo);
  folder tetap satu warna hijau Grove. Persisten, live-apply.
- **Kepadatan** Lega/Rapat di Settings: rapat memadatkan grid (kolom lebih
  banyak), list (baris 36px), sidebar (212px), topbar/header/status bar;
  nama file tetap terbaca. Persisten, live-apply.
- **Seleksi kotak seret** (rubber band) di area kosong grid/list kedua pane:
  Ctrl menambah, Esc membatalkan, status bar update live, auto-scroll di
  tepi. Item yang pernah tersentuh selama seret tetap terpilih (akumulasi
  virtual scrolling); yang belum masuk viewport tidak ikut.
- **Skeleton thumbnail**: placeholder shimmer saat thumbnail belum termuat,
  fade-in saat masuk; shimmer berhenti saat animasi dimatikan,
  `prefers-reduced-motion`, jendela hidden, atau idle-trim (tidak membakar
  CPU idle). Transisi panel Details/Git halus.
- **Drag ghost**: kartu ikon+nama (atau nama pertama + jumlah item) mengikuti
  kursor drag internal, sumber meredup, folder/tab/bookmark tujuan menyala,
  indikator Copy/Move (Ctrl) dengan ikon.
- **Empty state**: ilustrasi daun Grove per konteks (folder kosong, search
  tanpa hasil, Trash/Recent/Starred/smart/tag kosong) + aksi relevan
  (New folder, Clear search, Edit smart folder, Open Home).
- Uji: `node tests/visual-harness.mjs` (aksen/kepadatan persisten, rubber
  band grid/list/Ctrl/Esc, skeleton, drag ghost, empty state + aksi),
  selain `menu-harness.mjs` dan `timer-harness.mjs`.

## Frame hitch folder repo (v1.4.1)
- `list_dir`/`stat_paths` async (spawn_blocking), tidak lagi membekukan
  webview dari main thread.
- Badge branch tampil langsung dari `.git/HEAD`; titik dirty menyusul lewat
  command `git_badges` (git status paralel maks 4, cache index-mtime),
  ditambal di tempat tanpa render ulang. Token navigasi membatalkan hasil
  async folder lama; scheduleV13 jalan sesudah paint pertama.
- Ukur fixture 12 repo: list_dir lama median 73 ms -> baru 1 ms; badge
  lengkap median 20 ms sesudahnya.

## Integrasi file manager default (v1.4.2)
- Argumen CLI: `grove [path|file://URI ...]` — folder dibuka langsung, file
  ditampilkan terseleksi di folder induknya, arsip zip/7z/tar/rar masuk
  jelajah arsip, banyak target jadi tab, path tidak ada dilaporkan jelas.
  `--help`/`--version` tersedia.
- Single-instance via D-Bus `io.github.zulian026.Grove`: invocation kedua
  (termasuk `xdg-open`) meneruskan target ke jendela yang sudah jalan.
- Service `org.freedesktop.FileManager1` (`ShowFolders`, `ShowItems`,
  `ShowItemProperties`) untuk tombol "Show in Folder" browser/aplikasi lain;
  aktivasi lewat `grove --dbus-service`. Bila nama sedang dipegang file
  manager lain (mis. Nautilus), Grove menunggu dan mengambil alih begitu
  bebas — tidak merebut paksa.
- `assets/grove.desktop` kini `Exec=grove %U` + MimeType folder dan arsip
  yang bisa dijelajahi. `install.sh` menulis Exec absolut (GIO menyembunyikan
  aplikasi yang binary-nya tidak ada di PATH sesi), memasang override
  service ke `~/.local/share/dbus-1/services/`, dan hanya mengubah default
  bila diberi flag eksplisit `./install.sh --set-default`.

## Dialog Open/Save portal FileChooser (v1.5.0, UI floating v1.5.1)
- Dialog pilih file/folder aplikasi lain (download, Save As, Upload)
  diatur xdg-desktop-portal, bukan MIME/FileManager1. Grove kini backend
  `org.freedesktop.impl.portal.FileChooser`
  (`org.freedesktop.impl.portal.desktop.grove`): `OpenFile` (multiple,
  directory, filters, choices, current_folder), `SaveFile` (nama bisa
  diedit, konfirmasi timpa), `SaveFiles` (pilih folder tujuan, konfirmasi
  konflik), `Request.Close` membatalkan, antrean FIFO untuk request
  bersamaan. UI picker seperti Grove utama: sidebar
  Library/Favorites/Locations, topbar breadcrumb + search, grid folder
  hijau/list, status bar, footer dialog; tema/aksen/kepadatan mengikuti
  config, bahasa English/Indonesia; Esc batal, Enter konfirmasi,
  Ctrl+L path, panah navigasi grid/list.
- Jendela picker floating 960x620 berjudul `Grove — <judul dialog>`
  (jendela utama tetap "Grove" tiled). Di niri, `--set-default`
  menambahkan window-rule berikut ke file rules niri (backup sekali);
  di sway/Hyprland tambahkan rule floating setara dengan app-id dan
  awalan judul yang sama:

  ```kdl
  window-rule {
      match app-id="grove" title=r#"^Grove — "#
      open-floating true
      default-column-width { fixed 960; }
      default-window-height { fixed 620; }
  }
  ```
- `assets/grove.portal` + service aktivasi `grove --portal-service`.
  `install.sh` memasang keduanya ke
  `~/.local/share/xdg-desktop-portal/portals/` dan
  `~/.local/share/dbus-1/services/`; hanya dengan flag eksplisit
  `--set-default` ia menulis
  `~/.config/xdg-desktop-portal/niri-portals.conf`
  (`org.freedesktop.impl.portal.FileChooser=grove;`, baris preferred lain
  dipertahankan, config lama di-backup sekali) lalu me-restart service
  portal user. Catatan: sebagian aplikasi (terutama browser Chromium)
  hanya memakai portal bila diarahkan; selebihnya tetap dialog GTK
  bawaannya.
- Uji: `node tests/picker-harness.mjs` (open/filter/choices/directory/
  multiple/save/timpa/save-files/Esc).

## Drive HDD/removable (v1.6.0)

- Sidebar LOKASI menampilkan partisi HDD/SSD internal dan drive removable,
  termasuk yang **belum ter-mount** dan tidak ada di `/etc/fstab` (sebelumnya
  partisi seperti itu tidak pernah tampil). Label, ukuran, status mount, dan
  ruang bebas ditampilkan; partisi sistem (EFI, MSR, swap, recovery,
  root/home) tetap disembunyikan.
- Klik drive belum mount untuk me-mount via udisks2/polkit (tanpa sudo) lalu
  langsung membuka isinya; klik kanan untuk Buka, Buka di pane 2,
  Mount/Unmount, Eject (removable), Salin path, dan Properti. Unmount drive
  yang sedang dibuka tab memindahkan tab ke Beranda.
- Locations di picker portal menampilkan drive yang sama dan bisa me-mount
  dari dialog.
- Sampah di drive lain mengikuti freedesktop: masuk `<mount>/.Trash-<uid>`
  dengan `Path=` relatif terhadap mount, tampil/ter-restore/terkosongkan
  bersama sampah home, dan fallback ke sampah home bila folder itu tidak
  bisa dibuat.
- Perubahan drive terdeteksi otomatis saat jendela fokus; polling tetap
  berhenti saat hidden/tidak fokus/idle.
- Settings "Mount drive internal saat Grove dibuka" default **mati** —
  Grove tidak pernah mount diam-diam tanpa pilihan itu.
- Catatan izin: udisks memperlakukan partisi internal sebagai device sistem
  (`filesystem-mount-system`, `auth_admin_keep`), jadi mount butuh agen
  polkit atau aturan sekali jalan di
  `/etc/polkit-1/rules.d/49-grove-mount-internal.rules`; Grove menampilkan
  perintah persisnya saat mount ditolak.
- Uji: `node tests/drives-harness.mjs` dan `node tests/picker-harness.mjs`.
