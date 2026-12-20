// Harness drive Grove v1.6.0: HDD internal belum mount tampil di
// LOCATIONS, klik mount lalu buka, konteks menu, properties, unmount,
// Settings mount-on-start. Jalankan: node tests/drives-harness.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "ui/index.html"), "utf8");
const appJs = readFileSync(join(root, "ui/app.js"), "utf8");

const mock = `
window.__calls = [];
const MP = "/run/media/user/New Volume";
window.__drives = [
  { device:"/dev/sda3", name:"118 GB Volume", label:null, size:117860990976,
    fstype:"ntfs", mountpoint:null, removable:false, rotational:true,
    read_only:false, model:"WDC WD10SPZX-80Z10T2", total:0, avail:0 },
  { device:"/dev/sda2", name:"New Volume", label:"New Volume", size:882325323776,
    fstype:"ntfs", mountpoint:null, removable:false, rotational:true,
    read_only:false, model:"WDC WD10SPZX-80Z10T2", total:0, avail:0 },
  { device:"/dev/sdb1", name:"FLASH", label:"FLASH", size:31900000000,
    fstype:"exfat", mountpoint:"/run/media/user/FLASH", removable:true,
    rotational:false, read_only:false, model:"USB Flash", total:31000000000, avail:20000000000 },
];
const entry = (name, dir, base) => ({ name, path: base + "/" + name, is_dir: dir,
  size: dir ? 0 : 1000, ext: dir ? "" : name.split(".").pop(),
  modified: 1700000000, created: 1700000000, item_count: dir ? 1 : null, hidden: false });
const ENTRIES = {
  "/home/user/Projects": [entry("notes.md", false, "/home/user/Projects")],
  "/home/user": [entry("Projects", true, "/home/user")],
  [MP]: [entry("Film", true, MP), entry("data.txt", false, MP)],
};
const CFG = { themeMode:"dark", lang:"en", view:"grid", defaultView:"grid",
  sidebar:true, details:false, bookmarks:[], tags:{}, smartSeeded:true,
  automationSeeded:true, smartFolders:[], automationRules:[], recent:[],
  starred:[], tabs:null, restoreTabs:false, lastPath:"/home/user/Projects" };
window.__TAURI__ = { core: { convertFileSrc: p => p, invoke: async (cmd, args) => {
    window.__calls.push(cmd);
    switch (cmd) {
      case "load_config": return JSON.stringify(CFG);
      case "save_config": return null;
      case "home_info": return { home:"/home/user", projects:"/home/user/Projects",
        downloads:"/home/user/Downloads", documents:"/home/user/Documents",
        pictures:"/home/user/Pictures", music:"/home/user/Music", mounts:[],
        total:115000000000, used:80000000000, avail:35000000000 };
      case "list_drives": return JSON.parse(JSON.stringify(window.__drives));
      case "mount_drive": {
        if (args.device === "/dev/sda3")
          throw "Mount ditolak: butuh otorisasi administrator (polkit)";
        const d = window.__drives.find(x => x.device === args.device);
        d.mountpoint = MP; d.total = 882000000000; d.avail = 400000000000;
        return MP; }
      case "unmount_drive": case "eject_drive": {
        const d = window.__drives.find(x => x.device === args.device);
        d.mountpoint = null; d.total = 0; d.avail = 0;
        return d.name + " di-unmount"; }
      case "list_dir": return ENTRIES[args.path] || [];
      case "stat_paths": return [];
      case "network_status": return { mounts:[], phones:[], backends:{} };
      case "dir_signature": return "sig1";
      case "git_badges": return [];
      case "build_folder_sizes": return {};
      case "get_thumbnail": return null;
      case "thumb_cache_info": return { bytes:0, files:0 };
      case "clipboard_write_text": return null;
      case "take_pending_targets": return { actions:[], errors:[] };
      default: return null;
    }
  } }, event: { listen: async () => () => {} },
  webview: { getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) } };
`;

const tests = `
(async () => {
  const out = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ok = (name, cond) => out.push((cond ? "PASS " : "FAIL ") + name);
  const click = el => el && el.dispatchEvent(new MouseEvent("click", { bubbles:true, cancelable:true }));
  const ctx = el => el && el.dispatchEvent(new MouseEvent("contextmenu", { bubbles:true, cancelable:true, clientX:200, clientY:200 }));
  const driveBtn = name => [...document.querySelectorAll("[data-drive]")]
    .find(b => b.textContent.includes(name));
  await sleep(900);

  ok("locations-shows-unmounted-hdd", !!driveBtn("New Volume") &&
     driveBtn("New Volume").classList.contains("drive-unmounted") &&
     driveBtn("New Volume").textContent.includes("not mounted"));
  ok("locations-shows-unlabeled-volume", !!driveBtn("118 GB Volume"));
  ok("locations-shows-mounted-usb", !!driveBtn("FLASH") &&
     !driveBtn("FLASH").classList.contains("drive-unmounted"));
  ok("locations-local-disk-first", document.querySelector("#side-scroll")
     .textContent.indexOf("Local disk") < document.querySelector("#side-scroll")
     .textContent.indexOf("New Volume"));

  // Konteks menu drive belum mount: Mount + Properties, tanpa Unmount.
  ctx(driveBtn("New Volume")); await sleep(80);
  let menu = document.querySelector(".menu:not(.submenu)");
  ok("ctx-unmounted-menu", !!menu && menu.textContent.includes("Mount") &&
     menu.textContent.includes("Properties") && !menu.textContent.includes("Unmount"));
  // Properties dari menu.
  click([...menu.querySelectorAll("button")].find(b => b.textContent.includes("Properties")));
  await sleep(120);
  const modal = document.querySelector("#overlay .modal");
  ok("drive-properties-dialog", !!modal && modal.textContent.includes("/dev/sda2") &&
     modal.textContent.includes("ntfs") && modal.textContent.includes("WDC"));
  click(modal.querySelector("#drv-close")); await sleep(80);

  // Klik drive belum mount -> mount_drive dipanggil, isi HDD terbuka.
  click(driveBtn("New Volume")); await sleep(500);
  ok("click-mounts-drive", window.__calls.includes("mount_drive"));
  ok("mounted-content-open", document.body.textContent.includes("Film") &&
     !!driveBtn("New Volume") && !driveBtn("New Volume").classList.contains("drive-unmounted"));
  ok("mounted-shows-free", driveBtn("New Volume").textContent.includes("GB") &&
     !driveBtn("New Volume").textContent.includes("not mounted"));

  // Konteks menu ter-mount: Open/Unmount/Copy path/Properties, tanpa Eject (internal).
  ctx(driveBtn("New Volume")); await sleep(80);
  menu = document.querySelector(".menu:not(.submenu)");
  ok("ctx-mounted-menu", !!menu && menu.textContent.includes("Unmount") &&
     menu.textContent.includes("Copy path") && !menu.textContent.includes("Eject"));
  click([...menu.querySelectorAll("button")].find(b => b.textContent.includes("Unmount")));
  await sleep(600);
  ok("unmount-called", window.__calls.includes("unmount_drive"));
  ok("unmount-tab-back-home", !document.querySelector("#content").textContent.includes("data.txt") &&
     driveBtn("New Volume").classList.contains("drive-unmounted"));

  // Removable: ada Eject.
  ctx(driveBtn("FLASH")); await sleep(80);
  menu = document.querySelector(".menu:not(.submenu)");
  ok("ctx-removable-has-eject", !!menu && menu.textContent.includes("Eject"));
  click(document.body); await sleep(60);

  // Mount ditolak polkit -> dialog perintah sudo sekali jalan.
  click(driveBtn("118 GB Volume")); await sleep(400);
  const authModal = document.querySelector("#overlay .modal");
  ok("mount-auth-dialog", !!authModal &&
     authModal.textContent.includes("49-grove-mount-internal.rules") &&
     authModal.textContent.includes("filesystem-mount-system"));
  click(authModal.querySelector("#auth-close")); await sleep(80);

  // Settings: mount internal on start, default mati.
  document.dispatchEvent(new KeyboardEvent("keydown", { key:",", ctrlKey:true, bubbles:true }));
  await sleep(300);
  const chk = document.querySelector("#set-mount-start");
  ok("settings-mount-on-start-default-off", !!chk && !chk.checked &&
     document.querySelector("#overlay").textContent.includes("Mount internal drives"));
  const pre = document.createElement("pre"); pre.id = "harness-results";
  pre.textContent = out.join("\\n") + "\\nTOTAL " + out.filter(x => x.startsWith("PASS")).length + "/" + out.length;
  document.body.appendChild(pre);
  document.title = "HARNESS-DONE";
})();
`;

const page = html
  .replace(/<script src="app\.js"><\/script>/, "")
  .replace("</body>", () => `<script>${mock}</script><script>${appJs}</script><script>${tests}</script></body>`);
const tmp = join(tmpdir(), "grove-drives-harness.html");
writeFileSync(tmp, page);

const candidates = [process.env.CHROME,
  join(homedir(), "workspace/tools/chrome-for-testing/chrome-linux64/chrome"),
  "google-chrome", "chromium", "chromium-browser"].filter(Boolean);
const chrome = candidates.find(c => c.includes("/") ? existsSync(c) : true);
const dom = execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox",
  "--window-size=1366,768", "--virtual-time-budget=20000", "--dump-dom", "file://" + tmp],
  { encoding: "utf8", timeout: 60000 });
const m = dom.match(/<pre id="harness-results">([\s\S]*?)<\/pre>/);
if (!m) { console.error("Harness tidak menghasilkan hasil. DOM tail:\n", dom.slice(-2000)); process.exit(2); }
console.log(m[1]);
process.exit(m[1].includes("FAIL") ? 1 : 0);
