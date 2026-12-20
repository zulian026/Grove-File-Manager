// Harness portal FileChooser Grove v1.5.0: dialog picker Open/Save.
// Jalankan: node tests/picker-harness.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "ui/index.html"), "utf8");
const appJs = readFileSync(join(root, "ui/app.js"), "utf8");

const mock = `
window.__listeners = {}; window.__answers = []; window.__currentReq = null;
const D = "/home/user/Downloads";
const entry = (name, is_dir, mime) => ({ name, path: D + "/" + name, is_dir,
  size: 1000, ext: name.split(".").pop(), mime: mime || "", modified: 1700001000,
  created: 1700000000, item_count: is_dir ? 2 : null, hidden: false });
const ENTRIES = {
  [D]: [ entry("sub", true), entry("photo.png", false, "image/png"),
         entry("notes.txt", false, "text/plain"), entry("lama.txt", false, "text/plain"),
         entry("a.pdf", false, "application/pdf") ],
  [D + "/sub"]: [ entry("inner.txt", false, "text/plain") ],
  "/home/user": [ entry("Downloads", true) ],
  "/run/media/user/New Volume": [ { name:"hdd.txt", path:"/run/media/user/New Volume/hdd.txt",
    is_dir:false, size:10, ext:"txt", mime:"text/plain", modified:1700001000,
    created:1700000000, item_count:null, hidden:false } ],
};
const CFG = { themeMode:"dark", lang:"en", view:"grid", defaultView:"grid", sidebar:true,
  details:true, bookmarks:[{name:"Sinyal",path:"/home/user/Pictures"}], tags:{}, smartSeeded:true, automationSeeded:true,
  smartFolders:[], automationRules:[], recent:[D+"/photo.png"], starred:[D+"/sub"], tabs:null,
  restoreTabs:false, lastPath:D };
window.__TAURI__ = { core: { convertFileSrc: p => p, invoke: async (cmd, args) => {
    switch (cmd) {
      case "load_config": return JSON.stringify(CFG);
      case "save_config": return null;
      case "home_info": return { home:"/home/user", projects:"/home/user/Projects",
        downloads:D, documents:"/home/user/Documents", pictures:"/home/user/Pictures",
        music:"/home/user/Music", mounts:[], total:115000000000, used:80000000000 };
      case "list_dir": return ENTRIES[args.path] || [];
      case "stat_paths": return (args.paths||[]).map(p=>{const n=p.split("/").pop();return {name:n,path:p,is_dir:!n.includes("."),size:1000,ext:n.split(".").pop(),mime:"",modified:1700001000,item_count:2};});
      case "get_thumbnail": return null;
      case "take_pending_targets": return { actions:[], errors:[] };
      case "take_picker_request": return window.__currentReq;
      case "picker_respond": window.__answers.push(args.answer);
        window.__currentReq = null; return true;
      case "network_status": return { mounts:[], phones:[], backends:{} };
      case "list_drives": return window.__drives || (window.__drives = [
        { device:"/dev/sda2", name:"New Volume", label:"New Volume", size:882325323776,
          fstype:"ntfs", mountpoint:null, removable:false, rotational:true,
          read_only:false, model:"WDC", total:0, avail:0 }]);
      case "mount_drive": window.__drives[0].mountpoint = "/run/media/user/New Volume";
        window.__drives[0].total = 882000000000; window.__drives[0].avail = 400000000000;
        return "/run/media/user/New Volume";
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
  try {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ok = (name, cond) => out.push((cond ? "PASS " : "FAIL ") + name);
  const D = "/home/user/Downloads";
  let nextId = 1;
  const base = { title:"Pilih", app_id:"org.example.App", accept_label:null, modal:true,
    multiple:false, directory:false, filters:[], current_filter:null, choices:[],
    current_folder:D, current_name:null, current_file:null, files:[] };
  async function show(req) {
    window.__currentReq = { ...base, ...req, id: nextId++ };
    window.__listeners["picker-request"]();
    await sleep(350);
  }
  const row = name => [...document.querySelectorAll(".picker-row")]
    .find(r => r.textContent.includes(name));
  await sleep(1500);

  // 1. Open file + filter + choice checkbox.
  await show({ kind:"open",
    filters:[{ name:"Images", patterns:[[0,"*.png"],[1,"image/jpeg"]] },
             { name:"All files", patterns:[[0,"*"]] }],
    current_filter:{ name:"Images", patterns:[[0,"*.png"]] },
    choices:[{ id:"readonly", label:"Read only", options:[], initial:"false" }] });
  ok("picker-open-shown", !!document.querySelector(".picker-modal"));
  ok("picker-shell-sidebar", !!document.querySelector(".picker-side .brand") &&
     document.querySelector(".picker-side").textContent.includes("LIBRARY") &&
     document.querySelector(".picker-side").textContent.includes("FAVORITES") &&
     document.querySelector(".picker-side").textContent.includes("Sinyal"));
  ok("picker-grid-folder-green", !!document.querySelector(".picker-grid .card svg") &&
     document.querySelector(".picker-grid").innerHTML.includes("#57b894"));
  ok("picker-statusbar", document.querySelector(".picker-statusbar").textContent.includes("items"));
  ok("picker-title-head", document.querySelector(".picker-head h2").textContent === "Pilih");
  document.querySelector("#picker-view-list").click(); await sleep(150);
  ok("picker-list-toggle", !!document.querySelector("table.picker-table"));
  document.querySelector("#picker-view-grid").click(); await sleep(150);
  ok("picker-grid-toggle", !!document.querySelector(".picker-grid"));
  ok("filter-dims-nonmatching", row("notes.txt").classList.contains("dim"));
  row("notes.txt").click(); await sleep(120);
  ok("dimmed-not-selectable", !row("notes.txt").classList.contains("selected"));
  document.querySelector("[data-choice='0']").click();
  row("photo.png").click(); await sleep(150);
  document.querySelector("#picker-accept").click(); await sleep(250);
  let a = window.__answers.at(-1);
  ok("open-answer-path", a?.response === 0 && a?.paths[0] === D + "/photo.png");
  ok("open-answer-choice", JSON.stringify(a?.choices) === JSON.stringify([["readonly","true"]]));
  ok("open-answer-filter", a?.current_filter && a?.current_filter.name === "Images");

  // 2. Directory: masuk subfolder, terima folder saat ini.
  await show({ kind:"open", directory:true, title:"Pilih folder" });
  row("sub").dispatchEvent(new MouseEvent("dblclick", { bubbles:true }));
  await sleep(350);
  ok("directory-navigated", document.querySelector(".picker-path").title === D + "/sub" && document.querySelector(".picker-path").textContent.includes("sub"));
  document.querySelector("#picker-accept").click(); await sleep(250);
  a = window.__answers.at(-1);
  ok("directory-answer-current", a?.response === 0 && a?.paths[0] === D + "/sub");

  // 3. Multiple dengan Ctrl.
  await show({ kind:"open", multiple:true });
  row("photo.png").click(); await sleep(150);
  row("notes.txt").dispatchEvent(new MouseEvent("click", { bubbles:true, ctrlKey:true }));
  await sleep(150);
  document.querySelector("#picker-accept").click(); await sleep(250);
  a = window.__answers.at(-1);
  ok("multiple-answer", a?.response === 0 && a?.paths.length === 2);

  // 4. Save: nama awal, timpa file ada -> konfirmasi -> replace.
  await show({ kind:"save", current_name:"baru.txt" });
  ok("save-name-prefilled",
     document.querySelector("#picker-name").value === "baru.txt");
  const nameInput = document.querySelector("#picker-name");
  nameInput.value = "lama.txt";
  nameInput.dispatchEvent(new Event("input", { bubbles:true }));
  document.querySelector("#picker-accept").click(); await sleep(200);
  ok("save-overwrite-confirm", !!document.querySelector("#picker-replace"));
  document.querySelector("#picker-replace").click(); await sleep(250);
  a = window.__answers.at(-1);
  ok("save-answer", a?.response === 0 && a?.paths[0] === D + "/lama.txt");

  // 5. SaveFiles: konflik a.pdf -> konfirmasi -> dua URI.
  await show({ kind:"save-files", files:["a.pdf","b.csv"] });
  document.querySelector("#picker-accept").click(); await sleep(200);
  ok("savefiles-confirm", !!document.querySelector("#picker-replace"));
  document.querySelector("#picker-replace").click(); await sleep(250);
  a = window.__answers.at(-1);
  ok("savefiles-answer", a?.response === 0 &&
     JSON.stringify(a?.paths) === JSON.stringify([D + "/a.pdf", D + "/b.csv"]));

  // 5b. Sidebar Recent menampilkan entri recent.
  await show({ kind:"open" });
  document.querySelector("[data-virtual='recent']").click(); await sleep(350);
  ok("picker-recent", !!row("photo.png") &&
     document.querySelector(".picker-path").textContent.includes("Recent"));
  document.dispatchEvent(new KeyboardEvent("keydown", { key:"Escape", bubbles:true }));
  await sleep(250);

  // 5c. Locations picker menampilkan HDD belum mount; klik me-mount lalu membuka.
  await show({ kind:"open" });
  const drv = [...document.querySelectorAll(".picker-side [data-drive]")]
    .find(b => b.textContent.includes("New Volume"));
  ok("picker-locations-hdd", !!drv && drv.textContent.includes("not mounted"));
  drv.click(); await sleep(500);
  ok("picker-drive-mount-open", !!row("hdd.txt"));
  row("hdd.txt").click(); await sleep(150);
  document.querySelector("#picker-accept").click(); await sleep(250);
  a = window.__answers.at(-1);
  ok("picker-drive-answer", a?.response === 0 &&
     a?.paths[0] === "/run/media/user/New Volume/hdd.txt");

  // 6. Esc = batal response 1.
  await show({ kind:"open" });
  document.dispatchEvent(new KeyboardEvent("keydown", { key:"Escape", bubbles:true }));
  await sleep(250);
  a = window.__answers.at(-1);
  ok("esc-cancel", a?.response === 1 && a?.paths.length === 0);
  ok("picker-closed", !document.querySelector(".picker-modal"));

  } catch (e) { out.push("FAIL exception:" + e.message); }
  const pre = document.createElement("pre"); pre.id = "harness-results";
  pre.textContent = out.join("\\n") + "\\nTOTAL " + out.filter(x => x.startsWith("PASS")).length + "/" + out.length;
  document.body.appendChild(pre);
  document.title = "HARNESS-DONE";
})();
`;

const page = html
  .replace(/<script src="app\.js"><\/script>/, "")
  .replace("</body>", () => `<script>${mock}</script><script>${appJs}</script><script>${tests}</script></body>`);
const tmp = join(tmpdir(), "grove-picker-harness.html");
writeFileSync(tmp, page);

const candidates = [process.env.CHROME,
  join(homedir(), "workspace/tools/chrome-for-testing/chrome-linux64/chrome"),
  "google-chrome", "chromium", "chromium-browser"].filter(Boolean);
const chrome = candidates.find(c => c.includes("/") ? existsSync(c) : true);
const dom = execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox",
  "--window-size=1366,768", "--virtual-time-budget=30000", "--dump-dom", "file://" + tmp + "?picker=1"],
  { encoding: "utf8", timeout: 60000 });
const m = dom.match(/<pre id="harness-results">([\s\S]*?)<\/pre>/);
if (!m) { console.error("Harness tidak menghasilkan hasil. DOM tail:\n", dom.slice(-2000)); process.exit(2); }
console.log(m[1]);
process.exit(m[1].includes("FAIL") ? 1 : 0);
