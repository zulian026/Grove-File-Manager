// Harness uji timer Grove (v1.3.3): polling berhenti saat tidak fokus /
// idle-trim, refresh sekali saat focus, automation timer mengikuti rule
// enabled, idle trim single-shot 60 dtk. Headless Chrome + mock Tauri,
// waktu virtual dipercepat (--virtual-time-budget).
// Jalankan: node tests/timer-harness.mjs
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
  { name:"Valley.png", path:"/home/user/Projects/Valley.png", is_dir:false, size:3800000, ext:"png", modified:1700001000, created:1700000000 },
  { name:"notes.md", path:"/home/user/Projects/notes.md", is_dir:false, size:4000, ext:"md", modified:1700004000, created:1700000000 },
];
const CFG = { themeMode:"dark", lang:"en", view:"grid", defaultView:"grid", sidebar:true, details:true,
  bookmarks:[], tags:{}, smartSeeded:true, automationSeeded:true, smartFolders:[],
  automationRules:[{id:"r1",name:"Rule",enabled:false,watchDir:"/home/user/Downloads",extensions:["pdf"],nameContains:"",minSizeMB:0,action:"move",destDir:"/home/user/Documents",tag:"",renamePattern:""}],
  recent:[], starred:[], tabs:null, restoreTabs:false, lastPath:"/home/user/Projects" };
window.__TAURI__ = { core: { convertFileSrc: p => p, invoke: async (cmd, args) => {
    window.__calls.push(cmd);
    switch (cmd) {
      case "load_config": return JSON.stringify(CFG);
      case "home_info": return { home:"/home/user", projects:"/home/user/Projects",
        downloads:"/home/user/Downloads", documents:"/home/user/Documents",
        pictures:"/home/user/Pictures", music:"/home/user/Music", mounts:[],
        total:115000000000, used:80000000000 };
      case "list_dir": case "stat_paths": return ENTRIES;
      case "network_status": return { mounts:[], phones:[], backends:{} };
      case "disk_avail": return 32000000000;
      case "dir_signature": return "sig1";
      case "build_folder_sizes": return {};
      case "get_thumbnail": return null;
      case "thumb_cache_info": return { bytes:0, files:0 };
      case "automation_preview": return [];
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
  const count = cmd => window.__calls.filter(c => c === cmd).length;
  const T = window.__groveTest;
  let focusState = true;
  document.hasFocus = () => focusState;
  const activity = () => document.body.dispatchEvent(
    new MouseEvent("pointerdown", { bubbles:true, cancelable:true }));
  await sleep(600);
  ok("init-render", !!document.querySelector("[data-path]"));
  ok("automation-timer-off-no-enabled-rule", !!T && !T.automationTimerOn());
  ok("idle-timer-armed", !!T && T.idleTimerOn() && !T.isIdleTrimmed());

  // --- #2 polling berhenti total saat tidak fokus ---
  focusState = false;
  await sleep(300);
  const sigBlur = count("dir_signature");
  await sleep(10000);
  ok("polling-stops-when-blurred", count("dir_signature") === sigBlur);

  // --- #2 focus: refresh sekali saja ---
  const listBefore = count("list_dir");
  focusState = true;
  window.dispatchEvent(new Event("focus"));
  await sleep(400);
  ok("focus-refreshes-once", count("list_dir") - listBefore === 1);

  // --- #3 tanpa rule enabled: tidak ada timer, tidak ada preview ---
  activity();
  const prevBefore = count("automation_preview");
  await sleep(21000);
  ok("automation-no-timer-no-preview", !T.automationTimerOn() &&
     count("automation_preview") === prevBefore);

  // --- #3 toggle rule di Settings menyalakan/mematikan timer ---
  document.dispatchEvent(new KeyboardEvent("keydown", { key:",", ctrlKey:true, bubbles:true }));
  await sleep(300);
  const tog = document.querySelector("[data-auto-toggle]");
  ok("automation-toggle-exists", !!tog);
  if (tog) { tog.click(); await sleep(100); }
  ok("automation-timer-on-when-enabled", T.automationTimerOn());
  if (tog) { tog.click(); await sleep(100); }
  ok("automation-timer-off-when-disabled", !T.automationTimerOn());
  const closeBtn = document.getElementById("set-close");
  if (closeBtn) closeBtn.click();
  await sleep(150);

  // --- #4 idle trim single-shot ~60 dtk setelah aktivitas terakhir ---
  activity();
  ok("idle-timer-single-armed", T.idleTimerOn() && !T.isIdleTrimmed());
  for (let i = 0; i < 20; i++)
    document.body.dispatchEvent(new WheelEvent("wheel", { bubbles:true, cancelable:true }));
  ok("idle-timer-burst-no-stack", T.idleTimerOn() && !T.isIdleTrimmed());
  await sleep(59000);
  ok("idle-not-trimmed-before-60s", !T.isIdleTrimmed());
  await sleep(2500);
  ok("idle-trimmed-at-60s", T.isIdleTrimmed());
  ok("idle-no-timer-after-trim", !T.idleTimerOn());

  // --- #2 polling juga berhenti selama idle-trim (walau fokus) ---
  const sigTrim = count("dir_signature");
  await sleep(10000);
  ok("polling-stops-when-idle-trimmed", count("dir_signature") === sigTrim);

  // --- aktivitas memulihkan + refresh + pasang timer baru ---
  const listTrim = count("list_dir");
  activity();
  await sleep(400);
  ok("activity-restores-and-refreshes", !T.isIdleTrimmed() && T.idleTimerOn() &&
     count("list_dir") > listTrim);
  await sleep(61500);
  ok("idle-trims-again-after-activity", T.isIdleTrimmed() && !T.idleTimerOn());

  const pre = document.createElement("pre"); pre.id = "harness-results";
  pre.textContent = out.join("\\n") + "\\nTOTAL " +
    out.filter(x => x.startsWith("PASS")).length + "/" + out.length;
  document.body.appendChild(pre);
  document.title = "HARNESS-DONE";
})();
`;

const page = html
  .replace(/<script src="app\.js"><\/script>/, "")
  .replace("</body>", () => `<script>${mock}</script><script>${appJs}</script><script>${tests}</script></body>`);
const tmp = join(tmpdir(), "grove-timer-harness.html");
writeFileSync(tmp, page);

const candidates = [process.env.CHROME,
  join(homedir(), "workspace/tools/chrome-for-testing/chrome-linux64/chrome"),
  "google-chrome", "chromium", "chromium-browser"].filter(Boolean);
const chrome = candidates.find(c => c.includes("/") ? existsSync(c) : true);
const dom = execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox",
  "--window-size=1366,768", "--virtual-time-budget=300000", "--dump-dom", "file://" + tmp],
  { encoding: "utf8", timeout: 120000 });
const m = dom.match(/<pre id="harness-results">([\s\S]*?)<\/pre>/);
if (!m) { console.error("Harness tidak menghasilkan hasil. DOM tail:\n", dom.slice(-2000)); process.exit(2); }
console.log(m[1]);
process.exit(m[1].includes("FAIL") ? 1 : 0);
