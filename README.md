<div align="center">

<img src="assets/grove.png" alt="Grove logo" width="96" height="96">

# Grove

**A fast, lightweight native Linux file manager — Rust + Tauri 2, no Electron, no npm.**

[![Rust](https://img.shields.io/badge/Rust-stable-orange?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![Platform](https://img.shields.io/badge/Platform-Linux-blue?logo=linux&logoColor=white)](#installation)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Version](https://img.shields.io/badge/Version-1.5.1-brightgreen)](CHANGELOG.md)
[![CI](https://github.com/zulian026/Grove-File-Manager/actions/workflows/ci.yml/badge.svg)](https://github.com/zulian026/Grove-File-Manager/actions/workflows/ci.yml)

[English](README.md) · [Bahasa Indonesia](README.id.md)

<img src="docs/screenshots/grove-dark.png" alt="Grove main window, dark theme, grid view" width="860">

</div>

Grove is a desktop file manager for Linux built with a Rust backend and a
dependency-free vanilla HTML/CSS/JS frontend rendered by the system
WebKitGTK. It was designed to stay responsive on modest hardware — it is
developed and measured on a 2-core laptop with 6 GB of RAM — while covering
the workflows of a developer who also manages media: tabs, dual pane, Git
panel, project detection, archive browsing, image/video tools, and a
privacy-conscious preview for secret files. The interface is available in
English and Indonesian.

## Screenshots

| Accent colors | Compact density |
| --- | --- |
| <img src="docs/screenshots/grove-accent-blue.png" alt="Blue accent theme; folders stay Grove green" width="420"> | <img src="docs/screenshots/grove-compact.png" alt="Compact density layout" width="420"> |
| **Rubber-band selection** | **Empty states** |
| <img src="docs/screenshots/grove-rubber-band.png" alt="Drag selection in grid view" width="420"> | <img src="docs/screenshots/grove-empty-state.png" alt="Empty folder state with actions" width="420"> |

## Features

### File management

- Tabs with per-tab history, editable path bar with autocomplete (`Ctrl+L`),
  dual pane (`F3`, `F5`/`F6` copy/move between panes), bookmarks (`Ctrl+D`)
- Grid, List, Columns (Miller), and Gallery views (`Ctrl+1`–`4`) with
  virtual scrolling — folders with 5,000+ items render only visible rows
- Rubber-band drag selection, `Ctrl`/`Shift` selection, select by
  pattern/type, group by type/date/size, per-folder view preferences
- Cut/copy/paste with conflict dialog (Replace / Skip / Keep both), duplicate,
  bulk rename with preview, undo (`Ctrl+Z`), drag & drop between
  folders/tabs/bookmarks/panes, Wayland clipboard integration
- Internal HDD/SSD and removable drives in Locations, **including
  unmounted partitions** (no fstab entry needed): click to mount via
  udisks2/polkit and open, right-click to unmount/eject/properties;
  the portal picker can mount them too, and Trash on other drives uses
  the freedesktop `.Trash-<uid>` folder on that drive. Note: udisks
  treats internal partitions as system devices
  (`filesystem-mount-system`, `auth_admin_keep`), so mounting one needs
  a polkit agent — or a one-time rule in
  `/etc/polkit-1/rules.d/49-grove-mount-internal.rules` returning
  `polkit.Result.YES` for that action for your user; Grove shows the
  exact command when a mount is refused
- Freedesktop Trash with restore and read-only-tolerant emptying, Recent,
  Starred, tags with a Tags view, Smart Folders (saved searches)
- Recursive search by name and file contents with category/size/date filters
- Compress to ZIP and extract zip/tar/7z/rar with conflict checks and
  path-traversal protection; browse archives without extracting
- Quick Look (`Space`) for images, video, audio, text, Markdown, PDF, and
  folders; Properties (`Ctrl+I`) with MIME type, recursive size, `chmod`,
  symlink target, and SHA-256; Open With from `.desktop` files
- Find duplicates (staged hashing) and largest files, both async with
  progress and cancellation
- Dark/light/system themes, six accent colors, comfortable/compact density,
  English/Indonesian UI, command palette (`Ctrl+Shift+P`)

### Media

- Lazy thumbnails (max 4 concurrent) with a 200 MB LRU disk cache: images,
  video posters with duration badges (ffmpeg), PDF first pages (poppler)
- Image tools: convert PNG/JPG/WebP, resize, rotate, compress
- Video tools: compress 720p/480p, vertical 9:16 (1080×1920), extract MP3,
  5-second GIF, frame capture — async with progress, never overwriting the
  original
- Connect to SMB/WebDAV/FTP/SFTP and phones via `gio`/gvfs (Grove never
  stores passwords); share a folder on the local network over temporary
  read-only HTTP with a QR code

### Developer

- Git panel (`Ctrl+Shift+G`): staged/unstaged/untracked changes, colored
  diffs, stage/unstage/discard, commit with identity check, branch
  checkout/create, 30-commit log with per-commit diff, pull/push on click
  only — credentials come from your system helper/SSH, Grove never asks for
  or stores passwords
- Branch + dirty badges in folder listings, loaded asynchronously so opening
  a folder full of repositories never stalls the UI
- Project detection (Rust, Node with lockfile-aware package manager, Python,
  Godot, Go, Java, Composer, Ruby, Make) with Run/Build/Test buttons and a
  streaming Output panel; commands are built by the backend from detection,
  never from free-form input
- Build-folder size badges (`node_modules`, `target`, `.next`, `dist`, …)
  and one-click clean to Trash with undo; Git-tracked folders are protected
- Code search (`Ctrl+Shift+F`) via ripgrep, respecting `.gitignore`, with
  TODO/FIXME/HACK/XXX presets
- Automation rules: watch a folder while Grove is open and move/copy/tag/
  rename stable files, with log and per-entry undo (all rules off by default)

### Privacy & performance

- Secret files (`.env*`, `*.pem`, `*.key`, `id_rsa*`, `credentials*`) are
  masked in previews; reveal requires explicit per-file, per-session
  confirmation, and content/code search excludes them
- Measured on the development laptop (AMD Athlon Silver 3050U, 6 GB RAM,
  Vega 3, 1366×768):
  - Idle memory ≈ **237–250 MiB PSS** total across all processes, **0% CPU**
    idle, after WebKitGTK SHM-renderer fallback and idle cache trimming
  - A 5,000-file folder opens with only ~20–28 DOM cards thanks to virtual
    scrolling; directory-change polling costs ~11 ms per check and stops
    entirely when the window is unfocused or idle
  - Opening a folder with 12 Git repositories: **1 ms** to first render
    (down from 73 ms), dirty badges fill in ~20 ms later without layout shift
- Timers only run when they have work: automation timer exists only while a
  rule is enabled, idle trim is a single-shot timeout

## Installation

### Download (Linux x86_64)

Grab the tarball from the
[latest release](https://github.com/zulian026/Grove-File-Manager/releases/latest),
then:

```sh
tar -xzf grove-v1.6.3-linux-x86_64.tar.gz
cd grove-v1.6.3-linux-x86_64
./install.sh   # installs to ~/.local — no sudo
```

The binary dynamically links your system's `webkit2gtk-4.1` and `gtk3`
libraries, so install those first (see Prerequisites). It was built on
Arch/CachyOS (glibc 2.44); on older distributions, build from source instead.

### Prerequisites

- [Rust](https://rustup.rs/) (stable) and the
  [Tauri CLI](https://tauri.app/start/prerequisites/):
  `cargo install tauri-cli --version "^2"`
- System libraries for Tauri 2 / WebKitGTK:

  ```sh
  # Arch / CachyOS
  sudo pacman -S webkit2gtk-4.1 gtk3 librsvg

  # Debian / Ubuntu
  sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev \
    build-essential curl wget file libxdo-dev libssl-dev \
    libayatana-appindicator3-dev
  ```

- Optional runtime tools, used when present: `ffmpeg`/`ffprobe` (video
  thumbnails and tools), `pdftoppm` from poppler (PDF thumbnails),
  ImageMagick (image tools), `7z`/`unzip`/`tar`/`unrar` (archives),
  `ripgrep` (code search), `qrencode` (share QR), `wl-copy`/`wl-paste`
  (Wayland clipboard), gvfs backends (`gvfs-mtp`, `gvfs-smb`, `gvfs-dnssd`)
  for phones and network shares, `git` for the Git panel.

### Build from source

```sh
git clone https://github.com/zulian026/Grove-File-Manager.git
cd Grove-File-Manager/src-tauri
export PATH="$HOME/.cargo/bin:$PATH"
cargo tauri build --no-bundle
# binary: target/release/grove
```

> Always build with `cargo tauri build`. A plain `cargo build --release`
> does not embed the frontend and produces a window that tries to load
> `http://localhost:1420`.

Install without sudo:

```sh
install -Dm755 target/release/grove ~/.local/bin/grove
install -Dm644 ../assets/grove.desktop ~/.local/share/applications/grove.desktop
install -Dm644 ../assets/grove.png ~/.local/share/icons/grove.png
```

Configuration lives in `~/.config/grove/config.json`; the thumbnail cache in
`~/.cache/grove/thumbs/`.

### Make Grove the default file manager

`./install.sh` installs the desktop entry (with an absolute `Exec` path, so
GIO finds it even when `~/.local/bin` is not in your session `PATH`) and a
user D-Bus service override for `org.freedesktop.FileManager1`, but it does
**not** change your defaults. To switch:

```sh
./install.sh --set-default
# or manually:
xdg-mime default grove.desktop inode/directory
gio mime inode/directory   # verify: Grove is Default + Registered
```

Then `xdg-open /some/folder`, `grove /some/file.zip` (browses the archive),
`grove ~/Downloads/file.txt` (reveals it selected in its parent), and
"Show in Folder" from browsers and other apps
(`ShowFolders`/`ShowItems`/`ShowItemProperties`) all open in Grove.
Grove is single-instance: later invocations forward their targets to the
running window instead of stacking new ones. If another file manager
(e.g. Nautilus) is currently running and holds
`org.freedesktop.FileManager1`, "Show in Folder" keeps using it until it
exits; Grove then takes the name over automatically, and the installed
service override makes future D-Bus activations start Grove.

### Open/Save dialogs (xdg-desktop-portal FileChooser)

File dialogs are a separate mechanism from the default file manager:
apps ask **xdg-desktop-portal**, which forwards to a backend. Grove
ships one (`org.freedesktop.impl.portal.FileChooser`). The picker looks
like Grove itself — sidebar (Library/Favorites/Locations), breadcrumb
topbar with search, green-folder grid or list, status bar, and a dialog
footer — following your theme, accent, and density, with filters,
choices, multiple/directory modes, and overwrite confirmation. It opens
as a floating 960x620 dialog window (title `Grove — <dialog title>`);
on niri, `--set-default` adds this window-rule to your rules file
(backed up once), leaving the main Grove window tiled:

```kdl
window-rule {
    match app-id="grove" title=r#"^Grove — "#
    open-floating true
    default-column-width { fixed 960; }
    default-window-height { fixed 620; }
}
```

On sway/Hyprland, add the equivalent floating rule matching the same
app-id and title prefix. `install.sh` installs the backend definition
(`~/.local/share/xdg-desktop-portal/portals/grove.portal`) and its
activation service, but does not change your portal configuration.
`./install.sh --set-default` additionally writes, on niri:

```ini
# ~/.config/xdg-desktop-portal/niri-portals.conf
[preferred]
org.freedesktop.impl.portal.FileChooser=grove;
```

(preserving other preferred lines, backing up the old file once) and
restarts the user portal service. On other compositors, add the same
line to `~/.config/xdg-desktop-portal/<desktop>-portals.conf` or
`portals.conf`. Note that some apps — notably Chromium-based browsers —
only use the portal when configured to; otherwise they keep showing
their built-in GTK dialog no matter which backend is installed.

## Keyboard shortcuts

| Shortcut | Action | Shortcut | Action |
| --- | --- | --- | --- |
| `Ctrl+T` / `Ctrl+W` | New / close tab | `Ctrl+K` | Search |
| `Ctrl+Tab` / `Alt+1`–`9` | Switch tab | `Ctrl+Shift+F` | Code search |
| `Ctrl+L` | Path bar | `Ctrl+Shift+G` | Git panel |
| `F3` | Dual pane | `Space` | Quick Look |
| `F5` / `F6` | Copy / move to other pane | `Ctrl+I` | Properties |
| `Ctrl+D` | Bookmark folder | `Ctrl+Z` | Undo |
| `Ctrl+B` | Toggle sidebar | `Ctrl+,` | Settings |
| `Ctrl+1`–`4` | Grid/List/Columns/Gallery | `Ctrl+Shift+P` | Command palette |
| `F2` / `Delete` | Rename / move to Trash | `?` or `F1` | Shortcut help |

## Architecture

```
ui/            Vanilla HTML/CSS/JS frontend (no npm, no CDN, no framework)
src-tauri/     Rust backend (Tauri 2 commands: filesystem, Git, archives,
               thumbnails, media tools, search, automation)
assets/        Desktop entry and icon
tests/         Headless-Chrome UI harnesses with a mocked Tauri invoke layer
docs/          Screenshots
```

The frontend is a single-page vanilla JS app; every privileged operation goes
through typed Tauri commands in Rust. Long-running work (transfers, media
conversion, duplicate scans, Git pull/push) runs async with progress events
and cancellation. The only runtime dependencies are `tauri`, `serde`, and
`serde_json`; system tools are invoked as subprocesses when available.

## Testing

```sh
cd src-tauri && cargo test --lib   # backend unit tests
node --check ui/app.js             # frontend syntax
node tests/menu-harness.mjs        # dropdowns, context menus, selects
node tests/timer-harness.mjs       # polling / automation / idle timers
node tests/visual-harness.mjs      # accents, density, rubber band, empty states
node tests/drives-harness.mjs      # HDD/removable drives, mount/unmount, properties
node tests/picker-harness.mjs      # portal FileChooser picker
node tests/thumb-harness.mjs       # image thumbnails, retry, preview fallback
```

The harnesses drive the real UI in headless Chrome with the Tauri invoke
layer mocked and assert visible results, so a dead dropdown or a timer that
never stops fails the run. Set `CHROME=/path/to/chrome` to override the
browser binary.

## Roadmap

Not yet implemented, in rough priority order:

- Academic/document tools: PDF merge/split/compress, deeper document
  preview, copy APA citation from PDF metadata, extract text/images
- Folder sync and scheduled backup with file version history
- Event-driven directory watching (inotify) to replace polling entirely
- OCR for images (needs `tesseract` on the system)

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md)
for the development setup and the checks to run before submitting.

## License

[MIT](LICENSE) © 2026 Zulian Alhisyam
