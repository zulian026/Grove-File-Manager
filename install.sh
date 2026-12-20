#!/bin/sh
# Install Grove to ~/.local (no sudo). Run from the extracted release
# tarball, or from a source checkout after building (binary is then taken
# from src-tauri/target/release/grove).
#
#   ./install.sh                install binary, desktop entry, icon, the
#                               org.freedesktop.FileManager1 D-Bus service,
#                               and the xdg-desktop-portal FileChooser
#                               backend definition (grove.portal)
#   ./install.sh --set-default  also make Grove the default file manager
#                               (inode/directory + archive types it browses)
#                               and the preferred FileChooser portal
#                               backend on niri
#
# Without --set-default your current defaults and portal configuration
# are left untouched; the commands to switch are printed at the end.
set -e
cd "$(dirname "$0")"

SET_DEFAULT=0
for arg in "$@"; do
  case "$arg" in
    --set-default) SET_DEFAULT=1 ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
    *) echo "install.sh: unknown option: $arg" >&2; exit 2 ;;
  esac
done

BIN_SRC=""
for cand in ./grove src-tauri/target/release/grove; do
  if [ -f "$cand" ] && [ -x "$cand" ]; then BIN_SRC="$cand"; break; fi
done
if [ -z "$BIN_SRC" ]; then
  echo "install.sh: grove binary not found (expected ./grove or src-tauri/target/release/grove)" >&2
  exit 1
fi
DESKTOP_SRC=""
ICON_SRC=""
SERVICE_SRC=""
for cand in ./grove.desktop assets/grove.desktop; do
  [ -f "$cand" ] && DESKTOP_SRC="$cand" && break
done
for cand in ./grove.png assets/grove.png; do
  [ -f "$cand" ] && ICON_SRC="$cand" && break
done
for cand in ./org.freedesktop.FileManager1.service assets/org.freedesktop.FileManager1.service; do
  [ -f "$cand" ] && SERVICE_SRC="$cand" && break
done
PORTAL_SRC=""
PORTAL_SERVICE_SRC=""
for cand in ./grove.portal assets/grove.portal; do
  [ -f "$cand" ] && PORTAL_SRC="$cand" && break
done
for cand in ./org.freedesktop.impl.portal.desktop.grove.service assets/org.freedesktop.impl.portal.desktop.grove.service; do
  [ -f "$cand" ] && PORTAL_SERVICE_SRC="$cand" && break
done

BIN_DIR="$HOME/.local/bin"
APP_DIR="$HOME/.local/share/applications"
ICON_DIR="$HOME/.local/share/icons"
DBUS_DIR="$HOME/.local/share/dbus-1/services"
PORTAL_DIR="$HOME/.local/share/xdg-desktop-portal/portals"
mkdir -p "$BIN_DIR" "$APP_DIR" "$ICON_DIR" "$DBUS_DIR" "$PORTAL_DIR"

# Install through a temp name + rename so a running Grove is not disturbed.
cp "$BIN_SRC" "$BIN_DIR/.grove.new"
chmod +x "$BIN_DIR/.grove.new"
mv "$BIN_DIR/.grove.new" "$BIN_DIR/grove"

# Absolute Exec: desktop sessions do not always have ~/.local/bin in PATH,
# and GIO hides applications whose Exec binary it cannot find.
if [ -n "$DESKTOP_SRC" ]; then
  sed "s|^Exec=grove|Exec=$BIN_DIR/grove|" "$DESKTOP_SRC" > "$APP_DIR/grove.desktop"
fi
if [ -n "$ICON_SRC" ]; then
  cp "$ICON_SRC" "$ICON_DIR/grove.png"
fi
# "Show in Folder" (org.freedesktop.FileManager1) activation override.
if [ -n "$SERVICE_SRC" ]; then
  sed "s|^Exec=grove|Exec=$BIN_DIR/grove|" "$SERVICE_SRC" \
    > "$DBUS_DIR/org.freedesktop.FileManager1.service"
fi
# xdg-desktop-portal FileChooser backend: definition + activation
# service. Inert until Grove is the preferred FileChooser backend
# (see --set-default); installing it alone changes no dialog.
if [ -n "$PORTAL_SRC" ]; then
  cp "$PORTAL_SRC" "$PORTAL_DIR/grove.portal"
fi
if [ -n "$PORTAL_SERVICE_SRC" ]; then
  sed "s|^Exec=grove|Exec=$BIN_DIR/grove|" "$PORTAL_SERVICE_SRC" \
    > "$DBUS_DIR/org.freedesktop.impl.portal.desktop.grove.service"
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APP_DIR" 2>/dev/null || true
fi
# Make the session bus notice the new service override without a re-login.
if command -v busctl >/dev/null 2>&1; then
  busctl --user call org.freedesktop.DBus /org/freedesktop/DBus \
    org.freedesktop.DBus ReloadConfig >/dev/null 2>&1 || true
fi

echo "Grove installed to $BIN_DIR/grove"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "Note: $BIN_DIR is not in your PATH; add it to run 'grove' from a terminal." ;;
esac

ARCHIVE_MIMES="application/zip application/x-7z-compressed application/x-tar application/gzip application/x-gzip application/x-xz application/x-bzip2 application/vnd.rar application/x-rar-compressed"
if [ "$SET_DEFAULT" = "1" ]; then
  mkdir -p "$HOME/.config"
  xdg-mime default grove.desktop inode/directory
  for mime in $ARCHIVE_MIMES; do
    xdg-mime default grove.desktop "$mime" || true
  done
  echo "Grove is now the default for folders and browsable archives."
  echo "Verify: gio mime inode/directory"
  # Prefer Grove for Open/Save dialogs on niri, preserving any other
  # preferred lines the user already has. Back up the old config once.
  PORTAL_CONF_DIR="$HOME/.config/xdg-desktop-portal"
  PORTAL_CONF="$PORTAL_CONF_DIR/niri-portals.conf"
  mkdir -p "$PORTAL_CONF_DIR"
  if [ -f "$PORTAL_CONF" ] && [ ! -f "$PORTAL_CONF.bak" ]; then
    cp "$PORTAL_CONF" "$PORTAL_CONF.bak"
    echo "Backed up existing portal config to $PORTAL_CONF.bak"
  fi
  TMP_CONF="$PORTAL_CONF.tmp"
  if [ -f "$PORTAL_CONF" ]; then
    grep -v '^org\.freedesktop\.impl\.portal\.FileChooser=' "$PORTAL_CONF" > "$TMP_CONF" || true
  else
    : > "$TMP_CONF"
  fi
  if ! grep -q '^\[preferred\]' "$TMP_CONF"; then
    printf '[preferred]\n' >> "$TMP_CONF"
  fi
  printf 'org.freedesktop.impl.portal.FileChooser=grove;\n' >> "$TMP_CONF"
  mv "$TMP_CONF" "$PORTAL_CONF"
  echo "Grove is now the preferred FileChooser portal backend on niri."
  echo "Config: $PORTAL_CONF"
  # The portal frontend reads backend definitions and preferences at
  # startup; restart it (user service, no sudo) so dialogs switch now.
# Floating picker window on niri: the portal picker window carries the
  # title "Grove — <dialog title>", the main window stays "Grove" and
  # tiled. Append the window-rule to the user's niri rules file (backed up
  # once) only under --set-default; never touch compositor config otherwise.
  NIRI_RULES=""
  if [ -f "$HOME/.config/niri/cfg/rules.kdl" ]; then
    NIRI_RULES="$HOME/.config/niri/cfg/rules.kdl"
  elif [ -f "$HOME/.config/niri/config.kdl" ]; then
    NIRI_RULES="$HOME/.config/niri/config.kdl"
  fi
  if [ -n "$NIRI_RULES" ]; then
    # Migrate the pre-1.5.1 rule that matched the wrong app-id.
    if grep -q 'Grove picker floating' "$NIRI_RULES" && grep -q 'app-id="io.github.zulian026.grove"' "$NIRI_RULES"; then
      sed -i 's/app-id="io.github.zulian026.grove"/app-id="grove"/' "$NIRI_RULES"
      echo "Fixed niri picker window-rule app-id in $NIRI_RULES"
    fi
    if grep -q 'Grove picker floating' "$NIRI_RULES"; then
      echo "niri floating picker window-rule already present in $NIRI_RULES"
    else
      [ -f "$NIRI_RULES.bak" ] || cp "$NIRI_RULES" "$NIRI_RULES.bak"
      cat >> "$NIRI_RULES" <<'EOF'

// Grove picker floating (added by Grove install.sh --set-default)
window-rule {
    match app-id="grove" title=r#"^Grove — "#
    open-floating true
    default-column-width { fixed 960; }
    default-window-height { fixed 620; }
}
EOF
      echo "Added niri floating picker window-rule to $NIRI_RULES (backup: $NIRI_RULES.bak)"
    fi
  else
    echo "Note: no niri config found; add this window-rule manually for a floating picker:"
    echo '  window-rule { match app-id="grove" title=r#"^Grove — "#; open-floating true; }'
  fi
  if command -v systemctl >/dev/null 2>&1; then
    systemctl --user restart xdg-desktop-portal.service 2>/dev/null \
      && echo "Restarted xdg-desktop-portal." \
      || echo "Note: could not restart xdg-desktop-portal; log out and back in for the dialog change."
  fi
else
  echo
  echo "To make Grove your default file manager, run:"
  echo "  ./install.sh --set-default"
  echo "or: xdg-mime default grove.desktop inode/directory"
  echo "For Grove Open/Save dialogs on niri, --set-default also writes"
  echo "  a floating window-rule for the picker into your niri rules, and"
  echo "  ~/.config/xdg-desktop-portal/niri-portals.conf"
  echo "with org.freedesktop.impl.portal.FileChooser=grove;"
fi
echo "Note: if another file manager (e.g. Nautilus) is currently running and"
echo "holds org.freedesktop.FileManager1, \"Show in Folder\" keeps using it"
echo "until it exits; Grove then takes over automatically."
