// Harness uji paket visual Grove v1.4: headless Chrome + mock Tauri invoke.
// Jalankan: node tests/visual-harness.mjs   (butuh Chrome/Chromium;
// env CHROME=/path/ke/chrome untuk override)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "ui/index.html"), "utf8");
const appJs = readFileSync(join(root, "ui/app.js"), "utf8");

const mock = `
window.__calls = []; window.__saved = null; window.__ghost = null;
const ENTRIES = [
  { name:"EmptyDir", path:"/home/user/Projects/EmptyDir", is_dir:true, size:0, ext:"", modified:1700000000, created:1700000000, item_count:0 },
  { name:"Brand assets", path:"/home/user/Projects/Brand assets", is_dir:true, size:0, ext:"", modified:1700000000, created:1700000000, item_count:3 },
  ...Array.from({length:8}, (_,i) => ({ name:"photo"+i+".png", path:"/home/user/Projects/photo"+i+".png",
    is_dir:false, size:100000+i, ext:"png", modified:1700001000+i, created:1700000000 })),
  { name:"RepoKotor", path:"/home/user/Projects/RepoKotor", is_dir:true, size:0, ext:"", modified:1700000000, created:1700000000, item_count:5, git_branch:"main", git_dirty:false },
  { name:"notes.md", path:"/home/user/Projects/notes.md", is_dir:false, size:4000, ext:"md", modified:1700004000, created:1700000000 },
  { name:"clip.mp4", path:"/home/user/Projects/clip.mp4", is_dir:false, size:9000000, ext:"mp4", modified:1700002000, created:1700000000 },
];
const CFG = { themeMode:"dark", lang:"en", view:"grid", defaultView:"grid", sidebar:true, details:true,
  bookmarks:[], tags:{}, smartSeeded:true, automationSeeded:true, smartFolders:[], automationRules:[],
  recent:[], starred:[], tabs:null, restoreTabs:false, lastPath:"/home/user/Projects" };
window.__TAURI__ = { core: { convertFileSrc: p => p, invoke: async (cmd, args) => {
    window.__calls.push(cmd);
    switch (cmd) {
      case "load_config": return JSON.stringify(CFG);
      case "save_config": window.__saved = JSON.parse(args.json); return null;
      case "home_info": return { home:"/home/user", projects:"/home/user/Projects",
        downloads:"/home/user/Downloads", documents:"/home/user/Documents",
        pictures:"/home/user/Pictures", music:"/home/user/Music", mounts:[],
        total:115000000000, used:80000000000 };
      case "list_dir": return String(args.path).endsWith("EmptyDir") ? [] : ENTRIES;
      case "list_trash": return [];
      case "stat_paths": return (args.paths && args.paths.length) ? ENTRIES : [];
      case "stat_detail": { const e = ENTRIES.find(x => x.path === args.path) || ENTRIES[2];
        return { ...e, owner:"user", group:"user", permissions:"rw-r--r--", mime:"image/png" }; }
      case "network_status": return { mounts:[], phones:[], backends:{} };
      case "disk_avail": return 32000000000;
      case "dir_signature": return "sig1";
      case "git_badges":
        await new Promise(r => setTimeout(r, 500));
        return (args.paths||[]).map(p => ({ path:p, branch:"main", dirty:true }));
      case "build_folder_sizes": return {};
      case "get_thumbnail":
        await new Promise(r => setTimeout(r, 900));
        return { thumb:"/home/user/.cache/grove/thumbs/x.jpg", thumb_data:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", duration:null };
      case "thumb_cache_info": return { bytes:0, files:0 };
      case "search_files": case "search_advanced":
        return String(args.query).includes("zzz") ? [] : ENTRIES;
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
  const click = el => el && el.dispatchEvent(new MouseEvent("click", { bubbles:true, cancelable:true }));
  const rootStyle = () => document.documentElement.style;
  const selCount = () => document.querySelectorAll("#content [data-path].selected").length;
  await sleep(350);
  ok("init-render", document.querySelectorAll("#content [data-path]").length >= 8);

  // --- badge dirty menyusul async: render dulu tanpa titik, lalu ditambal ---
  const repoCard = () => document.querySelector('[data-path="/home/user/Projects/RepoKotor"]');
  ok("git-chip-branch-first", !!repoCard() && !!repoCard().querySelector(".git-chip") &&
     !repoCard().querySelector(".git-chip .dirty"));
  const cardsBefore = document.querySelectorAll("#content [data-path]").length;
  await sleep(700);
  ok("git-dirty-dot-patched", !!repoCard().querySelector(".git-chip .dirty"));
  ok("git-badge-no-rerender", document.querySelectorAll("#content [data-path]").length === cardsBefore);

  // --- skeleton saat thumbnail belum masuk, hilang setelah masuk ---
  ok("skeleton-shown-while-loading", !!document.querySelector(".thumb-pending .skeleton"));
  await sleep(1100);
  ok("skeleton-gone-after-thumb", !!document.querySelector(".thumb-slot img") &&
     !document.querySelector('[data-thumb="/home/user/Projects/photo0.png"] .skeleton'));

  // --- aksen default + folder tetap hijau Grove ---
  ok("accent-default-grove", rootStyle().getPropertyValue("--accent").trim() === "#0e7c66");
  ok("folder-still-grove-green", document.getElementById("content").innerHTML.includes("#57b894"));

  // --- Settings: swatch aksen + kepadatan ---
  click(document.getElementById("top-menu-btn")); await sleep(80);
  const setItem = [...document.querySelectorAll(".menu button")].find(b => /Settings/.test(b.textContent));
  click(setItem); await sleep(200);
  const swatches = document.querySelectorAll("[data-accent]");
  ok("accent-swatches-6", swatches.length === 6);
  click(document.querySelector('[data-accent="blue"]')); await sleep(450);
  ok("accent-blue-applies", rootStyle().getPropertyValue("--accent").trim() === "#2563eb");
  ok("accent-blue-active-mark", document.querySelector('[data-accent="blue"]').classList.contains("active"));
  ok("accent-persisted", window.__saved && window.__saved.accent === "blue");
  ok("folder-green-after-accent", document.getElementById("content").innerHTML.includes("#57b894"));
  const dens = document.getElementById("set-density");
  dens.value = "compact"; dens.dispatchEvent(new Event("change", { bubbles:true })); await sleep(450);
  ok("density-compact-applies", document.body.dataset.density === "compact");
  ok("density-compact-sidebar-narrower",
     document.getElementById("sidebar").getBoundingClientRect().width <= 214);
  ok("density-persisted", window.__saved && window.__saved.density === "compact");
  dens.value = "comfortable"; dens.dispatchEvent(new Event("change", { bubbles:true })); await sleep(300);
  ok("density-comfortable-back", document.body.dataset.density === "comfortable" &&
     document.getElementById("sidebar").getBoundingClientRect().width >= 228);
  click(document.querySelector('[data-accent="grove"]')); await sleep(200);
  click(document.getElementById("set-close")); await sleep(150);

  // --- rubber band grid ---
  const cardsNow = () => [...document.querySelectorAll("#content .card")];
  const cards = cardsNow();
  ok("grid-cards-rendered", cards.length >= 4);
  const r0 = cards[0].getBoundingClientRect(), r1 = cards[1].getBoundingClientRect();
  const content = document.getElementById("content");
  const dragBand = async (x1, y1, x2, y2, opts = {}) => {
    content.dispatchEvent(new MouseEvent("mousedown",
      { bubbles:true, cancelable:true, button:0, clientX:x1, clientY:y1, ctrlKey:!!opts.ctrl }));
    document.dispatchEvent(new MouseEvent("mousemove",
      { bubbles:true, cancelable:true, clientX:x2, clientY:y2, ctrlKey:!!opts.ctrl }));
    await sleep(60);
    const during = { band: !!document.querySelector(".rubber-band"), sel: selCount(),
      status: document.getElementById("status-left").textContent };
    if (opts.esc) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key:"Escape", bubbles:true, cancelable:true }));
      // lepas mouse sesudah Esc: klik susulan harus ditelan, bukan menghapus seleksi pulih
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles:true, cancelable:true, clientX:x2, clientY:y2 }));
      content.dispatchEvent(new MouseEvent("click", { bubbles:true, cancelable:true, clientX:x2, clientY:y2 }));
    } else {
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles:true, cancelable:true, clientX:x2, clientY:y2 }));
    }
    await sleep(120);
    return during;
  };
  let d = await dragBand(r0.left - 6, r0.top - 6, r1.right - 4, r1.bottom - 4);
  ok("rubber-band-visible-during-drag", d.band);
  ok("rubber-grid-selects-touched", d.sel >= 2 && selCount() >= 2);
  ok("rubber-status-live", /selected/.test(d.status));
  ok("rubber-band-removed-after", !document.querySelector(".rubber-band"));
  click(content); await sleep(80);
  ok("rubber-selection-survives-click", selCount() >= 2);

  // Ctrl menambah
  click(cardsNow()[0]); await sleep(100);
  const beforeCtrl = selCount();
  const r3 = cardsNow()[3].getBoundingClientRect();
  d = await dragBand(r3.left - 6, r3.top - 6, r3.right - 4, r3.bottom - 4, { ctrl:true });
  ok("rubber-ctrl-adds", beforeCtrl === 1 && selCount() === 2);

  // Esc membatalkan -> seleksi awal pulih
  d = await dragBand(r0.left - 6, r0.top - 6, r1.right - 4, r1.bottom - 4, { esc:true });
  ok("rubber-esc-cancels", selCount() === 2 && !document.querySelector(".rubber-band"));

  // --- rubber band list ---
  click(document.getElementById("view-list")); await sleep(250);
  const rows = [...document.querySelectorAll("#content tr[data-path]")];
  const rr0 = rows[0].getBoundingClientRect(), rr1 = rows[1].getBoundingClientRect();
  d = await dragBand(rr0.left + 4, rr0.top - 4, rr1.right - 4, rr1.bottom - 2);
  ok("rubber-list-selects", selCount() >= 2);
  click(document.getElementById("view-grid")); await sleep(250);

  // --- drag ghost ---
  const card = document.querySelector('[data-path="/home/user/Projects/photo0.png"]');
  click(card); await sleep(100);
  const dt = { data:{}, effectAllowed:"", setData(k,v){ this.data[k]=v; },
    setDragImage(el){ window.__ghost = el; } };
  const ds = new Event("dragstart", { bubbles:true, cancelable:true });
  ds.dataTransfer = dt;
  card.dispatchEvent(ds); await sleep(60);
  ok("drag-ghost-created", !!window.__ghost && window.__ghost.textContent.includes("photo0.png"));
  const de = new Event("dragend", { bubbles:true }); card.dispatchEvent(de); await sleep(40);

  // --- empty folder + aksi New folder ---
  const emptyDir = document.querySelector('[data-path="/home/user/Projects/EmptyDir"]');
  emptyDir.dispatchEvent(new MouseEvent("dblclick", { bubbles:true })); await sleep(350);
  ok("empty-folder-art", !!document.querySelector("#empty .empty-art"));
  ok("empty-folder-action", !!document.getElementById("empty-new-folder"));
  click(document.getElementById("empty-new-folder")); await sleep(200);
  ok("empty-new-folder-opens-modal", !!document.getElementById("modal-input"));
  click(document.getElementById("modal-cancel")); await sleep(120);
  click(document.querySelector('[data-act="projects"]')); await sleep(350);

  // --- search tanpa hasil + Clear search ---
  const si = document.getElementById("search-input");
  si.value = "zzz"; si.dispatchEvent(new Event("input", { bubbles:true })); await sleep(600);
  ok("empty-search-art-action", !!document.querySelector("#empty .empty-art") &&
     !!document.getElementById("empty-clear-search"));
  click(document.getElementById("empty-clear-search")); await sleep(600);
  ok("empty-clear-search-restores", document.querySelectorAll("#content [data-path]").length >= 8);

  // --- trash kosong ---
  click(document.querySelector('[data-act="trash"]')); await sleep(400);
  ok("empty-trash-art", !!document.querySelector("#empty .empty-art") &&
     /Trash is empty/.test(document.getElementById("empty").textContent));

  const pre = document.createElement("pre"); pre.id = "harness-results";
  pre.textContent = out.join("\\n") + "\\nTOTAL " + out.filter(x => x.startsWith("PASS")).length + "/" + out.length;
  document.body.appendChild(pre);
  document.title = "HARNESS-DONE";
})();
`;

const page = html
  .replace(/<script src="app\.js"><\/script>/, "")
  .replace("</body>", () => `<script>${mock}</script><script>${appJs}</script><script>${tests}</script></body>`);
const tmp = join(tmpdir(), "grove-visual-harness.html");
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
