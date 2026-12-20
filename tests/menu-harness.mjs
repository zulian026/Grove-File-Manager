// Harness uji dropdown/menu Grove: headless Chrome + mock Tauri invoke.
// Jalankan: node tests/menu-harness.mjs   (butuh Chrome/Chromium;
// env CHROME=/path/ke/chrome untuk override; default mencari
// ~/workspace/tools/chrome-for-testing lalu PATH)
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
const ENTRIES = [
  { name:"Brand assets", path:"/home/user/Projects/Brand assets", is_dir:true, size:0, ext:"", modified:1700000000, created:1700000000, items:3 },
  { name:"Valley.png", path:"/home/user/Projects/Valley.png", is_dir:false, size:3800000, ext:"png", modified:1700001000, created:1700000000 },
  { name:"clip.mp4", path:"/home/user/Projects/clip.mp4", is_dir:false, size:9000000, ext:"mp4", modified:1700002000, created:1700000000 },
  { name:"pack.zip", path:"/home/user/Projects/pack.zip", is_dir:false, size:42000, ext:"zip", modified:1700003000, created:1700000000 },
  { name:"notes.md", path:"/home/user/Projects/notes.md", is_dir:false, size:4000, ext:"md", modified:1700004000, created:1700000000 },
];
const CFG = { themeMode:"dark", lang:"en", view:"grid", defaultView:"grid", sidebar:true, details:true,
  bookmarks:[{name:"Demo", path:"/home/user/Projects"}], tags:{"/home/user/Projects/Valley.png":["Artwork"]},
  smartSeeded:true, automationSeeded:true,
  smartFolders:[{id:"sf1",name:"PDFs",root:"/home/user",extensions:["pdf"],category:"",keyword:"",contentKeyword:"",minSizeMB:0,modifiedDays:0,tag:""}],
  automationRules:[{id:"r1",name:"Rule",enabled:false,watchDir:"/home/user/Downloads",extensions:["pdf"],nameContains:"",minSizeMB:0,action:"move",destDir:"/home/user/Documents",tag:"",renamePattern:""}],
  recent:[], starred:[], tabs:null, restoreTabs:false, lastPath:"/home/user/Projects" };
window.__TAURI__ = { core: { convertFileSrc: p => p, invoke: async (cmd, args) => {
    window.__calls.push(cmd);
    switch (cmd) {
      case "load_config": return JSON.stringify(CFG);
      case "home_info": return { home:"/home/user", projects:"/home/user/Projects",
        downloads:"/home/user/Downloads", documents:"/home/user/Documents",
        pictures:"/home/user/Pictures", music:"/home/user/Music",
        mounts:[{name:"Studio SSD", path:"/run/media/user/SSD", total:1000000000, avail:500000000}],
        total:115000000000, used:80000000000 };
      case "list_dir": return ENTRIES;
      case "stat_paths": return ENTRIES;
      case "stat_detail": { const e = ENTRIES.find(x => x.path === args.path) || ENTRIES[1];
        return { ...e, owner:"user", group:"user", permissions:"rw-r--r--", perm_bits:420,
          mime: e.is_dir ? "inode/directory" : "image/png", location:"/home/user/Projects",
          dimensions: e.ext === "png" ? "3840 × 2432 px" : null, items: e.items || null }; }
      case "git_status": return { root:"/home/user/Projects", branch:"main", upstream:"origin/main",
        ahead:0, behind:0, changes:[{path:"notes.md", status:"modified", staged:false}] };
      case "git_branches": return [{name:"main", current:true},{name:"feat/x", current:false}];
      case "git_log": return [{hash:"abc1234", subject:"init", author:"Z", time:1700000000}];
      case "detect_project": return { kind:"rust", label:"Rust", root:"/home/user/Projects",
        actions:[{id:"run",label:"Run",display:"cargo run"},{id:"test",label:"Test",display:"cargo test"}] };
      case "network_status": return { mounts:[], phones:[], backends:{} };
      case "disk_avail": return 32000000000;
      case "dir_signature": return "sig1";
      case "build_folder_sizes": return {};
      case "get_thumbnail": return null;
      case "thumb_cache_info": return { bytes:0, files:0 };
      case "search_files": case "search_advanced": return ENTRIES;
      case "read_text_file": return { text:"hello", secret:false };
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
  const menu = () => document.querySelector(".menu:not(.submenu)");
  const click = el => el && el.dispatchEvent(new MouseEvent("click", { bubbles:true, cancelable:true }));
  const ctx = el => el && el.dispatchEvent(new MouseEvent("contextmenu", { bubbles:true, cancelable:true, clientX:200, clientY:200 }));
  const esc = () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key:"Escape", bubbles:true }));
  await sleep(600);
  ok("init-render", !!document.querySelector("[data-path]"));

  // --- dropdown klik-kiri (bug v1.3.1: terbuka lalu langsung tertutup) ---
  for (const [name, id] of [["new","new-folder-btn"],["sort","sort-btn"],["select","select-btn"],
      ["head-menu","head-menu-btn"],["top-menu","top-menu-btn"]]) {
    click(document.getElementById(id)); await sleep(60);
    ok("dropdown-" + name + "-opens", !!menu() && menu().querySelectorAll("button").length > 1);
    click(document.getElementById(id)); await sleep(60);   // toggle tutup
    ok("dropdown-" + name + "-toggle-close", !menu());
  }
  // details menu (perlu item terpilih)
  click(document.querySelector('[data-path="/home/user/Projects/Valley.png"]')); await sleep(150);
  click(document.getElementById("details-menu")); await sleep(60);
  ok("dropdown-details-opens", !!menu());
  esc(); await sleep(40); ok("menu-esc-closes", !menu());
  // project actions dropdown
  const pm = document.getElementById("project-more");
  if (pm) { click(pm); await sleep(60); ok("dropdown-project-actions-opens", !!menu()); esc(); await sleep(40); }
  else ok("dropdown-project-actions-opens", false);
  // keyboard: sort menu panah + Enter memilih Modified
  click(document.getElementById("sort-btn")); await sleep(60);
  const before = document.getElementById("sort-btn").textContent;
  document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key:"ArrowDown", bubbles:true }));
  document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key:"Enter", bubbles:true }));
  await sleep(80);
  ok("menu-keyboard-enter-selects", !menu() && document.getElementById("sort-btn").textContent !== before);
  // klik luar menutup
  click(document.getElementById("sort-btn")); await sleep(60);
  click(document.getElementById("content")); await sleep(60);
  ok("menu-outside-click-closes", !menu());

  // --- konteks menu ---
  ctx(document.querySelector('[data-path="/home/user/Projects/Brand assets"]')); await sleep(60);
  ok("ctx-folder-opens", !!menu() && menu().textContent.includes("Open"));
  click(document.body); await sleep(40);
  ctx(document.querySelector('[data-path="/home/user/Projects/Valley.png"]')); await sleep(60);
  ok("ctx-image-opens", !!menu());
  const sub = [...menu().querySelectorAll("button")].find(b => b.querySelector(".sub-chev"));
  if (sub) { click(sub); await sleep(80);
    ok("ctx-submenu-opens", !!document.querySelector(".menu.submenu")); }
  else ok("ctx-submenu-opens", false);
  click(document.body); await sleep(40);
  ctx(document.getElementById("content")); await sleep(60);
  ok("ctx-empty-area-opens", !!menu()); click(document.body); await sleep(40);
  ctx(document.querySelector(".tab")); await sleep(60);
  ok("ctx-tab-opens", !!menu()); click(document.body); await sleep(40);
  ctx(document.querySelector("[data-bookmark]")); await sleep(60);
  ok("ctx-bookmark-opens", !!menu()); click(document.body); await sleep(40);
  ctx(document.querySelector("[data-smart]")); await sleep(60);
  ok("ctx-smart-opens", !!menu()); click(document.body); await sleep(40);
  ctx(document.querySelector("[data-tagname]")); await sleep(60);
  ok("ctx-tag-opens", !!menu()); click(document.body); await sleep(40);
  ctx(document.querySelector("[data-mount]")); await sleep(60);
  ok("ctx-mount-opens", !!menu()); click(document.body); await sleep(40);
  // list header klik kanan
  click(document.getElementById("view-list")); await sleep(150);
  const th = document.querySelector(".list-head > div, .list-head th, [data-col]");
  if (th) { ctx(th); await sleep(60); ok("ctx-list-header-opens", !!menu()); click(document.body); await sleep(40); }
  else ok("ctx-list-header-opens", false);
  click(document.getElementById("view-grid")); await sleep(120);

  // --- select native ---
  const setSel = async (id, val) => { const el = document.getElementById(id);
    if (!el) return false; el.value = val;
    el.dispatchEvent(new Event("change", { bubbles:true })); await sleep(80); return true; };
  // settings dialog via top menu item Settings bila ada, else command palette tidak dipakai:
  click(document.getElementById("top-menu-btn")); await sleep(60);
  const setItem = [...menu().querySelectorAll("button")].find(b => /Settings|Pengaturan/.test(b.textContent));
  if (setItem) { click(setItem); await sleep(150); }
  ok("settings-dialog-opens", !!document.getElementById("set-theme"));
  ok("select-settings-theme", await setSel("set-theme", "light"));
  ok("select-settings-view", await setSel("set-view", "list"));
  ok("select-settings-lang", await setSel("set-lang", "id"));
  await sleep(200);
  const closeBtn = document.getElementById("set-close"); if (closeBtn) click(closeBtn);
  await sleep(100);
  // git branch select
  const gb = document.getElementById("git-btn");
  if (gb && gb.style.display !== "none") { click(gb); await sleep(250);
    ok("select-git-branch-exists", !!document.getElementById("git-branch"));
    click(gb); await sleep(100);
  } else ok("select-git-branch-exists", false);
  // search filter selects
  const si = document.getElementById("search-input");
  si.value = "Valley"; si.dispatchEvent(new Event("input", { bubbles:true })); await sleep(400);
  ok("select-search-size", await setSel("sf-size", "large"));
  ok("select-search-date", await setSel("sf-date", "week"));
  si.value = ""; si.dispatchEvent(new Event("input", { bubbles:true })); await sleep(300);


  // --- select di dialog lain + command palette ---
  const hideM = async () => { const o = document.getElementById("overlay");
    o.dispatchEvent(new MouseEvent("click", { bubbles:true })); await sleep(80); };
  click(document.querySelector("[data-smart-add]")); await sleep(150);
  ok("select-smart-category", await setSel("sf-cat", "images"));
  await hideM();
  click(document.querySelector('[data-act="connect-server"]')); await sleep(200);
  ok("select-connect-protocol", await setSel("cs-proto", "sftp"));
  await hideM();
  // bulk rename: pilih 2 file (ctrl+klik), klik kanan, item Bulk rename
  const f1 = document.querySelector('[data-path="/home/user/Projects/Valley.png"]');
  const f2 = document.querySelector('[data-path="/home/user/Projects/notes.md"]');
  click(f1); await sleep(80);
  f2.dispatchEvent(new MouseEvent("click", { bubbles:true, ctrlKey:true })); await sleep(80);
  ctx(f2); await sleep(80);
  const bulk = menu() && [...menu().querySelectorAll("button")].find(b => /Bulk rename|Ganti nama massal/.test(b.textContent));
  if (bulk) { click(bulk); await sleep(200); }
  ok("select-bulk-case", await setSel("br-case", "upper"));
  await hideM();
  // automation action select di Settings
  document.dispatchEvent(new KeyboardEvent("keydown", { key:",", ctrlKey:true, bubbles:true }));
  await sleep(250);
  const arAdd = document.querySelector("[data-auto-edit]");
  if (arAdd) { click(arAdd); await sleep(150); }
  ok("select-automation-action", !!document.getElementById("ar-action") &&
     await setSel("ar-action", "copy"));
  await hideM();
  // command palette Ctrl+Shift+P
  document.dispatchEvent(new KeyboardEvent("keydown", { key:"P", ctrlKey:true, shiftKey:true, bubbles:true }));
  await sleep(250);
  ok("command-palette-opens", !!document.querySelector("#palette-input, .palette input, #overlay input"));
  await hideM();
  const pre = document.createElement("pre"); pre.id = "harness-results";
  pre.textContent = out.join("\\n") + "\\nTOTAL " + out.filter(x => x.startsWith("PASS")).length + "/" + out.length;
  document.body.appendChild(pre);
  document.title = "HARNESS-DONE";
})();
`;

const page = html
  .replace(/<script src="app\.js"><\/script>/, "")
  .replace("</body>", () => `<script>${mock}</script><script>${appJs}</script><script>${tests}</script></body>`);
const tmp = join(tmpdir(), "grove-menu-harness.html");
writeFileSync(tmp, page);

const candidates = [process.env.CHROME,
  join(homedir(), "workspace/tools/chrome-for-testing/chrome-linux64/chrome"),
  "google-chrome", "chromium", "chromium-browser"].filter(Boolean);
const chrome = candidates.find(c => c.includes("/") ? existsSync(c) : true);
const dom = execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox",
  "--window-size=1366,768", "--virtual-time-budget=15000", "--dump-dom", "file://" + tmp],
  { encoding: "utf8", timeout: 60000 });
const m = dom.match(/<pre id="harness-results">([\s\S]*?)<\/pre>/);
if (!m) { console.error("Harness tidak menghasilkan hasil. DOM tail:\n", dom.slice(-2000)); process.exit(2); }
console.log(m[1]);
process.exit(m[1].includes("FAIL") ? 1 : 0);
