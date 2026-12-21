# Changelog

All notable changes to Grove are documented here. Versions before 1.4.1 were
developed locally and are summarized from the project notes; 1.4.1 is the
first public release on GitHub.

## [1.6.3] - 2026-12-21

### Fixed
- Image thumbnails showed a small broken-image question-mark icon
  instead of the picture (e.g. a folder of PNG screenshots), even
  though the thumbnail cache was generated correctly: the frontend
  loaded cache files through the asset protocol and the `<img>` failed
  with no fallback. Thumbnails are now delivered to the frontend as
  data URLs, image previews (Details/Gallery/Quick Look/columns/
  picker/SVG/QR) fall back to a backend data URL when the asset load
  fails, a failed thumbnail shows a proper image icon and is retried
  when the folder is reopened instead of being cached as broken
  forever, and a corrupt thumbnail cache file is regenerated.

## [1.6.2] - 2026-12-21

### Fixed
- Grove could not be reopened after closing its main window while the
  D-Bus/portal service process stayed alive (regression from 1.6.1
  keeping the service running): the main window is destroyed on close,
  later launches were forwarded by single-instance to the windowless
  service, and the raise handler only showed an existing window, so
  clicking the launcher did nothing. The main window is now recreated
  on demand (plain launch, path argument, ShowFolders/ShowItems), and
  a show request arriving before the app is ready during cold D-Bus
  activation no longer gets hidden by service-mode startup.

## [1.6.1] - 2026-12-21

### Fixed
- Portal FileChooser dialog could fail to appear and leave the calling
  app (e.g. Brave download) frozen waiting forever. Root cause: the
  D-Bus portal name is registered before the Tauri app is ready, so a
  request arriving during cold activation (first download while Grove
  was not running) never created a picker window, and the stuck
  request blocked the FIFO queue for every later dialog. Requests are
  now replayed when the app becomes ready.
- Closing the picker window from outside (compositor close button /
  Mod+Q) now cancels the request and advances the queue instead of
  hanging. A watchdog also resolves any request whose window never
  appears or disappears (cancelled/error response), window-creation
  failures return an error response, and closing the main window in
  D-Bus service mode no longer exits the service. Portal requests are
  logged to the journal (id, kind, app, response).

## [1.6.0] - 2026-12-20

### Added
- Internal HDD/SSD and removable drives in the Locations sidebar — also
  when they are **not mounted** and not in `/etc/fstab` (previously such
  partitions never appeared). Each drive shows its label (or
  "118 GB Volume" when unlabeled), size, mounted state, and free space
  when mounted. System partitions (EFI, MSR, swap, recovery, root/home)
  stay hidden.
- Click an unmounted drive to mount it via udisks2/polkit (no sudo) and
  open it immediately; right-click for Open, Open in pane 2,
  Mount/Unmount, Eject (removable), Copy path, and Properties
  (device, filesystem, model, HDD/SSD, free/total). Unmounting a drive
  that a tab is showing moves the tab back to Home. Busy/unauthorized
  failures show a human-readable message.
- The portal picker Locations list shows the same drives and can mount
  them from the dialog.
- Trash on other drives follows the freedesktop spec: items go to
  `<mount>/.Trash-<uid>` with a mount-relative `Path=`, are listed,
  restored, and emptied together with the home trash, and fall back to
  the home trash when the drive trash cannot be created.
- Drive changes (plugged, removed, mounted elsewhere) are picked up
  automatically while the window is focused; polling still stops when
  hidden, unfocused, or idle-trimmed.
- Settings: "Mount internal drives on start" (default **off** — Grove
  never mounts anything silently without that opt-in).

## [1.5.1] - 2026-12-20

### Changed
- Portal picker redesigned to look like Grove itself: sidebar
  (Library Home/Recent/Starred, Favorites incl. bookmarks, Locations),
  breadcrumb topbar with back/up, search, grid/list toggle, green-folder
  grid with thumbnails, status bar, and a dialog footer (save name,
  filters, choices, Cancel/accept). Theme, accent, and density follow
  the Grove config. Keyboard: arrows in grid/list, Home/End, Backspace
  up, Alt+Left back, Ctrl+L path edit, type-ahead search.
- The picker window is now a floating 960x620 dialog titled
  `Grove — <dialog title>` (the main window stays `Grove`, tiled).
  `install.sh --set-default` appends the matching niri window-rule
  (`open-floating`, fixed 960x620) to the user's niri rules file with a
  one-time backup; without the flag no compositor config is touched.
  README documents the equivalent sway/Hyprland rule.

## [1.5.0] - 2026-12-20

### Added
- xdg-desktop-portal FileChooser backend
  (`org.freedesktop.impl.portal.FileChooser` on
  `org.freedesktop.impl.portal.desktop.grove`): Open/Save/Upload dialogs
  from other apps can now use Grove. `OpenFile` (multiple, directory,
  filters, choices, current folder), `SaveFile` (editable name, overwrite
  confirmation), and `SaveFiles` (choose destination folder, conflict
  confirmation), with the portal `Request.Close` cancellation and a FIFO
  queue for concurrent requests. The picker reuses Grove's theme/accent,
  places sidebar, search, and English/Indonesian UI.
- `assets/grove.portal` and the backend D-Bus activation service
  (`grove --portal-service`). `install.sh` installs both; only with the
  explicit `--set-default` flag does it also write
  `~/.config/xdg-desktop-portal/niri-portals.conf` (preserving other
  preferred lines, backing up the old config once) and restart the user
  portal service. Note: some apps (notably Chromium-based browsers) only
  use the portal when configured to; others keep their built-in GTK
  dialog regardless of the backend.

## [1.4.2] - 2026-12-20

### Added
- Default file manager integration: CLI arguments (`grove [path|file://URI
  ...]`, `--help`, `--version`) — folders open directly, files are revealed
  selected in their parent, archives open in the archive browser, multiple
  targets open as tabs, missing paths report a clear error.
- Single-instance forwarding over D-Bus (`io.github.zulian026.Grove`):
  `xdg-open` and later invocations reuse the running window.
- `org.freedesktop.FileManager1` service (`ShowFolders`, `ShowItems`,
  `ShowItemProperties`) for "Show in Folder" from browsers and other apps,
  with `--dbus-service` activation and automatic takeover when the name is
  released by another file manager (never stolen).
- Desktop entry now uses `Exec=grove %U` and declares the archive MIME
  types Grove can browse; `install.sh` writes an absolute `Exec` path
  (GIO hides apps whose binary is not in the session `PATH`), installs the
  FileManager1 service override, and only changes defaults with an explicit
  `--set-default` flag.

## [1.4.1] - 2026-12-19

### Fixed
- Frame hitch when opening a folder full of Git repositories: directory
  listing is now async (`spawn_blocking`) instead of blocking the webview,
  branch badges render immediately from `.git/HEAD`, and dirty dots fill in
  asynchronously (parallel `git status`, max 4) without re-render or layout
  shift. A navigation token cancels stale async results. Measured on a
  12-repository fixture: 73 ms → 1 ms to first render.

## [1.4.0] - 2026-12-19

### Added
- Six UI accent colors and comfortable/compact density in Settings
  (persistent, live-apply; folders stay Grove green).
- Rubber-band drag selection in grid/list, both panes (`Ctrl` adds, `Esc`
  cancels, live status count, edge auto-scroll).
- Thumbnail skeleton shimmer with fade-in; panel transitions. Animation
  stops on reduced-motion, hidden window, and idle trim.
- Informative drag ghost (name + item count), drop-target highlighting,
  Copy/Move indicator.
- Illustrated empty states per context (folder, search, Trash, Recent,
  Starred, Smart Folder, tag) with relevant actions.

## [1.3.3] - 2026-12-19

### Changed
- Directory polling only runs while the window is focused and not
  idle-trimmed; focus triggers exactly one refresh.
- `dir_signature` slimmed to one `lstat` per entry with commutative hashing
  (5,000-file folder: ~25 ms → ~11 ms per check).
- Automation timer only exists while a rule is enabled; idle trim is a
  single-shot 60 s timeout instead of a repeating interval.

## [1.3.2] - 2026-12-19

### Fixed
- All left-click dropdowns (New, Sort, Select, overflow menus, Details,
  project actions) opened and instantly closed because the opening click
  bubbled to the document handler. Menus now toggle correctly, support
  keyboard navigation, and surface action errors as toasts. Added a
  headless-Chrome menu harness (38 checks).

## [1.3.1] - 2026-12-19

### Changed
- Idle memory optimization: WebKitGTK SHM renderer fallback
  (`WEBKIT_DISABLE_DMABUF_RENDERER=1` when unset), `MALLOC_ARENA_MAX=2`,
  idle cache trimming after 60 s, frontend cache caps, smaller thumbnails.
  Measured idle PSS down 15–19% (≈308 → ≈263 MiB small folder), CPU idle 0%.

## [1.3.0] - 2026-12-19

### Added
- Git panel: status, colored diffs, stage/unstage/discard, commit, branches,
  log, pull/push on click only (no password handling).
- Project detection and Run/Build/Test with streaming Output panel.
- Build-folder size badges and clean-to-Trash with undo.
- Code search via ripgrep with TODO/FIXME presets.
- Smart Folders, automation rules (off by default, log + undo).
- Masked previews for secret files (`.env`, keys, credentials).

## [1.2.0] - 2026-12-18

### Added
- Virtual scrolling, lazy thumbnails with 200 MB LRU disk cache (image,
  video, PDF), Columns and Gallery views.
- Archive browsing without extraction; duplicate and largest-file finders.
- Image and video tools; connect to phone/server via gvfs; share on local
  network with QR code.
- Full Indonesian UI translation; per-folder view preferences.

## [1.1.1] - 2026-12-18

### Fixed
- Long Git branch badges no longer swallow folder names in list/grid.
- Empty Trash processes every item, tolerates read-only trees, and reports
  per-item failures instead of stopping at the first error.

## [1.1.0] - 2026-12-18

### Added
- Persistent tabs, editable path bar, dual pane, bookmarks, auto-refresh.
- Quick Look, Properties (chmod, SHA-256), Open With.
- Compress/extract, bulk rename, undo, conflict dialog, transfer progress,
  symlinks, Wayland clipboard, Open Terminal Here.
- Content search with filters, group by, icon zoom, resizable columns,
  select by pattern, Tags view, disk usage, eject, Git badges.
- Settings, command palette, shortcut help, toasts.

## [1.0.1] - 2026-12-18

### Fixed
- Sidebar toggle moved to the topbar so a hidden sidebar can always be
  restored (`Ctrl+B`); persisted hidden state no longer traps the user.
- All folders use a single Grove green instead of per-name colors.

## [1.0.0] - 2026-12-18

### Added
- Initial release: sidebar (Library/Favorites/Locations, real storage),
  breadcrumb navigation, grid/list views, Details panel, real thumbnails,
  recursive search, freedesktop Trash/Recent/Starred, rename/cut/copy/paste,
  dark/light themes.
