// Harness thumbnail Grove v1.6.3: data URL, nama spasi/unicode,
// gagal generate -> placeholder + retry, fallback preview.
// Jalankan: node tests/thumb-harness.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(root, "ui/index.html"), "utf8");
const appJs = readFileSync(join(root, "ui/app.js"), "utf8");

const mock = `
window.__thumbCalls = {};
const PNG1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
const D = "/home/user/Pictures/RINCI";
const mk = name => ({ name, path: D + "/" + name, is_dir:false, size:100000,
  ext:name.split(".").pop(), modified:1700001000, created:1700000000 });
const ENTRIES = [ mk("biasa.png"), mk("nama spasi.png"), mk("Massal \\u2022 Kuning.png"),
  mk("foto.jpg"), mk("gambar.webp"), mk("ikon.svg"), mk("gagal.png") ];
const CFG = { themeMode:"dark", lang:"en", view:"grid", defaultView:"grid", sidebar:true,
  details:true, bookmarks:[], tags:{}, smartSeeded:true, automationSeeded:true,
  smartFolders:[], automationRules:[], recent:[], starred:[], tabs:null,
  restoreTabs:false, lastPath:D };
window.__TAURI__ = { core: { convertFileSrc: p => "asset://localhost/" + encodeURIComponent(p),
  invoke: async (cmd, args) => {
    switch (cmd) {
      case "load_config": return JSON.stringify(CFG);
      case "save_config": return null;
      case "home_info": return { home:"/home/user", projects:"/home/user/Projects",
        downloads:"/home/user/Downloads", documents:"/home/user/Documents",
        pictures:"/home/user/Pictures", music:"/home/user/Music", mounts:[],
        total:115000000000, used:80000000000 };
      case "list_dir": return ENTRIES;
      case "list_trash": return [];
      case "stat_paths": return ENTRIES;
      case "stat_detail": { const e = ENTRIES.find(x => x.path === args.path) || ENTRIES[0];
        return { ...e, owner:"user", group:"user", permissions:"rw-r--r--", mime:"image/png", width:1440, height:904 }; }
      case "network_status": return { mounts:[], phones:[], backends:{} };
      case "list_drives": return [];
      case "disk_avail": return 32000000000;
      case "dir_signature": return "sig1";
      case "git_badges": return [];
      case "build_folder_sizes": return {};
      case "get_thumbnail": {
        window.__thumbCalls[args.path] = (window.__thumbCalls[args.path] || 0) + 1;
        if (args.path.endsWith("gagal.png") && window.__thumbCalls[args.path] === 1)
          return { thumb:null, thumb_data:null, duration:null };
        return { thumb:"/home/user/.cache/grove/thumbs/abc.jpg", thumb_data:PNG1, duration:null };
      }
      case "get_image_preview": return PNG1;
      case "thumb_cache_info": return { bytes:0, files:0 };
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
  const D = "/home/user/Pictures/RINCI";
  const card = name => document.querySelector('[data-path="' + D + "/" + name + '"]');
  const thumbImg = name => card(name) && card(name).querySelector(".thumb-slot img, .thumb img");
  await sleep(900);

  ok("thumb-biasa-data-url", !!thumbImg("biasa.png") && thumbImg("biasa.png").src.startsWith("data:image/png"));
  ok("thumb-nama-spasi", !!thumbImg("nama spasi.png") && thumbImg("nama spasi.png").src.startsWith("data:"));
  ok("thumb-nama-bullet", !!thumbImg("Massal \\u2022 Kuning.png") && thumbImg("Massal \\u2022 Kuning.png").src.startsWith("data:"));
  ok("thumb-jpg", !!thumbImg("foto.jpg") && thumbImg("foto.jpg").src.startsWith("data:"));
  ok("thumb-webp", !!thumbImg("gambar.webp") && thumbImg("gambar.webp").src.startsWith("data:"));
  // SVG: asset gagal -> fallback data URL backend, bukan tanda tanya
  ok("svg-preview-fallback", !!thumbImg("ikon.svg") && thumbImg("ikon.svg").src.startsWith("data:"));
  // gagal generate: placeholder ikon dokumen, bukan img rusak
  ok("gagal-placeholder-bukan-img-rusak", !!card("gagal.png") &&
     !card("gagal.png").querySelector("img") && !!card("gagal.png").querySelector("svg"));
  ok("tidak-ada-img-asset-rusak", ![...document.querySelectorAll("#content img")]
     .some(i => i.src.startsWith("asset:")));

  // Details preview gambar biasa juga data URL/fallback
  click(card("biasa.png")); await sleep(700);
  const detImg = document.querySelector("#details img, .details img, aside img");
  ok("details-preview", !!detImg && detImg.src.startsWith("data:"));

  // List view: cell thumbnail tetap data URL
  click(document.getElementById("view-list")); await sleep(600);
  ok("list-thumb-data-url", [...document.querySelectorAll("#content img")]
     .some(i => i.src.startsWith("data:")) &&
     ![...document.querySelectorAll("#content img")].some(i => i.src.startsWith("asset:")));
  click(document.getElementById("view-grid")); await sleep(500);

  // Folder dibuka lagi (navigasi pergi-balik): gagal.png dicoba ulang
  click(document.querySelector('[data-act="home"]')); await sleep(600);
  click(document.querySelector('[data-act="pictures"]')); await sleep(900);
  ok("gagal-retry-setelah-navigasi", !!thumbImg("gagal.png") &&
     thumbImg("gagal.png").src.startsWith("data:") &&
     window.__thumbCalls[D + "/gagal.png"] >= 2);

  const pre = document.createElement("pre"); pre.id = "harness-results";
  pre.textContent = out.join("\\n") + "\\nTOTAL " + out.filter(x => x.startsWith("PASS")).length + "/" + out.length;
  document.body.appendChild(pre);
  document.title = "HARNESS-DONE";
})();
`;

const page = html
  .replace(/<script src="app\.js"><\/script>/, "")
  .replace("</body>", () => `<script>${mock}</script><script>${appJs}</script><script>${tests}</script></body>`);
const tmp = join(tmpdir(), "grove-thumb-harness.html");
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
