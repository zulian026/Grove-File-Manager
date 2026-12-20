// Harness integrasi default Grove v1.4.2: target dari CLI/D-Bus.
// Jalankan: node tests/open-targets-harness.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "ui/index.html"), "utf8");
const appJs = readFileSync(join(root, "ui/app.js"), "utf8");

const mock = `
window.__calls = []; window.__saved = null; window.__listeners = {};
const ENTRIES = [
  { name:"photo0.png", path:"/home/user/Downloads/photo0.png", is_dir:false, size:1000, ext:"png", modified:1700001000, created:1700000000 },
  { name:"photo1.png", path:"/home/user/Downloads/photo1.png", is_dir:false, size:1000, ext:"png", modified:1700001000, created:1700000000 },
  { name:"pack.zip", path:"/home/user/Downloads/pack.zip", is_dir:false, size:2000, ext:"zip", modified:1700001000, created:1700000000 },
];
const CFG = { themeMode:"dark", lang:"en", view:"grid", defaultView:"grid", sidebar:true, details:true,
  bookmarks:[], tags:{}, smartSeeded:true, automationSeeded:true, smartFolders:[], automationRules:[],
  recent:[], starred:[], tabs:null, restoreTabs:false, lastPath:"/home/user/Downloads" };
let pendingQueue = [
  { actions:[
      { kind:"folder", path:"/home/user/Downloads",
        select:["/home/user/Downloads/photo0.png","/home/user/Downloads/photo1.png"], properties:null },
      { kind:"archive", path:"/home/user/Downloads/pack.zip", select:[], properties:null },
    ],
    errors:[{ input:"/home/user/Downloads/gone.txt", reason:"missing" }] },
  { actions:[
      { kind:"folder", path:"/home/user/Downloads",
        select:["/home/user/Downloads/photo0.png"],
        properties:"/home/user/Downloads/photo0.png" },
    ], errors:[] },
];
window.__TAURI__ = { core: { convertFileSrc: p => p, invoke: async (cmd, args) => {
    window.__calls.push(cmd);
    switch (cmd) {
      case "load_config": return JSON.stringify(CFG);
      case "save_config": window.__saved = JSON.parse(args.json); return null;
      case "home_info": return { home:"/home/user", projects:"/home/user/Projects",
        downloads:"/home/user/Downloads", documents:"/home/user/Documents",
        pictures:"/home/user/Pictures", music:"/home/user/Music", mounts:[],
        total:115000000000, used:80000000000 };
      case "list_dir": return ENTRIES;
      case "archive_entries": return [
        { path:"inside.txt", name:"inside.txt", is_dir:false, size:10, modified:1700000000 } ];
      case "take_pending_targets": return pendingQueue.shift() || { actions:[], errors:[] };
      case "stat_detail": { const e = ENTRIES.find(x => x.path === args.path) || ENTRIES[0];
        return { ...e, owner:"user", group:"user", permissions:"rw-r--r--", mime:"image/png" }; }
      case "network_status": return { mounts:[], phones:[], backends:{} };
      case "dir_signature": return "sig1";
      case "git_badges": return [];
      case "build_folder_sizes": return {};
      default: return null;
    }
  } }, event: { listen: async (name, cb) => { window.__listeners[name] = cb; return () => {}; } },
  webview: { getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }) } };
`;

const tests = `
(async () => {
  const out = [];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ok = (name, cond) => out.push((cond ? "PASS " : "FAIL ") + name);
  await sleep(600);
  // Target awal: tab folder Downloads aktif, 2 file terseleksi, tab arsip ada.
  const tabs = [...document.querySelectorAll("#tabbar .tab")];
  ok("initial-tabs-opened", tabs.length >= 3);
  ok("initial-folder-tab-active", tabs.some(t => t.classList.contains("active") &&
     /Downloads/.test(t.textContent)));
  ok("initial-selection-applied",
     document.querySelectorAll("#content [data-path].selected").length === 2);
  ok("archive-tab-created", tabs.some(t => /pack\\.zip/.test(t.textContent)));
  ok("missing-target-toast", /Path not found/.test(document.body.textContent));
  // Event D-Bus berikutnya: ShowItemProperties membuka dialog Properties.
  ok("open-targets-listener", typeof window.__listeners["open-targets"] === "function");
  window.__listeners["open-targets"]();
  await sleep(700);
  ok("properties-dialog-opened", /Properties/.test(document.body.textContent) &&
     /photo0\\.png/.test(document.body.textContent));
  const pre = document.createElement("pre"); pre.id = "harness-results";
  pre.textContent = out.join("\\n") + "\\nTOTAL " + out.filter(x => x.startsWith("PASS")).length + "/" + out.length;
  document.body.appendChild(pre);
  document.title = "HARNESS-DONE";
})();
`;

const page = html
  .replace(/<script src="app\.js"><\/script>/, "")
  .replace("</body>", () => `<script>${mock}</script><script>${appJs}</script><script>${tests}</script></body>`);
const tmp = join(tmpdir(), "grove-open-targets-harness.html");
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
