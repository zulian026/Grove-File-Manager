# Contributing to Grove

Thanks for your interest in Grove. Issues and pull requests are welcome.

## Development setup

Follow the prerequisites in [README.md](README.md#installation), then:

```sh
git clone https://github.com/zulian026/Grove-File-Manager.git
cd Grove-File-Manager/src-tauri
export PATH="$HOME/.cargo/bin:$PATH"
cargo tauri dev        # or: cargo tauri build --no-bundle
```

Always build with `cargo tauri build`; a plain `cargo build` does not embed
the frontend.

## Before submitting

Run the same checks as CI:

```sh
cd src-tauri && cargo test --lib
node --check ui/app.js
node tests/menu-harness.mjs
node tests/timer-harness.mjs
node tests/visual-harness.mjs
```

The harnesses need Chrome/Chromium (`CHROME=/path/to/chrome` to override).

## Guidelines

- Keep the frontend dependency-free: vanilla HTML/CSS/JS, no npm packages,
  no CDN assets. New privileged operations belong in Rust Tauri commands.
- Folders always use the single Grove green; accent colors only affect UI
  chrome. File/folder names always win over badges in tight layouts.
- Destructive batch operations must process every item and report per-item
  failures; never test them against real user files — use fixtures.
- UI strings go through the i18n tables; English and Indonesian key sets
  must stay balanced.
- Menus and dialogs need a harness check that clicks them and asserts the
  visible result. A screenshot alone does not prove a control works.
- Do not add timers that wake when there is no work; polling stops when the
  window is hidden, unfocused, or idle.
