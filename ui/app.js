"use strict";
/* Grove v1.3.0 frontend. Backend contract: see task spec; all invoke()
   argument names are camelCase exactly as specified there. */
const IS_BROWSER = typeof window !== "undefined" && typeof document !== "undefined";
const invoke = IS_BROWSER && window.__TAURI__ ? window.__TAURI__.core.invoke
  : () => Promise.reject(new Error("Tauri unavailable"));
const convertFileSrc = IS_BROWSER && window.__TAURI__ ? window.__TAURI__.core.convertFileSrc : p => p;
/* Surface unexpected JS errors instead of leaving a blank window. */
function showFatalError(err) {
  if (!IS_BROWSER || !document.body) return;
  let el = document.getElementById("fatal-error");
  if (!el) {
    el = document.createElement("div");
    el.id = "fatal-error";
    el.style.cssText = "position:fixed;left:16px;right:16px;bottom:16px;z-index:999;" +
      "background:#5c1a1a;color:#ffe1e1;border:1px solid #a33;border-radius:12px;" +
      "padding:14px 16px;font:13px/1.5 system-ui,sans-serif;white-space:pre-wrap;word-break:break-word";
    document.body.appendChild(el);
  }
  el.textContent = "Grove error: " + String((err && (err.stack || err.message)) || err);
}
if (IS_BROWSER) {
  window.addEventListener("error", e => showFatalError(e.error || e.message));
  window.addEventListener("unhandledrejection", e => showFatalError(e.reason));
}

/* ---------------- icons (inline SVG, stroke) ---------------- */
const P = {
  home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  star:'<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  trash:'<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  download:'<path d="M12 4v11"/><path d="m6.5 10.5 5.5 5.5 5.5-5.5"/><path d="M4 20h16"/>',
  doc:'<path d="M6 2.5h8L19 7.5v14H6z"/><path d="M13.5 2.5v5.5H19"/><path d="M9 13h6M9 17h6"/>',
  image:'<rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="10" r="1.8"/><path d="m4 18 5.5-5.5 3.5 3.5L17.5 11 21 15"/>',
  music:'<path d="M9 18.5V5l11-2v13"/><circle cx="6" cy="18.5" r="3"/><circle cx="17" cy="16" r="3"/>',
  disk:'<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 13.5h.01M17 13.5h.01"/>',
  chevL:'<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  chevR:'<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  chevU:'<path d="m5.5 14.5 6.5-6.5 6.5 6.5"/>',
  chevD:'<path d="m6 9.5 6 6 6-6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.8-4.8"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/>',
  moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  panel:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/>',
  panelL:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.5 4.5v15"/>',
  columns:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15"/>',
  dots:'<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  sort:'<path d="M7 4v13"/><path d="m3.5 13.5 3.5 3.5 3.5-3.5"/><path d="M17 20V7"/><path d="m13.5 10.5 3.5-3.5 3.5 3.5"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  cut:'<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5 20 19M8 16.5 20 5"/>',
  paste:'<rect x="5" y="4.5" width="14" height="17" rx="2"/><path d="M9 4.5a3 3 0 0 1 6 0"/>',
  rename:'<path d="M4 20h4.5L20 8.5a2.1 2.1 0 0 0-3-3L5.5 17z"/><path d="m14.5 7 3 3"/>',
  dup:'<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
  open:'<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 13.5V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19V7a1.5 1.5 0 0 1 1.5-1.5H11"/>',
  restore:'<path d="M4 10a8 8 0 1 1-1 6"/><path d="M3.5 4.5v6h6"/>',
  check:'<path d="m4.5 12.5 5 5 10-11"/>',
  eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  refresh:'<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20.5 3.5v5h-5"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',
  file:'<path d="M6 2.5h8L19 7.5v14H6z"/><path d="M13.5 2.5v5.5H19"/>',
  archive:'<rect x="3.5" y="4" width="17" height="5" rx="1"/><path d="M5 9v10a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V9"/><path d="M10 13.5h4"/>',
  code:'<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  video:'<rect x="3" y="5.5" width="13" height="13" rx="2"/><path d="m16 10.5 5-3v9l-5-3"/>',
  sheet:'<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M4 9.5h16M4 15h16M9.5 9.5v11M15 9.5v11"/>',
  bookmark:'<path d="M6.5 3.5h11V21L12 16.5 6.5 21z"/>',
  tag:'<path d="M3.5 12.5v-9h9L21 12l-8.5 8.5z"/><circle cx="8" cy="8" r="1.6"/>',
  terminal:'<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m7 9.5 3.5 3L7 15.5M13 16h4.5"/>',
  play:'<path d="M7 4.5v15l13-7.5z"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  link:'<path d="M10.5 13.5a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 1 0-6.4-6.4l-1.5 1.5"/><path d="M13.5 10.5a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 1 0 6.4 6.4l1.5-1.5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  eject:'<path d="m12 5 7 8H5z"/><path d="M5 19.5h14"/>',
  layers:'<path d="m12 3.5 9 4.5-9 4.5-9-4.5z"/><path d="m3.5 12.5 8.5 4.2 8.5-4.2M3.5 16.5l8.5 4.2 8.5-4.2"/>',
  select:'<rect x="4" y="4" width="16" height="16" rx="3" stroke-dasharray="4 3"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
  undo:'<path d="M8.5 6 4 10.5 8.5 15"/><path d="M4 10.5h10a6 6 0 0 1 0 12h-3"/>',
  key:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14.5h10"/>',
  miller:'<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M9 4.5v15M15 4.5v15"/>',
  gallery:'<rect x="3" y="4" width="18" height="13" rx="2"/><circle cx="8.5" cy="9" r="1.6"/><path d="m4 15 5-4.5 3.5 3L17 9.5l4 3.5"/><path d="M7 20.5h.01M12 20.5h.01M17 20.5h.01"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.6 4 5.6 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.6-4-9s1.3-6.4 4-9z"/>',
  phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  share:'<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="5.5" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="m8.2 10.8 7-4M8.2 13.2l7 4"/>',
  gauge:'<path d="M4 14a8 8 0 1 1 16 0"/><path d="m12 14 4.5-4.5"/><path d="M4 18.5h16"/>',
  branch:'<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-5 3.5-8.5 5"/>',
  lock:'<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><path d="M12 15v2"/>',
  spark:'<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15.5v4M17 17.5h4"/>',
  zap:'<path d="M13 2.5 4.5 13.5H11L9.5 21.5 19 10h-6.5z"/>',
  dupFiles:'<rect x="3.5" y="7" width="12" height="13" rx="2"/><path d="M8.5 7V5.5A2 2 0 0 1 10.5 3.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-2"/>',
};
const ico = (name, size = 19, sw = 1.7) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${P[name] || ""}</svg>`;
const leafLogo = `<svg width="19" height="19" viewBox="0 0 24 24" fill="#fff"><path d="M5 19C5 10 10 4.5 20 4c.5 10-5 15.5-13.5 15.5L5 19z" opacity=".95"/><path d="M5 19c1-5.5 4.5-10 10-12.5C10.5 10 7.5 14 6.8 19.6z" fill="#0a5f4d" opacity=".55"/></svg>`;

/* All folders share one Grove green (tab darker, body mint) — no per-name colors. */
const FOLDER_DARK = "#0e7c66", FOLDER_LIGHT = "#57b894";
function folderSVG(name, w = 104) {
  const h = Math.round(w * 0.78);
  return `<svg width="${w}" height="${h}" viewBox="0 0 104 81">
    <path d="M4 14a7 7 0 0 1 7-7h24l9 10h49a7 7 0 0 1 7 7v8H4z" fill="${FOLDER_DARK}"/>
    <rect x="10" y="20" width="84" height="10" rx="3" fill="#f4f1e8"/>
    <path d="M4 30a7 7 0 0 1 7-7h82a7 7 0 0 1 7 7v37a7 7 0 0 1-7 7H11a7 7 0 0 1-7-7z" fill="${FOLDER_LIGHT}"/>
  </svg>`;
}
const DOC_COLORS = { pdf:"#e15a4e", xls:"#1d9e75", xlsx:"#1d9e75", csv:"#1d9e75", zip:"#cf8a35", tar:"#cf8a35", gz:"#cf8a35", "7z":"#cf8a35", rar:"#cf8a35", xz:"#cf8a35", bz2:"#cf8a35", md:"#6d84a8", markdown:"#6d84a8", txt:"#8b998f", doc:"#3a6fb5", docx:"#3a6fb5", ppt:"#d96c33", pptx:"#d96c33", mp3:"#c2547a", wav:"#c2547a", flac:"#c2547a", ogg:"#c2547a", mp4:"#7c63b8", mkv:"#7c63b8", webm:"#7c63b8", mov:"#7c63b8", rs:"#b5533c", js:"#c9a227", ts:"#3a6fb5", py:"#3a7ca5", html:"#d96c33", css:"#3a6fb5", json:"#8b998f", toml:"#8b998f", sh:"#57b894" };
function docSVG(entry, w = 62) {
  const ext = ((entry && entry.ext) || "").toUpperCase().slice(0, 4) || "FILE";
  const color = DOC_COLORS[entry && entry.ext] || "#7d8b82";
  const h = Math.round(w * 1.22);
  return `<svg width="${w}" height="${h}" viewBox="0 0 62 76">
    <path d="M8 2h32l14 14v52a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6z" fill="${color}"/>
    <path d="M40 2l14 14H45a5 5 0 0 1-5-5z" fill="rgba(255,255,255,.45)"/>
    <text x="10" y="62" font-family="Inter,sans-serif" font-size="13" font-weight="700" fill="#fff">${ext}</text>
  </svg>`;
}
const IMG_EXTS = ["png","jpg","jpeg","gif","webp","svg","bmp","avif"];
const VID_EXTS = ["mp4","mkv","webm","mov","avi","m4v"];
const AUD_EXTS = ["mp3","wav","flac","ogg","m4a","aac","opus"];
const DOC_EXTS = ["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","md","markdown","csv","odt","rtf"];
const ARC_EXTS = ["zip","tar","gz","tgz","xz","bz2","7z","rar"];
const TXT_EXTS = ["txt","md","markdown","rs","js","ts","jsx","tsx","py","html","css","json","toml","yaml","yml","sh","c","h","cpp","java","go","xml","csv","log","ini","cfg","conf"];
const isImage = e => !e.is_dir && IMG_EXTS.includes(e.ext);
const isArchive = e => !e.is_dir && (ARC_EXTS.includes(e.ext) || /\.tar\.(gz|xz|bz2)$/i.test(e.name || ""));
function categoryOf(e) {
  if (e.is_dir) return "folders";
  if (IMG_EXTS.includes(e.ext)) return "images";
  if (VID_EXTS.includes(e.ext)) return "videos";
  if (AUD_EXTS.includes(e.ext)) return "audio";
  if (isArchive(e)) return "archives";
  if (DOC_EXTS.includes(e.ext)) return "documents";
  return "other";
}

/* ---------------- i18n (English default, Indonesian option) ---------------- */
const I18N = {
  en: { library:"LIBRARY", favorites:"FAVORITES", locations:"LOCATIONS", tags:"TAGS",
    home:"Home", recent:"Recent", starred:"Starred", trash:"Trash", projects:"Projects",
    downloads:"Downloads", documents:"Documents", pictures:"Pictures", music:"Music",
    localDisk:"Local disk", storage:"Storage", usedOf:"used", available:"available",
    new:"New", newFolder:"New folder", newText:"Text file", newMarkdown:"Markdown note",
    newCustom:"Custom file…", searchFiles:"Search files", play:"Play", open:"Open", openWith:"Open with…",
    cut:"Cut", copy:"Copy", paste:"Paste", duplicate:"Duplicate", rename:"Rename",
    star:"Star", unstar:"Unstar", copyPath:"Copy path", pathCopied:"Path copied",
    moveTrash:"Move to Trash", properties:"Properties", quickLook:"Quick Look",
    compress:"Compress", extractHere:"Extract here", extractFolder:"Extract to folder",
    createLink:"Create link", addFavorites:"Add to Favorites", removeFavorite:"Remove from Favorites",
    terminal:"Open terminal here", vscode:"Open in VS Code", run:"Run",
    settings:"Settings", shortcuts:"Keyboard shortcuts", select:"Select", selectAll:"Select all",
    invert:"Invert selection", byPattern:"By pattern…", refresh:"Refresh",
    showHidden:"Show hidden files", hideHidden:"Hide hidden files",
    emptyTrash:"Empty Trash", restore:"Restore", restoreAll:"Restore all",
    deletePerm:"Delete permanently", bulkRename:"Bulk rename…", cancel:"Cancel",
    create:"Create", save:"Save", apply:"Apply", close:"Close", details:"Details",
    clearHistory:"Clear history", sortName:"Name", sortModified:"Modified", sortSize:"Size", sortType:"Type",
    groupBy:"Group by", groupNone:"None", ascending:"Ascending", descending:"Descending",
    undo:"Undo", undone:"Undone", calculating:"Calculating…", calculate:"Calculate",
    searchResults:"Search results", all:"All", folders:"Folders", images:"Images",
    documentsC:"Documents", videos:"Videos", audio:"Audio", archives:"Archives",
    subfolders:"Subfolders", content:"Content", anySize:"Any size", anyDate:"Any date",
    today:"Today", thisWeek:"This week", thisMonth:"This month",
    theme:"Theme", language:"Language", defaultView:"Default view", iconSize:"Icon size",
    showHiddenDefault:"Show hidden files by default", confirmTrash:"Confirm before moving to Trash",
    singleClick:"Single-click to open", restoreTabs:"Restore tabs on startup",
    dualPane:"Dual pane", dark:"Dark", light:"Light", system:"System", grid:"Grid", list:"List",
    diskUsage:"Disk usage", eject:"Eject", setDefault:"Set as default",
    replace:"Replace", skip:"Skip", keepBoth:"Keep both", applyToAll:"Apply to all",
    conflictsTitle:"Some items already exist", selected:"selected", items:"items",
    newTab:"New tab", closeTab:"Close tab", closeOthers:"Close others", duplicateTab:"Duplicate tab",
    goTo:"Go to", commandPalette:"Command palette", copied:"copied", cutDone:"cut",
    pasted:"Pasted", moved:"Moved", nothingUndo:"Nothing to undo",
    columns:"Columns", gallery:"Gallery", gridView:"Grid view", listView:"List view",
    columnsView:"Columns view", galleryView:"Gallery view", yesterday:"Yesterday",
    folderWord:"Folder", fileWord:"File", imageWord:"image", documentWord:"document",
    archiveWord:"archive", audioWord:"audio", videoWord:"video", sourceWord:"source",
    spreadsheet:"Spreadsheet", presentation:"Presentation", textDocument:"Text document",
    shellScript:"Shell script", matchesFor:"matches for", matchFor:"match for",
    inTrash:"in Trash", trashEmpty:"Trash is empty", folderOne:"folder", folderMany:"folders",
    fileOne:"file", fileMany:"files", itemOne:"item", itemMany:"items",
    emptyFolder:"This folder is empty", emptyFolderSub:"Drag files here or create a folder.",
    noMatches:"No matches", nothingFoundFor:"Nothing found for",
    noRecent:"No recent items", noRecentSub:"Files and folders you open will appear here.",
    nothingStarred:"Nothing starred yet", nothingStarredSub:"Star an item from its details panel or context menu.",
    trashEmptySub:"Deleted items will appear here.", noTagItems:"No items with this tag",
    noTagItemsSub:"Add the tag from an item's details panel.",
    permissions:"Permissions", owner:"Owner", dimensions:"Dimensions", location:"Location",
    created:"Created", modified:"Modified", accessed:"Accessed", information:"Information",
    tagsWord:"Tags", addTag:"Add tag", removeTag:"Remove tag", tagName:"Tag name", add:"Add",
    selectItemDetails:"Select an item to see its details.", plusFolders:"+ folders",
    name:"Name", path:"Path", type:"Type", size:"Size", symlinkTarget:"Symlink target",
    gitBranch:"Git branch", dirty:"dirty", loading:"Loading…", noApps:"No applications found.",
    defaultBadge:"DEFAULT", previous:"Previous", next:"Next", truncated:"truncated",
    moreItems:"more", openNewTab:"Open in new tab", openPane2:"Open in pane 2", pane2Hint:"pane 2",
    byType:"By type", permissionsColumn:"Permissions column", ownerColumn:"Owner column",
    hideDetails:"Hide details panel", showDetails:"Show details panel",
    hideSidebar:"Hide sidebar", showSidebar:"Show sidebar", toggleSidebar:"Toggle sidebar",
    toggleDetails:"Toggle details panel", toggleTheme:"Toggle theme", menu:"Menu",
    folderActions:"Folder actions", clearSearch:"Clear search", up:"Up", back:"Back", forward:"Forward",
    closePane:"Close pane", dropHint:"Drop files to copy them here",
    conflictsBody:"item(s) already exist in the destination:", moving:"Moving…", copying:"Copying…",
    filesWord:"files", transferCancelled:"Transfer cancelled", clipboardEmpty:"Clipboard is empty",
    movedToTrashOne:"Moved to Trash", movedToTrashMany:"items moved to Trash",
    willMoveTrash:"item(s) will be moved to Trash.", deletedPerm:"Deleted permanently",
    deleteReportA:"item(s) deleted.", deleteReportB:"could not be deleted:",
    alreadyFavorites:"Already in Favorites", openFolderFirst:"Open a folder first",
    folderName:"Folder name", untitledFolder:"Untitled folder", untitled:"Untitled",
    fileNameExt:"File name (with extension)", nameEmpty:"Name is empty",
    extracted:"Extracted", runConfirm:"Only do this for programs you trust.",
    extractOverwrite:"Extracting would overwrite:", deleteForever:"item(s) will be deleted forever. This cannot be undone.",
    deleteForeverShort:"item(s) will be deleted forever.", emptyTrashBody:"All items in Trash will be deleted permanently.",
    trashEmptied:"Trash emptied", renameTag:"Rename tag", deleteTag:"Delete tag", tagWord:"Tag",
    prefix:"Prefix", suffix:"Suffix", findWord:"Find", replaceWord:"Replace",
    numbering:"Numbering (e.g. _{n:03})", startAt:"Start at", caseWord:"Case",
    noChange:"No change", conflictNames:"name(s) conflict or are invalid.",
    typeCommand:"Type a command…", noCommand:"No matching command.",
    patternLabel:"Pattern (e.g. *.png)", nothingHere:"Nothing here.",
    openOtherPaneFirst:"Open a folder in the other pane first",
    groupFolders:"Folders", groupImages:"Images", groupDocuments:"Documents", groupVideos:"Videos",
    groupAudio:"Audio", groupArchives:"Archives", groupOther:"Other", groupToday:"Today",
    groupYesterday:"Yesterday", groupWeek:"This week", groupEarlier:"Earlier",
    groupSmall:"Small (< 1 MB)", groupMedium:"Medium (1–100 MB)", groupLarge:"Large (> 100 MB)",
    findDuplicates:"Find duplicates", largestFiles:"Largest files",
    scanning:"Scanning…", hashing:"Hashing…", comparing:"Comparing…", working:"Working…",
    cancelScan:"Cancel scan", scanCancelled:"Scan cancelled — showing partial results if any.",
    noDuplicates:"No duplicate files found.", duplicateGroups:"duplicate group(s)",
    wastedSpace:"wasted", eachWord:"each", copiesWord:"copies",
    moveSelectedTrash:"Move selected to Trash", confirmMoveTrash:"Click again to confirm",
    selectedSize:"selected", openLocation:"Open location", trashThis:"Move to Trash",
    largestIn:"Largest files in", noFilesFound:"No files found.",
    imageTools:"Image tools", convertTo:"Convert to", resize:"Resize", rotate:"Rotate",
    compressImage:"Compress…", customWidth:"Custom width…", widthPx:"Width (px)",
    qualityLabel:"Quality (1–100)", invalidNumber:"Enter a valid number.",
    videoTools:"Video tools", compress720:"Compress 720p", compress480:"Compress 480p",
    verticalVideo:"Vertical 9:16 (Sinyal Kini)", extractAudio:"Extract audio MP3",
    makeGif:"Make GIF", saveFrame:"Save frame PNG", processingMedia:"Processing media…",
    mediaDone:"Done", mediaCancelled:"Processing cancelled.",
    archivePreview:"Preview", extractTo:"Extract to…", extractDest:"Destination folder",
    extractedTo:"Extracted to", archiveSearchNote:"in archive",
    connectServer:"Connect to server…", connectPhone:"Connect phone…",
    refreshLocations:"Refresh locations", disconnect:"Disconnect", disconnected:"Disconnected",
    protocol:"Protocol", host:"Host", sharePath:"Share / path", username:"Username (optional)",
    connect:"Connect", connecting:"Connecting…", connectedTo:"Connected",
    smbMissing:"SMB support is not installed. Install it, then try again:",
    davNote:"WebDAV, FTP and SFTP are provided by the gvfs package:",
    mtpMissing:"Android phone (MTP) support is not installed. Install it, then reconnect the phone:",
    phoneSteps:"Connect the phone with a USB cable, unlock it, and choose File Transfer (MTP) in the USB notification. Then refresh.",
    phoneFound:"Phone found", noPhone:"No phone detected yet.", refreshNow:"Refresh",
    shareLocal:"Share on local network", shareTitle:"Share on local network",
    shareWarn:"Anyone on this local network who opens the link can download this item. Only share on a trusted network, and stop sharing when you are done.",
    copyUrl:"Copy URL", urlCopied:"URL copied", stopSharing:"Stop sharing", sharingStopped:"Sharing stopped",
    animations:"Animations", animationsSub:"Fade/slide transitions (off if the system prefers reduced motion)",
    reduceMemory:"Reduce memory when idle", reduceMemorySub:"Lighter renderer + release caches after 60s idle (applies fully after restart)",
    perFolder:"Remember view per folder", perFolderSub:"View, sort, zoom and grouping per folder",
    thumbCache:"Thumbnail cache", clearCache:"Clear", cacheFiles:"files",
    viewModesKey:"Grid / List / Columns / Gallery view",
    homeEndKey:"First / last item", pageKey:"Page up / down",
    columnsKey:"Move between columns / items", galleryKey:"Previous / next in gallery",
    archiveKey:"Leave archive folder / archive",
    skNewCloseTab:"New / close tab", skNextPrevTab:"Next / previous tab", skGoTab:"Go to tab",
    skMiddle:"Open in new tab / close tab", skPath:"Edit path (Tab completes)", skDual:"Dual pane",
    skSwitchPane:"Switch pane", skCopyMovePane:"Copy / move to other pane", skFavorite:"Add folder to Favorites",
    skQuickLook:"Quick Look (←/→ to browse)", skProperties:"Properties", skUndo:"Undo",
    skClipboard:"Copy / cut / paste (system clipboard)", skSelectAll:"Select all", skNewFolder:"New folder",
    skRename:"Rename", skTrash:"Move to Trash", skOpen:"Open", skUp:"Up one folder",
    skBackFwd:"Back / forward", skSearch:"Search", skHidden:"Hidden files", skSidebar:"Toggle sidebar",
    skRefresh:"Refresh", skZoom:"Icon zoom", skSettings:"Settings", skPalette:"Command palette",
    skHelp:"This help", skClose:"Close / clear", groupWord:"Group", othersWord:"Others",
    gitPanel:"Git", gitChanges:"Changes", staged:"Staged", unstaged:"Unstaged", untracked:"Untracked",
    stage:"Stage", unstage:"Unstage", stageAll:"Stage all", discard:"Discard",
    discardConfirm:"Discard changes in", commit:"Commit", commitMessage:"Commit message…",
    pull:"Pull", push:"Push", newBranch:"New branch", branchName:"Branch name",
    gitLog:"Log", noChanges:"Working tree clean.", noGitRepo:"Not a Git repository.",
    openMissing:"Path not found", openRemote:"Remote file:// host is not supported",
    openUnsupported:"Only local paths and file:// URIs can be opened",
    noGitIdentity:"Git user name/email is not set — commits may fail.",
    commitDone:"Committed", runProject:"Run project", projectActions:"Project actions",
    output:"Output", stop:"Stop", clearLog:"Clear", copyLog:"Copy log", running:"Running…",
    exitCode:"Exit code", alreadyRunning:"A process is already running in this tab.",
    noProject:"No project detected in this folder.", outputEmpty:"No output yet.",
    cleanBuild:"Clean build folders", cleanBuildTitle:"Clean build folders",
    trackedByGit:"tracked by git", totalSelected:"Total selected",
    noBuildFolders:"No build folders found here.", codeSearch:"Code search",
    codeSearchTitle:"Search in code", searchCodePlaceholder:"Search code… (Enter)",
    caseSensitive:"Case sensitive", wholeWord:"Whole word", regex:"Regex",
    results:"results", cancelSearch:"Cancel", searchingCode:"Searching code…",
    noCodeResults:"No matches in code.", limitedResults:"showing first",
    smartFolders:"SMART FOLDERS", newSmartFolder:"New smart folder",
    editSmartFolder:"Edit smart folder", smartName:"Name", rootFolder:"Root folder",
    extensions:"Extensions", extensionsHint:"comma separated", category:"Category",
    keyword:"Name keyword", contentKeyword:"Content keyword", minSizeMB:"Min size (MB)",
    modifiedDays:"Modified within (days, 0 = any)", tagOptional:"Tag (optional)",
    anyCategory:"Any category", videosThisWeek:"Videos this week",
    filesOver500:"Files over 500 MB", deleteSmartConfirm:"Delete this smart folder?",
    automation:"Automation", automationSub:"Rules run while Grove is open",
    addRule:"Add rule", editRule:"Edit rule", ruleName:"Rule name", watchDir:"Watch folder",
    nameContains:"Name contains", action:"Action", destDir:"Destination folder",
    renamePattern:"Rename pattern", runNow:"Run now", automationLog:"Automation log",
    undoEntry:"Undo", moveAction:"Move", copyAction:"Copy", renameAction:"Rename",
    tagAction:"Tag", enabled:"Enabled", previewFiles:"Matching files",
    applyAutomation:"Apply", noMatchingFiles:"No matching files.",
    automationDone:"Automation applied", destInsideWatch:"Destination is inside the watch folder — that would loop.",
    downloadsRule:"Downloads PDFs to Documents", automationEmpty:"No rules yet.",
    logEmpty:"Nothing yet.", sensitiveHidden:"Sensitive file — values hidden",
    copyVarNames:"Copy variable names", varNamesCopied:"Variable names copied",
    reveal:"Reveal", revealConfirmTitle:"Reveal sensitive values?",
    revealConfirmBody:"Values in this file will be shown on screen:",
    secretFile:"Sensitive file", skGit:"Git panel", skCodeSearch:"Code search",
    edit:"Edit", deleteWord:"Delete",
    accent:"Accent color", accentSub:"UI accent only — folders stay Grove green",
    density:"Density", densitySub:"Compact fits more on small screens",
    compact:"Compact", comfortable:"Comfortable",
    accentGrove:"Grove", accentTeal:"Teal", accentBlue:"Blue", accentPurple:"Purple",
    accentOrange:"Orange", accentRed:"Red", openHome:"Open Home",
    pickerSelect:"Select", pickerSaveHere:"Save here", pickerFileName:"File name",
    pickerShowAll:"Show all files", pickerOverwrite:"already exists. Replace it?",
    pickerOverwriteMany:"file(s) already exist here. Replace them?",
    pickerChooseFolder:"Choose this folder", pickerSavingFiles:"Files to save",
    pickerNoSelection:"Select a file first", pickerNameRequired:"Enter a file name",
    mountDrive:"Mount", unmountDrive:"Unmount", notMounted:"not mounted",
    mounting:"Mounting…", unmounting:"Unmounting…", driveMounted:"mounted",
    driveUnmounted:"unmounted", driveProperties:"Drive properties",
    filesystem:"Filesystem", device:"Device", mountPoint:"Mount point",
    freeSpace:"Free", totalSpace:"Total", removableDrive:"Removable",
    internalDrive:"Internal", rotationalDrive:"HDD", solidDrive:"SSD",
    readOnlyDrive:"Read-only", modelWord:"Model", yesWord:"Yes", noWord:"No",
    mountOnStart:"Mount internal drives on start",
    mountOnStartSub:"Mount unmounted internal HDD/SSD partitions when Grove opens",
    driveBusyTab:"That drive was unmounted — tab moved to Home",
    openDrive:"Open drive",
    mountAuthTitle:"Mounting an internal drive needs permission",
    mountAuthBody:"Linux treats internal HDD/SSD partitions as system devices, so udisks asks for administrator authorization and no polkit agent answered. Run this once in a terminal to allow your user to mount internal drives from Grove (no password after that):",
    copyCommand:"Copy command", commandCopied:"Command copied",
  },
  id: { library:"PUSTAKA", favorites:"FAVORIT", locations:"LOKASI", tags:"TAG",
    home:"Beranda", recent:"Terakhir", starred:"Berbintang", trash:"Sampah", projects:"Projects",
    downloads:"Unduhan", documents:"Dokumen", pictures:"Gambar", music:"Musik",
    localDisk:"Disk lokal", storage:"Penyimpanan", usedOf:"terpakai", available:"tersedia",
    new:"Baru", newFolder:"Folder baru", newText:"File teks", newMarkdown:"Catatan Markdown",
    newCustom:"File kustom…", searchFiles:"Cari file", play:"Putar", open:"Buka", openWith:"Buka dengan…",
    cut:"Potong", copy:"Salin", paste:"Tempel", duplicate:"Duplikat", rename:"Ganti nama",
    star:"Beri bintang", unstar:"Hapus bintang", copyPath:"Salin path", pathCopied:"Path tersalin",
    moveTrash:"Pindah ke Sampah", properties:"Properti", quickLook:"Lihat cepat",
    compress:"Kompres", extractHere:"Ekstrak di sini", extractFolder:"Ekstrak ke folder",
    createLink:"Buat tautan", addFavorites:"Tambah ke Favorit", removeFavorite:"Hapus dari Favorit",
    terminal:"Buka terminal di sini", vscode:"Buka di VS Code", run:"Jalankan",
    settings:"Pengaturan", shortcuts:"Pintasan keyboard", select:"Pilih", selectAll:"Pilih semua",
    invert:"Balik pilihan", byPattern:"Menurut pola…", refresh:"Muat ulang",
    showHidden:"Tampilkan file tersembunyi", hideHidden:"Sembunyikan file tersembunyi",
    emptyTrash:"Kosongkan Sampah", restore:"Pulihkan", restoreAll:"Pulihkan semua",
    deletePerm:"Hapus permanen", bulkRename:"Ganti nama massal…", cancel:"Batal",
    create:"Buat", save:"Simpan", apply:"Terapkan", close:"Tutup", details:"Detail",
    clearHistory:"Hapus riwayat", sortName:"Nama", sortModified:"Diubah", sortSize:"Ukuran", sortType:"Tipe",
    groupBy:"Kelompokkan", groupNone:"Tidak ada", ascending:"Menaik", descending:"Menurun",
    undo:"Urungkan", undone:"Diurungkan", calculating:"Menghitung…", calculate:"Hitung",
    searchResults:"Hasil pencarian", all:"Semua", folders:"Folder", images:"Gambar",
    documentsC:"Dokumen", videos:"Video", audio:"Audio", archives:"Arsip",
    subfolders:"Subfolder", content:"Isi", anySize:"Ukuran apa pun", anyDate:"Tanggal apa pun",
    today:"Hari ini", thisWeek:"Minggu ini", thisMonth:"Bulan ini",
    theme:"Tema", language:"Bahasa", defaultView:"Tampilan bawaan", iconSize:"Ukuran ikon",
    showHiddenDefault:"Tampilkan file tersembunyi secara bawaan", confirmTrash:"Konfirmasi sebelum ke Sampah",
    singleClick:"Klik sekali untuk membuka", restoreTabs:"Pulihkan tab saat mulai",
    dualPane:"Panel ganda", dark:"Gelap", light:"Terang", system:"Sistem", grid:"Kisi", list:"Daftar",
    diskUsage:"Penggunaan disk", eject:"Keluarkan", setDefault:"Jadikan bawaan",
    replace:"Ganti", skip:"Lewati", keepBoth:"Simpan keduanya", applyToAll:"Terapkan ke semua",
    conflictsTitle:"Beberapa item sudah ada", selected:"dipilih", items:"item",
    newTab:"Tab baru", closeTab:"Tutup tab", closeOthers:"Tutup lainnya", duplicateTab:"Duplikat tab",
    goTo:"Ke", commandPalette:"Palet perintah", copied:"tersalin", cutDone:"terpotong",
    pasted:"Ditempel", moved:"Dipindah", nothingUndo:"Tidak ada yang diurungkan",
    columns:"Kolom", gallery:"Galeri", gridView:"Tampilan kisi", listView:"Tampilan daftar",
    columnsView:"Tampilan kolom", galleryView:"Tampilan galeri", yesterday:"Kemarin",
    folderWord:"Folder", fileWord:"File", imageWord:"gambar", documentWord:"dokumen",
    archiveWord:"arsip", audioWord:"audio", videoWord:"video", sourceWord:"kode sumber",
    spreadsheet:"Spreadsheet", presentation:"Presentasi", textDocument:"Dokumen teks",
    shellScript:"Skrip shell", matchesFor:"hasil untuk", matchFor:"hasil untuk",
    inTrash:"di Sampah", trashEmpty:"Sampah kosong", folderOne:"folder", folderMany:"folder",
    fileOne:"file", fileMany:"file", itemOne:"item", itemMany:"item",
    emptyFolder:"Folder ini kosong", emptyFolderSub:"Seret file ke sini atau buat folder.",
    noMatches:"Tidak ada hasil", nothingFoundFor:"Tidak ditemukan untuk",
    noRecent:"Tidak ada item terakhir", noRecentSub:"File dan folder yang dibuka akan muncul di sini.",
    nothingStarred:"Belum ada yang berbintang", nothingStarredSub:"Beri bintang dari panel detail atau menu konteks.",
    trashEmptySub:"Item terhapus akan muncul di sini.", noTagItems:"Tidak ada item dengan tag ini",
    noTagItemsSub:"Tambahkan tag dari panel detail item.",
    permissions:"Izin", owner:"Pemilik", dimensions:"Dimensi", location:"Lokasi",
    created:"Dibuat", modified:"Diubah", accessed:"Diakses", information:"Informasi",
    tagsWord:"Tag", addTag:"Tambah tag", removeTag:"Hapus tag", tagName:"Nama tag", add:"Tambah",
    selectItemDetails:"Pilih item untuk melihat detailnya.", plusFolders:"+ folder",
    name:"Nama", path:"Path", type:"Tipe", size:"Ukuran", symlinkTarget:"Target symlink",
    gitBranch:"Branch Git", dirty:"kotor", loading:"Memuat…", noApps:"Tidak ada aplikasi ditemukan.",
    defaultBadge:"BAWAAN", previous:"Sebelumnya", next:"Berikutnya", truncated:"terpotong",
    moreItems:"lagi", openNewTab:"Buka di tab baru", openPane2:"Buka di panel 2", pane2Hint:"panel 2",
    byType:"Menurut tipe", permissionsColumn:"Kolom izin", ownerColumn:"Kolom pemilik",
    hideDetails:"Sembunyikan panel detail", showDetails:"Tampilkan panel detail",
    hideSidebar:"Sembunyikan sidebar", showSidebar:"Tampilkan sidebar", toggleSidebar:"Alihkan sidebar",
    toggleDetails:"Alihkan panel detail", toggleTheme:"Alihkan tema", menu:"Menu",
    folderActions:"Aksi folder", clearSearch:"Hapus pencarian", up:"Naik", back:"Kembali", forward:"Maju",
    closePane:"Tutup panel", dropHint:"Lepaskan file untuk menyalinnya ke sini",
    conflictsBody:"item sudah ada di tujuan:", moving:"Memindah…", copying:"Menyalin…",
    filesWord:"file", transferCancelled:"Transfer dibatalkan", clipboardEmpty:"Clipboard kosong",
    movedToTrashOne:"Dipindah ke Sampah", movedToTrashMany:"item dipindah ke Sampah",
    willMoveTrash:"item akan dipindah ke Sampah.", deletedPerm:"Dihapus permanen",
    deleteReportA:"item terhapus.", deleteReportB:"tidak bisa dihapus:",
    alreadyFavorites:"Sudah ada di Favorit", openFolderFirst:"Buka folder dulu",
    folderName:"Nama folder", untitledFolder:"Folder tanpa judul", untitled:"Tanpa judul",
    fileNameExt:"Nama file (dengan ekstensi)", nameEmpty:"Nama kosong",
    extracted:"Diekstrak", runConfirm:"Lakukan hanya untuk program yang dipercaya.",
    extractOverwrite:"Ekstraksi akan menimpa:", deleteForever:"item akan dihapus selamanya. Ini tidak bisa diurungkan.",
    deleteForeverShort:"item akan dihapus selamanya.", emptyTrashBody:"Semua item di Sampah akan dihapus permanen.",
    trashEmptied:"Sampah dikosongkan", renameTag:"Ganti nama tag", deleteTag:"Hapus tag", tagWord:"Tag",
    prefix:"Awalan", suffix:"Akhiran", findWord:"Cari", replaceWord:"Ganti",
    numbering:"Penomoran (mis. _{n:03})", startAt:"Mulai dari", caseWord:"Huruf",
    noChange:"Tidak berubah", conflictNames:"nama bentrok atau tidak valid.",
    typeCommand:"Ketik perintah…", noCommand:"Tidak ada perintah yang cocok.",
    patternLabel:"Pola (mis. *.png)", nothingHere:"Tidak ada apa-apa di sini.",
    openOtherPaneFirst:"Buka folder di panel lain dulu",
    groupFolders:"Folder", groupImages:"Gambar", groupDocuments:"Dokumen", groupVideos:"Video",
    groupAudio:"Audio", groupArchives:"Arsip", groupOther:"Lainnya", groupToday:"Hari ini",
    groupYesterday:"Kemarin", groupWeek:"Minggu ini", groupEarlier:"Lebih lama",
    groupSmall:"Kecil (< 1 MB)", groupMedium:"Sedang (1–100 MB)", groupLarge:"Besar (> 100 MB)",
    findDuplicates:"Cari duplikat", largestFiles:"File terbesar",
    scanning:"Memindai…", hashing:"Menghitung hash…", comparing:"Membandingkan…", working:"Bekerja…",
    cancelScan:"Batalkan pindaian", scanCancelled:"Pindaian dibatalkan — menampilkan hasil sebagian bila ada.",
    noDuplicates:"Tidak ditemukan file duplikat.", duplicateGroups:"grup duplikat",
    wastedSpace:"terbuang", eachWord:"masing-masing", copiesWord:"salinan",
    moveSelectedTrash:"Pindah terpilih ke Sampah", confirmMoveTrash:"Klik lagi untuk konfirmasi",
    selectedSize:"dipilih", openLocation:"Buka lokasi", trashThis:"Pindah ke Sampah",
    largestIn:"File terbesar di", noFilesFound:"Tidak ada file ditemukan.",
    imageTools:"Alat gambar", convertTo:"Konversi ke", resize:"Ubah ukuran", rotate:"Putar",
    compressImage:"Kompres…", customWidth:"Lebar kustom…", widthPx:"Lebar (px)",
    qualityLabel:"Kualitas (1–100)", invalidNumber:"Masukkan angka yang valid.",
    videoTools:"Alat video", compress720:"Kompres 720p", compress480:"Kompres 480p",
    verticalVideo:"Vertikal 9:16 (Sinyal Kini)", extractAudio:"Ekstrak audio MP3",
    makeGif:"Buat GIF", saveFrame:"Simpan frame PNG", processingMedia:"Memproses media…",
    mediaDone:"Selesai", mediaCancelled:"Pemrosesan dibatalkan.",
    archivePreview:"Pratinjau", extractTo:"Ekstrak ke…", extractDest:"Folder tujuan",
    extractedTo:"Diekstrak ke", archiveSearchNote:"di arsip",
    connectServer:"Sambungkan ke server…", connectPhone:"Sambungkan HP…",
    refreshLocations:"Muat ulang lokasi", disconnect:"Putuskan", disconnected:"Terputus",
    protocol:"Protokol", host:"Host", sharePath:"Share / path", username:"Nama pengguna (opsional)",
    connect:"Sambungkan", connecting:"Menyambungkan…", connectedTo:"Tersambung",
    smbMissing:"Dukungan SMB belum terpasang. Pasang dulu, lalu coba lagi:",
    davNote:"WebDAV, FTP, dan SFTP disediakan paket gvfs:",
    mtpMissing:"Dukungan HP Android (MTP) belum terpasang. Pasang dulu, lalu sambungkan ulang HP:",
    phoneSteps:"Sambungkan HP dengan kabel USB, buka kuncinya, dan pilih Transfer File (MTP) di notifikasi USB. Lalu muat ulang.",
    phoneFound:"HP ditemukan", noPhone:"Belum ada HP terdeteksi.", refreshNow:"Muat ulang",
    shareLocal:"Bagikan di jaringan lokal", shareTitle:"Bagikan di jaringan lokal",
    shareWarn:"Siapa pun di jaringan lokal ini yang membuka tautan bisa mengunduh item ini. Bagikan hanya di jaringan tepercaya, dan hentikan berbagi setelah selesai.",
    copyUrl:"Salin URL", urlCopied:"URL tersalin", stopSharing:"Hentikan berbagi", sharingStopped:"Berbagi dihentikan",
    animations:"Animasi", animationsSub:"Transisi fade/slide (mati bila sistem meminta gerak dikurangi)",
    reduceMemory:"Kurangi memori saat idle", reduceMemorySub:"Renderer lebih ringan + lepaskan cache setelah 60 dtk idle (penuh setelah restart)",
    perFolder:"Ingat tampilan per folder", perFolderSub:"Tampilan, urutan, zoom, dan pengelompokan per folder",
    thumbCache:"Cache thumbnail", clearCache:"Bersihkan", cacheFiles:"file",
    viewModesKey:"Tampilan Kisi / Daftar / Kolom / Galeri",
    homeEndKey:"Item pertama / terakhir", pageKey:"Halaman naik / turun",
    columnsKey:"Pindah antar kolom / item", galleryKey:"Sebelumnya / berikutnya di galeri",
    archiveKey:"Keluar folder arsip / arsip",
    skNewCloseTab:"Tab baru / tutup tab", skNextPrevTab:"Tab berikutnya / sebelumnya", skGoTab:"Ke tab",
    skMiddle:"Buka di tab baru / tutup tab", skPath:"Edit path (Tab melengkapi)", skDual:"Panel ganda",
    skSwitchPane:"Pindah panel", skCopyMovePane:"Salin / pindah ke panel lain", skFavorite:"Tambah folder ke Favorit",
    skQuickLook:"Lihat cepat (←/→ untuk menelusuri)", skProperties:"Properti", skUndo:"Urungkan",
    skClipboard:"Salin / potong / tempel (clipboard sistem)", skSelectAll:"Pilih semua", skNewFolder:"Folder baru",
    skRename:"Ganti nama", skTrash:"Pindah ke Sampah", skOpen:"Buka", skUp:"Naik satu folder",
    skBackFwd:"Kembali / maju", skSearch:"Cari", skHidden:"File tersembunyi", skSidebar:"Alihkan sidebar",
    skRefresh:"Muat ulang", skZoom:"Zoom ikon", skSettings:"Pengaturan", skPalette:"Palet perintah",
    skHelp:"Bantuan ini", skClose:"Tutup / hapus", groupWord:"Grup", othersWord:"Lainnya",
    gitPanel:"Git", gitChanges:"Perubahan", staged:"Staged", unstaged:"Belum staged", untracked:"Untracked",
    stage:"Stage", unstage:"Unstage", stageAll:"Stage semua", discard:"Buang perubahan",
    discardConfirm:"Buang perubahan di", commit:"Commit", commitMessage:"Pesan commit…",
    pull:"Pull", push:"Push", newBranch:"Branch baru", branchName:"Nama branch",
    gitLog:"Log", noChanges:"Working tree bersih.", noGitRepo:"Bukan repositori Git.",
    openMissing:"Path tidak ditemukan", openRemote:"Host file:// jarak jauh tidak didukung",
    openUnsupported:"Hanya path lokal dan URI file:// yang bisa dibuka",
    noGitIdentity:"Nama/email pengguna Git belum diatur — commit bisa gagal.",
    commitDone:"Ter-commit", runProject:"Jalankan proyek", projectActions:"Aksi proyek",
    output:"Output", stop:"Stop", clearLog:"Bersihkan", copyLog:"Salin log", running:"Berjalan…",
    exitCode:"Kode keluar", alreadyRunning:"Proses sudah berjalan di tab ini.",
    noProject:"Tidak ada proyek terdeteksi di folder ini.", outputEmpty:"Belum ada output.",
    cleanBuild:"Bersihkan folder build", cleanBuildTitle:"Bersihkan folder build",
    trackedByGit:"dilacak git", totalSelected:"Total terpilih",
    noBuildFolders:"Tidak ada folder build di sini.", codeSearch:"Cari di kode",
    codeSearchTitle:"Cari di kode", searchCodePlaceholder:"Cari kode… (Enter)",
    caseSensitive:"Peka huruf", wholeWord:"Kata utuh", regex:"Regex",
    results:"hasil", cancelSearch:"Batalkan", searchingCode:"Mencari di kode…",
    noCodeResults:"Tidak ada hasil di kode.", limitedResults:"menampilkan",
    smartFolders:"FOLDER PINTAR", newSmartFolder:"Folder pintar baru",
    editSmartFolder:"Edit folder pintar", smartName:"Nama", rootFolder:"Folder akar",
    extensions:"Ekstensi", extensionsHint:"pisahkan koma", category:"Kategori",
    keyword:"Kata kunci nama", contentKeyword:"Kata kunci isi", minSizeMB:"Ukuran min (MB)",
    modifiedDays:"Diubah dalam (hari, 0 = semua)", tagOptional:"Tag (opsional)",
    anyCategory:"Kategori apa pun", videosThisWeek:"Video minggu ini",
    filesOver500:"File di atas 500 MB", deleteSmartConfirm:"Hapus folder pintar ini?",
    automation:"Otomasi", automationSub:"Aturan berjalan selama Grove terbuka",
    addRule:"Tambah aturan", editRule:"Edit aturan", ruleName:"Nama aturan", watchDir:"Folder pantauan",
    nameContains:"Nama mengandung", action:"Aksi", destDir:"Folder tujuan",
    renamePattern:"Pola nama baru", runNow:"Jalankan sekarang", automationLog:"Log otomasi",
    undoEntry:"Urungkan", moveAction:"Pindah", copyAction:"Salin", renameAction:"Ganti nama",
    tagAction:"Tag", enabled:"Aktif", previewFiles:"File yang cocok",
    applyAutomation:"Terapkan", noMatchingFiles:"Tidak ada file yang cocok.",
    automationDone:"Otomasi diterapkan", destInsideWatch:"Tujuan ada di dalam folder pantauan — akan berputar.",
    downloadsRule:"PDF Unduhan ke Dokumen", automationEmpty:"Belum ada aturan.",
    logEmpty:"Belum ada apa-apa.", sensitiveHidden:"File sensitif — nilai disembunyikan",
    copyVarNames:"Salin nama variabel", varNamesCopied:"Nama variabel tersalin",
    reveal:"Tampilkan", revealConfirmTitle:"Tampilkan nilai sensitif?",
    revealConfirmBody:"Nilai di file ini akan ditampilkan di layar:",
    secretFile:"File sensitif", skGit:"Panel Git", skCodeSearch:"Cari di kode",
    edit:"Edit", deleteWord:"Hapus",
    accent:"Warna aksen", accentSub:"Hanya aksen UI — folder tetap hijau Grove",
    density:"Kepadatan", densitySub:"Rapat memuat lebih banyak di layar kecil",
    compact:"Rapat", comfortable:"Lega",
    accentGrove:"Grove", accentTeal:"Teal", accentBlue:"Biru", accentPurple:"Ungu",
    accentOrange:"Oranye", accentRed:"Merah", openHome:"Buka Beranda",
    pickerSelect:"Pilih", pickerSaveHere:"Simpan di sini", pickerFileName:"Nama file",
    pickerShowAll:"Tampilkan semua file", pickerOverwrite:"sudah ada. Timpa file itu?",
    pickerOverwriteMany:"file sudah ada di sini. Timpa file-file itu?",
    pickerChooseFolder:"Pilih folder ini", pickerSavingFiles:"File yang disimpan",
    pickerNoSelection:"Pilih file dulu", pickerNameRequired:"Isi nama file",
    mountDrive:"Mount", unmountDrive:"Unmount", notMounted:"belum ter-mount",
    mounting:"Me-mount…", unmounting:"Me-unmount…", driveMounted:"ter-mount",
    driveUnmounted:"di-unmount", driveProperties:"Properti drive",
    filesystem:"Filesystem", device:"Device", mountPoint:"Mount point",
    freeSpace:"Bebas", totalSpace:"Total", removableDrive:"Bisa dicabut",
    internalDrive:"Internal", rotationalDrive:"HDD", solidDrive:"SSD",
    readOnlyDrive:"Hanya baca", modelWord:"Model", yesWord:"Ya", noWord:"Tidak",
    mountOnStart:"Mount drive internal saat Grove dibuka",
    mountOnStartSub:"Mount partisi HDD/SSD internal yang belum ter-mount saat Grove dibuka",
    driveBusyTab:"Drive itu di-unmount — tab dipindah ke Beranda",
    openDrive:"Buka drive",
    mountAuthTitle:"Mount drive internal butuh izin",
    mountAuthBody:"Linux memperlakukan partisi HDD/SSD internal sebagai device sistem, jadi udisks meminta otorisasi administrator dan tidak ada agen polkit yang menjawab. Jalankan ini sekali di terminal agar user kamu boleh me-mount drive internal dari Grove (sesudahnya tanpa password):",
    copyCommand:"Salin perintah", commandCopied:"Perintah tersalin",
  },
};
function t(key) {
  const lang = (typeof cfg !== "undefined" && cfg.lang) || "en";
  return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
}

/* ---------------- state ---------------- */
let cfg = { theme:"dark", themeMode:null, lang:"en", view:"grid", defaultView:"grid",
  sort:"name", sortDir:1, groupBy:"none", details:true, sidebar:true, showHidden:false,
  starred:[], tags:{}, recent:[], lastPath:null, selectedPath:null,
  bookmarks:[], tabs:null, activeTab:0, restoreTabs:true, confirmTrash:false,
  singleClick:false, iconSize:104, listCols:{ permissions:false, owner:false },
  colWidths:{}, pane2:{ enabled:false, path:null, width:420 }, pane2Width:420,
  folderPrefs:{}, perFolder:true, animations:true, reduceMemory:true,
  accent:"grove", density:"comfortable", mountOnStart:false,
  smartFolders:[], smartSeeded:false, automationRules:[], automationLog:[], automationSeeded:false };
let home = null;
let view = { kind:"folder", path:null };   // folder | recent | starred | trash | tag
let entries = [], searchRaw = [];
let selected = new Set();
let anchor = null;
let history = [], histIdx = -1;
let searchQuery = "";
let searchFilters = { chip:"all", size:"any", date:"any", subfolders:true, content:false };
let clipboard = null; // {mode:'copy'|'cut', paths:[...]}
let detailCache = null, detailToken = 0;
let tabs = [], activeTabIdx = 0;
let activePane = 1;
let pane2 = { entries:[], selected:new Set(), anchor:null, sig:null };
let mainSig = null;
let undoStack = [];
let transfers = new Map();      // id -> {mode,paths,destDir,resolve}
let earlyDone = new Map();      // id -> payload (done arrived before registration)
let dragPaths = null;
let ql = { open:false, index:0, list:[], token:0 };
let selSizeToken = 0;
let entryByPath = new Map();       // registry: main + pane2 + columns + archive
let archiveCache = null;           // {path, raw:[archive_entries]}
let networkState = null;
let drives = [];          // list_drives payload (v1.6.0)
let drivesSig = "";           // network_status payload
let colState = null;               // columns view {root, cols:[{path,entries,selected}], focus}
let galleryToken = 0;
let pendingAnim = false;
let shareActive = false;
const scrollMem = new Map();       // viewKey -> scrollTop (main pane)
const virtState = { 1:null, 2:null };

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let saveTimer = null;
function saveCfg() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => invoke("save_config", { json: JSON.stringify(cfg) }).catch(()=>{}), 250);
}
function toast(msg, isError = false) {
  const el = $("toast"); el.textContent = msg;
  el.classList.toggle("error", !!isError); el.classList.add("show");
  clearTimeout(el._h); el._h = setTimeout(() => el.classList.remove("show"), isError ? 4200 : 2600);
}
const errToast = e => toast(String(e && e.message ? e.message : e), true);
function fmtSize(n) {
  if (n == null || isNaN(n)) return "—";
  if (n < 1024) return n + " B";
  const units = ["KB","MB","GB","TB"]; let v = n;
  for (const u of units) { v /= 1024; if (v < 1024) return (v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/,"")) + " " + u; }
  return v.toFixed(1) + " PB";
}
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmtDate(secs, withTime = true) {
  if (!secs) return "—";
  const d = new Date(secs * 1000), now = new Date();
  const time = String(d.getHours()).padStart(2,"0") + ":" + String(d.getMinutes()).padStart(2,"0");
  const sameDay = (a,b) => a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return withTime ? t("today") + ", " + time : t("today");
  if (sameDay(d, yest)) return withTime ? t("yesterday") + ", " + time : t("yesterday");
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` + (withTime ? ", " + time : "");
}
function typeLabel(e) {
  if (e.is_dir) return t("folderWord");
  const map = { png:"PNG", jpg:"JPEG", jpeg:"JPEG", gif:"GIF", webp:"WebP", svg:"SVG",
    pdf:"PDF", zip:"ZIP", tar:"TAR", gz:"Gzip", "7z":"7z", rar:"RAR", xz:"XZ", bz2:"Bzip2",
    mp3:"MP3", wav:"WAV", flac:"FLAC", ogg:"OGG", mp4:"MP4", mkv:"MKV", webm:"WebM", mov:"MOV",
    doc:"Word", docx:"Word", ppt:"PowerPoint", pptx:"PowerPoint" };
  if (IMG_EXTS.includes(e.ext)) return (map[e.ext] || e.ext.toUpperCase()) + " " + t("imageWord");
  if (VID_EXTS.includes(e.ext)) return (map[e.ext] || e.ext.toUpperCase()) + " " + t("videoWord");
  if (AUD_EXTS.includes(e.ext)) return (map[e.ext] || e.ext.toUpperCase()) + " " + t("audioWord");
  if (isArchive(e)) return (map[e.ext] || "TAR") + " " + t("archiveWord");
  if (["xls","xlsx","csv"].includes(e.ext)) return t("spreadsheet");
  if (["ppt","pptx"].includes(e.ext)) return t("presentation");
  if (e.ext === "pdf") return "PDF " + t("documentWord");
  if (e.ext === "md" || e.ext === "markdown") return "Markdown";
  if (e.ext === "txt") return t("textDocument");
  if (e.ext === "sh") return t("shellScript");
  const src = { rs:"Rust", js:"JavaScript", ts:"TypeScript", py:"Python", html:"HTML", css:"CSS", json:"JSON" };
  if (src[e.ext]) return src[e.ext] + (["html","css","json"].includes(e.ext) ? "" : " " + t("sourceWord"));
  return e.ext ? e.ext.toUpperCase() + " " + t("fileWord").toLowerCase() : t("fileWord");
}
function parentPath(p) {
  if (!p || p === "/") return null;
  const i = p.replace(/\/+$/,"").lastIndexOf("/");
  return i <= 0 ? "/" : p.slice(0, i);
}
function baseName(p) { return !p || p === "/" ? t("localDisk") : p.replace(/\/+$/,"").split("/").pop(); }
const joinPath = (dir, name) => (dir === "/" ? "" : dir.replace(/\/+$/,"")) + "/" + name;
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const extOf = name => { const d = String(name || "").lastIndexOf("."); return d > 0 ? name.slice(d + 1).toLowerCase() : ""; };
function regEntries(list) {
  if (entryByPath.size > 8000) {
    let drop = entryByPath.size - 6000;
    for (const k of entryByPath.keys()) { if (drop-- <= 0) break; entryByPath.delete(k); }
  }
  (list || []).forEach(e => { if (!e.ext && !e.is_dir) e.ext = extOf(e.name); entryByPath.set(e.path, e); });
  return list;
}
const isVideo = e => !e.is_dir && VID_EXTS.includes(e.ext);
const isPdf = e => !e.is_dir && e.ext === "pdf";
const needsThumb = e => !e.is_dir && !e.archiveItem && e.ext !== "svg" &&
  (IMG_EXTS.includes(e.ext) || VID_EXTS.includes(e.ext) || e.ext === "pdf");
function fmtDur(sec) {
  if (sec == null || isNaN(sec)) return "";
  const s = Math.round(sec);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
/* rAF with a timer fallback: some WebViews throttle rAF while scrolling. */
function scheduleFrame(fn) {
  let done = false;
  const run = () => { if (!done) { done = true; fn(); } };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
  setTimeout(run, 60);
}
const animEnabled = () => cfg.animations !== false &&
  !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
function applyAnimClass() { document.body.classList.toggle("anim", animEnabled()); }
function groupLabel(label) {
  const map = { Folders:"groupFolders", Images:"groupImages", Documents:"groupDocuments",
    Videos:"groupVideos", Audio:"groupAudio", Archives:"groupArchives", Other:"groupOther",
    Today:"groupToday", Yesterday:"groupYesterday", "This week":"groupWeek", Earlier:"groupEarlier",
    "Small (< 1 MB)":"groupSmall", "Medium (1–100 MB)":"groupMedium", "Large (> 100 MB)":"groupLarge" };
  return map[label] ? t(map[label]) : label;
}

/* permissions may arrive as a mode number or an "rwxr-xr-x" string */
function permBits(p) {
  if (typeof p === "number") return p & 0o777;
  if (typeof p === "string") {
    if (/^[0-7]{3,4}$/.test(p)) return parseInt(p, 8) & 0o777;
    const s = p.slice(-9);
    if (/^[rwx-]{9}$/.test(s)) {
      let bits = 0;
      for (let i = 0; i < 9; i++) if (s[i] !== "-") bits |= 1 << (8 - i);
      return bits;
    }
  }
  return null;
}
function formatPerm(p) {
  const bits = permBits(p);
  if (bits == null) return typeof p === "string" && p ? p : "—";
  return "rwxrwxrwx".split("").map((c, i) => (bits & (1 << (8 - i))) ? c : "-").join("");
}
const isExecutable = e => !e.is_dir && (((permBits(e.permissions) ?? 0) & 0o100) !== 0 || e.ext === "sh");

/* ---------------- pure helpers (unit-testable) ---------------- */
function globMatch(pattern, name) {
  const re = new RegExp("^" + String(pattern).split("").map(c =>
    c === "*" ? ".*" : c === "?" ? "." : c.replace(/[.+^${}()|[\]\\]/g, "\\$&")).join("") + "$", "i");
  return re.test(name);
}
function splitExt(name) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
}
function applyCase(s, mode) {
  if (mode === "upper") return s.toUpperCase();
  if (mode === "lower") return s.toLowerCase();
  if (mode === "title") return s.replace(/\w\S*/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase());
  return s;
}
/* opts: {prefix,suffix,find,replace,numbering,start,caseMode}; {n}/{n:03} in
   prefix/suffix/numbering expand to the sequence number. */
function bulkPreview(names, opts) {
  const start = Number.isFinite(+opts.start) ? +opts.start : 1;
  const expand = (tpl, n) => String(tpl || "").replace(/\{n(?::0(\d+))?\}/g,
    (_, w) => w ? String(n).padStart(+w, "0") : String(n));
  return names.map((name, i) => {
    const n = start + i;
    let [stem, ext] = splitExt(name);
    if (opts.find) stem = stem.split(opts.find).join(opts.replace || "");
    stem = expand(opts.prefix, n) + stem + expand(opts.suffix, n) + expand(opts.numbering, n);
    stem = applyCase(stem, opts.caseMode || "none");
    return stem + ext;
  });
}
function groupBucket(e, groupBy, now = Date.now()) {
  if (groupBy === "type") {
    return { folders:"Folders", images:"Images", documents:"Documents", videos:"Videos",
             audio:"Audio", archives:"Archives", other:"Other" }[categoryOf(e)];
  }
  if (groupBy === "date") {
    const d = new Date((e.modified || 0) * 1000), ref = new Date(now);
    const startOf = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = startOf(ref) - startOf(d);
    if (diff <= 0) return "Today";
    if (diff <= 86400000) return "Yesterday";
    if (diff <= 7 * 86400000) return "This week";
    return "Earlier";
  }
  if (groupBy === "size") {
    if (e.is_dir) return "Folders";
    if (e.size < 1048576) return "Small (< 1 MB)";
    if (e.size <= 104857600) return "Medium (1–100 MB)";
    return "Large (> 100 MB)";
  }
  return "";
}
const GROUP_ORDER = ["Folders","Images","Documents","Videos","Audio","Archives","Other",
  "Today","Yesterday","This week","Earlier","Small (< 1 MB)","Medium (1–100 MB)","Large (> 100 MB)"];
function fuzzyMatch(query, text) {
  const q = query.toLowerCase(), s = text.toLowerCase();
  let i = 0;
  for (const c of s) if (c === q[i]) i++;
  return i >= q.length;
}
function tagColor(name) {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ["#a78fd6","#2fbf9b","#f2b95e","#e08bab","#7aa7dd","#e08a5e","#6fd3c9"][h % 7];
}
function mdToHtml(text) {
  return esc(text).split("\n").map(line => {
    const inline = s => s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
                         .replace(/`([^`]+)`/g, "<code>$1</code>");
    if (/^#{1,3}\s/.test(line)) {
      const lvl = line.match(/^#+/)[0].length;
      return `<h${lvl}>${inline(line.replace(/^#+\s*/, ""))}</h${lvl}>`;
    }
    if (/^\s*[-*]\s/.test(line)) return `<p>• ${inline(line.replace(/^\s*[-*]\s*/, ""))}</p>`;
    return line.trim() ? `<p>${inline(line)}</p>` : "";
  }).join("");
}

/* ---------------- per-folder prefs ---------------- */
const VIEW_MODES = ["grid", "list", "columns", "gallery"];
function applyFolderPrefs(path) {
  if (cfg.perFolder === false || !path) return;
  const pref = (cfg.folderPrefs || {})[path];
  if (!pref) return;
  if (VIEW_MODES.includes(pref.view)) cfg.view = pref.view;
  if (pref.sort) cfg.sort = pref.sort;
  if (pref.sortDir) cfg.sortDir = pref.sortDir;
  if (pref.zoom) cfg.iconSize = pref.zoom;
  if (pref.groupBy) cfg.groupBy = pref.groupBy;
}
function saveFolderPref() {
  if (cfg.perFolder === false || view.kind !== "folder") return;
  cfg.folderPrefs = cfg.folderPrefs || {};
  cfg.folderPrefs[view.path] = { view: cfg.view, sort: cfg.sort, sortDir: cfg.sortDir,
    zoom: cfg.iconSize, groupBy: cfg.groupBy };
  saveCfg();
}
function setView(mode) {
  if (!VIEW_MODES.includes(mode)) return;
  cfg.view = mode; pendingAnim = true;
  saveFolderPref(); saveCfg(); renderAll(); persistTabs();
}
function viewKey() {
  return view.kind + "|" + (view.path || "") + "|" + (view.cwd || "") + "|" + searchQuery + "|" + cfg.view;
}

/* ---------------- tabs ---------------- */
function blankTab(v) {
  return { id: uid(), view: v, history: [{ ...v }], histIdx: 0, selected: [], anchor: null,
           searchQuery: "", viewMode: cfg.defaultView || cfg.view || "grid" };
}
function syncTab() {
  if (!tabs[activeTabIdx]) return;
  tabs[activeTabIdx] = { id: tabs[activeTabIdx].id || uid(), view: { ...view }, history: history.map(h => ({ ...h })),
    histIdx, selected: [...selected], anchor, searchQuery, viewMode: cfg.view };
}
function persistTabs() {
  syncTab();
  cfg.tabs = tabs; cfg.activeTab = activeTabIdx;
  if (view.kind === "folder") cfg.lastPath = view.path;
  saveCfg();
}
async function loadTab(idx) {
  activeTabIdx = idx;
  const tab = tabs[idx];
  view = { ...tab.view };
  history = (tab.history && tab.history.length ? tab.history : [{ ...view }]).map(h => ({ ...h }));
  histIdx = Math.min(tab.histIdx ?? history.length - 1, history.length - 1);
  selected = new Set(tab.selected || []);
  anchor = tab.anchor || null;
  searchQuery = tab.searchQuery || "";
  cfg.view = tab.viewMode || cfg.defaultView || "grid";
  if (view.kind === "folder") applyFolderPrefs(view.path);
  pendingAnim = true;
  const si = $("search-input"); if (si) si.value = searchQuery;
  updateSearchBox();
  activePane = 1;
  await refresh(true);
  persistTabs();
}
async function newTab(v) {
  syncTab();
  tabs.splice(activeTabIdx + 1, 0, blankTab(v || { ...view }));
  await loadTab(activeTabIdx + 1);
}
async function closeTab(idx) {
  if (tabs.length === 1) { tabs = [blankTab({ kind:"folder", path: home.home })]; await loadTab(0); return; }
  const wasActive = idx === activeTabIdx;
  tabs.splice(idx, 1);
  if (wasActive) await loadTab(Math.min(idx, tabs.length - 1));
  else { if (idx < activeTabIdx) activeTabIdx--; renderTabs(); persistTabs(); }
}
function tabLabel(tab) {
  const v = tab.view;
  if (v.kind === "archive") return baseName(v.path);
  if (v.kind === "folder") return v.path === home.home ? t("home") : baseName(v.path);
  if (v.kind === "tag") return "#" + v.tag;
  if (v.kind === "smart") { const sf = smartById(v.smartId); return sf ? sf.name : t("smartFolders"); }
  return t(v.kind);
}
function renderTabs() {
  const bar = $("tabbar");
  bar.innerHTML = tabs.map((tab, i) => `
    <div class="tab ${i === activeTabIdx ? "active" : ""}" data-tab="${i}" title="${esc(tab.view.path || tabLabel(tab))}">
      ${ico(tab.view.kind === "folder" ? "folder" : tab.view.kind === "archive" ? "archive" : tab.view.kind === "trash" ? "trash" :
            tab.view.kind === "starred" ? "star" : tab.view.kind === "tag" ? "tag" : tab.view.kind === "smart" ? "spark" : "clock", 15)}
      <span class="t-lbl">${esc(tabLabel(tab))}</span>
      <button class="t-close" data-close="${i}" title="${esc(t("closeTab"))}">${ico("x", 12)}</button>
    </div>`).join("") +
    `<button id="tab-new" title="${esc(t("newTab"))} (Ctrl+T)">${ico("plus", 16)}</button>`;
  bar.querySelectorAll("[data-tab]").forEach(el => {
    const i = +el.dataset.tab;
    el.onclick = e => { if (!e.target.closest("[data-close]") && i !== activeTabIdx) loadTab(i); };
    el.onauxclick = e => { if (e.button === 1) { e.preventDefault(); closeTab(i); } };
    el.oncontextmenu = e => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: t("duplicateTab"), icon:"dup", action: async () => { syncTab(); tabs.splice(i + 1, 0, JSON.parse(JSON.stringify(tabs[i]))); await loadTab(i + 1); } },
        { label: t("closeTab"), icon:"x", action: () => closeTab(i) },
        { label: t("closeOthers"), icon:"x", action: async () => { const keep = tabs[i]; tabs = [keep]; await loadTab(0); } },
      ]);
    };
    el.ondragover = e => { if (dragPaths) { e.preventDefault(); el.classList.add("drop-target"); } };
    el.ondragleave = () => el.classList.remove("drop-target");
    el.ondrop = e => {
      e.preventDefault(); el.classList.remove("drop-target");
      const dest = tabs[i].view.kind === "folder" ? tabs[i].view.path : null;
      if (dest && dragPaths) dropPaths(dragPaths, dest, e.ctrlKey || e.metaKey);
      dragPaths = null; hideDragHint();
    };
  });
  bar.querySelectorAll("[data-close]").forEach(b =>
    b.onclick = e => { e.stopPropagation(); closeTab(+b.dataset.close); });
  $("tab-new").onclick = () => newTab();
}

/* ---------------- navigation ---------------- */
function pushHistory() {
  history = history.slice(0, histIdx + 1);
  history.push({ ...view });
  histIdx = history.length - 1;
}
async function navigate(next, record = true) {
  // Folder dibuka lagi: thumbnail yang tadi gagal dicoba ulang.
  for (const [k, v] of [...thumbCache]) if (v && v.failed) thumbCache.delete(k);
  if (next.kind === "archive" && !(view.kind === "archive" && view.path === next.path)) archiveCache = null;
  view = next;
  pendingAnim = true;
  if (view.kind === "folder") applyFolderPrefs(view.path);
  searchQuery = ""; const si = $("search-input"); if (si) si.value = ""; updateSearchBox();
  selected.clear(); anchor = null;
  activePane = 1;
  if (record) pushHistory();
  await refresh();
  persistTabs();
}
function sortList(list) {
  const dir = cfg.sortDir;
  return list.sort((a, b) => {
    if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
    let r = 0;
    if (cfg.sort === "name") r = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    else if (cfg.sort === "modified") r = (a.modified || 0) - (b.modified || 0);
    else if (cfg.sort === "size") r = (a.is_dir ? (a.item_count||0) : a.size) - (b.is_dir ? (b.item_count||0) : b.size);
    else if (cfg.sort === "type") r = typeLabel(a).localeCompare(typeLabel(b)) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    return r * dir;
  });
}
function applySearchFilters(list) {
  const f = searchFilters, now = Date.now();
  return list.filter(e => {
    if (f.chip !== "all" && categoryOf(e) !== f.chip) return false;
    if (f.size !== "any") {
      if (e.is_dir) return false;
      if (f.size === "small" && !(e.size < 1048576)) return false;
      if (f.size === "medium" && !(e.size >= 1048576 && e.size <= 104857600)) return false;
      if (f.size === "large" && !(e.size > 104857600)) return false;
    }
    if (f.date !== "any") {
      const age = now - (e.modified || 0) * 1000;
      if (f.date === "today" && age > 86400000) return false;
      if (f.date === "week" && age > 7 * 86400000) return false;
      if (f.date === "month" && age > 30 * 86400000) return false;
    }
    return true;
  });
}
/* Token navigasi: hasil async (badge git, build sizes, project) dari folder
   lama tidak boleh menimpa tampilan folder baru. */
let navToken = 0;
/* Badge dirty menyusul sesudah render (list_dir tidak menunggu git status).
   Tambal titik dirty di tempat — tanpa render ulang, tanpa layout shift
   selain titik 7px di dalam chip yang sudah ada. */
async function fetchGitBadges(list, token) {
  const paths = list.filter(e => e.is_dir && e.git_branch).map(e => e.path);
  if (!paths.length) return;
  let badges;
  try { badges = await invoke("git_badges", { paths }); } catch { return; }
  if (token !== navToken || !badges) return;
  const byPath = new Map(badges.map(b => [b.path, b]));
  for (const e of list) {
    const b = byPath.get(e.path);
    if (!b) continue;
    e.git_branch = b.branch; e.git_dirty = b.dirty;
    document.querySelectorAll(`[data-path=${JSON.stringify(e.path)}] .git-chip`).forEach(chip => {
      let dot = chip.querySelector(".dirty");
      if (b.dirty && !dot) { dot = document.createElement("span"); dot.className = "dirty"; chip.appendChild(dot); }
      if (!b.dirty && dot) dot.remove();
      chip.title = t("gitBranch") + ": " + (b.branch || "") + (b.dirty ? " (" + t("dirty") + ")" : "");
    });
  }
}
async function refresh(keepSelection = false) {
  const token = ++navToken;
  try {
    if (view.kind === "archive") {
      if (!archiveCache || archiveCache.path !== view.path)
        archiveCache = { path: view.path, raw: await invoke("archive_entries", { path: view.path }) };
      entries = archiveEntriesFor(view.cwd || "", searchQuery);
      searchRaw = entries;
    } else if (view.kind === "smart") {
      await refreshSmart();
    } else if (searchQuery) {
      try {
        searchRaw = await invoke("search_advanced", { root: searchRoot(), query: searchQuery,
          showHidden: cfg.showHidden, subfolders: searchFilters.subfolders, content: searchFilters.content });
      } catch {
        searchRaw = await invoke("search_files", { root: searchRoot(), query: searchQuery, showHidden: cfg.showHidden });
      }
      entries = applySearchFilters(searchRaw);
    } else if (view.kind === "folder") {
      entries = await invoke("list_dir", { path: view.path, showHidden: cfg.showHidden });
      searchRaw = entries;
    } else if (view.kind === "trash") {
      entries = await invoke("list_trash"); searchRaw = entries;
    } else if (view.kind === "recent") {
      entries = await invoke("stat_paths", { paths: cfg.recent }); searchRaw = entries;
    } else if (view.kind === "starred") {
      entries = await invoke("stat_paths", { paths: cfg.starred }); searchRaw = entries;
    } else if (view.kind === "tag") {
      const paths = Object.keys(cfg.tags).filter(p => (cfg.tags[p] || []).includes(view.tag));
      entries = await invoke("stat_paths", { paths }); searchRaw = entries;
    }
  } catch (e) { errToast(e); entries = []; searchRaw = []; }
  sortList(entries);
  regEntries(entries);
  const present = new Set(entries.map(e => e.path));
  selected = new Set([...selected].filter(p => present.has(p)));
  renderAll();
  updateStatus();
  fetchGitBadges(entries, token);
  scheduleV13(token);
  if (view.kind === "folder" && !searchQuery)
    invoke("dir_signature", { path: view.path }).then(s => mainSig = s).catch(()=>{});
}
function searchRoot() {
  if (view.kind === "folder") return view.path;
  if (view.kind === "smart") { const sf = smartById(view.smartId); return sf ? sf.root : home.home; }
  if (view.kind === "archive") return view.origin || home.home;
  return home.home;
}
/* Synthesize one level (or search results) of an archive from archive_entries.
   Entry.path is synthetic ("archive://<file>::<inner>"); archiveItem is the
   inner path used for extract/preview calls. */
function archiveEntry(inner, name, isDir, size, modified, count) {
  return { path: "archive://" + view.path + "::" + inner, name, is_dir: !!isDir,
    size: size || 0, modified: modified || 0, ext: isDir ? "" : extOf(name),
    item_count: count || 0, archiveItem: inner, archivePath: view.path };
}
function archiveEntriesFor(cwd, query) {
  const raw = (archiveCache && archiveCache.raw) || [];
  const norm = r => String(r.path || "").replace(/^\/+/, "").replace(/\/+$/, "");
  if (query) {
    const q = query.toLowerCase();
    return raw.filter(r => norm(r) && (r.name || baseName(norm(r))).toLowerCase().includes(q))
      .map(r => {
        const inner = norm(r);
        const e = archiveEntry(inner, r.name || baseName(inner), r.is_dir, r.size, r.modified, 0);
        const par = inner.includes("/") ? inner.slice(0, inner.lastIndexOf("/")) : "";
        if (par) e.snippet = par;
        return e;
      });
  }
  const prefix = cwd ? cwd.replace(/\/+$/, "") + "/" : "";
  const map = new Map();
  const childSets = new Map();
  for (const r of raw) {
    const inner = norm(r);
    if (!inner || (prefix && !inner.startsWith(prefix))) continue;
    const rest = inner.slice(prefix.length);
    if (!rest) continue;
    const seg = rest.split("/")[0];
    const childInner = prefix + seg;
    const isDirChild = rest.includes("/") || !!r.is_dir;
    let cur = map.get(seg);
    if (!cur) { cur = archiveEntry(childInner, seg, isDirChild, 0, 0, 0); map.set(seg, cur); }
    if (isDirChild) {
      cur.is_dir = true; cur.ext = "";
      const parts = rest.split("/");
      if (parts.length > 1) {
        if (!childSets.has(seg)) childSets.set(seg, new Set());
        childSets.get(seg).add(parts[1]);
      }
      cur.size += r.size || 0;
      cur.modified = Math.max(cur.modified || 0, r.modified || 0);
    } else {
      cur.size = r.size || 0; cur.modified = r.modified || 0;
    }
  }
  map.forEach((e, seg) => { if (e.is_dir) e.item_count = childSets.has(seg) ? childSets.get(seg).size : 0; });
  return [...map.values()];
}
async function openArchive(path) {
  touchRecent(path);
  await navigate({ kind: "archive", path, cwd: "", origin: parentPath(path) || home.home });
}
function touchRecent(path) {
  cfg.recent = [path, ...cfg.recent.filter(p => p !== path)].slice(0, 50);
  saveCfg();
}

/* ---------------- dual pane ---------------- */
const pane2Enabled = () => !!(cfg.pane2 && cfg.pane2.enabled);
async function refreshPane2() {
  if (!pane2Enabled()) return;
  try {
    pane2.entries = sortList(regEntries(await invoke("list_dir", { path: cfg.pane2.path, showHidden: cfg.showHidden })));
  } catch (e) { errToast(e); pane2.entries = []; }
  const present = new Set(pane2.entries.map(e => e.path));
  pane2.selected = new Set([...pane2.selected].filter(p => present.has(p)));
  renderPane2();
  fetchGitBadges(pane2.entries, navToken);
  invoke("dir_signature", { path: cfg.pane2.path }).then(s => pane2.sig = s).catch(()=>{});
}
async function navigatePane2(path) {
  cfg.pane2.path = path; pane2.selected.clear(); pane2.anchor = null;
  saveCfg();
  await refreshPane2();
}
async function setDualPane(on) {
  cfg.pane2.enabled = on;
  if (on && !cfg.pane2.path) cfg.pane2.path = view.kind === "folder" ? view.path : home.home;
  if (!on) activePane = 1;
  saveCfg();
  renderAll();
  if (on) await refreshPane2();
}
function renderPane2() {
  const sec = $("pane2"), div = $("pane-divider");
  const on = pane2Enabled();
  sec.classList.toggle("hidden", !on);
  div.classList.toggle("hidden", !on);
  $("dual-btn").classList.toggle("active", on);
  if (!on) return;
  sec.style.width = (cfg.pane2.width || cfg.pane2Width || 420) + "px";
  sec.classList.toggle("active-pane", activePane === 2);
  const path = cfg.pane2.path || home.home;
  $("pane2-head").innerHTML = `
    <button class="nav-btn" id="pane2-up" title="${esc(t("up"))}" ${parentPath(path) ? "" : "disabled"}>${ico("chevU", 18)}</button>
    <div id="pane2-path" title="${esc(path)}">${esc(path === home.home ? t("home") : baseName(path))}<span class="full">${esc(path)}</span></div>
    <button class="icon-btn" id="pane2-close" title="${esc(t("closePane"))} (F3)">${ico("x", 16)}</button>`;
  $("pane2-up").onclick = () => { const p = parentPath(path); if (p) navigatePane2(p); };
  $("pane2-close").onclick = () => setDualPane(false);
  const c = $("pane2-content");
  if (!pane2.entries.length) {
    c.innerHTML = `<div id="empty" class="empty-compact">${emptyArt("folder", 104)}<h3>${esc(t("emptyFolder"))}</h3><p>${esc(t("emptyFolderSub"))}</p></div>`;
  } else {
    renderVirtual(c, 2, pane2.entries, pane2.selected, cfg.view === "list" ? "list" : "grid");
  }
  $("pane2-status").textContent = pane2.selected.size
    ? `${pane2.selected.size} ${t("selected")}`
    : `${pane2.entries.length} ${t("items")}`;
}
/* active-pane helpers */
const activeEntries = () => activePane === 2 && pane2Enabled() ? pane2.entries : entries;
const activeSelected = () => activePane === 2 && pane2Enabled() ? pane2.selected : selected;
function activeFolder() {
  if (activePane === 2 && pane2Enabled()) return cfg.pane2.path;
  if (view.kind === "folder") return view.path;
  if (view.kind === "archive") return view.origin || home.home;
  if (view.kind === "smart") { const sf = smartById(view.smartId); return sf ? sf.root : home.home; }
  const sel = [...selected][0];
  return sel ? parentPath(sel) : home.home;
}
async function refreshBoth() {
  await refresh(true);
  if (pane2Enabled()) await refreshPane2();
  fitGitChips();
}
function selectResults(paths, destDir) {
  if (pane2Enabled() && destDir === cfg.pane2.path) {
    pane2.selected = new Set(paths.filter(p => pane2.entries.some(e => e.path === p)));
    activePane = 2; renderPane2(); renderAll();
  } else if (view.kind === "folder" && destDir === view.path) {
    selected = new Set(paths.filter(p => entries.some(e => e.path === p)));
    renderContent(); renderDetails(); updateStatus();
    if (paths[0]) scrollToEntry(paths[0], 1);
  }
}

/* Ilustrasi empty state: ikon garis di lingkaran aksen + daun Grove. */
function emptyArt(kind, w = 132) {
  const icon = { folder:"folder", search:"search", trash:"trash", recent:"clock",
    starred:"star", smart:"spark", tag:"tag" }[kind] || "folder";
  const h = Math.round(w * 0.82);
  return `<svg class="empty-art" width="${w}" height="${h}" viewBox="0 0 132 108" aria-hidden="true">
    <ellipse cx="66" cy="96" rx="42" ry="6" fill="var(--hover)"/>
    <circle cx="66" cy="50" r="40" fill="var(--selected)"/>
    <circle cx="66" cy="50" r="40" fill="none" stroke="var(--selected-border)" stroke-width="1.5" stroke-dasharray="3 5"/>
    <g transform="translate(43 27) scale(1.92)" fill="none" stroke="var(--accent-text)"
       stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${P[icon]}</g>
    <path d="M96 78c0-8 4.5-13 13-13.5.5 8.5-4 13.5-11.5 13.5L96 78z" fill="${FOLDER_LIGHT}"/>
    <path d="M96 78c1-4.5 4-8.5 8.5-10.5C100.5 70.5 98 74 97.6 78.6z" fill="${FOLDER_DARK}" opacity=".6"/>
    <circle cx="24" cy="30" r="2.4" fill="var(--selected-border)"/>
    <circle cx="110" cy="26" r="3" fill="var(--selected-border)"/>
    <circle cx="18" cy="66" r="1.8" fill="var(--selected-border)"/>
  </svg>`;
}

/* ---------------- rendering ---------------- */
function resolvedTheme() {
  if (cfg.themeMode === "system")
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return cfg.themeMode || cfg.theme || "dark";
}
/* Aksen UI saja — warna folder tetap hijau Grove (#0e7c66/#57b894).
   Nilai dipilih agar teks putih di atas aksen dan teks aksen di latar
   dark/light sama-sama terbaca (kontras >= ~4.5:1). */
const ACCENTS = {
  grove:  { light:["#0e7c66","#0a6a57","#0e7c66","#e0f1e8","#a9d8c3"],
            dark: ["#0e7c66","#0a6a57","#5fd3ae","#113128","#1e6b54"] },
  teal:   { light:["#0e7490","#155e75","#0e7490","#e0f2f7","#a5d8e6"],
            dark: ["#0e7490","#155e75","#67d7f0","#0c2e3a","#1c6a82"] },
  blue:   { light:["#1d4ed8","#1e40af","#1d4ed8","#e3ebfd","#b3c6f7"],
            dark: ["#2563eb","#1d4ed8","#93c5fd","#16294d","#2f4f9e"] },
  purple: { light:["#7c3aed","#6d28d9","#7c3aed","#efe7fd","#d3bdf5"],
            dark: ["#7c3aed","#6d28d9","#c4b5fd","#2a1a4d","#5b3ba8"] },
  orange: { light:["#c2410c","#9a3412","#c2410c","#fdeadd","#f5c6a5"],
            dark: ["#c2410c","#9a3412","#fdba74","#3d2110","#9a4a1a"] },
  red:    { light:["#b91c1c","#991b1b","#b91c1c","#fde8e8","#f3b8b8"],
            dark: ["#b91c1c","#991b1b","#fca5a5","#3d1616","#8f2b2b"] },
};
const accentOf = () => ACCENTS[cfg.accent] ? cfg.accent : "grove";
const densityOf = () => cfg.density === "compact" ? "compact" : "comfortable";
function applyAccent() {
  const [accent, hover, text, selected, border] = ACCENTS[accentOf()][resolvedTheme()];
  const st = document.documentElement.style;
  st.setProperty("--accent", accent);
  st.setProperty("--accent-hover", hover);
  st.setProperty("--accent-text", text);
  st.setProperty("--selected", selected);
  st.setProperty("--selected-border", border);
}
function applyDensity() {
  if (document.body) document.body.dataset.density = densityOf();
}
function applyTheme() {
  document.documentElement.dataset.theme = resolvedTheme();
  cfg.theme = resolvedTheme();
  applyAccent();
  applyDensity();
}
function renderAll() {
  renderSidebar(); renderBreadcrumb(); renderHeader(); renderContent(); renderDetails();
  renderTabs(); renderPane2(); renderSearchFilters();
  $("main").classList.toggle("active-pane", pane2Enabled() && activePane === 1);
  $("back-btn").disabled = histIdx <= 0;
  $("fwd-btn").disabled = histIdx >= history.length - 1;
  $("up-btn").disabled = !(view.kind === "archive" || (view.kind === "folder" && parentPath(view.path)));
  $("up-btn").title = t("up") + " (Backspace)";
  $("back-btn").title = t("back") + " (Alt+Left)";
  $("fwd-btn").title = t("forward") + " (Alt+Right)";
  $("theme-btn").title = t("toggleTheme");
  $("details-btn").title = t("toggleDetails");
  $("top-menu-btn").title = t("menu");
  $("head-menu-btn").title = t("folderActions");
  $("dual-btn").title = t("dualPane") + " (F3)";
  $("theme-btn").innerHTML = ico(resolvedTheme() === "dark" ? "sun" : "moon", 20);
  $("details-btn").innerHTML = ico("panel", 20);
  $("details-btn").classList.toggle("active", cfg.details);
  $("details").classList.toggle("hidden", !cfg.details);
  $("sidebar").classList.toggle("hidden", !cfg.sidebar);
  /* The topbar toggle lives outside the sidebar, so it stays visible and
     clickable in both states (the in-sidebar button alone trapped the user). */
  $("sidebar-btn").innerHTML = ico("panelL", 20);
  $("sidebar-btn").classList.toggle("active", cfg.sidebar);
  $("sidebar-btn").title = (cfg.sidebar ? t("hideSidebar") : t("showSidebar")) + " (Ctrl+B)";
  $("collapse-btn").title = t("toggleSidebar") + " (Ctrl+B)";
  $("dual-btn").innerHTML = ico("columns", 20);
  [["view-grid","grid","gridView","Ctrl+1"],["view-list","list","listView","Ctrl+2"],
   ["view-columns","columns","columnsView","Ctrl+3"],["view-gallery","gallery","galleryView","Ctrl+4"]]
    .forEach(([id, mode, key, hint]) => {
      const b = $(id); if (!b) return;
      b.classList.toggle("active", cfg.view === mode);
      b.title = t(key) + " (" + hint + ")";
    });
  applyAnimClass();
  renderV13Chrome();
  const sortNames = { name: t("sortName"), modified: t("sortModified"), size: t("sortSize"), type: t("sortType") };
  $("sort-btn").innerHTML = `${ico("sort",17)}<span>${esc(sortNames[cfg.sort])}</span>${ico("chevD",15)}`;
  $("select-btn").innerHTML = `${ico("select",17)}<span>${esc(t("select"))}</span>${ico("chevD",15)}`;
  document.documentElement.style.setProperty("--icon-size", (cfg.iconSize || 104) + "px");
  const zs = $("zoom-slider"); if (zs && +zs.value !== cfg.iconSize) zs.value = cfg.iconSize;
}
function sideItem(icon, label, active, act, dropPath, extra = "") {
  return `<button class="side-item ${active ? "active" : ""}" data-act="${esc(act)}"
    ${dropPath ? `data-drop-path="${esc(dropPath)}"` : ""} ${extra}>${ico(icon,19)}<span class="lbl">${esc(label)}</span></button>`;
}
async function refreshNetwork(render = true) {
  try { networkState = await invoke("network_status"); }
  catch { networkState = null; }
  if (render && home) renderSidebar();
  return networkState;
}
/* ---- v1.6.0 drives: HDD internal + removable, termasuk belum mount ---- */
async function refreshDrives(render = true) {
  try {
    const list = await invoke("list_drives");
    const sig = JSON.stringify(list);
    const changed = sig !== drivesSig;
    drives = Array.isArray(list) ? list : [];
    drivesSig = sig;
    if (render && changed && home && !PICKER_ONLY) renderSidebar();
    return changed;
  } catch { return false; }
}
function driveSub(d) {
  if (!d.mountpoint) return `${fmtSize(d.size)} · ${t("notMounted")}`;
  return d.total ? fmtSize(d.avail) : fmtSize(d.size);
}
function driveTitle(d) {
  const bits = [d.device, d.fstype, fmtSize(d.size)];
  if (d.model) bits.push(d.model);
  bits.push(d.mountpoint || t("notMounted"));
  if (d.mountpoint && d.total)
    bits.push(`${fmtSize(d.avail)} ${t("available")} / ${fmtSize(d.total)}`);
  return bits.join(" — ");
}
function mountAuthCommand() {
  const user = (home && home.user) || "user";
  return "sudo tee /etc/polkit-1/rules.d/49-grove-mount-internal.rules >/dev/null <<'EOF'\n" +
    "polkit.addRule(function(action, subject) {\n" +
    "    if ((action.id == \"org.freedesktop.udisks2.filesystem-mount-system\" ||\n" +
    "         action.id == \"org.freedesktop.udisks2.filesystem-unmount-others\") &&\n" +
    `        subject.user == "${user}" && subject.active) {\n` +
    "        return polkit.Result.YES;\n    }\n});\nEOF";
}
function isMountAuthError(err) {
  return /otorisasi|not authorized|interactive authentication/i.test(String(err));
}
function mountAuthDialog() {
  const cmd = mountAuthCommand();
  const m = showModal(`<h3>${esc(t("mountAuthTitle"))}</h3>
    <p class="body">${esc(t("mountAuthBody"))}</p>
    <pre class="cmd-block">${esc(cmd)}</pre>
    <div class="actions">
      <button class="btn" id="auth-copy">${esc(t("copyCommand"))}</button>
      <button class="btn primary" id="auth-close">${esc(t("close"))}</button>
    </div>`, true);
  m.querySelector("#auth-close").onclick = hideModal;
  m.querySelector("#auth-copy").onclick = () => copyText(cmd, t("commandCopied"));
}
async function openDrive(d) {
  if (d.mountpoint) { navigate({ kind: "folder", path: d.mountpoint }); return; }
  toast(`${t("mounting")} ${d.name}`);
  try {
    const mp = await invoke("mount_drive", { device: d.device });
    await refreshDrives(false);
    toast(`${d.name} ${t("driveMounted")}`);
    navigate({ kind: "folder", path: mp });
  } catch (err) {
    if (isMountAuthError(err)) mountAuthDialog(); else errToast(err);
    refreshDrives();
  }
}
function fixTabsAfterUnmount(mountpoint) {
  if (!mountpoint) return false;
  const under = p => p && (p === mountpoint || p.startsWith(mountpoint + "/"));
  let moved = false;
  tabs.forEach(tb => {
    if (tb.view && tb.view.kind === "folder" && under(tb.view.path)) {
      tb.view = { kind: "folder", path: home.home };
      tb.selected = [];
      moved = true;
    }
  });
  if (cfg.pane2 && under(cfg.pane2.path)) { cfg.pane2.path = home.home; moved = true; }
  if (view.kind === "folder" && under(view.path)) moved = true;
  return moved;
}
async function unmountDrive(d, eject = false) {
  toast(`${t("unmounting")} ${d.name}`);
  try {
    const msg = await invoke(eject ? "eject_drive" : "unmount_drive", { device: d.device });
    const moved = fixTabsAfterUnmount(d.mountpoint);
    await refreshDrives(false);
    home = await invoke("home_info").catch(() => home);
    toast(msg || `${d.name} ${t("driveUnmounted")}`);
    if (moved) {
      toast(t("driveBusyTab"));
      navigate({ kind: "folder", path: home.home });
    } else renderAll();
  } catch (err) {
    if (isMountAuthError(err)) mountAuthDialog(); else errToast(err);
    refreshDrives();
  }
}
function drivePropertiesDialog(d) {
  const row = (k, v) => `<div class="set-row"><div class="s-lbl">${esc(k)}</div><span>${esc(v)}</span></div>`;
  const m = showModal(`<h3>${esc(t("driveProperties"))}</h3>
    ${row(t("name"), d.name)}
    ${d.model ? row(t("modelWord"), d.model) : ""}
    ${row(t("device"), d.device)}
    ${row(t("filesystem"), d.fstype)}
    ${row(t("totalSpace"), fmtSize(d.total || d.size))}
    ${d.mountpoint && d.total ? row(t("freeSpace"), fmtSize(d.avail)) : ""}
    ${row(t("mountPoint"), d.mountpoint || t("notMounted"))}
    ${row(t("removableDrive"), d.removable ? t("yesWord") : t("noWord") + " · " + t("internalDrive"))}
    ${row(t(d.rotational ? "rotationalDrive" : "solidDrive"), d.rotational ? t("rotationalDrive") : t("solidDrive"))}
    ${d.read_only ? row(t("readOnlyDrive"), t("yesWord")) : ""}
    <div class="actions">
      ${d.mountpoint
        ? `<button class="btn" id="drv-unmount">${esc(t("unmountDrive"))}</button>
           <button class="btn primary" id="drv-open">${esc(t("open"))}</button>`
        : `<button class="btn primary" id="drv-open">${esc(t("mountDrive"))}</button>`}
      <button class="btn" id="drv-close">${esc(t("close"))}</button>
    </div>`);
  m.querySelector("#drv-close").onclick = hideModal;
  m.querySelector("#drv-open").onclick = () => { hideModal(); openDrive(d); };
  const un = m.querySelector("#drv-unmount");
  if (un) un.onclick = () => { hideModal(); unmountDrive(d); };
}
function driveMenuItems(d) {
  const items = [
    { label: d.mountpoint ? t("open") : t("mountDrive"), icon: d.mountpoint ? "open" : "disk",
      action: () => openDrive(d) },
  ];
  if (d.mountpoint) {
    items.push({ label: t("openPane2"), icon: "columns", hint: t("pane2Hint"),
      action: async () => { await setDualPane(true); navigatePane2(d.mountpoint); activePane = 2; renderAll(); } });
    items.push({ label: t("unmountDrive"), icon: "eject", action: () => unmountDrive(d) });
    if (d.removable)
      items.push({ label: t("eject"), icon: "eject", danger: true, action: () => unmountDrive(d, true) });
    items.push({ label: t("copyPath"), icon: "copy",
      action: () => copyText(d.mountpoint, t("pathCopied")) });
  }
  items.push({ label: t("properties"), icon: "info", action: () => drivePropertiesDialog(d) });
  return items;
}
function renderSidebar() {
  const v = view;
  const isFolder = p => v.kind === "folder" && v.path === p && !searchQuery;
  let h = `<div class="side-label">${esc(t("library"))}</div>`;
  h += sideItem("home", t("home"), isFolder(home.home), "home", home.home);
  h += sideItem("clock", t("recent"), v.kind==="recent" && !searchQuery, "recent");
  h += sideItem("star", t("starred"), v.kind==="starred" && !searchQuery, "starred");
  h += sideItem("trash", t("trash"), v.kind==="trash" && !searchQuery, "trash");
  h += `<div class="side-label">${esc(t("favorites"))}</div>`;
  h += sideItem("folder", t("projects"), isFolder(home.projects), "projects", home.projects);
  h += sideItem("download", t("downloads"), isFolder(home.downloads), "downloads", home.downloads);
  h += sideItem("doc", t("documents"), isFolder(home.documents), "documents", home.documents);
  h += sideItem("image", t("pictures"), isFolder(home.pictures), "pictures", home.pictures);
  h += sideItem("music", t("music"), isFolder(home.music), "music", home.music);
  (cfg.bookmarks || []).forEach((b, i) => {
    h += `<button class="side-item ${isFolder(b.path) ? "active" : ""}" data-bookmark="${i}"
      data-drop-path="${esc(b.path)}" title="${esc(b.path)}">${ico("bookmark",19)}<span class="lbl">${esc(b.name)}</span></button>`;
  });
  const tagCounts = {};
  Object.values(cfg.tags || {}).forEach(list => (list || []).forEach(tag => tagCounts[tag] = (tagCounts[tag] || 0) + 1));
  const tagNames = Object.keys(tagCounts).sort((a,b) => a.localeCompare(b));
  if (tagNames.length) {
    h += `<div class="side-label">${esc(t("tags"))}</div>`;
    tagNames.forEach(tag => {
      h += `<button class="side-item ${v.kind==="tag" && v.tag===tag && !searchQuery ? "active" : ""}"
        data-tagname="${esc(tag)}"><span class="tag-dot" style="background:${tagColor(tag)}"></span>
        <span class="lbl">${esc(tag)}</span><span class="count">${tagCounts[tag]}</span></button>`;
    });
  }
  h += `<div class="side-label side-label-row"><span>${esc(t("smartFolders"))}</span>
    <button data-smart-add title="${esc(t("newSmartFolder"))}">${ico("plus", 13)}</button></div>`;
  (cfg.smartFolders || []).forEach(sf => {
    h += `<button class="side-item ${v.kind==="smart" && v.smartId===sf.id && !searchQuery ? "active" : ""}"
      data-smart="${esc(sf.id)}" title="${esc(sf.root)}">${ico("spark",19)}<span class="lbl">${esc(sf.name)}</span></button>`;
  });
  h += `<div class="side-label side-label-row"><span>${esc(t("locations"))}</span>
    <button data-act="refresh-locations" title="${esc(t("refreshLocations"))}">${ico("refresh", 13)}</button></div>`;
  h += sideItem("disk", t("localDisk"), isFolder("/"), "root", "/");
  drives.forEach((d, i) => {
    h += `<button class="side-item drive-item ${d.mountpoint && isFolder(d.mountpoint) ? "active" : ""} ${d.mountpoint ? "" : "drive-unmounted"}"
      data-drive="${i}" ${d.mountpoint ? `data-drop-path="${esc(d.mountpoint)}"` : ""}
      title="${esc(driveTitle(d))}">
      ${ico("disk",19)}<span class="lbl">${esc(d.name)}</span>
      <span class="drive-dot ${d.mountpoint ? "on" : ""}"></span>
      <span class="drive-sub">${esc(driveSub(d))}</span></button>`;
  });
  // Mount lama /run/media yang tidak terdeteksi sebagai drive tetap tampil.
  (home.mounts || [])
    .filter(m => !drives.some(d => d.mountpoint === m.path))
    .forEach((m, i) => {
      const sub = m.total ? `${fmtSize(m.avail)} / ${fmtSize(m.total)}` : "";
      h += `<button class="side-item ${isFolder(m.path) ? "active" : ""}" data-act="mountpath" data-mountpath="${esc(m.path)}"
        data-mount="${i}" data-drop-path="${esc(m.path)}" title="${esc(m.path)}${sub ? " — " + sub + " " + t("available") : ""}">
        ${ico("disk",19)}<span class="lbl">${esc(m.name)}</span>${sub ? `<span class="sub">${esc(fmtSize(m.avail))}</span>` : ""}</button>`;
    });
  const netMounts = ((networkState && networkState.mounts) || [])
    .filter(m => m.path && !(home.mounts || []).some(hm => hm.path === m.path)
      && !drives.some(d => d.mountpoint === m.path));
  netMounts.forEach((m, i) => {
    h += `<button class="side-item ${isFolder(m.path) ? "active" : ""}" data-netmount="${i}"
      data-drop-path="${esc(m.path)}" title="${esc(m.uri || m.path)}">${ico("globe",19)}
      <span class="lbl">${esc(m.name || baseName(m.path))}</span><span class="sub">${esc(m.kind || "")}</span></button>`;
  });
  ((networkState && networkState.phones) || [])
    .filter(ph => !ph.path || (!(home.mounts || []).some(hm => hm.path === ph.path) &&
      !netMounts.some(m => m.path === ph.path)))
    .forEach((ph, i) => {
    h += `<button class="side-item ${ph.path && isFolder(ph.path) ? "active" : ""}" data-phone="${i}"
      ${ph.path ? `data-drop-path="${esc(ph.path)}"` : ""} title="${esc(ph.uri || ph.path || ph.name || "")}">${ico("phone",19)}
      <span class="lbl">${esc(ph.name || t("connectPhone"))}</span></button>`;
  });
  h += sideItem("globe", t("connectServer"), false, "connect-server");
  h += sideItem("phone", t("connectPhone"), false, "connect-phone");
  $("side-scroll").innerHTML = h;
  $("side-scroll").querySelectorAll("[data-act]").forEach(btn => {
    btn.onclick = () => {
      const act = btn.dataset.act;
      if (act === "refresh-locations") { refreshNetwork(); refreshDrives(); invoke("home_info").then(hm => { home = hm; renderSidebar(); }).catch(()=>{}); }
      else if (act === "connect-server") connectServerDialog();
      else if (act === "connect-phone") connectPhoneDialog();
      else if (act === "recent" || act === "starred" || act === "trash") navigate({ kind: act, path: null });
      else if (act === "mountpath") navigate({ kind:"folder", path: btn.dataset.mountpath });
      else navigate({ kind:"folder", path: act === "root" ? "/" : home[act] });
    };
  });
  $("side-scroll").querySelectorAll("[data-bookmark]").forEach(btn => {
    const i = +btn.dataset.bookmark;
    btn.onclick = () => navigate({ kind:"folder", path: cfg.bookmarks[i].path });
    btn.oncontextmenu = e => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: t("open"), icon:"open", action: () => navigate({ kind:"folder", path: cfg.bookmarks[i].path }) },
        { label: t("openPane2"), icon:"columns", hint:t("pane2Hint"), action: async () => { await setDualPane(true); navigatePane2(cfg.bookmarks[i].path); activePane = 2; renderAll(); } },
        { label: t("rename"), icon:"rename", action: () => promptModal(t("rename"), t("name"), cfg.bookmarks[i].name, async name => {
            if (name.trim()) { cfg.bookmarks[i].name = name.trim(); saveCfg(); renderSidebar(); } }, t("save")) },
        { label: t("removeFavorite"), icon:"trash", danger:true, action: () => { cfg.bookmarks.splice(i, 1); saveCfg(); renderSidebar(); } },
      ]);
    };
  });
  $("side-scroll").querySelectorAll("[data-tagname]").forEach(btn => {
    const tag = btn.dataset.tagname;
    btn.onclick = () => navigate({ kind:"tag", path: null, tag });
    btn.oncontextmenu = e => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: t("renameTag"), icon:"rename", action: () => promptModal(t("renameTag"), t("tagWord"), tag, async name => {
            const nn = name.trim(); if (!nn || nn === tag) return;
            Object.keys(cfg.tags).forEach(p => cfg.tags[p] = [...new Set((cfg.tags[p] || []).map(x => x === tag ? nn : x))]);
            if (view.kind === "tag" && view.tag === tag) view.tag = nn;
            saveCfg(); refresh(true);
          }, t("save")) },
        { label: t("deleteTag"), icon:"trash", danger:true, action: () => {
            Object.keys(cfg.tags).forEach(p => cfg.tags[p] = (cfg.tags[p] || []).filter(x => x !== tag));
            saveCfg(); if (view.kind === "tag" && view.tag === tag) navigate({ kind:"folder", path: home.home }); else refresh(true);
          } },
      ]);
    };
  });
  $("side-scroll").querySelectorAll("[data-mount]").forEach(btn => {
    btn.oncontextmenu = e => {
      e.preventDefault();
      const mp = btn.dataset.mountpath;
      showMenu(e.clientX, e.clientY, [
        { label: t("open"), icon:"open", action: () => navigate({ kind:"folder", path: mp }) },
        { label: t("eject"), icon:"eject", action: async () => {
            try { toast(await invoke("eject_mount", { path: mp })); home = await invoke("home_info"); await refreshDrives(false); renderAll(); }
            catch (err) { errToast(err); }
          } },
      ]);
    };
  });
  $("side-scroll").querySelectorAll("[data-drive]").forEach(btn => {
    const d = drives[+btn.dataset.drive];
    if (!d) return;
    btn.onclick = () => openDrive(d);
    btn.oncontextmenu = e => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, driveMenuItems(d), { anchor: btn, event: e });
    };
  });
  $("side-scroll").querySelectorAll("[data-netmount]").forEach(btn => {
    const m = netMounts[+btn.dataset.netmount];
    btn.onclick = () => navigate({ kind:"folder", path: m.path });
    btn.oncontextmenu = e => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: t("open"), icon:"open", action: () => navigate({ kind:"folder", path: m.path }) },
        { label: t("disconnect"), icon:"eject", danger:true, action: () => disconnectMount(m.path) },
      ]);
    };
  });
  $("side-scroll").querySelectorAll("[data-phone]").forEach(btn => {
    const ph = ((networkState && networkState.phones) || [])[+btn.dataset.phone];
    if (!ph) return;
    btn.onclick = () => ph.path ? navigate({ kind:"folder", path: ph.path }) : connectPhoneDialog();
    btn.oncontextmenu = e => {
      e.preventDefault();
      const items = [{ label: t("open"), icon:"open", action: () => ph.path && navigate({ kind:"folder", path: ph.path }) }];
      if (ph.path) items.push({ label: t("disconnect"), icon:"eject", danger:true, action: () => disconnectMount(ph.path) });
      showMenu(e.clientX, e.clientY, items);
    };
  });
  const smartAdd = $("side-scroll").querySelector("[data-smart-add]");
  if (smartAdd) smartAdd.onclick = () => smartFolderDialog(null);
  $("side-scroll").querySelectorAll("[data-smart]").forEach(btn => {
    const sf = smartById(btn.dataset.smart);
    if (!sf) return;
    btn.onclick = () => navigate({ kind:"smart", path: null, smartId: sf.id });
    btn.oncontextmenu = e => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: t("open"), icon:"spark", action: () => navigate({ kind:"smart", path: null, smartId: sf.id }) },
        { label: t("edit"), icon:"rename", action: () => smartFolderDialog(sf) },
        { label: t("deleteWord"), icon:"trash", danger:true, action: () =>
            confirmModal(t("deleteWord") + "?", t("deleteSmartConfirm") + " " + sf.name, t("deleteWord"), async () => {
              cfg.smartFolders = cfg.smartFolders.filter(x => x.id !== sf.id);
              saveCfg();
              if (view.kind === "smart" && view.smartId === sf.id) navigate({ kind:"folder", path: home.home });
              else renderSidebar();
            }) },
      ]);
    };
  });
  attachDropTargets($("side-scroll"));
  const pct = home.total ? Math.round(home.used / home.total * 100) : 0;
  $("storage").innerHTML = `
    <div class="row">${ico("disk",18)}<span>${esc(t("storage"))}</span><span class="pct">${pct}%</span></div>
    <div class="bar"><div class="fill" style="width:${pct}%"></div></div>
    <div class="sub">${fmtSize(home.used)} / ${fmtSize(home.total)} ${esc(t("usedOf"))}</div>`;
  $("storage").title = t("diskUsage");
  $("storage").onclick = diskUsageDialog;
}
function renderBreadcrumb() {
  const bc = $("breadcrumb");
  if (bc.querySelector("#path-input")) return; // path editing in progress
  if (view.kind === "archive") {
    let h = `<button class="crumb" data-p="${esc(view.origin || home.home)}" title="${esc(view.origin || "")}">
        ${ico("folder",16)}<span>${esc(baseName(view.origin || home.home))}</span></button>
      <span class="crumb-sep">${ico("chevR",14)}</span>
      <button class="crumb ${!view.cwd ? "last" : ""}" data-acwd="">${ico("archive",16)}<span>${esc(baseName(view.path))}</span></button>`;
    let acc = "";
    (view.cwd || "").split("/").filter(Boolean).forEach((part, i, arr) => {
      acc = acc ? acc + "/" + part : part;
      h += `<span class="crumb-sep">${ico("chevR",14)}</span>
        <button class="crumb ${i === arr.length - 1 ? "last" : ""}" data-acwd="${esc(acc)}"><span>${esc(part)}</span></button>`;
    });
    bc.innerHTML = h;
    bc.querySelectorAll("[data-p]").forEach(b => b.onclick = () => navigate({ kind:"folder", path: b.dataset.p }));
    bc.querySelectorAll("[data-acwd]").forEach(b => b.onclick = () => {
      if ((view.cwd || "") !== b.dataset.acwd)
        navigate({ kind:"archive", path: view.path, cwd: b.dataset.acwd, origin: view.origin });
    });
    return;
  }
  if (view.kind !== "folder") {
    const label = view.kind === "tag" ? "#" + view.tag
      : view.kind === "smart" ? (smartById(view.smartId) || {}).name || t("smartFolders") : t(view.kind);
    bc.innerHTML = `<button class="crumb" data-p="${esc(home.home)}">${ico("home",17)}</button>
      <span class="crumb-sep">${ico("chevR",14)}</span><span class="crumb last"><span>${esc(label)}</span></span>`;
  } else {
    const shownPath = (cfg.view === "columns" && colState && colState.root === view.path && columnsDeepest())
      ? columnsDeepest() : view.path;
    const parts = shownPath.split("/").filter(Boolean);
    let h = `<button class="crumb ${parts.length===0?"last":""}" data-p="/">${ico("home",17)}</button>`;
    /* Deep paths: collapse the middle so names stay readable instead of
       every segment shrinking to a single letter. */
    const start = parts.length > 4 ? parts.length - 2 : 0;
    if (start > 0)
      h += `<span class="crumb-sep">${ico("chevR",14)}</span>
        <span class="crumb" title="${esc(shownPath)}"><span>…</span></span>`;
    let acc = start > 0 ? "/" + parts.slice(0, start).join("/") : "";
    parts.slice(start).forEach((part, j) => {
      const i = start + j;
      acc += "/" + part;
      h += `<span class="crumb-sep">${ico("chevR",14)}</span>
        <button class="crumb ${i===parts.length-1?"last":""}" data-p="${esc(acc)}"><span>${esc(part)}</span></button>`;
    });
    bc.innerHTML = h;
  }
  bc.querySelectorAll("[data-p]").forEach(b => {
    b.onclick = () => navigate({ kind:"folder", path: b.dataset.p });
    b.onauxclick = e => { if (e.button === 1) { e.preventDefault(); newTab({ kind:"folder", path: b.dataset.p }); } };
  });
}
function countsLabel() {
  if (view.kind === "smart" && smartLoading) return t("loading");
  const dirs = entries.filter(e => e.is_dir).length;
  const files = entries.length - dirs;
  if (searchQuery) return `${entries.length} ${entries.length===1?t("matchFor"):t("matchesFor")} \u201c${searchQuery}\u201d` +
    (view.kind === "archive" ? " " + t("archiveSearchNote") : "");
  if (view.kind === "trash") return entries.length ? `${entries.length} ${entries.length===1?t("itemOne"):t("itemMany")} ${t("inTrash")}` : t("trashEmpty");
  if (dirs && files) return `${dirs} ${dirs===1?t("folderOne"):t("folderMany")}, ${files} ${files===1?t("fileOne"):t("fileMany")}`;
  if (dirs) return `${dirs} ${dirs===1?t("folderOne"):t("folderMany")}`;
  return `${files} ${files===1?t("fileOne"):t("fileMany")}`;
}
function renderHeader() {
  let title;
  if (searchQuery) title = t("searchResults");
  else if (view.kind === "archive") title = view.cwd ? baseName("/" + view.cwd) : baseName(view.path);
  else if (view.kind === "folder") {
    const shown = (cfg.view === "columns" && colState && colState.root === view.path && columnsDeepest())
      ? columnsDeepest() : view.path;
    title = shown === home.home ? t("home") : baseName(shown);
  }
  else if (view.kind === "tag") title = "#" + view.tag;
  else if (view.kind === "smart") title = (smartById(view.smartId) || {}).name || t("smartFolders");
  else title = t(view.kind);
  $("folder-title").textContent = title;
  $("folder-sub").textContent = countsLabel() +
    (view.kind === "archive" && !searchQuery ? " · " + baseName(view.path) : "");
  const extra = $("head-extra");
  if (view.kind === "trash" && !searchQuery) {
    extra.innerHTML = `<button class="head-btn" id="restore-all">${ico("restore",14)} ${esc(t("restoreAll"))}</button>
      <button class="head-btn danger" id="empty-trash">${esc(t("emptyTrash"))}</button>`;
    $("restore-all").onclick = () => entries.length && doRestore(entries.map(e => e.path));
    $("empty-trash").onclick = emptyTrashModal;
  } else if (view.kind === "recent" && !searchQuery && cfg.recent.length) {
    extra.innerHTML = `<button class="head-btn" id="clear-recent">${esc(t("clearHistory"))}</button>`;
    $("clear-recent").onclick = () => { cfg.recent = []; saveCfg(); refresh(); };
  } else if (view.kind === "smart" && !searchQuery) {
    extra.innerHTML = smartLoading
      ? `<button class="head-btn danger" id="smart-cancel"><span class="spinner"></span> ${esc(t("cancelSearch"))}</button>`
      : `<button class="head-btn" id="smart-refresh">${ico("refresh",14)} ${esc(t("refresh"))}</button>`;
    const sc = $("smart-cancel"); if (sc) sc.onclick = cancelSmart;
    const sr = $("smart-refresh"); if (sr) sr.onclick = () => { smartCache = null; refresh(true); };
  } else extra.innerHTML = "";
}
function renderSearchFilters() {
  const bar = $("search-filters");
  bar.classList.toggle("show", !!searchQuery);
  if (!searchQuery) { bar.innerHTML = ""; return; }
  const f = searchFilters;
  const chips = [["all",t("all")],["folders",t("folders")],["images",t("images")],
    ["documents",t("documentsC")],["videos",t("videos")],["audio",t("audio")],["archives",t("archives")]];
  bar.innerHTML = chips.map(([k, label]) =>
    `<button class="chip ${f.chip===k?"active":""}" data-chip="${k}">${esc(label)}</button>`).join("") + `
    <select id="sf-size">
      <option value="any" ${f.size==="any"?"selected":""}>${esc(t("anySize"))}</option>
      <option value="small" ${f.size==="small"?"selected":""}>&lt; 1 MB</option>
      <option value="medium" ${f.size==="medium"?"selected":""}>1–100 MB</option>
      <option value="large" ${f.size==="large"?"selected":""}>&gt; 100 MB</option>
    </select>
    <select id="sf-date">
      <option value="any" ${f.date==="any"?"selected":""}>${esc(t("anyDate"))}</option>
      <option value="today" ${f.date==="today"?"selected":""}>${esc(t("today"))}</option>
      <option value="week" ${f.date==="week"?"selected":""}>${esc(t("thisWeek"))}</option>
      <option value="month" ${f.date==="month"?"selected":""}>${esc(t("thisMonth"))}</option>
    </select>
    <label class="toggle-lbl"><input type="checkbox" id="sf-sub" ${f.subfolders?"checked":""}> ${esc(t("subfolders"))}</label>
    <label class="toggle-lbl"><input type="checkbox" id="sf-content" ${f.content?"checked":""}> ${esc(t("content"))}</label>`;
  bar.querySelectorAll("[data-chip]").forEach(b => b.onclick = () => {
    searchFilters.chip = b.dataset.chip;
    entries = sortList(applySearchFilters(searchRaw));
    renderAll(); updateStatus();
  });
  const refilter = () => { entries = sortList(applySearchFilters(searchRaw)); renderAll(); updateStatus(); };
  $("sf-size").onchange = e => { searchFilters.size = e.target.value; refilter(); };
  $("sf-date").onchange = e => { searchFilters.date = e.target.value; refilter(); };
  $("sf-sub").onchange = e => { searchFilters.subfolders = e.target.checked; refresh(true); };
  $("sf-content").onchange = e => { searchFilters.content = e.target.checked; refresh(true); };
}

/* ---------------- lazy thumbnails (max 4 concurrent) ---------------- */
const thumbCache = new Map();      // path -> {thumb, duration} | null
const thumbQueue = [];
const thumbPending = new Set();
function thumbSet(path, val) {
  thumbCache.delete(path); thumbCache.set(path, val);
  while (thumbCache.size > 600) thumbCache.delete(thumbCache.keys().next().value);
}
let thumbActive = 0;
function requestThumb(path) {
  if (!path || thumbPending.has(path)) return;
  const cached = thumbCache.get(path);
  if (cached && !cached.failed) return;
  // Kegagalan tidak di-cache selamanya: coba lagi setelah jeda singkat
  // (folder dibuka lagi / render berikutnya), bukan ikon rusak permanen.
  if (cached && cached.failed && Date.now() - cached.failedAt < 15000) return;
  if (cached) thumbCache.delete(path);
  thumbPending.add(path);
  thumbQueue.push(path);
  processThumbQueue();
}
function processThumbQueue() {
  while (thumbActive < 4 && thumbQueue.length) {
    const path = thumbQueue.shift();
    /* Drop queued work for items scrolled out of the rendered window. */
    if (IS_BROWSER && !document.querySelector(`[data-thumb=${JSON.stringify(path)}]`)) {
      thumbPending.delete(path);
      continue;
    }
    thumbActive++;
    invoke("get_thumbnail", { path })
      .then(r => thumbSet(path, r && (r.thumb_data || r.thumb || r.duration != null)
        ? { thumb: r.thumb || null, thumbData: r.thumb_data || null, duration: r.duration ?? null }
        : { thumb: null, thumbData: null, duration: null, failed: true, failedAt: Date.now() }))
      .catch(() => thumbSet(path, { thumb: null, thumbData: null, duration: null, failed: true, failedAt: Date.now() }))
      .finally(() => { thumbActive--; thumbPending.delete(path); updateThumbSlots(path); processThumbQueue(); });
  }
}
function scanThumbs(root) {
  if (!root) return;
  root.querySelectorAll("[data-thumb]").forEach(el => requestThumb(el.dataset.thumb));
}
function updateThumbSlots(path) {
  document.querySelectorAll(`[data-thumb=${JSON.stringify(path)}]`).forEach(el => {
    const variant = el.dataset.variant || "card";
    const e = entryByPath.get(path) || { path, name: baseName(path), ext: extOf(path), is_dir: false };
    const tmp = document.createElement("div");
    tmp.innerHTML = thumbSlotHTML(e, variant);
    if (tmp.firstElementChild) el.replaceWith(tmp.firstElementChild);
  });
  const galInfo = document.querySelector(".gal-info[data-path]");
  if (galInfo && galInfo.dataset.path === path) {
    const cached = thumbCache.get(path);
    const meta = galInfo.querySelector(".g-meta");
    if (cached && cached.duration != null && meta && !meta.dataset.dur) {
      meta.dataset.dur = "1";
      meta.textContent += " · " + fmtDur(cached.duration);
    }
  }
}
const durBadge = e => {
  const c = thumbCache.get(e.path);
  return c && c.duration != null && isVideo(e)
    ? `<span class="dur-badge">${fmtDur(c.duration)}</span>` : "";
};
function thumbPlaceholder(e, variant) {
  if (variant === "cell" || variant === "colitem")
    return `<span class="cell-ico">${ico(listIcon(e), 20)}${linkBadge(e, true)}</span>`;
  const w = variant === "strip" ? 38 : variant === "colpv" ? 84 : Math.round((cfg.iconSize || 104) * 0.6);
  return docSVG(e, w);
}
function thumbSlotHTML(e, variant = "card") {
  const cached = thumbCache.get(e.path);
  const cls = (variant === "cell" || variant === "colitem") ? "cell-thumb" : "thumb-slot";
  if (cached && (cached.thumbData || cached.thumb))
    return `<span class="${cls}" data-thumb="${esc(e.path)}" data-variant="${variant}">
      <img src="${cached.thumbData || convertFileSrc(cached.thumb)}" alt="" loading="lazy" decoding="async" data-thumb-path="${esc(e.path)}" onerror="window.__thumbImgError(this)">${variant === "cell" || variant === "colitem" ? "" : durBadge(e)}</span>`;
  if (cached && cached.failed)  // gagal generate: ikon gambar layak, retry saat render lagi
    return `<span class="${cls}" data-thumb="${esc(e.path)}" data-variant="${variant}">${thumbPlaceholder(e, variant)}</span>`;
  // belum termuat: skeleton shimmer di belakang ikon placeholder
  return `<span class="${cls} thumb-pending" data-thumb="${esc(e.path)}" data-variant="${variant}"><span class="skeleton"></span>${thumbPlaceholder(e, variant)}</span>`;
}
function thumbHTML(e, big = true) {
  const size = cfg.iconSize || 104;
  if (e.is_dir) return folderSVG(e.name, big ? size : 30);
  if (needsThumb(e)) return thumbSlotHTML(e, big ? "card" : "cell");
  if (isImage(e)) return previewImgHTML(e.path, e.ext);
  return docSVG(e, big ? Math.round(size * 0.6) : 24);
}
if (IS_BROWSER) window.__docFallback = ext => docSVG({ ext }, Math.round((cfg.iconSize || 104) * 0.6));
/* Img thumbnail yang gagal dimuat tidak boleh jadi ikon tanda tanya:
   ganti placeholder dan tandai gagal agar dicoba lagi render berikutnya. */
if (IS_BROWSER) window.__thumbImgError = img => {
  const path = img.dataset.thumbPath;
  if (path) thumbSet(path, { thumb: null, thumbData: null, duration: null, failed: true, failedAt: Date.now() });
  const slot = img.closest("[data-thumb]");
  const e = (path && entryByPath.get(path)) || { path, name: baseName(path || ""), ext: extOf(path || ""), is_dir: false };
  if (slot) slot.innerHTML = thumbPlaceholder(e, slot.dataset.variant || "card");
};
/* Pratinjau gambar: asset protocol dulu, bila img gagal muat ambil
   data URL dari backend. Tidak pernah ikon tanda tanya. */
function previewImgHTML(path, ext, cls = "", maxSize = 1024) {
  return `<img ${cls ? `class="${cls}" ` : ""}src="${convertFileSrc(path)}" alt="" loading="lazy" decoding="async" data-preview-path="${esc(path)}" data-preview-ext="${esc(ext || "")}" data-preview-size="${maxSize}" onerror="window.__imgFallback(this)">`;
}
if (IS_BROWSER) window.__imgFallback = async img => {
  if (img.dataset.fallbackDone) {
    img.outerHTML = window.__docFallback(img.dataset.previewExt || "");
    return;
  }
  img.dataset.fallbackDone = "1";
  try {
    const data = await invoke("get_image_preview", {
      path: img.dataset.previewPath,
      maxSize: +img.dataset.previewSize || 1024,
    });
    if (data) { img.src = data; return; }
  } catch {}
  img.outerHTML = window.__docFallback(img.dataset.previewExt || "");
};
const linkBadge = (e, small = false) => e.is_symlink
  ? `<span class="link-badge" title="Symlink${e.link_target ? " → " + esc(e.link_target) : ""}">${ico("link", small ? 9 : 12, 2.2)}</span>` : "";
const gitChip = e => e.git_branch
  ? `<span class="git-chip" title="${esc(t("gitBranch"))}: ${esc(e.git_branch)}${e.git_dirty ? " (" + esc(t("dirty")) + ")" : ""}">${ico("code", 11)}<span class="branch">${esc(e.git_branch)}</span>${e.git_dirty ? `<span class="dirty"></span>` : ""}</span>` : "";
/* Nama selalu prioritas: sembunyikan badge git bila kolom Name sempit. */
function fitGitChips() {
  document.querySelectorAll("table.list").forEach(tbl => {
    const th = tbl.querySelector('th[data-col="name"]');
    if (th) tbl.classList.toggle("narrow-name", th.getBoundingClientRect().width < 280);
  });
}
let resizeTimer = null;
window.addEventListener("resize", () => {
  fitGitChips();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!home || document.querySelector(".rename-input")) return;
    renderContent();
    if (pane2Enabled()) renderPane2();
  }, 160);
});
function entryMeta(e) {
  if (e.is_dir) return `${e.item_count ?? 0} ${e.item_count===1?t("itemOne"):t("itemMany")}`;
  return fmtSize(e.size);
}
function cardHTML(e, selSet) {
  return `<div class="card ${selSet.has(e.path)?"selected":""}" data-path="${esc(e.path)}" draggable="${e.archiveItem ? "false" : "true"}" title="${esc(e.name)}">
    <div class="thumb">${thumbHTML(e)}${linkBadge(e)}</div>
    <div class="name">${esc(e.name)}</div>
    <div class="meta">${entryMeta(e)} ${buildChip(e)} ${secretBadge(e)}</div>
    ${gitChip(e)}
    ${e.snippet ? `<div class="snippet" title="${esc(e.snippet)}">${esc(e.snippet)}</div>` : ""}
  </div>`;
}
function listIcon(e) {
  if (isArchive(e)) return "archive";
  if (AUD_EXTS.includes(e.ext)) return "music";
  if (VID_EXTS.includes(e.ext)) return "video";
  if (["xls","xlsx","csv"].includes(e.ext)) return "sheet";
  if (["rs","js","ts","py","html","css","json","toml","sh","c","cpp","java","go"].includes(e.ext)) return "code";
  if (IMG_EXTS.includes(e.ext)) return "image";
  return "file";
}
function cellIconHTML(e) {
  if (e.is_dir) return `<span class="cell-ico">${folderSVG(e.name, 32)}${linkBadge(e, true)}</span>`;
  if (needsThumb(e)) return thumbSlotHTML(e, "cell");
  if (isImage(e)) return previewImgHTML(e.path, e.ext);
  return `<span class="cell-ico">${ico(listIcon(e), 20)}${linkBadge(e, true)}</span>`;
}
function colgroupHTML() {
  const cols = cfg.listCols || {};
  const w = k => cfg.colWidths && cfg.colWidths[k] ? ` style="width:${cfg.colWidths[k]}px"` : "";
  const def = cols.permissions || cols.owner
    ? { name:34, modified:18, type:14, size:12, permissions:11, owner:11 }
    : { name:44, modified:21, type:18, size:17 };
  const col = k => `<col${w(k) || ` style="width:${def[k]}%"`}>`;
  return `<colgroup>${col("name")}${col("modified")}${col("type")}${col("size")}` +
    `${cols.permissions ? col("permissions") : ""}${cols.owner ? col("owner") : ""}</colgroup>`;
}
function listHeadHTML() {
  const cols = cfg.listCols || {};
  return `<table class="list">${colgroupHTML()}<thead><tr>
      <th data-col="name">${esc(t("sortName"))}<span class="resizer" data-resize="name"></span></th>
      <th data-col="modified">${esc(t("sortModified"))}<span class="resizer" data-resize="modified"></span></th>
      <th data-col="type">${esc(t("sortType"))}<span class="resizer" data-resize="type"></span></th>
      <th data-col="size">${esc(t("sortSize"))}<span class="resizer" data-resize="size"></span></th>
      ${cols.permissions ? `<th data-col="permissions">${esc(t("permissions"))}<span class="resizer" data-resize="permissions"></span></th>` : ""}
      ${cols.owner ? `<th data-col="owner">${esc(t("owner"))}<span class="resizer" data-resize="owner"></span></th>` : ""}
    </tr></thead></table>`;
}
function rowHTML(e, selSet) {
  const cols = cfg.listCols || {};
  return `<tr class="${selSet.has(e.path)?"selected":""}" data-path="${esc(e.path)}" draggable="${e.archiveItem ? "false" : "true"}">
      <td class="name"><div class="cell-name">
        ${cellIconHTML(e)}
        <span class="nm" title="${esc(e.name)}">${esc(e.name)}</span>${gitChip(e)}${buildChip(e)}${secretBadge(e)}
        ${e.snippet ? `<span class="snippet" title="${esc(e.snippet)}">${esc(e.snippet)}</span>` : ""}
      </div></td>
      <td>${fmtDate(e.modified)}</td>
      <td>${esc(typeLabel(e))}</td>
      <td>${entryMeta(e)}</td>
      ${cols.permissions ? `<td style="font-family:ui-monospace,monospace">${formatPerm(e.permissions)}</td>` : ""}
      ${cols.owner ? `<td>${esc(e.owner ? cap(e.owner) : "—")}</td>` : ""}
    </tr>`;
}
function listHTML(list, selSet, grouped) {
  let body;
  if (grouped && cfg.groupBy !== "none") {
    body = groupEntries(list).map(g =>
      `<tr class="group-row"><td colspan="6">${esc(groupLabel(g.label))}</td></tr>` +
      g.items.map(e => rowHTML(e, selSet)).join("")).join("");
  } else body = list.map(e => rowHTML(e, selSet)).join("");
  return `<table class="list">${colgroupHTML()}<tbody>${body}</tbody></table>`;
}
function groupEntries(list) {
  const map = new Map();
  list.forEach(e => {
    const label = groupBucket(e, cfg.groupBy);
    if (!map.has(label)) map.set(label, []);
    map.get(label).push(e);
  });
  return [...map.entries()]
    .sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]))
    .map(([label, items]) => ({ label, items }));
}
/* Display order: grouped flattening when group-by is on (pane 1 grid/list). */
function displayList(list, pane = 1) {
  if (pane === 1 && cfg.groupBy !== "none" && (cfg.view === "grid" || cfg.view === "list"))
    return groupEntries(list).flatMap(g => g.items);
  return list;
}

/* ---------------- virtual scrolling (grid + list, both panes) ----------------
   Rows (group headers + item rows) are flattened with fixed heights and
   prefix offsets. Only rows intersecting the viewport ±2 buffer rows are
   in the DOM, inside an absolutely positioned window over a full-height
   spacer, so a 5000-item folder keeps well under ~200 item nodes. */
function buildVirtRows(list, pane, mode, cols, cardH) {
  const rows = [];
  const grouped = pane === 1 && cfg.groupBy !== "none";
  const groups = grouped ? groupEntries(list) : [{ label: null, items: list }];
  for (const g of groups) {
    if (g.label) rows.push({ type: "header", label: g.label, h: 38, items: [] });
    if (mode === "grid") {
      const gap = densityOf() === "compact" ? 4 : 8;
      for (let i = 0; i < g.items.length; i += cols)
        rows.push({ type: "items", items: g.items.slice(i, i + cols), h: cardH + gap });
    } else {
      const rowH = densityOf() === "compact" ? 36 : 46;
      for (const e of g.items) rows.push({ type: "items", items: [e], h: rowH });
    }
  }
  return rows;
}
function renderVirtual(container, pane, list, selSet, mode) {
  const icon = cfg.iconSize || 104;
  const padX = pane === 2 ? 32 : 60;
  const width = Math.max(200, container.clientWidth - padX);
  const compact = densityOf() === "compact";
  const minCol = icon * (pane === 2 ? (compact ? 1.22 : 1.35) : (compact ? 1.45 : 1.62));
  const cols = Math.max(1, Math.floor((width + 10) / (minCol + 10)));
  const cardH = Math.round(icon * 1.02) + (compact ? 96 : 112);
  const rows = buildVirtRows(list, pane, mode, cols, cardH);
  const offsets = []; let total = 0;
  for (const r of rows) { offsets.push(total); total += r.h; }
  const key = pane === 1 ? viewKey() : "pane2|" + cfg.pane2.path + "|" + mode;
  const prev = virtState[pane];
  let scrollTop;
  if (pane === 1 && (!prev || prev.key !== key)) scrollTop = scrollMem.get(key) || 0;
  else scrollTop = container.scrollTop;
  const headerH = mode === "list" ? (densityOf() === "compact" ? 34 : 39) : 0;
  virtState[pane] = { rows, offsets, total, cols, mode, container, list, selSet,
    cardH, headerH, key, start: -1, end: -1, raf: false };
  container.style.setProperty("--card-h", cardH + "px");
  container.innerHTML =
    (mode === "list" ? `<div class="list-head-sticky">${listHeadHTML()}</div>` : "") +
    `<div class="vscroll" style="height:${total}px"><div class="vwindow"></div></div>`;
  if (mode === "list") attachListHeader(container);
  container.scrollTop = scrollTop;
  container.onscroll = () => {
    const st = virtState[pane];
    if (!st || st.container !== container) return;
    if (pane === 1) { scrollMem.delete(st.key); scrollMem.set(st.key, container.scrollTop);
      while (scrollMem.size > 100) scrollMem.delete(scrollMem.keys().next().value); }
    if (st.raf) return;
    st.raf = true;
    scheduleFrame(() => { st.raf = false; updateVirtualWindow(pane); });
  };
  updateVirtualWindow(pane, true);
  fitGitChips();
}
function updateVirtualWindow(pane, force = false) {
  const st = virtState[pane];
  if (!st) return;
  const container = st.container;
  if (container.querySelector(".rename-input")) return;
  const win = container.querySelector(".vwindow");
  if (!win) return;
  const rel = container.scrollTop - st.headerH;
  const viewH = container.clientHeight || 600;
  let first = st.rows.findIndex((r, i) => st.offsets[i] + r.h > rel);
  if (first < 0) first = Math.max(0, st.rows.length - 1);
  let last = first;
  while (last < st.rows.length && st.offsets[last] < rel + viewH) last++;
  const start = Math.max(0, first - 1);
  const end = Math.min(st.rows.length, last + 1);
  if (!force && start === st.start && end === st.end) return;
  st.start = start; st.end = end;
  const slice = st.rows.slice(start, end);
  if (st.mode === "grid") {
    win.innerHTML = slice.map(r => r.type === "header"
      ? `<div class="group-head vgroup">${esc(groupLabel(r.label))}</div>`
      : `<div class="vrow-grid" style="grid-template-columns:repeat(${st.cols},1fr);height:${st.cardH}px">` +
        r.items.map(e => cardHTML(e, st.selSet)).join("") + `</div>`).join("");
  } else {
    win.innerHTML = `<table class="list vlist">${colgroupHTML()}<tbody>` + slice.map(r =>
      r.type === "header"
        ? `<tr class="group-row" style="height:38px"><td colspan="6">${esc(groupLabel(r.label))}</td></tr>`
        : rowHTML(r.items[0], st.selSet)).join("") + `</tbody></table>`;
  }
  win.style.transform = `translateY(${st.offsets[start] || 0}px)`;
  attachItemEvents(win, pane);
  scanThumbs(win);
  fitGitChips();
}
function scrollToEntry(path, pane = 1) {
  const st = virtState[pane];
  if (!st || !st.container.isConnected) return null;
  const idx = st.rows.findIndex(r => r.items.some(e => e.path === path));
  if (idx < 0) return null;
  const top = st.headerH + st.offsets[idx];
  const bottom = top + st.rows[idx].h;
  const c = st.container;
  if (top < c.scrollTop + st.headerH) c.scrollTop = Math.max(0, top - st.headerH - 4);
  else if (bottom > c.scrollTop + c.clientHeight) c.scrollTop = bottom - c.clientHeight + 8;
  updateVirtualWindow(pane, true);
  return c.querySelector(`[data-path=${JSON.stringify(path)}]`);
}
function gridColumns() {
  const st = virtState[activePane];
  return st && st.mode === "grid" ? st.cols : 1;
}

function renderContent() {
  const c = $("content");
  c.classList.toggle("mode-columns", cfg.view === "columns" && view.kind === "folder" && !searchQuery);
  c.classList.toggle("mode-gallery", cfg.view === "gallery" && entries.length > 0);
  if (pendingAnim) {
    pendingAnim = false;
    if (animEnabled()) {
      c.classList.remove("content-anim"); void c.offsetWidth; c.classList.add("content-anim");
    }
  }
  if (!entries.length) {
    let title = t("emptyFolder"), sub = t("emptyFolderSub"), art = "folder", btn = "";
    const homeBtn = `<button class="head-btn" id="empty-home">${esc(t("openHome"))}</button>`;
    if (searchQuery) {
      title = t("noMatches"); sub = `${t("nothingFoundFor")} \u201c${searchQuery}\u201d.`; art = "search";
      btn = `<button class="head-btn primary" id="empty-clear-search">${esc(t("clearSearch"))}</button>`;
    }
    else if (view.kind === "recent") { title = t("noRecent"); sub = t("noRecentSub"); art = "recent"; btn = homeBtn; }
    else if (view.kind === "starred") { title = t("nothingStarred"); sub = t("nothingStarredSub"); art = "starred"; btn = homeBtn; }
    else if (view.kind === "trash") { title = t("trashEmpty"); sub = t("trashEmptySub"); art = "trash"; btn = homeBtn; }
    else if (view.kind === "tag") { title = t("noTagItems"); sub = t("noTagItemsSub"); art = "tag"; btn = homeBtn; }
    else if (view.kind === "smart") {
      art = "smart";
      if (smartLoading) { title = t("loading"); sub = (smartById(view.smartId) || {}).root || ""; }
      else {
        title = t("nothingHere"); sub = (smartById(view.smartId) || {}).root || "";
        btn = `<button class="head-btn primary" id="empty-edit-smart">${esc(t("editSmartFolder"))}</button>` + homeBtn;
      }
    }
    else if (view.kind === "folder") {
      btn = `<button class="head-btn primary" id="empty-new-folder">${ico("plus", 14, 2)} ${esc(t("newFolder"))}</button>`;
    }
    c.innerHTML = `<div id="empty">${emptyArt(art)}<h3>${esc(title)}</h3><p>${esc(sub)}</p>` +
      (btn ? `<div class="empty-actions">${btn}</div>` : "") + `</div>`;
    const hb = $("empty-home");
    if (hb) hb.onclick = () => navigate({ kind:"folder", path: home.home });
    const cs = $("empty-clear-search");
    if (cs) cs.onclick = () => { const si = $("search-input"); if (si) si.value = ""; onSearchInput(""); };
    const nf = $("empty-new-folder");
    if (nf) nf.onclick = () => { activePane = 1; newFolderModal(); };
    const es = $("empty-edit-smart");
    if (es) es.onclick = () => { const sf = smartById(view.smartId); if (sf) smartFolderDialog(sf); };
    virtState[1] = null;
    return;
  }
  if (cfg.view === "columns" && view.kind === "folder" && !searchQuery) { renderColumns(c); return; }
  if (cfg.view === "gallery") { renderGallery(c); return; }
  renderVirtual(c, 1, entries, selected, cfg.view === "list" ? "list" : "grid");
}

/* ---------------- columns (Miller) view ---------------- */
let colLoadToken = 0;
function columnsDeepest() {
  if (!colState || !colState.cols.length) return null;
  return colState.cols[colState.cols.length - 1].path;
}
function ensureColState() {
  if (!colState || colState.root !== view.path) {
    colState = { root: view.path, focus: 0, preview: null, lastCount: 0,
      cols: [{ path: view.path, entries, selected: [...selected][0] || null }] };
  } else {
    colState.cols[0].entries = entries;
    colState.cols.forEach((col, i) => { if (i > 0) sortList(col.entries); });
  }
  return colState;
}
function colItemHTML(e, col) {
  return `<div class="col-item ${col.selected === e.path ? "selected" : ""}" data-path="${esc(e.path)}" title="${esc(e.name)}">
    ${e.is_dir ? `<span class="cell-ico">${folderSVG(e.name, 28)}</span>`
      : needsThumb(e) ? thumbSlotHTML(e, "colitem")
      : `<span class="cell-ico">${ico(listIcon(e), 18)}</span>`}
    <span class="nm">${esc(e.name)}</span>
    ${e.is_dir ? `<span class="chev">${ico("chevR", 14)}</span>` : ""}
  </div>`;
}
function renderColWindow(i) {
  const listEl = document.querySelector(`[data-col-list="${i}"]`);
  if (!listEl || !colState || !colState.cols[i]) return;
  if (listEl.querySelector(".rename-input")) return;
  const col = colState.cols[i];
  const rowH = densityOf() === "compact" ? 32 : 36;
  const start = Math.max(0, Math.floor(listEl.scrollTop / rowH) - 6);
  if (+listEl.dataset.start === start && listEl.dataset.done) return;
  const count = Math.ceil((listEl.clientHeight || 500) / rowH) + 14;
  const slice = col.entries.slice(start, start + count);
  const scrollTop = listEl.scrollTop;
  listEl.innerHTML = `<div style="height:${start * rowH}px"></div>` +
    slice.map(e => colItemHTML(e, col)).join("") +
    `<div style="height:${Math.max(0, (col.entries.length - start - slice.length) * rowH)}px"></div>`;
  listEl.dataset.start = start; listEl.dataset.done = "1";
  listEl.scrollTop = scrollTop;
  scanThumbs(listEl);
}
function colPreviewHTML(e) {
  const cached = thumbCache.get(e.path);
  const pv = e.is_dir ? folderSVG(e.name, 118)
    : needsThumb(e) ? thumbSlotHTML(e, "colpv")
    : isImage(e) ? previewImgHTML(e.path, e.ext)
    : docSVG(e, 84);
  return `<div class="col col-preview">
    <div class="pv">${pv}</div>
    <h3>${esc(e.name)}</h3>
    <div class="kind">${esc(typeLabel(e))} · ${e.is_dir ? entryMeta(e) : fmtSize(e.size)}</div>
    <div class="info-row"><span class="k">${esc(t("modified"))}</span><span class="v">${fmtDate(e.modified)}</span></div>
    <div class="info-row"><span class="k">${esc(t("location"))}</span><span class="v">${esc(parentPath(e.path) || "/")}</span></div>
    ${e.width && e.height ? `<div class="info-row"><span class="k">${esc(t("dimensions"))}</span><span class="v">${e.width} × ${e.height} px</span></div>` : ""}
    ${cached && cached.duration != null ? `<div class="info-row"><span class="k">${esc(t("videoWord"))}</span><span class="v">${fmtDur(cached.duration)}</span></div>` : ""}
  </div>`;
}
function renderColumns(c) {
  ensureColState();
  const colsHtml = colState.cols.map((col, i) => `
    <div class="col ${colState.focus === i ? "focus-col" : ""}" data-col="${i}">
      <div class="col-head" title="${esc(col.path)}">${esc(col.path === home.home ? t("home") : baseName(col.path))}
        <span class="sub">${esc(col.path)} · ${col.entries.length} ${t("items")}</span></div>
      <div class="col-list" data-col-list="${i}"></div>
    </div>`).join("");
  c.innerHTML = `<div class="columns" id="columns-wrap">${colsHtml}` +
    (colState.preview ? colPreviewHTML(colState.preview) : "") + `</div>`;
  colState.cols.forEach((col, i) => {
    const listEl = c.querySelector(`[data-col-list="${i}"]`);
    const selIdx = col.entries.findIndex(e => e.path === col.selected);
    if (selIdx > 0) listEl.scrollTop = Math.max(0, selIdx * (densityOf() === "compact" ? 32 : 36) - listEl.clientHeight / 2);
    renderColWindow(i);
    let raf = false;
    listEl.onscroll = () => {
      if (raf) return; raf = true;
      scheduleFrame(() => { raf = false; renderColWindow(i); });
    };
  });
  const wrap = $("columns-wrap");
  if (colState.cols.length !== colState.lastCount) {
    colState.lastCount = colState.cols.length;
    wrap.scrollLeft = wrap.scrollWidth;
  }
  wrap.addEventListener("click", ev => {
    const item = ev.target.closest(".col-item");
    if (!item) return;
    const i = +item.closest("[data-col]").dataset.col;
    columnSelect(i, item.dataset.path);
    if (cfg.singleClick) {
      const e = entryByPath.get(item.dataset.path);
      if (e && !e.is_dir) openEntry(item.dataset.path, 1);
    }
  });
  wrap.addEventListener("dblclick", ev => {
    const item = ev.target.closest(".col-item");
    if (!item) return;
    const e = entryByPath.get(item.dataset.path);
    if (e && e.is_dir) navigate({ kind: "folder", path: e.path });
    else if (e) openEntry(e.path, 1);
  });
  wrap.addEventListener("contextmenu", ev => {
    const item = ev.target.closest(".col-item");
    if (!item) return;
    ev.preventDefault(); ev.stopPropagation();
    const i = +item.closest("[data-col]").dataset.col;
    const path = item.dataset.path;
    activePane = 1;
    if (!selected.has(path)) {
      colState.cols[i].selected = path;
      selected = new Set([path]); anchor = path;
      renderContent(); renderDetails(); updateStatus();
    }
    showMenu(ev.clientX, ev.clientY, itemMenuItems(path, 1));
  });
  scanThumbs(c);
}
async function columnSelect(i, path) {
  if (!colState || !colState.cols[i]) return;
  const token = ++colLoadToken;
  colState.focus = i;
  colState.cols = colState.cols.slice(0, i + 1);
  colState.cols[i].selected = path;
  colState.preview = null;
  selected = new Set([path]); anchor = path;
  cfg.selectedPath = path; saveCfg();
  const e = entryByPath.get(path);
  renderContent(); renderBreadcrumb(); renderHeader(); renderDetails(); updateStatus(); persistTabs();
  if (e && e.is_dir) {
    try {
      const child = sortList(regEntries(await invoke("list_dir", { path, showHidden: cfg.showHidden })));
      if (token !== colLoadToken || cfg.view !== "columns" || view.kind !== "folder") return;
      colState.cols.push({ path, entries: child, selected: null });
      renderContent(); renderBreadcrumb(); renderHeader();
    } catch (err) { errToast(err); }
  } else if (e) {
    colState.preview = e;
    if (needsThumb(e)) requestThumb(e.path);
    renderContent();
  }
}
function columnKey(dCol, dRow) {
  if (!colState) return;
  if (dRow) {
    const col = colState.cols[colState.focus];
    if (!col || !col.entries.length) return;
    const cur = col.entries.findIndex(e => e.path === col.selected);
    const next = Math.max(0, Math.min(col.entries.length - 1, (cur < 0 ? 0 : cur + dRow)));
    columnSelect(colState.focus, col.entries[next].path);
  } else if (dCol < 0) {
    colState.focus = Math.max(0, colState.focus - 1);
    renderContent();
  } else if (dCol > 0) {
    const nextCol = colState.cols[colState.focus + 1];
    if (!nextCol || !nextCol.entries.length) return;
    const path = nextCol.selected || nextCol.entries[0].path;
    columnSelect(colState.focus + 1, path);
  }
}

/* ---------------- gallery view ---------------- */
let galleryStripScroll = 0;
/* Video preview as poster + Play: creating a <video> element eagerly can
   block WebKit/GStreamer on machines without a working audio sink, so the
   media element is only created when the user actually presses Play. */
function galleryVideoPoster(box, e, src) {
  const cached = thumbCache.get(e.path);
  box.innerHTML = `<div class="gal-poster" data-path="${esc(e.path)}">
    ${cached && (cached.thumbData || cached.thumb)
      ? `<img src="${cached.thumbData || convertFileSrc(cached.thumb)}" alt="" data-thumb-path="${esc(e.path)}" onerror="window.__thumbImgError(this)">`
      : `<span data-thumb="${esc(e.path)}" data-variant="poster">${docSVG(e, 110)}</span>`}
    <button class="gal-play" title="${esc(t("play"))}">${ico("play", 30)}</button>
    ${durBadge(e)}</div>`;
  const btn = box.querySelector(".gal-play");
  if (btn) btn.onclick = ev => {
    ev.stopPropagation();
    box.innerHTML = `<video src="${src}" controls autoplay muted playsinline></video>`;
  };
  scanThumbs(box);
}
function renderGallery(c) {
  const token = ++galleryToken;
  let idx = entries.findIndex(e => selected.has(e.path));
  if (idx < 0) idx = 0;
  const e = entries[idx];
  const cached = thumbCache.get(e.path);
  const meta = `${typeLabel(e)} · ${e.is_dir ? entryMeta(e) : fmtSize(e.size)} · ${fmtDate(e.modified)}` +
    (e.width && e.height ? ` · ${e.width} × ${e.height} px` : "") +
    (cached && cached.duration != null ? ` · ${fmtDur(cached.duration)}` : "");
  c.innerHTML = `<div class="gallery">
    <div class="gal-preview" id="gal-preview" data-path="${esc(e.path)}"></div>
    <div class="gal-info" data-path="${esc(e.path)}">
      <span class="g-name" title="${esc(e.name)}">${esc(e.name)}</span>
      <span class="g-meta" ${cached && cached.duration != null ? `data-dur="1"` : ""}>${esc(meta)}</span>
      <span style="margin-left:auto;color:var(--faint);font-size:12.5px">${idx + 1} / ${entries.length}</span>
    </div>
    <div class="gal-strip" id="gal-strip"></div>
  </div>`;
  const pv = $("gal-preview");
  const src = convertFileSrc(e.path);
  if (e.archiveItem && !e.is_dir) {
    pv.innerHTML = `<div style="text-align:center">${docSVG(e, 96)}<p style="color:var(--muted);margin-top:10px"><span class="spinner"></span> ${esc(t("loading"))}</p></div>`;
    invoke("archive_preview", { path: e.archivePath, item: e.archiveItem }).then(temp => {
      if (token !== galleryToken || !$("gal-preview")) return;
      const box = $("gal-preview"), tsrc = convertFileSrc(temp);
      if (isImage(e)) box.innerHTML = previewImgHTML(temp, e.ext, "", 1600);
      else if (isVideo(e)) galleryVideoPoster(box, e, tsrc);
      else if (AUD_EXTS.includes(e.ext)) box.innerHTML = `<audio src="${tsrc}" controls preload="metadata"></audio>`;
      else if (e.ext === "pdf") box.innerHTML = `<iframe src="${tsrc}" title="${esc(e.name)}"></iframe>`;
      else if (TXT_EXTS.includes(e.ext))
        invoke("read_text_file", { path: temp, maxBytes: 65536, reveal: false }).then(r => {
          if (token === galleryToken && $("gal-preview"))
            $("gal-preview").innerHTML = `<div class="gal-text">${esc(r.text)}</div>`;
        }).catch(() => {});
      else box.innerHTML = `<div style="text-align:center">${docSVG(e, 110)}</div>`;
    }).catch(err => {
      if (token === galleryToken && $("gal-preview"))
        $("gal-preview").innerHTML = `<div class="gal-text">${esc(String(err))}</div>`;
    });
  } else
  if (e.is_dir) pv.innerHTML = `<div style="text-align:center">${folderSVG(e.name, 150)}<p style="color:var(--muted);margin-top:8px">${esc(entryMeta(e))}</p></div>`;
  else if (isImage(e)) pv.innerHTML = previewImgHTML(e.path, e.ext, "", 1600);
  else if (isVideo(e)) galleryVideoPoster(pv, e, src);
  else if (AUD_EXTS.includes(e.ext)) pv.innerHTML = `<div style="text-align:center">${docSVG(e, 96)}<p style="margin:12px 0">${esc(e.name)}</p><audio src="${src}" controls preload="metadata"></audio></div>`;
  else if (e.ext === "pdf") pv.innerHTML = `<iframe src="${src}" title="${esc(e.name)}"></iframe>`;
  else if ((TXT_EXTS.includes(e.ext) || isSecretName(e.name)) && !e.archiveItem) {
    pv.innerHTML = `<div class="gal-text"><span class="spinner"></span> ${esc(t("loading"))}</div>`;
    invoke("read_text_file", { path: e.path, maxBytes: 65536, reveal: revealedSecrets.has(e.path) }).then(r => {
      if (token !== galleryToken) return;
      const box = $("gal-preview");
      if (!box) return;
      const banner = secretBannerHTML(r, e.path);
      box.innerHTML = (!r.secret && (e.ext === "md" || e.ext === "markdown"))
        ? `<div class="gal-text" style="white-space:normal;font-family:inherit">${banner}${mdToHtml(r.text)}</div>`
        : `<div class="gal-text">${banner}${esc(r.text)}${r.truncated ? "\n\n… (" + esc(t("truncated")) + ")" : ""}</div>`;
      bindSecretButtons(box, r, e.path, () => renderContent());
    }).catch(err => { if (token === galleryToken && $("gal-preview")) $("gal-preview").innerHTML = `<div class="gal-text">${esc(String(err))}</div>`; });
  } else pv.innerHTML = `<div style="text-align:center">${docSVG(e, 110)}<p style="color:var(--muted);margin-top:10px">${esc(typeLabel(e))} · ${fmtSize(e.size)}</p></div>`;
  if (needsThumb(e)) requestThumb(e.path);
  if (isImage(e) && !e.width && !e.archiveItem) {
    invoke("stat_detail", { path: e.path }).then(d => {
      if (token !== galleryToken || !d.width) return;
      const m = document.querySelector(".gal-info .g-meta");
      if (m && !m.dataset.dim) { m.dataset.dim = "1"; m.textContent += ` · ${d.width} × ${d.height} px`; }
    }).catch(() => {});
  }
  pv.ondblclick = () => openEntry(e.path, 1);
  pv.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); onItemContext(ev, e.path, 1); };
  renderGalleryStrip(idx);
}
function renderGalleryStrip(centerIdx) {
  const strip = $("gal-strip");
  if (!strip) return;
  const itemW = 92, win = 48;
  let start = Math.max(0, Math.min(centerIdx - Math.floor(win / 2), Math.max(0, entries.length - win)));
  const end = Math.min(entries.length, start + win);
  const slice = entries.slice(start, end);
  strip.innerHTML = `<div class="gal-spacer" style="width:${start * itemW}px"></div>` +
    slice.map(e => `<div class="gal-item ${selected.has(e.path) ? "selected" : ""}" data-path="${esc(e.path)}" title="${esc(e.name)}">
      <div class="g-thumb">${e.is_dir ? folderSVG(e.name, 52) : needsThumb(e) ? thumbSlotHTML(e, "strip") : docSVG(e, 38)}${durBadge(e)}</div>
      <div class="g-nm">${esc(e.name)}</div></div>`).join("") +
    `<div class="gal-spacer" style="width:${(entries.length - end) * itemW}px"></div>`;
  strip.scrollLeft = galleryStripScroll;
  const selLeft = centerIdx * itemW;
  if (selLeft < strip.scrollLeft || selLeft + itemW > strip.scrollLeft + strip.clientWidth) {
    strip.scrollLeft = Math.max(0, selLeft - strip.clientWidth / 2 + itemW / 2);
    galleryStripScroll = strip.scrollLeft;
  }
  strip.querySelectorAll(".gal-item").forEach(el => {
    const path = el.dataset.path;
    el.onclick = ev => onItemClick(ev, path, 1);
    el.ondblclick = () => openEntry(path, 1);
    el.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); onItemContext(ev, path, 1); };
  });
  let raf = false;
  strip.onscroll = () => {
    galleryStripScroll = strip.scrollLeft;
    if (raf) return; raf = true;
    scheduleFrame(() => {
      raf = false;
      const curStart = Math.floor(strip.scrollLeft / itemW);
      if (curStart < start + 8 || curStart > end - 16) {
        const center = Math.min(entries.length - 1, curStart + 20);
        const keep = strip.scrollLeft;
        renderGalleryStrip(center);
        const s2 = $("gal-strip");
        if (s2) { s2.scrollLeft = keep; galleryStripScroll = keep; }
      }
    });
  };
  scanThumbs(strip);
}

function attachListHeader(c) {
  c.querySelectorAll("th[data-col]").forEach(th => {
    th.onclick = e => {
      if (e.target.closest(".resizer")) return;
      const key = th.dataset.col;
      if (!["name","modified","type","size"].includes(key)) return;
      if (cfg.sort === key) cfg.sortDir *= -1; else { cfg.sort = key; cfg.sortDir = 1; }
      saveFolderPref(); saveCfg(); sortList(entries); sortList(pane2.entries); renderAll();
    };
    th.oncontextmenu = e => {
      e.preventDefault();
      showMenu(e.clientX, e.clientY, [
        { label: t("permissionsColumn"), checked: !!cfg.listCols.permissions, action: () => { cfg.listCols.permissions = !cfg.listCols.permissions; saveCfg(); renderAll(); } },
        { label: t("ownerColumn"), checked: !!cfg.listCols.owner, action: () => { cfg.listCols.owner = !cfg.listCols.owner; saveCfg(); renderAll(); } },
      ]);
    };
  });
  c.querySelectorAll("[data-resize]").forEach(rz => {
    rz.onmousedown = e => {
      e.preventDefault(); e.stopPropagation();
      const key = rz.dataset.resize;
      const th = rz.closest("th");
      const startX = e.clientX, startW = th.offsetWidth;
      const move = ev => {
        cfg.colWidths[key] = Math.max(60, startW + ev.clientX - startX);
        const col = th.closest("table").querySelectorAll("col")[th.cellIndex];
        if (col) col.style.width = cfg.colWidths[key] + "px"; fitGitChips();
      };
      const up = () => { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); saveCfg(); fitGitChips(); };
      document.addEventListener("mousemove", move);
      document.addEventListener("mouseup", up);
    };
  });
}

/* ---------------- rubber band selection (v1.4) ----------------
   Seret di area kosong grid/list untuk memilih item yang tersentuh kotak.
   Ctrl menambah ke seleksi awal, seret biasa mengganti, Esc membatalkan.
   Virtual scrolling: item yang pernah tersentuh selama seret tetap terpilih
   (akumulasi), item yang belum pernah masuk viewport tidak ikut. */
let rubberState = null;
function initRubberBand(container, pane) {
  container.addEventListener("mousedown", ev => {
    if (ev.button !== 0 || rubberState || menuOpen() || modalOpen()) return;
    if (pane === 1 && (cfg.view === "columns" || cfg.view === "gallery")) return;
    if (ev.target.closest("[data-path],button,input,select,textarea,a,th,.resizer,.rename-input"))
      return;
    const sel0 = new Set(pane === 2 ? pane2.selected : selected);
    const base = (ev.ctrlKey || ev.metaKey) ? new Set(sel0) : new Set();
    rubberState = { pane, container, x0: ev.clientX, y0: ev.clientY,
      active: false, base, initial: sel0, touched: new Set(), band: null };
    const move = e2 => {
      const st = rubberState; if (!st) return;
      if (!st.active && Math.hypot(e2.clientX - st.x0, e2.clientY - st.y0) < 5) return;
      if (!st.active) {
        st.active = true;
        activePane = pane;
        st.band = document.createElement("div");
        st.band.className = "rubber-band";
        document.body.appendChild(st.band);
        document.body.classList.add("rubber-banding");
      }
      e2.preventDefault();
      const x1 = Math.min(st.x0, e2.clientX), x2 = Math.max(st.x0, e2.clientX);
      const y1 = Math.min(st.y0, e2.clientY), y2 = Math.max(st.y0, e2.clientY);
      Object.assign(st.band.style, { left: x1 + "px", top: y1 + "px",
        width: (x2 - x1) + "px", height: (y2 - y1) + "px" });
      // auto-scroll dekat tepi atas/bawah container
      const cr = container.getBoundingClientRect();
      if (e2.clientY < cr.top + 28) container.scrollTop -= 18;
      else if (e2.clientY > cr.bottom - 28) container.scrollTop += 18;
      container.querySelectorAll("[data-path]").forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.right >= x1 && r.left <= x2 && r.bottom >= y1 && r.top <= y2)
          st.touched.add(el.dataset.path);
      });
      applyRubberSelection(st);
    };
    const finish = cancelled => {
      document.removeEventListener("mousemove", move, true);
      document.removeEventListener("mouseup", up, true);
      document.removeEventListener("keydown", key, true);
      const st = rubberState; rubberState = null;
      if (!st || !st.active) return;
      if (st.band) st.band.remove();
      document.body.classList.remove("rubber-banding");
      // telan klik yang menyusul agar handler klik area kosong tidak
      // menghapus seleksi yang baru dibuat kotak seret
      const swallow = e3 => { window.removeEventListener("click", swallow, true);
        e3.stopPropagation(); e3.preventDefault(); };
      window.addEventListener("click", swallow, true);
      setTimeout(() => window.removeEventListener("click", swallow, true), 350);
      if (cancelled) setPaneSelection(pane, st.initial);
      else setPaneSelection(pane, new Set([...st.base, ...st.touched]));
    };
    const up = () => finish(false);
    const key = e2 => {
      if (e2.key === "Escape" && rubberState && rubberState.active) {
        e2.preventDefault(); e2.stopPropagation(); finish(true);
      }
    };
    document.addEventListener("mousemove", move, true);
    document.addEventListener("mouseup", up, true);
    document.addEventListener("keydown", key, true);
  });
}
function applyRubberSelection(st) {
  const sel = new Set([...st.base, ...st.touched]);
  if (st.pane === 2) pane2.selected = sel; else selected = sel;
  st.container.querySelectorAll("[data-path]").forEach(el =>
    el.classList.toggle("selected", sel.has(el.dataset.path)));
  if (st.pane === 2) $("pane2-status").textContent = `${sel.size} ${t("selected")}`;
  else $("status-left").textContent = `${sel.size} ${t("selected")}`;
}
function setPaneSelection(pane, sel) {
  if (pane === 2) {
    pane2.selected = sel; pane2.anchor = [...sel][0] || null; activePane = 2;
    renderPane2(); renderDetails();
  } else {
    selected = sel; anchor = [...sel][0] || null; activePane = 1;
    cfg.selectedPath = sel.size === 1 ? [...sel][0] : null; saveCfg();
    renderContent(); renderDetails(); updateStatus(); persistTabs();
    if (pane2Enabled()) renderPane2();
  }
  $("main").classList.toggle("active-pane", pane2Enabled() && activePane === 1);
}

function attachItemEvents(container, pane) {
  container.querySelectorAll("[data-path]").forEach(el => {
    const path = el.dataset.path;
    el.addEventListener("click", ev => onItemClick(ev, path, pane));
    el.addEventListener("dblclick", () => { if (!cfg.singleClick) openEntry(path, pane); });
    el.addEventListener("auxclick", ev => {
      if (ev.button !== 1) return;
      ev.preventDefault();
      const e = entryByPath.get(path);
      if (e && e.is_dir && !e.archiveItem) newTab({ kind:"folder", path });
    });
    el.addEventListener("contextmenu", ev => { ev.preventDefault(); onItemContext(ev, path, pane); });
    el.addEventListener("dragstart", ev => {
      const entry0 = entryByPath.get(path);
      if (entry0 && entry0.archiveItem) { ev.preventDefault(); return; }
      const sel = pane === 2 ? pane2.selected : selected;
      if (!sel.has(path)) selectOnly(path, pane);
      dragPaths = [...(pane === 2 ? pane2.selected : selected)];
      ev.dataTransfer.effectAllowed = "copyMove";
      try { ev.dataTransfer.setData("text/plain", dragPaths.join("\n")); } catch {}
      // ghost: ikon + nama, atau jumlah item + nama pertama
      try {
        const first = entryByPath.get(dragPaths[0]) || entry0 || { name: baseName(path), ext: extOf(path), is_dir: false };
        const ghost = document.createElement("div");
        ghost.id = "drag-ghost";
        ghost.innerHTML = (first.is_dir ? folderSVG(first.name, 30) : docSVG(first, 24)) +
          `<span class="g-name">${esc(first.name)}</span>` +
          (dragPaths.length > 1 ? `<span class="g-count">${dragPaths.length} ${esc(t("items"))}</span>` : "");
        document.body.appendChild(ghost);
        if (ev.dataTransfer.setDragImage) ev.dataTransfer.setDragImage(ghost, 20, 20);
        setTimeout(() => ghost.remove(), 0);
      } catch {}
      document.querySelectorAll("[data-path]").forEach(el =>
        el.classList.toggle("dragging-src", dragPaths.includes(el.dataset.path)));
    });
    el.addEventListener("dragend", () => { dragPaths = null; hideDragHint(); clearDropTargets();
      document.querySelectorAll(".dragging-src").forEach(x => x.classList.remove("dragging-src")); });
    const entry = entryByPath.get(path);
    if (entry && entry.is_dir && !entry.archiveItem) {
      el.addEventListener("dragover", ev => {
        if (!dragPaths || !validDrop(dragPaths, path)) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = (ev.ctrlKey || ev.metaKey) ? "copy" : "move";
        el.classList.add("drop-target");
        showDragHint(ev, (ev.ctrlKey || ev.metaKey) ? t("copy") : t("moved"));
      });
      el.addEventListener("dragleave", () => el.classList.remove("drop-target"));
      el.addEventListener("drop", ev => {
        ev.preventDefault(); ev.stopPropagation();
        el.classList.remove("drop-target");
        if (dragPaths) dropPaths(dragPaths, path, ev.ctrlKey || ev.metaKey);
        dragPaths = null; hideDragHint();
      });
    }
  });
}
function validDrop(paths, destDir) {
  return paths.every(p => p !== destDir && !destDir.startsWith(p.replace(/\/+$/,"") + "/"));
}
function clearDropTargets() { document.querySelectorAll(".drop-target").forEach(x => x.classList.remove("drop-target")); }
function showDragHint(ev, label) {
  const h = $("drag-hint");
  const isCopy = label === t("copy");
  h.innerHTML = `${ico(isCopy ? "copy" : "open", 14)}<span class="dh-mode">${esc(label)}</span>` +
    `<span class="dh-key">Ctrl = ${esc(t("copy"))}</span>`;
  h.classList.add("show");
  h.style.left = (ev.clientX + 14) + "px";
  h.style.top = (ev.clientY + 16) + "px";
}
function hideDragHint() { const h = $("drag-hint"); if (h) h.classList.remove("show"); }
function attachDropTargets(root) {
  root.querySelectorAll("[data-drop-path]").forEach(el => {
    const dest = el.dataset.dropPath;
    el.addEventListener("dragover", ev => {
      if (!dragPaths || !validDrop(dragPaths, dest)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = (ev.ctrlKey || ev.metaKey) ? "copy" : "move";
      el.classList.add("drop-target");
      showDragHint(ev, (ev.ctrlKey || ev.metaKey) ? t("copy") : t("moved"));
    });
    el.addEventListener("dragleave", () => el.classList.remove("drop-target"));
    el.addEventListener("drop", ev => {
      ev.preventDefault(); el.classList.remove("drop-target");
      if (dragPaths) dropPaths(dragPaths, dest, ev.ctrlKey || ev.metaKey);
      dragPaths = null; hideDragHint();
    });
  });
}
async function dropPaths(paths, destDir, copy) {
  const effective = paths.filter(p => parentPath(p) !== destDir || copy);
  if (!effective.length) return;
  await transferWithConflict(effective, destDir, copy ? "copy" : "move");
}

async function renderDetails() {
  const panel = $("details");
  if (!cfg.details) return;
  const token = ++detailToken;
  const sel = activeSelected(), list = activeEntries();
  if (view.kind === "archive" && activePane === 1) {
    const items = entries.filter(e => sel.has(e.path));
    const one = items.length === 1 ? items[0] : null;
    panel.innerHTML = `<div class="head"><h3>${esc(t("details"))}</h3></div>
      <div class="preview">${one ? (one.is_dir ? folderSVG(one.name, 118) : docSVG(one, 84)) : folderSVG("", 118)}</div>
      <div class="title">${one ? esc(one.name) : items.length + " " + t("items") + " " + esc(t("selected"))}</div>
      <div class="kind">${one ? esc(typeLabel(one)) + " · " + (one.is_dir ? entryMeta(one) : fmtSize(one.size)) : esc(baseName(view.path))}</div>
      <hr><h4>${esc(t("information"))}</h4>
      <div class="info-row"><span class="k">${esc(t("location"))}</span><span class="v">${esc(baseName(view.path))}${view.cwd ? " / " + esc(view.cwd) : ""}</span></div>
      ${one ? `<div class="info-row"><span class="k">${esc(t("path"))}</span><span class="v">${esc(one.archiveItem)}</span></div>
      <div class="info-row"><span class="k">${esc(t("modified"))}</span><span class="v">${fmtDate(one.modified)}</span></div>` : ""}`;
    return;
  }
  let target = null;
  if (sel.size === 1) target = [...sel][0];
  else if (sel.size > 1) {
    const items = list.filter(e => sel.has(e.path));
    const total = items.reduce((s, e) => s + (e.is_dir ? 0 : e.size), 0);
    panel.innerHTML = `<div class="head"><h3>${esc(t("details"))}</h3></div>
      <div class="preview">${folderSVG("", 118)}</div>
      <div class="title">${items.length} ${esc(t("items"))} ${esc(t("selected"))}</div>
      <div class="kind">${fmtSize(total)}${items.some(e => e.is_dir) ? " " + esc(t("plusFolders")) : ""}</div>
      <div id="copy-path"><button id="bulk-btn">${ico("rename",17)}${esc(t("bulkRename"))}</button></div>`;
    $("bulk-btn").onclick = () => bulkRenameDialog([...sel]);
    return;
  } else if (activePane === 2 && pane2Enabled()) target = cfg.pane2.path;
  else if (view.kind === "folder") target = view.path;
  else {
    panel.innerHTML = `<div class="head"><h3>${esc(t("details"))}</h3></div>
      <div class="preview">${folderSVG("", 118)}</div>
      <div class="kind">${esc(t("selectItemDetails"))}</div>`;
    return;
  }
  let d;
  try { d = await invoke("stat_detail", { path: target }); }
  catch { return; }
  if (token !== detailToken) return;
  detailCache = d;
  const starred = cfg.starred.includes(d.path);
  const tags = cfg.tags[d.path] || [];
  const location = parentPath(d.path) === home.home ? t("home")
    : parentPath(d.path) ? baseName(parentPath(d.path)) : t("localDisk");
  let preview;
  if (d.is_dir) preview = folderSVG(d.name, 118);
  else if (IMG_EXTS.includes(d.ext)) preview = previewImgHTML(d.path, d.ext, d.width && d.width > d.height ? "wide" : "");
  else preview = docSVG(d, 84);
  const kindLine = d.is_dir
    ? `${t("folderWord")} · ${d.item_count ?? 0} ${d.item_count===1?t("itemOne"):t("itemMany")}`
    : `${typeLabel(d)} · ${fmtSize(d.size)}`;
  let info = "";
  if (d.is_dir) info += `<div class="info-row"><span class="k">${esc(t("sortSize"))}</span><span class="v" id="detail-dir-size"><button class="mini-btn" id="calc-size" style="margin-left:0">${esc(t("calculate"))}</button></span></div>`;
  if (!d.is_dir && d.width && d.height)
    info += `<div class="info-row"><span class="k">${esc(t("dimensions"))}</span><span class="v">${d.width} × ${d.height} px</span></div>`;
  if (d.mime) info += `<div class="info-row"><span class="k">MIME</span><span class="v">${esc(d.mime)}</span></div>`;
  info += `<div class="info-row"><span class="k">${esc(t("location"))}</span><span class="v">${esc(location)}</span></div>`;
  info += `<div class="info-row"><span class="k">${esc(t("created"))}</span><span class="v">${fmtDate(d.created, false)}</span></div>`;
  info += `<div class="info-row"><span class="k">${esc(t("modified"))}</span><span class="v">${fmtDate(d.modified)}</span></div>`;
  if (d.owner) info += `<div class="info-row"><span class="k">${esc(t("owner"))}</span><span class="v">${esc(cap(d.owner))}${d.group ? " : " + esc(d.group) : ""}</span></div>`;
  info += `<div class="info-row"><span class="k">${esc(t("permissions"))}</span><span class="v" style="font-family:ui-monospace,monospace">${formatPerm(d.permissions)}</span></div>`;
  if (d.is_symlink) info += `<div class="info-row"><span class="k">Symlink</span><span class="v">→ ${esc(d.link_target || "?")}</span></div>`;
  if (d.git_branch) info += `<div class="info-row"><span class="k">Git</span><span class="v">${gitChip(d)}</span></div>`;
  const buildSize = buildSizeOf(d);
  if (buildSize != null)
    info += `<div class="info-row"><span class="k">${esc(t("cleanBuild"))}</span><span class="v">${esc(fmtSize(buildSize))}</span></div>`;
  else if (d.is_dir && parentPath(d.path)) fetchBuildSizes(parentPath(d.path));
  panel.innerHTML = `
    <div class="head"><h3>${esc(t("details"))}</h3><button class="icon-btn" id="details-menu">${ico("dots",19)}</button></div>
    <div class="preview">${preview}${linkBadge(d)}</div>
    <div class="title-row"><div class="title">${esc(d.name)}</div>
      ${d.is_dir ? "" : `<button id="star-btn" class="${starred?"starred":""}" title="${starred?t("unstar"):t("star")}">${ico("star",20)}</button>`}
    </div>
    <div class="kind">${kindLine}</div>
    <hr>
    <h4>${esc(t("information"))}</h4>
    ${info}
    <hr>
    <div class="tags-head"><h4>${esc(t("tagsWord"))}</h4><button class="icon-btn" id="add-tag" title="${esc(t("addTag"))}">${ico("plus",17)}</button></div>
    <div id="tags">${tags.map(tag => `<span class="tag"><span class="dot" style="background:${tagColor(tag)}"></span>${esc(tag)}<button class="x" data-tag="${esc(tag)}" title="${esc(t("removeTag"))}">×</button></span>`).join("")}</div>
    ${(!d.is_dir && (TXT_EXTS.includes(d.ext) || isSecretName(d.name)))
      ? `<hr><h4>${esc(t("archivePreview"))}</h4><div id="detail-text" class="detail-text"><span class="spinner"></span></div>` : ""}
    <div id="copy-path"><button id="copy-path-btn">${ico("copy",17)}${esc(t("copyPath"))}</button></div>`;
  const starBtn = $("star-btn");
  if (starBtn) starBtn.onclick = () => toggleStar(d.path);
  $("copy-path-btn").onclick = () => copyPathText(d.path);
  $("add-tag").onclick = () => promptModal(t("addTag"), t("tagName"), "", async name => {
    if (!name.trim()) return;
    cfg.tags[d.path] = [...new Set([...(cfg.tags[d.path] || []), name.trim()])];
    saveCfg(); renderDetails(); renderSidebar();
  }, t("add"));
  panel.querySelectorAll("[data-tag]").forEach(b => b.onclick = () => {
    cfg.tags[d.path] = (cfg.tags[d.path] || []).filter(x => x !== b.dataset.tag);
    saveCfg(); renderDetails(); renderSidebar();
    if (view.kind === "tag") refresh(true);
  });
  $("details-menu").onclick = ev => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(r.right - 230, r.bottom + 4, itemMenuItems(d.path, activePane), { anchor: ev.currentTarget, event: ev });
  };
  const detailText = $("detail-text");
  if (detailText) {
    invoke("read_text_file", { path: d.path, maxBytes: 65536, reveal: revealedSecrets.has(d.path) })
      .then(r => {
        if (token !== detailToken || !$("detail-text")) return;
        $("detail-text").innerHTML = secretBannerHTML(r, d.path) +
          `<pre>${esc(String(r.text || "").slice(0, 4000))}</pre>`;
        bindSecretButtons($("detail-text"), r, d.path, () => renderDetails());
      }).catch(() => { if ($("detail-text")) $("detail-text").textContent = "—"; });
  }
  const calc = $("calc-size");
  if (calc) calc.onclick = async () => {
    const cell = $("detail-dir-size");
    cell.innerHTML = `<span class="spinner"></span> ${esc(t("calculating"))}`;
    try {
      const r = await invoke("dir_size", { path: d.path });
      cell.textContent = `${fmtSize(r.size)} · ${r.files} ${t("filesWord")}, ${r.dirs} ${t("folders").toLowerCase()}`;
    } catch (e) { cell.textContent = String(e); }
  };
}

async function updateStatus() {
  const left = $("status-left"), right = $("status-right");
  const token = ++selSizeToken;
  if (selected.size) {
    const items = entries.filter(e => selected.has(e.path));
    const fileTotal = items.reduce((s, e) => s + (e.is_dir ? 0 : e.size), 0);
    const dirs = view.kind === "archive" ? [] : items.filter(e => e.is_dir);
    left.textContent = `${selected.size} ${t("selected")}  ·  ${fmtSize(fileTotal)}${dirs.length ? " + " + t("calculating") : ""}`;
    if (dirs.length) {
      let extra = 0;
      for (const d of dirs) {
        try { extra += (await invoke("dir_size", { path: d.path })).size; } catch {}
        if (token !== selSizeToken) return;
      }
      if (token === selSizeToken && selected.size)
        left.textContent = `${selected.size} ${t("selected")}  ·  ${fmtSize(fileTotal + extra)}`;
    }
  } else {
    left.textContent = countsLabel();
  }
  try {
    const avail = await invoke("disk_avail", { path: searchRoot() });
    right.textContent = fmtSize(avail) + " " + t("available");
  } catch { right.textContent = ""; }
}
function selectOnly(path, pane = 1) {
  if (pane === 2) {
    pane2.selected = new Set(path ? [path] : []);
    pane2.anchor = path;
    activePane = 2;
    renderPane2(); renderAll();
    return;
  }
  selected = new Set(path ? [path] : []);
  anchor = path;
  activePane = 1;
  cfg.selectedPath = path; saveCfg();
  renderContent(); renderDetails(); updateStatus();
  $("main").classList.toggle("active-pane", pane2Enabled());
  if (pane2Enabled()) renderPane2();
  persistTabs();
}
function onItemClick(ev, path, pane = 1) {
  ev.stopPropagation();
  activePane = pane;
  const list = pane === 2 ? pane2.entries : displayList(entries, 1);
  let sel = pane === 2 ? pane2.selected : selected;
  let anch = pane === 2 ? pane2.anchor : anchor;
  if (ev.ctrlKey || ev.metaKey) {
    sel.has(path) ? sel.delete(path) : sel.add(path);
    anch = path;
  } else if (ev.shiftKey && anch) {
    const idx = list.map(e => e.path);
    const [a, b] = [idx.indexOf(anch), idx.indexOf(path)].sort((x,y)=>x-y);
    sel = new Set(idx.slice(a, b + 1));
  } else {
    sel = new Set([path]); anch = path;
  }
  if (pane === 2) { pane2.selected = sel; pane2.anchor = anch; renderPane2(); renderDetails(); }
  else {
    selected = sel; anchor = anch;
    cfg.selectedPath = selected.size === 1 ? path : null; saveCfg();
    renderContent(); renderDetails(); updateStatus(); persistTabs();
  }
  $("main").classList.toggle("active-pane", pane2Enabled() && activePane === 1);
  if (cfg.singleClick && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) openEntry(path, pane);
}
function openEntry(path, pane = 1) {
  const e = entryByPath.get(path) ||
    (pane === 2 ? pane2.entries : entries).find(x => x.path === path);
  if (!e) return;
  if (e.archiveItem) {
    if (e.is_dir) navigate({ kind: "archive", path: e.archivePath, cwd: e.archiveItem, origin: view.origin });
    else archivePreview(e);
    return;
  }
  touchRecent(path);
  if (e.is_dir) {
    if (pane === 2) { activePane = 2; navigatePane2(path); }
    else navigate({ kind:"folder", path });
  } else if (isArchive(e)) {
    activePane = 1;
    openArchive(path);
  } else invoke("open_path", { path }).catch(errToast);
}
function toggleStar(path) {
  if (cfg.starred.includes(path)) cfg.starred = cfg.starred.filter(p => p !== path);
  else cfg.starred.push(path);
  saveCfg(); renderDetails();
  if (view.kind === "starred") refresh(true);
}
function selectAll(pane = activePane) {
  if (pane === 2 && pane2Enabled()) {
    pane2.selected = new Set(pane2.entries.map(e => e.path));
    renderPane2(); renderDetails();
  } else {
    selected = new Set(entries.map(e => e.path));
    renderContent(); renderDetails(); updateStatus(); persistTabs();
  }
}

/* ---------------- menus & modals ----------------
   Satu mekanisme menu bersama. Bug v1.3.1: klik tombol dropdown membuka
   menu, lalu klik yang sama bubbling ke handler dokumen yang langsung
   menutupnya — semua menu klik-kiri (New/Sort/Select/.../Details/project)
   tampak tidak merespons. Sekarang showMenu menerima event+anchor pembuka:
   handler dokumen mengabaikan event pembuka itu, klik anchor yang sama
   men-toggle tutup, klik luar/Esc menutup, panah+Enter jalan. */
let menuState = null; // { el, anchor, event }
function menuOpen() { return !!menuState; }
function closeMenu() {
  document.querySelectorAll(".menu").forEach(m => m.remove());
  menuState = null;
}
function runMenuAction(it) {
  try {
    const r = it.action && it.action();
    if (r && r.catch) r.catch(errToast);
  } catch (e) { errToast(e); }
}
function showMenu(x, y, items, opts = {}) {
  const anchor = opts.anchor || null;
  // toggle: klik anchor yang sama saat menu terbuka = tutup
  if (anchor && menuState && menuState.anchor === anchor) { closeMenu(); return; }
  closeMenu();
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.setAttribute("role", "menu");
  const btnHtml = (it, i) => it.sep ? `<div class="sep"></div>` :
    it.labelOnly ? `<div class="menu-label">${esc(it.label)}</div>` :
    `<button data-i="${i}" role="menuitem" class="${it.danger?"danger":""}" ${it.disabled?`disabled title="${esc(it.disabled)}"`:""}>${it.icon?ico(it.icon,16):""}<span>${esc(it.label)}</span>${it.submenu?`<span class="sub-chev">${ico("chevR",14)}</span>`:it.hint?`<span class="hint">${esc(it.hint)}</span>`:""}${it.checked?`<span class="check">${ico("check",15)}</span>`:""}</button>`;
  menu.innerHTML = items.map(btnHtml).join("");
  document.body.appendChild(menu);
  menuState = { el: menu, anchor, event: opts.event || null };
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
  let subTimer = null;
  const openSub = (btn, subItems) => {
    document.querySelectorAll(".menu.submenu").forEach(m => m.remove());
    const sub = document.createElement("div");
    sub.className = "menu submenu";
    sub.setAttribute("role", "menu");
    sub.innerHTML = subItems.map(btnHtml).join("");
    document.body.appendChild(sub);
    const br = btn.getBoundingClientRect(), sr = sub.getBoundingClientRect();
    let left = br.right - 4;
    if (left + sr.width > innerWidth - 8) left = Math.max(8, br.left - sr.width + 4);
    sub.style.left = left + "px";
    sub.style.top = Math.max(8, Math.min(br.top - 6, innerHeight - sr.height - 8)) + "px";
    sub.querySelectorAll("button").forEach(b => b.onclick = ev => {
      ev.stopPropagation();
      const it = subItems[+b.dataset.i];
      if (it.disabled) return;
      closeMenu(); runMenuAction(it);
    });
    sub.onmouseenter = () => clearTimeout(subTimer);
    sub.onmouseleave = () => { subTimer = setTimeout(() => sub.remove(), 260); };
  };
  menu.querySelectorAll("button").forEach(b => {
    const it = items[+b.dataset.i];
    if (it.submenu) {
      b.onmouseenter = () => { clearTimeout(subTimer); subTimer = setTimeout(() => openSub(b, it.submenu), 140); };
      b.onmouseleave = () => { clearTimeout(subTimer); subTimer = setTimeout(() => {
        if (!document.querySelector(".menu.submenu:hover"))
          document.querySelectorAll(".menu.submenu").forEach(m => m.remove());
      }, 260); };
      b.onclick = ev => { ev.stopPropagation(); openSub(b, it.submenu); };
    } else {
      b.onmouseenter = () => document.querySelectorAll(".menu.submenu").forEach(m => m.remove());
      b.onclick = ev => {
        ev.stopPropagation();
        if (it.disabled) return;
        closeMenu(); runMenuAction(it);
      };
    }
  });
  // keyboard: panah/Home/End/Enter/Esc/Tab; fokus item pertama (hanya
  // untuk menu dropdown klik-kiri agar konteks menu tidak mencuri fokus)
  menu.addEventListener("keydown", ev => {
    if (["Escape","Tab","ArrowDown","ArrowUp","ArrowLeft","ArrowRight","Home","End","Enter"," "].includes(ev.key))
      ev.stopPropagation();
    const btns = [...document.querySelectorAll(".menu button:not(:disabled)")];
    const idx = btns.indexOf(document.activeElement);
    if (ev.key === "Escape") { ev.preventDefault(); closeMenu(); if (anchor) anchor.focus(); }
    else if (ev.key === "Tab") closeMenu();
    else if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      const b = document.activeElement;
      if (b && b.closest(".menu") && !b.disabled) b.click();
    }
    else if (ev.key === "ArrowDown") { ev.preventDefault(); (btns[idx + 1] || btns[0])?.focus(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); (btns[idx - 1] || btns[btns.length - 1])?.focus(); }
    else if (ev.key === "Home") { ev.preventDefault(); btns[0]?.focus(); }
    else if (ev.key === "End") { ev.preventDefault(); btns[btns.length - 1]?.focus(); }
    else if (ev.key === "ArrowRight" && document.activeElement?.closest(".menu:not(.submenu)")) {
      const it = items[+document.activeElement.dataset.i];
      if (it && it.submenu) { ev.preventDefault(); openSub(document.activeElement, it.submenu);
        document.querySelector(".menu.submenu button:not(:disabled)")?.focus(); }
    }
    else if (ev.key === "ArrowLeft") document.querySelectorAll(".menu.submenu").forEach(m => m.remove());
  });
  if (anchor) menu.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
}
const modalOpen = () => $("overlay").classList.contains("show") || ql.open;
let pickerState = null; // dialog portal FileChooser yang sedang tampil
function showModal(html, wide = false) {
  const o = $("overlay");
  o.innerHTML = `<div class="modal ${wide ? "wide" : ""}">${html}</div>`;
  o.classList.add("show");
  o.onclick = e => { if (e.target === o) hideModal(); };
  return o.querySelector(".modal");
}
function hideModal() {
  if (codeSearchState && codeSearchState.running && document.querySelector("#cs-results")) {
    codeSearchState.token++; codeSearchState.running = false;
    invoke("cancel_code_search").catch(() => {});
  }
  $("overlay").classList.remove("show"); $("overlay").innerHTML = "";
  if (shareActive) {
    shareActive = false;
    invoke("share_stop").then(() => toast(t("sharingStopped"))).catch(() => {});
  }
  if (finderState && !finderState.done) {
    finderState.cancelled = true;
    invoke("cancel_finder").catch(() => {});
    finderState = null;
  }
}
function promptModal(title, label, initial, onSubmit, submitLabel) {
  const m = showModal(`<h3>${esc(title)}</h3><label>${esc(label)}</label>
    <input type="text" id="modal-input" value="${esc(initial)}">
    <div class="err" id="modal-err"></div>
    <div class="actions"><button class="btn" id="modal-cancel">${esc(t("cancel"))}</button>
    <button class="btn primary" id="modal-ok">${esc(submitLabel || t("create"))}</button></div>`);
  const input = m.querySelector("#modal-input");
  input.focus(); input.select();
  const submit = async () => {
    try { await onSubmit(input.value); hideModal(); }
    catch (e) { const err = m.querySelector("#modal-err"); err.textContent = String(e); err.style.display = "block"; }
  };
  m.querySelector("#modal-cancel").onclick = hideModal;
  m.querySelector("#modal-ok").onclick = submit;
  input.onkeydown = e => {
    if (e.key === "Enter") submit();
    if (e.key === "Escape") hideModal();
    e.stopPropagation();
  };
}
function confirmModal(title, body, actionLabel, onConfirm, danger = true) {
  const m = showModal(`<h3>${esc(title)}</h3><p class="body">${esc(body)}</p>
    <div class="actions"><button class="btn" id="modal-cancel">${esc(t("cancel"))}</button>
    <button class="btn ${danger ? "danger" : "primary"}" id="modal-ok">${esc(actionLabel)}</button></div>`);
  m.querySelector("#modal-cancel").onclick = hideModal;
  m.querySelector("#modal-ok").onclick = async () => { hideModal(); await onConfirm(); };
}

/* ---------------- undo ---------------- */
function pushUndo(label, fn) {
  undoStack.push({ label, fn });
  if (undoStack.length > 30) undoStack.shift();
}
async function doUndo() {
  const item = undoStack.pop();
  if (!item) { toast(t("nothingUndo")); return; }
  try {
    await item.fn();
    toast(t("undone") + ": " + item.label);
    await refreshBoth();
  } catch (e) { errToast(e); }
}
const undoTrashResults = paths => async () => { await invoke("trash_paths", { paths }); };

/* ---------------- transfer (conflict dialog + progress) ---------------- */
function conflictDialog(names) {
  return new Promise(resolve => {
    const m = showModal(`<h3>${esc(t("conflictsTitle"))}</h3>
      <p class="body">${names.length} ${esc(t("conflictsBody"))}</p>
      <div class="conflict-list">${names.map(n => esc(n)).join("<br>")}</div>
      <label style="margin-top:16px;display:flex;gap:8px;align-items:center;color:var(--text)">
        <input type="checkbox" id="conflict-all" checked style="accent-color:var(--accent)"> ${esc(t("applyToAll"))}</label>
      <div class="actions">
        <button class="btn" data-pol="">${esc(t("cancel"))}</button>
        <button class="btn" data-pol="skip">${esc(t("skip"))}</button>
        <button class="btn" data-pol="keep_both">${esc(t("keepBoth"))}</button>
        <button class="btn primary" data-pol="replace">${esc(t("replace"))}</button>
      </div>`);
    m.querySelectorAll("[data-pol]").forEach(b => b.onclick = () => {
      hideModal(); resolve(b.dataset.pol || null);
    });
  });
}
function showProgress(title) {
  const p = $("progress");
  p.innerHTML = `<div class="p-title">${ico("layers",17)}<span>${esc(title)}</span></div>
    <div class="p-name" id="p-name"></div>
    <div class="p-bar"><div class="p-fill" id="p-fill"></div></div>
    <div class="p-foot"><span id="p-count"></span><button id="p-cancel">${esc(t("cancel"))}</button></div>`;
  p.classList.add("show");
}
function hideProgress() { $("progress").classList.remove("show"); $("progress").innerHTML = ""; }
async function transferWithConflict(paths, destDir, mode) {
  if (!paths.length || !destDir) return [];
  let policy = "keep_both";
  try {
    const conflicts = await invoke("check_conflicts", { paths, destDir });
    if (conflicts && conflicts.length) {
      policy = await conflictDialog(conflicts);
      if (!policy) return [];
    }
  } catch { /* conflict check unavailable: backend default policy applies */ }
  return startTransfer(paths, destDir, mode, policy);
}
function startTransfer(paths, destDir, mode, policy) {
  return new Promise(async resolve => {
    showProgress(mode === "move" ? t("moving") : t("copying"));
    let id;
    try {
      id = await invoke("start_transfer", { paths, destDir, mode, policy });
    } catch (e) {
      /* fall back to the synchronous path if the async one is unavailable */
      try {
        const results = await invoke("transfer_sync", { paths, destDir, mode, policy });
        hideProgress();
        await finishTransfer({ results, error: null, cancelled: false, mode }, paths, destDir);
        resolve(results);
      } catch (e2) { hideProgress(); errToast(e2); resolve([]); }
      return;
    }
    const cancelBtn = $("p-cancel");
    if (cancelBtn) cancelBtn.onclick = () => invoke("cancel_transfer", { id }).catch(()=>{});
    if (earlyDone.has(id)) {
      const payload = earlyDone.get(id); earlyDone.delete(id);
      hideProgress();
      await finishTransfer(payload, paths, destDir);
      resolve(payload.results || []);
      return;
    }
    transfers.set(id, { mode, paths, destDir, resolve });
  });
}
async function finishTransfer(payload, srcPaths, destDir) {
  const results = payload.results || [];
  if (payload.error) errToast(payload.error);
  if (payload.cancelled) toast(t("transferCancelled"));
  await refreshBoth();
  if (results.length) {
    selectResults(results, destDir);
    if (payload.mode === "copy") {
      pushUndo(t("copy") + " " + results.length + " " + t("items"), undoTrashResults(results));
    } else if (payload.mode === "move") {
      const byParent = {};
      srcPaths.forEach(p => { const par = parentPath(p); (byParent[par] = byParent[par] || []).push(p); });
      pushUndo(t("moved") + " " + results.length + " " + t("items"), async () => {
        for (const par of Object.keys(byParent)) {
          const moved = results.filter(r => byParent[par].some(p => baseName(p) === baseName(r)));
          if (moved.length) await invoke("move_paths", { paths: moved, destDir: par });
        }
      });
    }
    if (!payload.error && !payload.cancelled)
      toast((payload.mode === "move" ? t("moved") : t("pasted")) + " " + results.length + " " + t("items"));
  }
}
function initTransferEvents() {
  try {
    const listen = window.__TAURI__.event.listen;
    listen("transfer-progress", ev => {
      const p = ev.payload || {};
      const fill = $("p-fill"), name = $("p-name"), count = $("p-count");
      if (!fill) return;
      const pct = p.bytes_total > 0 ? (p.bytes_done / p.bytes_total * 100)
        : p.total_files ? (p.done_files / p.total_files * 100) : 0;
      fill.style.width = Math.min(100, pct) + "%";
      if (name) name.textContent = p.current ? baseName(p.current) : "";
      if (count) count.textContent = `${p.done_files ?? 0} / ${p.total_files ?? 0} ${t("filesWord")}` +
        (p.bytes_total ? ` · ${fmtSize(p.bytes_done || 0)} / ${fmtSize(p.bytes_total)}` : "");
    });
    listen("transfer-done", async ev => {
      const p = ev.payload || {};
      const pending = transfers.get(p.id);
      if (!pending) { earlyDone.set(p.id, p); return; }
      transfers.delete(p.id);
      hideProgress();
      await finishTransfer(p, pending.paths, pending.destDir);
      pending.resolve(p.results || []);
    });
    listen("finder-progress", ev => updateFinderProgress(ev.payload || {}));
    listen("media-progress", ev => updateMediaProgress(ev.payload || {}));
  } catch { /* events unavailable: transfer_sync fallback covers it */ }
}

/* ---------------- clipboard & basic operations ---------------- */
async function setClipboard(mode) {
  if (view.kind === "archive" && activePane === 1) return;
  const sel = [...activeSelected()];
  if (!sel.length) return;
  clipboard = { mode, paths: sel };
  try { await invoke("clipboard_write_files", { paths: sel, cut: mode === "cut" }); } catch {}
  toast(sel.length + " " + t("items") + " " + (mode === "cut" ? t("cutDone") : t("copied")));
}
async function doPaste() {
  if (view.kind === "archive" && activePane === 1) return;
  const destDir = activeFolder();
  if (!destDir) return;
  let mode = null, paths = null;
  try {
    const sys = await invoke("clipboard_read_files");
    if (sys && sys.paths && sys.paths.length) { mode = (sys.mode === "cut" || sys.mode === "move") ? "move" : "copy"; paths = sys.paths; }
  } catch {}
  if (!paths && clipboard) { mode = clipboard.mode === "cut" ? "move" : "copy"; paths = clipboard.paths; }
  if (!paths || !paths.length) { toast(t("clipboardEmpty")); return; }
  const done = await transferWithConflict(paths, destDir, mode);
  if (mode === "move" && done.length) clipboard = null;
}
async function copyPathText(path) {
  try { await invoke("clipboard_write_text", { text: path }); toast(t("pathCopied")); return; } catch {}
  try { await navigator.clipboard.writeText(path); toast(t("pathCopied")); }
  catch { toast(path); }
}
async function doTrash(paths) {
  if (!paths.length) return;
  const run = async () => {
    try {
      const res = await invoke("trash_paths", { paths });
      cfg.starred = cfg.starred.filter(p => !paths.includes(p)); saveCfg();
      selected.clear(); pane2.selected.clear();
      if (Array.isArray(res) && res.length && res[0].trashed) {
        const trashed = res.map(r => r.trashed);
        pushUndo(t("moveTrash") + " " + paths.length + " " + t("items"),
          async () => { await invoke("restore_trash", { paths: trashed }); });
      }
      toast(paths.length === 1 ? `“${baseName(paths[0])}” ${t("movedToTrashOne")}` : `${paths.length} ${t("movedToTrashMany")}`);
      await refreshBoth();
    } catch (e) { errToast(e); }
  };
  if (cfg.confirmTrash)
    confirmModal(t("moveTrash") + "?", paths.length + " " + t("willMoveTrash"), t("moveTrash"), run);
  else run();
}
async function doRestore(paths) {
  try {
    const done = await invoke("restore_trash", { paths });
    selected.clear();
    toast(t("restore") + ": " + done.length + " " + t("items"));
    await refreshBoth();
  } catch (e) { errToast(e); }
}
function deleteReportToast(report, okMsg) {
  if (report && report.failures && report.failures.length) {
    toast(`${report.deleted} ${t("deleteReportA")} ${report.failures.length} ${t("deleteReportB")} ${report.failures.join("; ")}`, true);
  } else toast(okMsg);
}
async function doDeletePermanent(paths) {
  try {
    const report = await invoke("delete_permanent", { paths });
    selected.clear(); pane2.selected.clear(); await refreshBoth();
    deleteReportToast(report, t("deletedPerm"));
  } catch (e) { errToast(e); }
}
async function doDuplicate(path) {
  try {
    const created = await invoke("duplicate_path", { path });
    pushUndo(t("duplicate") + " " + baseName(path), undoTrashResults([created]));
    await refreshBoth();
    selectResults([created], parentPath(created));
  } catch (e) { errToast(e); }
}
function renameInCfg(oldPath, newPath) {
  cfg.starred = cfg.starred.map(p => p === oldPath ? newPath : p);
  if (cfg.tags[oldPath]) { cfg.tags[newPath] = cfg.tags[oldPath]; delete cfg.tags[oldPath]; }
  (cfg.bookmarks || []).forEach(b => { if (b.path === oldPath) b.path = newPath; });
  saveCfg();
}
function startRename(path, pane = activePane) {
  const entry0 = entryByPath.get(path);
  if (entry0 && entry0.archiveItem) return;
  const root = pane === 2 ? $("pane2-content") : $("content");
  let el = root.querySelector(`[data-path=${JSON.stringify(path)}]`);
  if (!el && pane === 1 && cfg.view === "gallery") { selectOnly(path, 1); el = root.querySelector(`[data-path=${JSON.stringify(path)}]`); }
  if (!el) el = scrollToEntry(path, pane);
  if (!el) return;
  const nameEl = el.querySelector(".name, .nm, .g-nm");
  if (!nameEl) return;
  const old = baseName(path);
  el.draggable = false;
  const input = document.createElement("input");
  input.className = "rename-input"; input.value = old;
  nameEl.replaceWith(input);
  input.focus();
  const dot = old.lastIndexOf(".");
  input.setSelectionRange(0, dot > 0 ? dot : old.length);
  let done = false;
  const commit = async () => {
    if (done) return; done = true;
    const name = input.value.trim();
    if (!name || name === old) { pane === 2 ? renderPane2() : renderContent(); return; }
    try {
      const renamed = await invoke("rename_path", { path, newName: name });
      renameInCfg(path, renamed);
      pushUndo(t("rename") + " " + old, async () => {
        const back = await invoke("rename_path", { path: renamed, newName: old });
        renameInCfg(renamed, back);
      });
      await refreshBoth();
      selectOnly(renamed, pane);
    } catch (e) { errToast(e); pane === 2 ? renderPane2() : renderContent(); }
  };
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.key === "Enter") commit();
    if (e.key === "Escape") { done = true; pane === 2 ? renderPane2() : renderContent(); }
  };
  input.onblur = commit;
  input.onclick = e => e.stopPropagation();
  input.ondblclick = e => e.stopPropagation();
  input.onmousedown = e => e.stopPropagation();
}
function addBookmark(path) {
  if ((cfg.bookmarks || []).some(b => b.path === path)) { toast(t("alreadyFavorites")); return; }
  cfg.bookmarks.push({ name: baseName(path), path });
  saveCfg(); renderSidebar();
  toast(t("addFavorites") + ": " + baseName(path));
}

/* ---------------- create / compress / extract / link ---------------- */
async function createUniqueFile(parent, base, ext, content) {
  for (let i = 1; i < 100; i++) {
    const name = (i === 1 ? base : `${base} ${i}`) + ext;
    try { return await invoke("create_file", { parent, name, content }); }
    catch (e) { if (i === 99) throw e; }
  }
}
async function afterCreate(path, pane) {
  touchRecent(path);
  pushUndo(t("create") + " " + baseName(path), undoTrashResults([path]));
  await refreshBoth();
  selectOnly(path, pane);
  startRename(path, pane);
}
function newFolderModal() {
  if (view.kind === "archive" && activePane === 1) { toast(t("openFolderFirst")); return; }
  const parent = activeFolder();
  if (!parent) { toast(t("openFolderFirst")); return; }
  const pane = activePane;
  promptModal(t("newFolder"), t("folderName"), t("untitledFolder"), async name => {
    const created = await invoke("create_folder", { parent, name });
    touchRecent(created);
    pushUndo(t("newFolder") + " " + baseName(created), undoTrashResults([created]));
    if (pane === 2) { await refreshBoth(); selectOnly(created, 2); }
    else await navigate({ kind:"folder", path: created });
  });
}
async function newFile(kind) {
  if (view.kind === "archive" && activePane === 1) { toast(t("openFolderFirst")); return; }
  const parent = activeFolder();
  if (!parent) { toast(t("openFolderFirst")); return; }
  const pane = activePane;
  try {
    if (kind === "text") {
      await afterCreate(await createUniqueFile(parent, t("untitled"), ".txt", ""), pane);
    } else if (kind === "markdown") {
      const today = new Date().toISOString().slice(0, 10);
      await afterCreate(await createUniqueFile(parent, t("untitled"), ".md", `# ${t("untitled")}\n\n${today}\n`), pane);
    } else {
      promptModal(t("newCustom"), t("fileNameExt"), "untitled.txt", async name => {
        const clean = name.trim();
        if (!clean) throw new Error(t("nameEmpty"));
        const created = await invoke("create_file", { parent, name: clean, content: "" });
        await afterCreate(created, pane);
      });
    }
  } catch (e) { errToast(e); }
}
function newMenuItems() {
  return [
    { label: t("newFolder"), icon:"folder", hint:"Ctrl+Shift+N", action: newFolderModal },
    { label: t("newText"), icon:"doc", action: () => newFile("text") },
    { label: t("newMarkdown"), icon:"doc", action: () => newFile("markdown") },
    { label: t("newCustom"), icon:"file", action: () => newFile("custom") },
  ];
}
async function doCompress(paths) {
  const destDir = activeFolder() || parentPath(paths[0]);
  try {
    const archive = await invoke("compress_paths", { paths, destDir });
    pushUndo(t("compress") + " " + baseName(archive), undoTrashResults([archive]));
    toast(t("compress") + ": " + baseName(archive));
    await refreshBoth();
    selectResults([archive], destDir);
  } catch (e) { errToast(e); }
}
async function doExtract(path, toFolder) {
  const destDir = parentPath(path);
  try {
    if (!toFolder) {
      const [top, existing] = await Promise.all([
        invoke("list_archive", { path }).catch(() => []),
        invoke("list_dir", { path: destDir, showHidden: true }).catch(() => []),
      ]);
      const names = new Set(existing.map(e => e.name));
      const conflicts = (top || []).filter(n => names.has(n));
      if (conflicts.length) {
        const choice = await new Promise(resolve => {
          const m = showModal(`<h3>${esc(t("conflictsTitle"))}</h3>
            <p class="body">${esc(t("extractOverwrite"))}</p>
            <div class="conflict-list">${conflicts.map(esc).join("<br>")}</div>
            <div class="actions">
              <button class="btn" data-c="">${esc(t("skip"))}</button>
              <button class="btn" data-c="folder">${esc(t("keepBoth"))}</button>
              <button class="btn primary" data-c="here">${esc(t("replace"))}</button>
            </div>`);
          m.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { hideModal(); resolve(b.dataset.c); });
        });
        if (!choice) return;
        toFolder = choice === "folder";
      }
    }
    const result = await invoke("extract_archive", { path, destDir, toFolder });
    if (toFolder && result) pushUndo(t("extractFolder") + " " + baseName(result), undoTrashResults([result]));
    toast(t("extracted") + " " + baseName(path));
    await refreshBoth();
    if (result) selectResults([result], destDir);
  } catch (e) { errToast(e); }
}
async function doCreateLink(path) {
  try {
    const created = await invoke("create_symlink", { path });
    pushUndo(t("createLink") + " " + baseName(created), undoTrashResults([created]));
    toast(t("createLink") + ": " + baseName(created));
    await refreshBoth();
    selectResults([created], parentPath(created));
  } catch (e) { errToast(e); }
}
async function openTerminalHere(path) {
  const e = activeEntries().find(x => x.path === path);
  const dir = e && e.is_dir ? path : parentPath(path) || path;
  try { toast("Terminal: " + await invoke("open_terminal", { path: dir })); }
  catch (err) { errToast(err); }
}
async function openEditorHere(path) {
  try { toast("Editor: " + await invoke("open_editor", { path })); }
  catch (err) { errToast(err); }
}
function runExecutable(path) {
  confirmModal(t("run") + "?", `${t("run")}: “${baseName(path)}”? ${t("runConfirm")}`, t("run"), async () => {
    try { await invoke("run_executable", { path }); toast(t("run") + ": " + baseName(path)); }
    catch (e) { errToast(e); }
  }, false);
}

/* ---------------- archive actions ---------------- */
async function archiveExtract(entriesList, destDir) {
  const items = entriesList.map(e => e.archiveItem).filter(Boolean);
  if (!items.length || !destDir) return;
  try {
    const results = await invoke("archive_extract_items",
      { path: view.path, items, destDir });
    const list = Array.isArray(results) ? results : (results ? [results] : []);
    if (list.length) pushUndo(t("extracted") + " " + list.length + " " + t("items"), undoTrashResults(list));
    toast(t("extractedTo") + " " + destDir);
    await refreshBoth();
  } catch (e) { errToast(e); }
}
async function archivePreview(e) {
  try {
    const temp = await invoke("archive_preview", { path: e.archivePath, item: e.archiveItem });
    ql.list = [{ path: temp, name: e.name, ext: e.ext, is_dir: false,
      size: e.size, modified: e.modified, tempPath: temp }];
    ql.index = 0; ql.open = true;
    await renderQuickLook();
  } catch (err) { errToast(err); }
}
function archiveMenuItems(e, selEntries) {
  const items = [];
  if (e.is_dir) items.push({ label: t("open"), icon: "open", action: () => openEntry(e.path, 1) });
  else items.push({ label: t("archivePreview"), icon: "eye", action: () => archivePreview(e) });
  items.push({ sep: true },
    { label: t("extractHere"), icon: "download",
      action: () => archiveExtract(selEntries, view.origin || home.home) },
    { label: t("extractTo"), icon: "folder", action: () =>
        promptModal(t("extractTo"), t("extractDest"), view.origin || home.home,
          async dest => { await archiveExtract(selEntries, dest.trim()); }, t("extracted")) },
    { sep: true },
    { label: t("copyPath"), icon: "copy", action: () => copyPathText(e.archiveItem) });
  return items;
}

/* ---------------- finder: duplicates / largest files ---------------- */
let finderState = null;
function updateFinderProgress(p) {
  const fill = document.querySelector("#finder-fill");
  if (!fill) return;
  const phaseKey = { scanning: "scanning", scan: "scanning", hashing: "hashing",
    hash: "hashing", comparing: "comparing", compare: "comparing" }[String(p.phase || "").toLowerCase()] || "working";
  const pct = p.total > 0 ? Math.min(100, (p.done || 0) / p.total * 100) : 0;
  fill.style.width = pct + "%";
  const note = document.querySelector("#finder-note");
  if (note) note.textContent = t(phaseKey) +
    (p.total ? ` ${p.done || 0} / ${p.total}` : "") +
    (p.current ? " · " + baseName(String(p.current)) : "");
}
async function openLocation(path) {
  hideModal();
  const parent = parentPath(path);
  if (parent) await navigate({ kind: "folder", path: parent });
  selectOnly(path, 1);
  scrollToEntry(path, 1);
}
async function finderTrash(paths) {
  const res = await invoke("trash_paths", { paths });
  if (Array.isArray(res) && res.length && res[0].trashed) {
    const trashed = res.map(r => r.trashed);
    pushUndo(t("moveTrash") + " " + paths.length + " " + t("items"),
      async () => { await invoke("restore_trash", { paths: trashed }); });
  }
  toast(paths.length === 1 ? `“${baseName(paths[0])}” ${t("movedToTrashOne")}`
    : `${paths.length} ${t("movedToTrashMany")}`);
  refreshBoth();
}
function finderDialog(kind) {
  const root = view.kind === "archive" ? (view.origin || home.home) : (activeFolder() || home.home);
  finderState = { kind, root, cancelled: false };
  const title = kind === "duplicates" ? t("findDuplicates") : t("largestFiles");
  const m = showModal(`<h3>${esc(title)}</h3>
    <p class="body">${esc(root)}</p>
    <div class="finder-progress" id="finder-progress">
      <div class="p-bar"><div class="p-fill" id="finder-fill"></div></div>
      <div class="p-note" id="finder-note"><span class="spinner"></span> ${esc(t("scanning"))}</div>
    </div>
    <div id="finder-results"></div>
    <div class="actions">
      <button class="btn" id="finder-cancel">${esc(t("cancelScan"))}</button>
      <span id="finder-actions"></span>
      <button class="btn primary" id="finder-close">${esc(t("close"))}</button>
    </div>`, true);
  m.querySelector("#finder-close").onclick = () => { hideModal(); finderState = null; };
  m.querySelector("#finder-cancel").onclick = () => {
    if (finderState) finderState.cancelled = true;
    invoke("cancel_finder").catch(() => {});
    const note = m.querySelector("#finder-note");
    if (note) note.textContent = t("scanCancelled");
  };
  const resultsEl = m.querySelector("#finder-results");
  const actionsEl = m.querySelector("#finder-actions");
  const finishProgress = () => {
    if (finderState) finderState.done = true;
    const fp = m.querySelector("#finder-progress");
    if (fp) fp.style.display = "none";
    const cb = m.querySelector("#finder-cancel");
    if (cb) cb.style.display = "none";
  };
  (async () => {
    try {
      if (kind === "duplicates") {
        let groups = await invoke("find_duplicates", { root, showHidden: cfg.showHidden }) || [];
        finishProgress();
        const renderGroups = () => {
          groups = groups.filter(g => g.files && g.files.length > 1);
          if (!groups.length) {
            resultsEl.innerHTML = `<p class="body">${esc(t("noDuplicates"))}</p>`;
            actionsEl.innerHTML = "";
            return;
          }
          const totalWasted = groups.reduce((sum, g) => sum + (g.wasted || 0), 0);
          resultsEl.innerHTML =
            `<p class="body" style="margin-bottom:12px">${groups.length} ${esc(t("duplicateGroups"))} · ` +
            `<b>${fmtSize(totalWasted)}</b> ${esc(t("wastedSpace"))}</p>` +
            `<div class="finder-list">` + groups.map((g, gi) => {
              const oldest = g.files.reduce((a, f) => (f.modified || 0) < (a.modified || 0) ? f : a, g.files[0]);
              return `<div class="dup-group">
                <div class="dup-head">${fmtSize(g.size)} ${esc(t("eachWord"))} · ${g.files.length} ${esc(t("copiesWord"))} · ` +
                `<span class="wasted">${fmtSize(g.wasted || 0)} ${esc(t("wastedSpace"))}</span></div>` +
                g.files.map(f => `<label class="check-row">
                  <input type="checkbox" data-dup="${esc(f.path)}" ${f.path === oldest.path ? "" : "checked"}>
                  <button class="f-path" data-open="${esc(f.path)}" title="${esc(t("openLocation"))}: ${esc(f.path)}">${esc(f.path)}</button>
                  <span class="f-meta">${fmtDate(f.modified, false)}</span></label>`).join("") +
              `</div>`;
            }).join("") + `</div>`;
          actionsEl.innerHTML = `<button class="btn danger" id="dup-trash"></button>`;
          const btn = actionsEl.querySelector("#dup-trash");
          let armed = false;
          const checkedPaths = () => [...resultsEl.querySelectorAll("[data-dup]:checked")].map(cb => cb.dataset.dup);
          const updateBtn = () => {
            const n = checkedPaths().length;
            btn.disabled = !n;
            btn.textContent = armed ? t("confirmMoveTrash")
              : `${t("moveSelectedTrash")} (${n})`;
          };
          resultsEl.querySelectorAll("[data-dup]").forEach(cb => cb.onchange = () => { armed = false; updateBtn(); });
          resultsEl.querySelectorAll("[data-open]").forEach(b =>
            b.onclick = ev => { ev.preventDefault(); openLocation(b.dataset.open); });
          btn.onclick = async () => {
            if (!armed) { armed = true; updateBtn(); return; }
            const paths = checkedPaths();
            try {
              await finderTrash(paths);
              groups.forEach(g => g.files = g.files.filter(f => !paths.includes(f.path)));
              renderGroups();
            } catch (e) { errToast(e); }
          };
          updateBtn();
        };
        renderGroups();
      } else {
        let files = regEntries(await invoke("largest_files",
          { root, showHidden: cfg.showHidden, limit: 100 }) || []);
        finishProgress();
        const renderFiles = () => {
          if (!files.length) {
            resultsEl.innerHTML = `<p class="body">${esc(t("noFilesFound"))}</p>`;
            actionsEl.innerHTML = "";
            return;
          }
          resultsEl.innerHTML = `<div class="finder-list">` + files.map(e => `
            <div class="check-row">
              <input type="checkbox" data-large="${esc(e.path)}">
              <button class="f-path" data-open="${esc(e.path)}" title="${esc(t("openLocation"))}: ${esc(e.path)}">${esc(e.name)}<span style="color:var(--faint)"> — ${esc(parentPath(e.path) || "")}</span></button>
              <span class="f-meta">${fmtSize(e.size)} · ${fmtDate(e.modified, false)}</span>
              <button class="mini-btn" data-trash-one="${esc(e.path)}" title="${esc(t("trashThis"))}">${ico("trash", 14)}</button>
            </div>`).join("") + `</div>`;
          actionsEl.innerHTML = `<button class="btn danger" id="large-trash"></button>`;
          const btn = actionsEl.querySelector("#large-trash");
          let armed = false;
          const checkedPaths = () => [...resultsEl.querySelectorAll("[data-large]:checked")].map(cb => cb.dataset.large);
          const updateBtn = () => {
            const n = checkedPaths().length;
            btn.disabled = !n;
            btn.textContent = armed ? t("confirmMoveTrash") : `${t("moveSelectedTrash")} (${n})`;
          };
          resultsEl.querySelectorAll("[data-large]").forEach(cb => cb.onchange = () => { armed = false; updateBtn(); });
          resultsEl.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openLocation(b.dataset.open));
          resultsEl.querySelectorAll("[data-trash-one]").forEach(b => b.onclick = async () => {
            if (b.dataset.armed) {
              try {
                await finderTrash([b.dataset.trashOne]);
                files = files.filter(f => f.path !== b.dataset.trashOne);
                renderFiles();
              } catch (e) { errToast(e); }
            } else { b.dataset.armed = "1"; b.textContent = t("confirmMoveTrash"); }
          });
          btn.onclick = async () => {
            if (!armed) { armed = true; updateBtn(); return; }
            const paths = checkedPaths();
            try {
              await finderTrash(paths);
              files = files.filter(f => !paths.includes(f.path));
              renderFiles();
            } catch (e) { errToast(e); }
          };
          updateBtn();
        };
        renderFiles();
      }
      if (finderState && finderState.cancelled) {
        const note = document.createElement("p");
        note.className = "body"; note.style.marginTop = "10px";
        note.textContent = t("scanCancelled");
        resultsEl.appendChild(note);
      }
    } catch (e) {
      finishProgress();
      if (finderState && finderState.cancelled)
        resultsEl.innerHTML = `<p class="body">${esc(t("scanCancelled"))}</p>`;
      else resultsEl.innerHTML = `<p class="body" style="color:var(--danger)">${esc(String(e && e.message ? e.message : e))}</p>`;
    }
  })();
}

/* ---------------- image / video tools ---------------- */
let mediaState = null;
function updateMediaProgress(p) {
  const fill = $("p-fill"), name = $("p-name"), count = $("p-count");
  if (!fill) return;
  if (p.percent != null) fill.style.width = Math.min(100, Math.max(0, p.percent)) + "%";
  if (name && p.current) name.textContent = baseName(String(p.current));
  if (count && p.percent != null) count.textContent = Math.round(p.percent) + "%";
}
async function runMediaTool(title, run, cancelable) {
  showProgress(title);
  mediaState = { cancelled: false };
  const cancelBtn = $("p-cancel");
  if (cancelBtn) {
    cancelBtn.style.display = cancelable ? "" : "none";
    cancelBtn.onclick = () => {
      if (mediaState) mediaState.cancelled = true;
      invoke("cancel_media").catch(() => {});
    };
  }
  try {
    const result = await run();
    hideProgress();
    const results = Array.isArray(result) ? result : (result ? [result] : []);
    if (mediaState && mediaState.cancelled) { toast(t("mediaCancelled")); return; }
    toast(t("mediaDone") + (results.length ? ": " + results.map(baseName).join(", ") : ""));
    await refreshBoth();
    if (results.length) {
      selectResults(results, parentPath(results[0]));
      pushUndo(title, undoTrashResults(results));
    }
  } catch (e) {
    hideProgress();
    if (mediaState && mediaState.cancelled) toast(t("mediaCancelled"));
    else errToast(e);
  } finally { mediaState = null; }
}
const runImageTool = (paths, op, value = "") =>
  runMediaTool(t("imageTools"), () => invoke("image_tool", { paths, op, value: String(value) }), true);
const runVideoTool = (path, op) =>
  runMediaTool(t("videoTools"), () => invoke("video_tool", { path, op }), true);
function promptNumber(title, label, initial, min, max, onOk) {
  promptModal(title, label, String(initial), async value => {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(t("invalidNumber"));
    onOk(n);
  }, t("apply"));
}
function imageToolMenuItem(paths) {
  return { label: t("imageTools"), icon: "image", submenu: [
    { label: t("convertTo") + " PNG", action: () => runImageTool(paths, "convert_png") },
    { label: t("convertTo") + " JPG", action: () => runImageTool(paths, "convert_jpg") },
    { label: t("convertTo") + " WebP", action: () => runImageTool(paths, "convert_webp") },
    { sep: true },
    { label: t("resize") + " 25%", action: () => runImageTool(paths, "resize_percent", "25") },
    { label: t("resize") + " 50%", action: () => runImageTool(paths, "resize_percent", "50") },
    { label: t("resize") + " 75%", action: () => runImageTool(paths, "resize_percent", "75") },
    { label: t("customWidth"), action: () =>
        promptNumber(t("resize"), t("widthPx"), 1280, 16, 20000,
          n => runImageTool(paths, "resize_width", String(n))) },
    { sep: true },
    { label: t("rotate") + " 90°", action: () => runImageTool(paths, "rotate90") },
    { label: t("rotate") + " 180°", action: () => runImageTool(paths, "rotate180") },
    { label: t("rotate") + " 270°", action: () => runImageTool(paths, "rotate270") },
    { sep: true },
    { label: t("compressImage"), action: () =>
        promptNumber(t("compress"), t("qualityLabel"), 80, 1, 100,
          n => runImageTool(paths, "compress", String(n))) },
  ] };
}
function videoToolMenuItem(path) {
  return { label: t("videoTools"), icon: "video", submenu: [
    { label: t("compress720"), action: () => runVideoTool(path, "compress720") },
    { label: t("compress480"), action: () => runVideoTool(path, "compress480") },
    { label: t("verticalVideo"), action: () => runVideoTool(path, "vertical") },
    { sep: true },
    { label: t("extractAudio"), action: () => runVideoTool(path, "audio_mp3") },
    { label: t("makeGif"), action: () => runVideoTool(path, "gif") },
    { label: t("saveFrame"), action: () => runVideoTool(path, "frame_png") },
  ] };
}

/* ---------------- network / phone / share ---------------- */
async function disconnectMount(path) {
  try {
    const msg = await invoke("disconnect_mount", { path });
    toast(msg || t("disconnected"));
    await refreshNetwork(false);
    home = await invoke("home_info").catch(() => home);
    renderAll();
  } catch (e) { errToast(e); }
}
async function connectServerDialog() {
  await refreshNetwork(false);
  const m = showModal(`<h3>${esc(t("connectServer"))}</h3>
    <div class="field"><label>${esc(t("protocol"))}</label>
      <select id="cs-proto">
        <option value="smb">SMB (Windows share)</option>
        <option value="dav">WebDAV</option>
        <option value="ftp">FTP</option>
        <option value="sftp">SFTP (SSH)</option>
      </select></div>
    <div class="field"><label>${esc(t("host"))}</label>
      <input type="text" id="cs-host" placeholder="192.168.1.10" autocomplete="off"></div>
    <div class="field"><label>${esc(t("sharePath"))}</label>
      <input type="text" id="cs-path" placeholder="/share" autocomplete="off"></div>
    <div class="field"><label>${esc(t("username"))}</label>
      <input type="text" id="cs-user" autocomplete="off"></div>
    <div id="cs-note"></div>
    <div class="err" id="cs-err"></div>
    <div class="actions"><button class="btn" id="cs-cancel">${esc(t("cancel"))}</button>
    <button class="btn primary" id="cs-connect">${esc(t("connect"))}</button></div>`);
  const note = m.querySelector("#cs-note");
  const updateNote = () => {
    const proto = m.querySelector("#cs-proto").value;
    if (proto === "smb" && networkState && !networkState.smb)
      note.innerHTML = `<div class="warn-box">${esc(t("smbMissing"))}<div class="cmd-box">sudo pacman -S gvfs-smb</div></div>`;
    else if (proto !== "smb" && networkState && !networkState.dav && proto === "dav")
      note.innerHTML = `<div class="warn-box">${esc(t("davNote"))}<div class="cmd-box">sudo pacman -S gvfs-dnssd</div></div>`;
    else note.innerHTML = "";
  };
  m.querySelector("#cs-proto").onchange = updateNote;
  updateNote();
  m.querySelectorAll("input,select").forEach(el =>
    el.addEventListener("keydown", e => e.stopPropagation()));
  m.querySelector("#cs-cancel").onclick = hideModal;
  m.querySelector("#cs-host").focus();
  m.querySelector("#cs-connect").onclick = async () => {
    const proto = m.querySelector("#cs-proto").value;
    const host = m.querySelector("#cs-host").value.trim();
    const sharePath = m.querySelector("#cs-path").value.trim();
    const user = m.querySelector("#cs-user").value.trim();
    const err = m.querySelector("#cs-err");
    if (!host) { err.textContent = t("host"); err.style.display = "block"; return; }
    let uri;
    if (host.includes("://")) uri = host;
    else {
      const p = sharePath ? (sharePath.startsWith("/") ? sharePath : "/" + sharePath) : "";
      uri = proto + "://" + (user ? encodeURIComponent(user) + "@" : "") + host + p;
    }
    const btn = m.querySelector("#cs-connect");
    btn.disabled = true; btn.textContent = t("connecting");
    try {
      const mountPath = await invoke("connect_server", { uri });
      hideModal();
      toast(t("connectedTo") + ": " + uri);
      await refreshNetwork(false);
      home = await invoke("home_info").catch(() => home);
      if (mountPath) await navigate({ kind: "folder", path: mountPath });
      else renderAll();
    } catch (e) {
      btn.disabled = false; btn.textContent = t("connect");
      err.textContent = String(e && e.message ? e.message : e);
      err.style.display = "block";
      updateNote();
    }
  };
}
async function connectPhoneDialog() {
  await refreshNetwork(false);
  const phones = (networkState && networkState.phones) || [];
  const mtp = networkState ? !!networkState.mtp : false;
  const m = showModal(`<h3>${esc(t("connectPhone"))}</h3>
    ${!mtp ? `<div class="warn-box">${esc(t("mtpMissing"))}<div class="cmd-box">sudo pacman -S gvfs-mtp</div></div>` : ""}
    <p class="body" style="margin-top:14px">${esc(t("phoneSteps"))}</p>
    <div style="margin-top:16px">
      ${phones.length ? phones.map((ph, i) => `
        <button class="app-row" data-phone-open="${i}">${ico("phone", 18)}
          <span class="a-name">${esc(ph.name || t("phoneFound"))}</span>
          <span style="color:var(--muted);font-size:12.5px">${esc(ph.path || "")}</span></button>`).join("")
        : `<p class="body">${esc(t("noPhone"))}</p>`}
    </div>
    <div class="actions">
      <button class="btn" id="ph-refresh">${ico("refresh", 15)} ${esc(t("refreshNow"))}</button>
      <button class="btn primary" id="ph-close">${esc(t("close"))}</button>
    </div>`);
  m.querySelector("#ph-close").onclick = hideModal;
  m.querySelector("#ph-refresh").onclick = () => connectPhoneDialog();
  m.querySelectorAll("[data-phone-open]").forEach(b => b.onclick = () => {
    const ph = phones[+b.dataset.phoneOpen];
    hideModal();
    if (ph && ph.path) navigate({ kind: "folder", path: ph.path });
  });
}
async function shareDialog(path) {
  const m = showModal(`<h3>${esc(t("shareTitle"))}</h3>
    <p class="body">${esc(baseName(path))}</p>
    <div id="share-body" style="margin-top:16px"><span class="spinner"></span> ${esc(t("loading"))}</div>
    <div class="warn-box">${esc(t("shareWarn"))}</div>
    <div class="actions"><button class="btn primary" id="share-stop">${esc(t("stopSharing"))}</button></div>`);
  m.querySelector("#share-stop").onclick = hideModal;
  try {
    const r = await invoke("share_start", { path });
    if (!$("share-body")) { invoke("share_stop").catch(() => {}); return; }
    shareActive = true;
    $("share-body").innerHTML = `
      <div class="share-url">${esc(r.url)}</div>
      ${r.qr_png ? `<div class="share-qr">${previewImgHTML(r.qr_png, "png")}</div>` : ""}
      <div style="text-align:center;margin-top:12px">
        <button class="btn" id="share-copy">${ico("copy", 15)} ${esc(t("copyUrl"))}</button>
      </div>`;
    $("share-copy").onclick = async () => {
      try { await invoke("clipboard_write_text", { text: r.url }); }
      catch { try { await navigator.clipboard.writeText(r.url); } catch {} }
      toast(t("urlCopied"));
    };
  } catch (e) {
    shareActive = false;
    const body = $("share-body");
    if (body) body.innerHTML = `<p class="body" style="color:var(--danger)">${esc(String(e && e.message ? e.message : e))}</p>`;
  }
}

/* ---------------- bulk rename ---------------- */
function bulkRenameDialog(paths) {
  if (!paths.length) return;
  const names = paths.map(baseName);
  const dir = parentPath(paths[0]);
  const existing = new Set(activeEntries().filter(e => parentPath(e.path) === dir).map(e => e.name));
  const m = showModal(`<h3>${esc(t("bulkRename"))}</h3>
    <div class="form-grid">
      <div><label>${esc(t("prefix"))}</label><input type="text" id="br-prefix" placeholder=""></div>
      <div><label>${esc(t("suffix"))}</label><input type="text" id="br-suffix" placeholder=""></div>
      <div><label>${esc(t("findWord"))}</label><input type="text" id="br-find" placeholder=""></div>
      <div><label>${esc(t("replaceWord"))}</label><input type="text" id="br-replace" placeholder=""></div>
      <div><label>${esc(t("numbering"))}</label><input type="text" id="br-numbering" placeholder=""></div>
      <div><label>${esc(t("startAt"))}</label><input type="text" id="br-start" value="1"></div>
      <div><label>${esc(t("caseWord"))}</label><select id="br-case">
        <option value="none">${esc(t("noChange"))}</option><option value="upper">UPPERCASE</option>
        <option value="lower">lowercase</option><option value="title">Title Case</option></select></div>
    </div>
    <div class="bulk-preview"><table><tbody id="br-preview"></tbody></table></div>
    <div class="err" id="br-err"></div>
    <div class="actions"><button class="btn" id="br-cancel">${esc(t("cancel"))}</button>
    <button class="btn primary" id="br-apply">${esc(t("apply"))}</button></div>`, true);
  const read = () => ({ prefix: m.querySelector("#br-prefix").value,
    suffix: m.querySelector("#br-suffix").value, find: m.querySelector("#br-find").value,
    replace: m.querySelector("#br-replace").value, numbering: m.querySelector("#br-numbering").value,
    start: parseInt(m.querySelector("#br-start").value, 10) || 1,
    caseMode: m.querySelector("#br-case").value });
  const update = () => {
    const next = bulkPreview(names, read());
    const seen = new Map();
    next.forEach(n => seen.set(n, (seen.get(n) || 0) + 1));
    let bad = 0;
    m.querySelector("#br-preview").innerHTML = names.map((old, i) => {
      const n = next[i];
      const clash = seen.get(n) > 1 || (existing.has(n) && n !== old) || !n.trim() || n.includes("/");
      if (clash) bad++;
      return `<tr class="${clash ? "bad" : ""}"><td title="${esc(old)}">${esc(old)}</td>
        <td class="arrow">→</td><td title="${esc(n)}">${esc(n)}${clash ? " ⚠" : ""}</td></tr>`;
    }).join("");
    m.querySelector("#br-apply").disabled = bad > 0;
    const err = m.querySelector("#br-err");
    err.textContent = bad ? bad + " " + t("conflictNames") : "";
    err.style.display = bad ? "block" : "none";
    return next;
  };
  m.querySelectorAll("input,select").forEach(el => {
    el.addEventListener("input", update);
    el.addEventListener("keydown", e => e.stopPropagation());
  });
  update();
  m.querySelector("#br-cancel").onclick = hideModal;
  m.querySelector("#br-apply").onclick = async () => {
    const newNames = update();
    try {
      const res = await invoke("bulk_rename", { paths, newNames });
      hideModal();
      const pairs = (res && res.length ? res : paths.map((p, i) => ({ from: p, to: joinPath(dir, newNames[i]) })));
      pushUndo(t("bulkRename") + " " + paths.length + " " + t("items"), async () => {
        await invoke("bulk_rename", { paths: pairs.map(p => p.to), newNames: pairs.map(p => baseName(p.from)) });
      });
      pairs.forEach(p => renameInCfg(p.from, p.to));
      toast(t("bulkRename") + ": " + paths.length + " " + t("items"));
      await refreshBoth();
      selectResults(pairs.map(p => p.to), dir);
    } catch (e) { errToast(e); }
  };
  m.querySelector("#br-prefix").focus();
}

/* ---------------- properties / open with ---------------- */
async function propertiesDialog(path) {
  let d;
  try { d = await invoke("stat_detail", { path }); }
  catch (e) { errToast(e); return; }
  const bits = permBits(d.permissions) ?? 0o644;
  const permBox = (group, shift) => `<div class="pg"><b>${esc(group)}</b>` +
    [["r", 2], ["w", 1], ["x", 0]].map(([ch, off]) =>
      `<label><input type="checkbox" data-bit="${shift + off}" ${(bits & (1 << (shift + off))) ? "checked" : ""}> ${ch}</label>`).join("") + `</div>`;
  const rows = [
    [t("name"), esc(d.name)], [t("path"), esc(d.path)], [t("type"), esc(typeLabel(d))],
    ["MIME", esc(d.mime || "—")],
    [t("size"), d.is_dir ? `<span id="prop-size"><span class="spinner"></span> ${esc(t("calculating"))}</span>` : fmtSize(d.size) + ` (${d.size} B)`],
    [t("location"), esc(parentPath(d.path) || "/")],
    [t("created"), fmtDate(d.created)], [t("modified"), fmtDate(d.modified)], [t("accessed"), fmtDate(d.accessed)],
    [t("owner"), esc(d.owner ? cap(d.owner) : "—") + (d.group ? " : " + esc(d.group) : "")],
  ];
  if (d.is_symlink) rows.push([t("symlinkTarget"), esc(d.link_target || "?")]);
  if (d.git_branch) rows.push([t("gitBranch"), esc(d.git_branch) + (d.git_dirty ? " (" + t("dirty") + ")" : "")]);
  if (d.width && d.height) rows.push([t("dimensions"), `${d.width} × ${d.height} px`]);
  const m = showModal(`<h3>${esc(t("properties"))}</h3>
    <div class="prop-grid">${rows.map(([k, v]) => `<span class="k">${k}</span><span class="v">${v}</span>`).join("")}
      <span class="k">${esc(t("permissions"))}</span><span class="v">
        <span style="font-family:ui-monospace,monospace" id="prop-perm-str">${formatPerm(bits)}</span>
        <div class="perm-grid">${permBox(t("owner"), 6)}${permBox(t("groupWord") === "groupWord" ? "Group" : t("groupWord"), 3)}${permBox(t("othersWord") === "othersWord" ? "Others" : t("othersWord"), 0)}</div>
        <button class="mini-btn" id="prop-chmod" style="margin:8px 0 0">${esc(t("apply"))}</button>
      </span>
      ${d.is_dir ? "" : `<span class="k">SHA-256</span><span class="v">
        <button class="mini-btn" id="prop-sha" style="margin-left:0">${esc(t("calculate"))}</button>
        <div class="sha-box" id="prop-sha-out" style="display:none"></div></span>`}
    </div>
    <div class="actions">
      <button class="btn" id="prop-copy">${esc(t("copyPath"))}</button>
      <button class="btn primary" id="prop-close">${esc(t("close"))}</button>
    </div>`, true);
  m.querySelector("#prop-close").onclick = hideModal;
  m.querySelector("#prop-copy").onclick = () => copyPathText(d.path);
  const readBits = () => [...m.querySelectorAll("[data-bit]")]
    .reduce((acc, cb) => acc | (cb.checked ? (1 << +cb.dataset.bit) : 0), 0);
  m.querySelectorAll("[data-bit]").forEach(cb => cb.onchange = () =>
    m.querySelector("#prop-perm-str").textContent = formatPerm(readBits()));
  m.querySelector("#prop-chmod").onclick = async () => {
    try {
      await invoke("chmod_path", { path: d.path, mode: readBits() });
      toast(t("permissions") + ": " + formatPerm(readBits()));
      await refreshBoth(); renderDetails();
    } catch (e) { errToast(e); }
  };
  if (d.is_dir) {
    invoke("dir_size", { path: d.path }).then(r => {
      const cell = m.querySelector("#prop-size");
      if (cell) cell.textContent = `${fmtSize(r.size)} · ${r.files} ${t("filesWord")}, ${r.dirs} ${t("folders").toLowerCase()}`;
    }).catch(e => { const cell = m.querySelector("#prop-size"); if (cell) cell.textContent = String(e); });
  } else {
    m.querySelector("#prop-sha").onclick = async ev => {
      ev.target.disabled = true;
      ev.target.innerHTML = `<span class="spinner"></span> ${esc(t("calculating"))}`;
      try {
        const hex = await invoke("sha256_file", { path: d.path });
        const out = m.querySelector("#prop-sha-out");
        out.style.display = "block";
        out.innerHTML = `${esc(hex)} <button class="mini-btn" id="prop-sha-copy">${esc(t("copy"))}</button>`;
        out.querySelector("#prop-sha-copy").onclick = () => copyPathText(hex);
        ev.target.style.display = "none";
      } catch (e) { errToast(e); ev.target.disabled = false; ev.target.textContent = t("calculate"); }
    };
  }
}
async function openWithDialog(path) {
  const m = showModal(`<h3>${esc(t("openWith"))}</h3>
    <p class="body">${esc(baseName(path))}</p>
    <div id="ow-list" style="margin-top:14px"><span class="spinner"></span> ${esc(t("loading"))}</div>
    <div class="actions"><button class="btn" id="ow-cancel">${esc(t("cancel"))}</button></div>`);
  m.querySelector("#ow-cancel").onclick = hideModal;
  let apps;
  try { apps = await invoke("open_with_apps", { path }); }
  catch (e) { errToast(e); hideModal(); return; }
  const list = m.querySelector("#ow-list");
  if (!apps.length) { list.innerHTML = `<p class="body">${esc(t("noApps"))}</p>`; return; }
  list.innerHTML = apps.map((a, i) => `
    <div class="app-row" data-app="${i}">
      ${ico("open", 18)}<span class="a-name">${esc(a.name)}</span>
      ${a.is_default ? `<span class="a-def">${esc(t("defaultBadge"))}</span>` : `<button class="mini-btn" data-default="${i}">${esc(t("setDefault"))}</button>`}
    </div>`).join("");
  list.querySelectorAll("[data-app]").forEach(row => {
    row.onclick = async e => {
      if (e.target.closest("[data-default]")) return;
      const app = apps[+row.dataset.app];
      hideModal();
      try { await invoke("open_with", { path, desktopId: app.desktop_id }); touchRecent(path); }
      catch (err) { errToast(err); }
    };
  });
  list.querySelectorAll("[data-default]").forEach(btn => {
    btn.onclick = async e => {
      e.stopPropagation();
      const app = apps[+btn.dataset.default];
      try {
        await invoke("set_default_app", { path, desktopId: app.desktop_id });
        toast(t("setDefault") + ": " + app.name);
        openWithDialog(path);
      } catch (err) { errToast(err); }
    };
  });
}

/* ---------------- quick look ---------------- */
async function openQuickLook(path, pane = activePane) {
  const entry0 = entryByPath.get(path);
  if (entry0 && entry0.archiveItem && !entry0.is_dir) { archivePreview(entry0); return; }
  let list = pane === 2 ? pane2.entries : displayList(entries, 1);
  if (!list.some(e => e.path === path) && entry0) list = [entry0];
  ql.list = list;
  ql.index = Math.max(0, list.findIndex(e => e.path === path));
  ql.open = true;
  await renderQuickLook();
}
function closeQuickLook() {
  ql.open = false; ql.token++;
  $("quicklook").classList.remove("show");
  $("quicklook").innerHTML = "";
}
async function renderQuickLook() {
  const e = ql.list[ql.index];
  if (!e) { closeQuickLook(); return; }
  const token = ++ql.token;
  const box = $("quicklook");
  box.classList.add("show");
  box.innerHTML = `
    <div id="ql-head">
      <span class="q-name">${esc(e.name)}</span>
      <span class="q-meta">${e.is_dir ? entryMeta(e) : fmtSize(e.size)} · ${ql.index + 1} / ${ql.list.length}</span>
      <span class="spacer"></span>
      <button id="ql-prev" title="${esc(t("previous"))} (←)">${ico("chevL", 19)}</button>
      <button id="ql-next" title="${esc(t("next"))} (→)">${ico("chevR", 19)}</button>
      <button id="ql-open" title="${esc(t("open"))}">${ico("open", 18)}</button>
      <button id="ql-close" title="${esc(t("close"))} (Esc)">${ico("x", 18)}</button>
    </div>
    <div id="ql-body"><span class="spinner"></span></div>`;
  box.querySelector("#ql-close").onclick = closeQuickLook;
  box.querySelector("#ql-prev").onclick = () => qlStep(-1);
  box.querySelector("#ql-next").onclick = () => qlStep(1);
  box.querySelector("#ql-open").onclick = () => {
    closeQuickLook();
    if (e.tempPath) invoke("open_path", { path: e.tempPath }).catch(errToast);
    else openEntry(e.path, activePane);
  };
  box.onclick = ev => { if (ev.target === box || ev.target.id === "ql-body") closeQuickLook(); };
  const body = box.querySelector("#ql-body");
  const src = convertFileSrc(e.path);
  try {
    if (e.is_dir) {
      const children = await invoke("list_dir", { path: e.path, showHidden: cfg.showHidden }).catch(() => []);
      if (token !== ql.token) return;
      body.innerHTML = `<div class="ql-children">
        <div style="text-align:center;margin-bottom:12px">${folderSVG(e.name, 96)}</div>
        <p><b>${e.item_count ?? children.length} ${esc(t("items"))}</b> · ${esc(e.path)}</p>
        ${children.slice(0, 50).map(c => `<div>${c.is_dir ? "[" + esc(t("folderWord").toLowerCase()) + "]" : "[" + esc(t("fileWord").toLowerCase()) + "]"} ${esc(c.name)}</div>`).join("")}
        ${children.length > 50 ? `<div>… ${children.length - 50} ${esc(t("moreItems"))}</div>` : ""}
      </div>`;
    } else if (isImage(e)) {
      body.innerHTML = previewImgHTML(e.path, e.ext, "", 1600);
    } else if (VID_EXTS.includes(e.ext)) {
      body.innerHTML = `<video src="${src}" controls preload="none" playsinline></video>`;
    } else if (AUD_EXTS.includes(e.ext)) {
      body.innerHTML = `<div class="ql-info">${docSVG(e, 90)}<p>${esc(e.name)}</p><audio src="${src}" controls autoplay></audio></div>`;
    } else if (e.ext === "pdf") {
      body.innerHTML = `<iframe src="${src}" title="${esc(e.name)}"></iframe>`;
    } else if (TXT_EXTS.includes(e.ext) || isSecretName(e.name) || (e.mime || "").startsWith("text/")) {
      const r = await invoke("read_text_file", { path: e.path, maxBytes: 262144, reveal: revealedSecrets.has(e.path) });
      if (token !== ql.token) return;
      const note = r.truncated ? `\n\n… (${t("truncated")}, ${fmtSize(r.size)})` : "";
      const banner = secretBannerHTML(r, e.path);
      if (!r.secret && (e.ext === "md" || e.ext === "markdown"))
        body.innerHTML = `<div class="ql-text ql-md">${banner}${mdToHtml(r.text)}${r.truncated ? `<p>… (${esc(t("truncated"))})</p>` : ""}</div>`;
      else
        body.innerHTML = `<div class="ql-text">${banner}${esc(r.text + note)}</div>`;
      bindSecretButtons(body, r, e.path, () => renderQuickLook());
    } else {
      body.innerHTML = `<div class="ql-info">${docSVG(e, 96)}
        <p><b>${esc(e.name)}</b></p>
        <p>${esc(typeLabel(e))} · ${fmtSize(e.size)}${e.mime ? " · " + esc(e.mime) : ""}</p>
        <p>${esc(e.path)}</p>
        <p>${esc(t("modified"))} ${fmtDate(e.modified)}</p></div>`;
    }
  } catch (err) {
    if (token === ql.token) body.innerHTML = `<div class="ql-info"><p>${esc(String(err))}</p></div>`;
  }
}
function qlStep(delta) {
  ql.index = Math.min(ql.list.length - 1, Math.max(0, ql.index + delta));
  renderQuickLook();
  const e = ql.list[ql.index];
  if (e && !e.tempPath) selectOnly(e.path, activePane);
}

/* ---------------- disk usage / settings / palette / shortcuts ---------------- */
async function diskUsageDialog() {
  const m = showModal(`<h3>${esc(t("diskUsage"))} — ${esc(t("home"))}</h3>
    <div id="du-list"><span class="spinner"></span> ${esc(t("calculating"))}</div>
    <div class="actions"><button class="btn" id="du-clean">${esc(t("cleanBuild"))}</button>
    <button class="btn primary" id="du-close">${esc(t("close"))}</button></div>`, true);
  m.querySelector("#du-close").onclick = hideModal;
  m.querySelector("#du-clean").onclick = () => cleanBuildDialog(home.home);
  try {
    const rows = (await invoke("disk_usage", { path: home.home }))
      .sort((a, b) => b.size - a.size).slice(0, 12);
    const max = rows.length ? rows[0].size : 1;
    m.querySelector("#du-list").innerHTML = rows.length ? rows.map(r => `
      <button class="disk-row" data-du="${esc(r.path)}" data-dir="${r.is_dir ? 1 : 0}">
        <span class="d-name">${esc(r.name)}</span>
        <span class="d-bar"><span class="d-fill" style="display:block;width:${Math.max(1, r.size / max * 100)}%"></span></span>
        <span class="d-size">${fmtSize(r.size)}</span>
      </button>`).join("") : `<p class="body">${esc(t("nothingHere"))}</p>`;
    m.querySelectorAll("[data-du]").forEach(b => b.onclick = () => {
      hideModal();
      navigate({ kind:"folder", path: b.dataset.dir === "1" ? b.dataset.du : parentPath(b.dataset.du) });
    });
  } catch (e) {
    m.querySelector("#du-list").innerHTML = `<p class="body">${esc(String(e))}</p>`;
  }
}
function settingsDialog() {
  const row = (label, control, sub = "") =>
    `<div class="set-row"><div class="s-lbl">${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ""}</div>${control}</div>`;
  const sel = (id, options, value) => `<select id="${id}">` +
    options.map(([v, l]) => `<option value="${v}" ${v === value ? "selected" : ""}>${esc(l)}</option>`).join("") + `</select>`;
  const chk = (id, on) => `<input type="checkbox" id="${id}" ${on ? "checked" : ""}>`;
  const m = showModal(`<h3>${esc(t("settings"))}</h3>
    ${row(t("theme"), sel("set-theme", [["dark", t("dark")], ["light", t("light")], ["system", t("system")]], cfg.themeMode || "dark"))}
    ${row(t("language"), sel("set-lang", [["en", "English"], ["id", "Indonesia"]], cfg.lang || "en"))}
    ${row(t("accent"), `<span class="accent-swatches">` +
      Object.keys(ACCENTS).map(k =>
        `<button class="accent-swatch ${accentOf() === k ? "active" : ""}" data-accent="${k}"
           title="${esc(t("accent" + k[0].toUpperCase() + k.slice(1)))}"
           style="background:${ACCENTS[k].light[0]}">${accentOf() === k ? ico("check", 15, 2.4) : ""}</button>`).join("") +
      `</span>`, t("accentSub"))}
    ${row(t("density"), sel("set-density", [["comfortable", t("comfortable")], ["compact", t("compact")]], densityOf()), t("densitySub"))}
    ${row(t("defaultView"), sel("set-view", [["grid", t("grid")], ["list", t("list")],
      ["columns", t("columns")], ["gallery", t("gallery")]], cfg.defaultView || "grid"))}
    ${row(t("iconSize"), `<input type="range" id="set-icon" min="64" max="160" step="4" value="${cfg.iconSize || 104}">`)}
    ${row(t("showHiddenDefault"), chk("set-hidden", cfg.showHidden))}
    ${row(t("confirmTrash"), chk("set-confirm", cfg.confirmTrash))}
    ${row(t("singleClick"), chk("set-single", cfg.singleClick))}
    ${row(t("restoreTabs"), chk("set-restore", cfg.restoreTabs))}
    ${row(t("dualPane"), chk("set-dual", pane2Enabled()), "F3")}
    ${row(t("animations"), chk("set-anim", cfg.animations !== false), t("animationsSub"))}
    ${row(t("perFolder"), chk("set-perfolder", cfg.perFolder !== false), t("perFolderSub"))}
    ${row(t("reduceMemory"), chk("set-reduce-mem", cfg.reduceMemory !== false), t("reduceMemorySub"))}
    ${row(t("mountOnStart"), chk("set-mount-start", !!cfg.mountOnStart), t("mountOnStartSub"))}
    ${row(t("thumbCache"), `<span id="thumb-cache-info" style="color:var(--muted)">…</span>
      <button class="btn" id="thumb-cache-clear">${esc(t("clearCache"))}</button>`)}
    ${row(t("cleanBuild"), `<button class="btn" id="set-clean-build">${esc(t("cleanBuild"))}</button>`)}
    <div id="automation-section"></div>
    <div class="actions"><button class="btn primary" id="set-close">${esc(t("close"))}</button></div>`, true);
  m.querySelector("#set-close").onclick = hideModal;
  m.querySelector("#set-theme").onchange = e => { cfg.themeMode = e.target.value; applyTheme(); saveCfg(); renderAll(); };
  m.querySelector("#set-lang").onchange = e => { cfg.lang = e.target.value; saveCfg(); applyStaticLabels(); renderAll(); settingsDialog(); };
  m.querySelectorAll("[data-accent]").forEach(b => b.onclick = () => {
    cfg.accent = b.dataset.accent; saveCfg(); applyAccent();
    m.querySelectorAll("[data-accent]").forEach(x => {
      const on = x.dataset.accent === cfg.accent;
      x.classList.toggle("active", on);
      x.innerHTML = on ? ico("check", 15, 2.4) : "";
    });
  });
  m.querySelector("#set-density").onchange = e => {
    cfg.density = e.target.value; saveCfg(); applyDensity(); renderAll();
    if (pane2Enabled()) renderPane2();
  };
  m.querySelector("#set-view").onchange = e => { cfg.defaultView = e.target.value; cfg.view = e.target.value; saveCfg(); renderAll(); persistTabs(); };
  m.querySelector("#set-icon").oninput = e => { cfg.iconSize = +e.target.value; saveFolderPref(); saveCfg(); renderAll(); };
  m.querySelector("#set-hidden").onchange = e => { cfg.showHidden = e.target.checked; saveCfg(); refreshBoth(); };
  m.querySelector("#set-confirm").onchange = e => { cfg.confirmTrash = e.target.checked; saveCfg(); };
  m.querySelector("#set-single").onchange = e => { cfg.singleClick = e.target.checked; saveCfg(); };
  m.querySelector("#set-restore").onchange = e => { cfg.restoreTabs = e.target.checked; saveCfg(); persistTabs(); };
  m.querySelector("#set-dual").onchange = e => setDualPane(e.target.checked);
  m.querySelector("#set-anim").onchange = e => { cfg.animations = e.target.checked; saveCfg(); applyAnimClass(); };
  m.querySelector("#set-reduce-mem").onchange = e => { cfg.reduceMemory = e.target.checked; saveCfg();
    if (cfg.reduceMemory === false) cancelIdleTimer(); else markActivity(); };
  m.querySelector("#set-mount-start").onchange = e => { cfg.mountOnStart = e.target.checked; saveCfg(); };
  m.querySelector("#set-perfolder").onchange = e => {
    cfg.perFolder = e.target.checked; saveCfg();
    if (cfg.perFolder && view.kind === "folder") { applyFolderPrefs(view.path); renderAll(); }
  };
  const loadCacheInfo = async () => {
    const el = m.querySelector("#thumb-cache-info");
    if (!el) return;
    try {
      const info = await invoke("thumb_cache_info");
      el.textContent = `${fmtSize(info.bytes)} · ${info.files} ${t("cacheFiles")}`;
    } catch { el.textContent = "—"; }
  };
  loadCacheInfo();
  m.querySelector("#thumb-cache-clear").onclick = async () => {
    try {
      const msg = await invoke("clear_thumb_cache");
      thumbCache.clear();
      toast(msg || t("clearCache"));
      loadCacheInfo();
      renderContent();
      if (pane2Enabled()) renderPane2();
    } catch (e) { errToast(e); }
  };
  m.querySelector("#set-clean-build").onclick = () => cleanBuildDialog(activeFolder() || home.home);
  renderAutomationSettings(m);
  m.querySelectorAll("select,input").forEach(el => el.addEventListener("keydown", e => e.stopPropagation()));
}
function commandList() {
  const sel = [...activeSelected()];
  const cmds = [
    ...newMenuItems().map(i => ({ label: i.label, action: i.action })),
    { label: t("goTo") + " " + t("home"), action: () => navigate({ kind:"folder", path: home.home }) },
    { label: t("goTo") + " " + t("recent"), action: () => navigate({ kind:"recent", path: null }) },
    { label: t("goTo") + " " + t("starred"), action: () => navigate({ kind:"starred", path: null }) },
    { label: t("goTo") + " " + t("trash"), action: () => navigate({ kind:"trash", path: null }) },
    { label: t("goTo") + " " + t("projects"), action: () => navigate({ kind:"folder", path: home.projects }) },
    { label: t("goTo") + " " + t("downloads"), action: () => navigate({ kind:"folder", path: home.downloads }) },
    ...(cfg.bookmarks || []).map(b => ({ label: t("goTo") + " " + b.name, hint: b.path,
      action: () => navigate({ kind:"folder", path: b.path }) })),
    { label: t("newTab"), hint:"Ctrl+T", action: () => newTab() },
    { label: t("closeTab"), hint:"Ctrl+W", action: () => closeTab(activeTabIdx) },
    { label: t("dualPane"), hint:"F3", action: () => setDualPane(!pane2Enabled()) },
    { label: t("quickLook"), hint:"Space", action: () => sel[0] && openQuickLook(sel[0]) },
    { label: t("properties"), hint:"Ctrl+I", action: () => sel[0] && propertiesDialog(sel[0]) },
    { label: t("diskUsage"), action: diskUsageDialog },
    { label: t("settings"), hint:"Ctrl+,", action: settingsDialog },
    { label: t("shortcuts"), hint:"?", action: shortcutsDialog },
    { label: t("selectAll"), hint:"Ctrl+A", action: () => selectAll() },
    { label: t("undo"), hint:"Ctrl+Z", action: doUndo },
    { label: t("paste"), hint:"Ctrl+V", action: doPaste },
    { label: cfg.showHidden ? t("hideHidden") : t("showHidden"), hint:"Ctrl+H",
      action: () => { cfg.showHidden = !cfg.showHidden; saveCfg(); refreshBoth(); } },
    { label: t("refresh"), hint:"Ctrl+R", action: () => refreshBoth() },
    { label: t("terminal"), action: () => openTerminalHere(activeFolder()) },
    { label: t("emptyTrash"), action: emptyTrashModal },
    { label: t("gitPanel"), hint:"Ctrl+Shift+G", action: () => toggleGitPanel() },
    { label: t("runProject"), action: () => { const a = projectState && (projectState.actions || [])[0]; a ? startRun(a) : toast(t("noProject")); } },
    { label: t("codeSearch"), hint:"Ctrl+Shift+F", action: () => codeSearchDialog() },
    { label: t("cleanBuild"), action: () => cleanBuildDialog() },
    { label: t("findDuplicates"), action: () => finderDialog("duplicates") },
    { label: t("largestFiles"), action: () => finderDialog("largest") },
    { label: t("connectServer"), action: connectServerDialog },
    { label: t("connectPhone"), action: connectPhoneDialog },
    { label: t("refreshLocations"), action: () => refreshNetwork() },
    { label: t("gridView"), hint: "Ctrl+1", action: () => setView("grid") },
    { label: t("listView"), hint: "Ctrl+2", action: () => setView("list") },
    { label: t("columnsView"), hint: "Ctrl+3", action: () => setView("columns") },
    { label: t("galleryView"), hint: "Ctrl+4", action: () => setView("gallery") },
  ];
  if (sel.length && view.kind !== "archive") cmds.push(
    { label: t("compress"), action: () => doCompress(sel) },
    { label: t("bulkRename"), action: () => bulkRenameDialog(sel) },
    { label: t("moveTrash"), hint:"Del", action: () => doTrash(sel) },
  );
  return cmds;
}
function paletteDialog() {
  const cmds = commandList();
  const m = showModal(`<h3>${esc(t("commandPalette"))}</h3>
    <input type="text" id="pal-input" placeholder="${esc(t("typeCommand"))}" autocomplete="off">
    <div class="palette-list" id="pal-list"></div>`, true);
  const input = m.querySelector("#pal-input"), list = m.querySelector("#pal-list");
  let filtered = cmds, hl = 0;
  const render = () => {
    list.innerHTML = filtered.map((c, i) =>
      `<button data-i="${i}" class="${i === hl ? "hl" : ""}">${esc(c.label)}${c.hint ? `<span class="p-hint">${esc(c.hint)}</span>` : ""}</button>`).join("")
      || `<p class="body" style="padding:10px">${esc(t("noCommand"))}</p>`;
    list.querySelectorAll("button").forEach(b => b.onclick = () => run(+b.dataset.i));
    const hlEl = list.querySelector(".hl");
    if (hlEl) hlEl.scrollIntoView({ block: "nearest" });
  };
  const run = i => { const c = filtered[i]; if (!c) return; hideModal(); c.action(); };
  input.oninput = () => {
    const q = input.value.trim();
    filtered = q ? cmds.filter(c => fuzzyMatch(q, c.label)) : cmds;
    hl = 0; render();
  };
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.key === "ArrowDown") { e.preventDefault(); hl = Math.min(filtered.length - 1, hl + 1); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); hl = Math.max(0, hl - 1); render(); }
    else if (e.key === "Enter") run(hl);
    else if (e.key === "Escape") hideModal();
  };
  render();
  input.focus();
}
function shortcutsDialog() {
  const rows = [
    ["Ctrl+1…4", t("viewModesKey")],
    ["Ctrl+T / Ctrl+W", t("skNewCloseTab")], ["Ctrl+Tab / Ctrl+Shift+Tab", t("skNextPrevTab")],
    ["Alt+1…9", t("skGoTab")], ["Middle-click", t("skMiddle")],
    ["Ctrl+L", t("skPath")], ["F3", t("skDual")], ["Tab", t("skSwitchPane")],
    ["F5 / F6", t("skCopyMovePane")], ["Ctrl+D", t("skFavorite")],
    ["Space", t("skQuickLook")], ["Ctrl+I", t("skProperties")],
    ["Ctrl+Z", t("skUndo")], ["Ctrl+C / X / V", t("skClipboard")],
    ["Ctrl+A", t("skSelectAll")], ["Ctrl+Shift+N", t("skNewFolder")], ["F2", t("skRename")],
    ["Delete", t("skTrash")], ["Enter", t("skOpen")], ["Backspace", t("skUp") + " / " + t("archiveKey")],
    ["Alt+← / Alt+→", t("skBackFwd")], ["Ctrl+K", t("skSearch")], ["Ctrl+H", t("skHidden")],
    ["Ctrl+B", t("skSidebar")], ["Ctrl+R", t("skRefresh")],
    ["Ctrl+Shift+G", t("skGit")], ["Ctrl+Shift+F", t("skCodeSearch")],
    ["Home / End", t("homeEndKey")], ["PageUp / PageDown", t("pageKey")],
    ["←/→/↑/↓ (" + t("columns") + ")", t("columnsKey")],
    ["←/→ (" + t("gallery") + ")", t("galleryKey")],
    ["Ctrl++ / Ctrl+− / Ctrl+0", t("skZoom")], ["Ctrl+,", t("skSettings")],
    ["Ctrl+Shift+P", t("skPalette")], ["? / F1", t("skHelp")], ["Esc", t("skClose")],
  ];
  const m = showModal(`<h3>${esc(t("shortcuts"))}</h3>
    <table class="keys-table">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
    <div class="actions"><button class="btn primary" id="keys-close">${esc(t("close"))}</button></div>`, true);
  m.querySelector("#keys-close").onclick = hideModal;
}
function selectMenuItems() {
  const pane = activePane;
  const applySel = paths => {
    if (pane === 2) { pane2.selected = new Set(paths); renderPane2(); renderDetails(); }
    else { selected = new Set(paths); renderContent(); renderDetails(); updateStatus(); persistTabs(); }
  };
  const list = activeEntries();
  return [
    { label: t("selectAll"), icon:"check", hint:"Ctrl+A", action: () => selectAll(pane) },
    { label: t("invert"), icon:"select", action: () => {
        const sel = activeSelected();
        applySel(list.filter(e => !sel.has(e.path)).map(e => e.path));
      } },
    { label: t("byPattern"), icon:"search", action: () =>
        promptModal(t("byPattern"), t("patternLabel"), "*.png", async pat => {
          applySel(list.filter(e => globMatch(pat.trim(), e.name)).map(e => e.path));
        }, t("select")) },
    { sep:true },
    { label: t("byType"), labelOnly:true },
    ...[["folders", t("folders")], ["images", t("images")], ["documents", t("documentsC")],
        ["videos", t("videos")], ["audio", t("audio")], ["archives", t("archives")]]
      .map(([cat, label]) => ({ label, action: () =>
        applySel(list.filter(e => categoryOf(e) === cat).map(e => e.path)) })),
  ];
}

/* ---------------- path bar (Ctrl+L) ---------------- */
function startPathEdit() {
  const bc = $("breadcrumb");
  const cwd = view.kind === "folder" ? view.path
    : view.kind === "archive" ? (view.origin || home.home) : home.home;
  bc.innerHTML = `<input id="path-input" type="text" value="${esc(cwd)}" autocomplete="off" spellcheck="false">
    <div id="path-complete" style="display:none"></div>`;
  const input = $("path-input"), drop = $("path-complete");
  input.focus(); input.select();
  let suggestions = [], hl = -1, timer = null;
  const renderDrop = () => {
    drop.style.display = suggestions.length ? "block" : "none";
    drop.innerHTML = suggestions.map((s, i) =>
      `<button data-i="${i}" class="${i === hl ? "hl" : ""}">${esc(s)}</button>`).join("");
    drop.querySelectorAll("button").forEach(b => b.onmousedown = e => {
      e.preventDefault();
      input.value = suggestions[+b.dataset.i];
      input.focus(); fetchSuggestions();
    });
  };
  const fetchSuggestions = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try { suggestions = await invoke("complete_path", { input: input.value, cwd }); }
      catch { suggestions = []; }
      hl = -1; renderDrop();
    }, 120);
  };
  const finish = async () => {
    const value = input.value.trim();
    bc.innerHTML = ""; renderBreadcrumb();
    if (!value) return;
    try {
      const abs = await invoke("resolve_path", { input: value, cwd });
      let isDir = true;
      try { isDir = (await invoke("stat_detail", { path: abs })).is_dir; } catch {}
      if (isDir) await navigate({ kind:"folder", path: abs });
      else {
        await navigate({ kind:"folder", path: parentPath(abs) || "/" });
        selectOnly(abs);
      }
    } catch (e) { errToast(e); }
  };
  input.oninput = fetchSuggestions;
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.key === "Enter") finish();
    else if (e.key === "Escape") { bc.innerHTML = ""; renderBreadcrumb(); }
    else if (e.key === "Tab") {
      e.preventDefault();
      const pick = suggestions[hl >= 0 ? hl : 0];
      if (pick) { input.value = pick; fetchSuggestions(); }
    } else if (e.key === "ArrowDown") { e.preventDefault(); hl = Math.min(suggestions.length - 1, hl + 1); renderDrop(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); hl = Math.max(-1, hl - 1); renderDrop(); }
  };
  input.onblur = () => setTimeout(() => {
    if (document.activeElement !== input && $("path-input")) { bc.innerHTML = ""; renderBreadcrumb(); }
  }, 150);
  fetchSuggestions();
}

/* ---------------- context menus ---------------- */
function itemMenuItems(path, pane = 1) {
  const e = entryByPath.get(path) ||
    (pane === 2 ? pane2.entries : entries).find(x => x.path === path) || detailCache;
  const sel = [...(pane === 2 ? pane2.selected : selected)];
  const paths = sel.includes(path) ? sel : [path];
  if (e && e.archiveItem) {
    const selEntries = paths.map(pth => entryByPath.get(pth)).filter(x => x && x.archiveItem);
    return archiveMenuItems(e, selEntries.length ? selEntries : [e]);
  }
  const starred = cfg.starred.includes(path);
  if (pane === 1 && view.kind === "trash" && !searchQuery) {
    return [
      { label: t("restore"), icon:"restore", action: () => doRestore(paths) },
      { sep:true },
      { label: t("deletePerm"), icon:"trash", danger:true, action: () =>
          confirmModal(t("deletePerm") + "?", `${paths.length} ${t("deleteForever")}`,
            t("deletePerm"), () => doDeletePermanent(paths)) },
      { label: t("copyPath"), icon:"copy", action: () => copyPathText(path) },
      { label: t("properties"), icon:"info", action: () => propertiesDialog(path) },
    ];
  }
  const items = [
    { label: t("open"), icon:"open", action: () => openEntry(path, pane) },
  ];
  if (e && !e.is_dir) items.push({ label: t("openWith"), icon:"open", action: () => openWithDialog(path) });
  items.push(
    { label: t("quickLook"), icon:"eye", hint:"Space", action: () => openQuickLook(path, pane) },
    { sep:true },
    { label: t("cut"), icon:"cut", hint:"Ctrl+X", action: () => setClipboard("cut") },
    { label: t("copy"), icon:"copy", hint:"Ctrl+C", action: () => setClipboard("copy") },
    { label: t("paste"), icon:"paste", hint:"Ctrl+V", action: () => doPaste() },
    { label: t("duplicate"), icon:"dup", action: () => doDuplicate(path) },
    { sep:true },
    { label: t("rename"), icon:"rename", hint:"F2", action: () => startRename(path, pane) },
  );
  if (paths.length >= 2) items.push({ label: t("bulkRename"), icon:"rename", action: () => bulkRenameDialog(paths) });
  items.push(
    { label: starred ? t("unstar") : t("star"), icon:"star", action: () => toggleStar(path) },
    { label: t("copyPath"), icon:"copy", action: () => copyPathText(path) },
    { label: t("createLink"), icon:"link", action: () => doCreateLink(path) },
  );
  if (e && e.is_dir) items.push(
    { label: t("cleanBuild"), icon:"trash", action: () => cleanBuildDialog(path) },
    { label: t("codeSearch"), icon:"search", hint:"Ctrl+Shift+F", action: () => codeSearchDialog(path) },
    { label: t("addFavorites"), icon:"bookmark", action: () => addBookmark(path) },
    { label: t("openNewTab"), icon:"plus", action: () => newTab({ kind:"folder", path }) },
    { label: t("openPane2"), icon:"columns", action: async () => { await setDualPane(true); activePane = 2; await navigatePane2(path); renderAll(); } },
  );
  items.push({ sep:true }, { label: t("compress"), icon:"archive", action: () => doCompress(paths) });
  if (e && isArchive(e)) items.push(
    { label: t("extractHere"), icon:"archive", action: () => doExtract(path, false) },
    { label: t("extractFolder"), icon:"folder", action: () => doExtract(path, true) },
  );
  const selEntries = paths.map(pth => entryByPath.get(pth)).filter(Boolean);
  if (selEntries.length && selEntries.every(x => isImage(x)))
    items.push({ sep:true }, imageToolMenuItem(paths));
  else if (e && isVideo(e) && paths.length === 1)
    items.push({ sep:true }, videoToolMenuItem(path));
  items.push(
    { sep:true },
    { label: t("shareLocal"), icon:"share", action: () => shareDialog(path) },
    { label: t("terminal"), icon:"terminal", action: () => openTerminalHere(path) },
    { label: t("vscode"), icon:"code", action: () => openEditorHere(path) },
  );
  if (e && isExecutable(e)) items.push({ label: t("run"), icon:"play", action: () => runExecutable(path) });
  items.push(
    { label: t("properties"), icon:"info", hint:"Ctrl+I", action: () => propertiesDialog(path) },
    { sep:true },
    { label: t("moveTrash"), icon:"trash", danger:true, hint:"Del", action: () => doTrash(paths) },
  );
  return items;
}
function onItemContext(ev, path, pane = 1) {
  activePane = pane;
  const sel = pane === 2 ? pane2.selected : selected;
  if (!sel.has(path)) selectOnly(path, pane);
  showMenu(ev.clientX, ev.clientY, itemMenuItems(path, pane));
}
function emptyMenuItems() {
  if (view.kind === "archive" && activePane === 1) {
    const all = archiveEntriesFor(view.cwd || "", "");
    return [
      { label: t("extractHere"), icon:"download",
        action: () => archiveExtract(all, view.origin || home.home) },
      { label: t("extractTo"), icon:"folder", action: () =>
          promptModal(t("extractTo"), t("extractDest"), view.origin || home.home,
            async dest => { await archiveExtract(all, dest.trim()); }, t("extracted")) },
      { sep:true },
      { label: t("selectAll"), icon:"check", hint:"Ctrl+A", action: () => selectAll() },
      { label: t("refresh"), icon:"refresh", hint:"Ctrl+R",
        action: () => { archiveCache = null; refresh(true); } },
      { sep:true },
      { label: t("settings"), icon:"gear", hint:"Ctrl+,", action: settingsDialog },
      { label: t("shortcuts"), icon:"key", hint:"?", action: shortcutsDialog },
    ];
  }
  const items = [];
  if (activeFolder()) {
    items.push(...newMenuItems());
    items.push({ label: t("paste"), icon:"paste", hint:"Ctrl+V", action: () => doPaste() });
    items.push({ sep:true });
  }
  if (view.kind === "trash" && activePane === 1) {
    items.push(
      { label: t("restoreAll"), icon:"restore", action: () => entries.length && doRestore(entries.map(e => e.path)) },
      { label: t("emptyTrash"), icon:"trash", danger:true, action: emptyTrashModal },
      { sep:true });
  }
  if (view.kind === "recent" && cfg.recent.length)
    items.push({ label: t("clearHistory"), icon:"trash", action: () => { cfg.recent = []; saveCfg(); refresh(); } }, { sep:true });
  items.push(
    { label: t("gitPanel"), icon:"branch", hint:"Ctrl+Shift+G", action: () => toggleGitPanel() },
    { label: t("codeSearch"), icon:"search", hint:"Ctrl+Shift+F", action: () => codeSearchDialog() },
    { label: t("cleanBuild"), icon:"trash", action: () => cleanBuildDialog() },
    { label: t("findDuplicates"), icon:"dupFiles", action: () => finderDialog("duplicates") },
    { label: t("largestFiles"), icon:"gauge", action: () => finderDialog("largest") },
    { label: t("connectServer"), icon:"globe", action: connectServerDialog },
    { label: t("connectPhone"), icon:"phone", action: connectPhoneDialog },
    { label: t("refreshLocations"), icon:"refresh", action: () => refreshNetwork() },
    { sep:true },
    { label: t("selectAll"), icon:"check", hint:"Ctrl+A", action: () => selectAll() },
    { label: t("terminal"), icon:"terminal", action: () => openTerminalHere(activeFolder()) },
    { label: t("vscode"), icon:"code", action: () => openEditorHere(activeFolder()) },
    { label: cfg.showHidden ? t("hideHidden") : t("showHidden"), icon:"eye", hint:"Ctrl+H",
      action: () => { cfg.showHidden = !cfg.showHidden; saveCfg(); refreshBoth(); } },
    { label: t("refresh"), icon:"refresh", hint:"Ctrl+R", action: () => refreshBoth() },
    { sep:true },
    { label: t("settings"), icon:"gear", hint:"Ctrl+,", action: settingsDialog },
    { label: t("shortcuts"), icon:"key", hint:"?", action: shortcutsDialog },
  );
  return items;
}
function emptyTrashModal() {
  confirmModal(t("emptyTrash") + "?", t("emptyTrashBody"), t("emptyTrash"), async () => {
    try { const report = await invoke("empty_trash"); await refreshBoth(); deleteReportToast(report, t("trashEmptied")); }
    catch (e) { errToast(e); }
  });
}

/* ---------------- search ---------------- */
let searchTimer = null;
function updateSearchBox() {
  const clear = $("search-clear"), kbd = $("search-kbd");
  if (clear) clear.style.display = searchQuery ? "block" : "none";
  if (kbd) kbd.style.display = searchQuery ? "none" : "block";
}
function onSearchInput(value) {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    searchQuery = value.trim();
    if (view.kind === "smart") smartSearchOnly = true;
    updateSearchBox();
    selected.clear();
    await refresh();
    persistTabs();
  }, 220);
}
function toggleSidebar() { cfg.sidebar = !cfg.sidebar; saveCfg(); renderAll(); }
function applyStaticLabels() {
  $("new-folder-btn").innerHTML = `${ico("plus",18,2)}<span>${esc(t("new"))}</span><span class="chev">${ico("chevD",15)}</span>`;
  const si = $("search-input");
  if (si) si.placeholder = t("searchFiles");
  const sc = $("search-clear");
  if (sc) sc.title = t("clearSearch");
  const dh = $("drop-hint");
  if (dh) dh.textContent = t("dropHint");
  document.documentElement.lang = cfg.lang || "en";
}
function initStatic() {
  $("logo").innerHTML = leafLogo;
  $("collapse-btn").innerHTML = ico("panelL", 18);
  $("back-btn").innerHTML = ico("chevL", 19);
  $("fwd-btn").innerHTML = ico("chevR", 19);
  $("up-btn").innerHTML = ico("chevU", 19);
  $("top-menu-btn").innerHTML = ico("dots", 19);
  $("head-menu-btn").innerHTML = ico("dots", 19);
  $("view-grid").innerHTML = ico("grid", 18);
  $("view-list").innerHTML = ico("list", 18);
  $("view-columns").innerHTML = ico("miller", 18);
  $("view-gallery").innerHTML = ico("gallery", 18);
  $("zoom-wrap").innerHTML = `${ico("image", 15)}<input id="zoom-slider" type="range" min="64" max="160" step="4" value="${cfg.iconSize || 104}" title="${esc(t("iconSize"))}">`;
  $("zoom-slider").oninput = e => { cfg.iconSize = +e.target.value; saveFolderPref(); saveCfg(); renderAll(); };
  $("search-box").innerHTML = `${ico("search",17)}
    <input id="search-input" type="text" placeholder="${esc(t("searchFiles"))}" autocomplete="off" spellcheck="false">
    <kbd id="search-kbd">Ctrl K</kbd>
    <button id="search-clear" title="${esc(t("clearSearch"))}">${ico("x",15)}</button>`;
  $("search-input").addEventListener("input", e => onSearchInput(e.target.value));
  $("search-input").addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "g") { e.preventDefault(); toggleGitPanel(); }
    else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); codeSearchDialog(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); toggleSidebar(); }
    else if (e.key === "Escape") { e.target.value = ""; onSearchInput(""); e.target.blur(); }
    e.stopPropagation();
  });
  $("search-clear").onclick = () => { $("search-input").value = ""; onSearchInput(""); };
  applyStaticLabels();

  $("collapse-btn").onclick = toggleSidebar;
  $("sidebar-btn").onclick = toggleSidebar;
  $("new-folder-btn").onclick = ev => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(r.left, r.bottom + 6, newMenuItems(), { anchor: ev.currentTarget, event: ev });
  };
  const goHistory = delta => {
    const next = histIdx + delta;
    if (next < 0 || next >= history.length) return;
    histIdx = next; view = { ...history[histIdx] };
    selected.clear(); anchor = null; searchQuery = "";
    $("search-input").value = ""; updateSearchBox();
    pendingAnim = true;
    if (view.kind === "folder") applyFolderPrefs(view.path);
    refresh().then(persistTabs);
  };
  $("back-btn").onclick = () => goHistory(-1);
  $("fwd-btn").onclick = () => goHistory(1);
  $("up-btn").onclick = () => {
    if (activePane === 2 && pane2Enabled()) {
      const p = parentPath(cfg.pane2.path);
      if (p) navigatePane2(p);
      return;
    }
    if (view.kind === "archive") {
      if (view.cwd) {
        const parentCwd = view.cwd.includes("/") ? view.cwd.slice(0, view.cwd.lastIndexOf("/")) : "";
        navigate({ kind:"archive", path: view.path, cwd: parentCwd, origin: view.origin });
      } else navigate({ kind:"folder", path: view.origin || home.home });
      return;
    }
    const p = view.kind === "folder" ? parentPath(view.path) : null;
    if (p) navigate({ kind:"folder", path: p });
  };
  $("dual-btn").onclick = () => setDualPane(!pane2Enabled());
  const gitBtn = $("git-btn"); if (gitBtn) gitBtn.onclick = () => toggleGitPanel();
  $("theme-btn").onclick = () => {
    cfg.themeMode = resolvedTheme() === "dark" ? "light" : "dark";
    applyTheme(); saveCfg(); renderAll();
  };
  $("details-btn").onclick = () => { cfg.details = !cfg.details; saveCfg(); renderAll(); };
  $("view-grid").onclick = () => setView("grid");
  $("view-list").onclick = () => setView("list");
  $("view-columns").onclick = () => setView("columns");
  $("view-gallery").onclick = () => setView("gallery");
  $("breadcrumb-wrap").addEventListener("dblclick", e => {
    if (!e.target.closest("#path-input")) startPathEdit();
  });
  $("sort-btn").onclick = ev => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    const opts = [["name", t("sortName")], ["modified", t("sortModified")], ["size", t("sortSize")], ["type", t("sortType")]];
    showMenu(r.left, r.bottom + 4, [
      ...opts.map(([key, label]) => ({ label, checked: cfg.sort === key, action: () => {
        if (cfg.sort === key) cfg.sortDir *= -1; else { cfg.sort = key; cfg.sortDir = 1; }
        saveFolderPref(); saveCfg(); sortList(entries); sortList(pane2.entries); renderAll();
      }})),
      { sep:true },
      { label: cfg.sortDir === 1 ? t("ascending") : t("descending"), icon:"sort",
        action: () => { cfg.sortDir *= -1; saveFolderPref(); saveCfg(); sortList(entries); sortList(pane2.entries); renderAll(); } },
      { sep:true },
      { label: t("groupBy"), labelOnly:true },
      ...[["none", t("groupNone")], ["type", t("sortType")], ["date", t("sortModified")], ["size", t("sortSize")]]
        .map(([key, label]) => ({ label, checked: cfg.groupBy === key, action: () => {
          cfg.groupBy = key; saveFolderPref(); saveCfg(); renderAll();
        }})),
    ], { anchor: ev.currentTarget, event: ev });
  };
  $("select-btn").onclick = ev => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(r.left, r.bottom + 4, selectMenuItems(), { anchor: ev.currentTarget, event: ev });
  };
  const headMenu = ev => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(r.right - 240, r.bottom + 4, emptyMenuItems(), { anchor: ev.currentTarget, event: ev });
  };
  $("head-menu-btn").onclick = headMenu;
  $("top-menu-btn").onclick = ev => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(r.right - 240, r.bottom + 4, [
      { label: resolvedTheme() === "dark" ? t("light") + " " + t("theme").toLowerCase() : t("dark") + " " + t("theme").toLowerCase(),
        icon: resolvedTheme() === "dark" ? "sun" : "moon", action: () => $("theme-btn").click() },
      { label: t("dualPane"), icon:"columns", hint:"F3", checked: pane2Enabled(), action: () => setDualPane(!pane2Enabled()) },
      { label: cfg.details ? t("hideDetails") : t("showDetails"), icon:"panel", action: () => $("details-btn").click() },
      { label: cfg.sidebar ? t("hideSidebar") : t("showSidebar"), icon:"panelL", hint:"Ctrl+B", action: toggleSidebar },
      { sep:true },
      ...emptyMenuItems(),
    ], { anchor: ev.currentTarget, event: ev });
  };
  $("content").addEventListener("click", e => {
    activePane = 1;
    if (e.target === $("content") || e.target.classList.contains("grid") || e.target.id === "empty" ||
        e.target.classList.contains("group-head") || e.target.classList.contains("vscroll") ||
        e.target.classList.contains("vwindow") || e.target.classList.contains("vrow-grid"))
      selectOnly(null);
    else if (pane2Enabled()) renderAll();
  });
  $("content").addEventListener("contextmenu", e => {
    if (e.target.closest("[data-path]")) return;
    e.preventDefault();
    activePane = 1;
    showMenu(e.clientX, e.clientY, emptyMenuItems());
  });
  /* drop onto empty area of main pane / pane 2 */
  const paneDrop = (el, destFn, pane) => {
    el.addEventListener("dragover", ev => {
      if (!dragPaths || ev.target.closest("[data-path]")) return;
      const dest = destFn();
      if (!dest || !validDrop(dragPaths, dest)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = (ev.ctrlKey || ev.metaKey) ? "copy" : "move";
      if (pane === 2) $("pane2").classList.add("drop-target");
      showDragHint(ev, (ev.ctrlKey || ev.metaKey) ? t("copy") : t("moved"));
    });
    el.addEventListener("dragleave", () => $("pane2").classList.remove("drop-target"));
    el.addEventListener("drop", ev => {
      if (ev.target.closest("[data-path]")) return;
      ev.preventDefault();
      $("pane2").classList.remove("drop-target");
      const dest = destFn();
      if (dragPaths && dest) dropPaths(dragPaths, dest, ev.ctrlKey || ev.metaKey);
      dragPaths = null; hideDragHint();
    });
  };
  paneDrop($("content"), () => view.kind === "folder" ? view.path : null, 1);
  paneDrop($("pane2-content"), () => cfg.pane2.path, 2);
  initRubberBand($("content"), 1);
  initRubberBand($("pane2-content"), 2);
  $("pane2").addEventListener("mousedown", () => {
    if (activePane !== 2) { activePane = 2; renderAll(); }
  });
  $("pane2-content").addEventListener("click", e => {
    if (e.target === $("pane2-content") || e.target.classList.contains("grid") ||
        e.target.classList.contains("vscroll") || e.target.classList.contains("vwindow") ||
        e.target.classList.contains("vrow-grid")) selectOnly(null, 2);
  });
  $("pane2-content").addEventListener("contextmenu", e => {
    if (e.target.closest("[data-path]")) return;
    e.preventDefault();
    activePane = 2;
    showMenu(e.clientX, e.clientY, emptyMenuItems());
  });
  /* divider drag */
  $("pane-divider").addEventListener("mousedown", e => {
    e.preventDefault();
    const startX = e.clientX, startW = cfg.pane2.width || 420;
    const move = ev => {
      cfg.pane2.width = Math.max(240, Math.min(innerWidth * 0.65, startW - (ev.clientX - startX)));
      cfg.pane2Width = cfg.pane2.width;
      $("pane2").style.width = cfg.pane2.width + "px";
    };
    const up = () => { document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up); saveCfg(); fitGitChips(); };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  });
  window.addEventListener("focus", () => {
    if (searchQuery || modalOpen()) return;
    // Polling berhenti saat tidak fokus; refresh sekali di sini dan
    // kosongkan signature lama agar tick polling berikutnya tidak
    // menganggapnya perubahan lalu refresh kedua kali (refresh()
    // mengisi mainSig/pane2.sig baru).
    mainSig = null; pane2.sig = null;
    refreshBoth();
  });
  document.addEventListener("click", e => {
    if (menuState && menuState.event === e) return; // klik pembuka itu sendiri
    if (!e.target.closest(".menu")) closeMenu();
  });
  document.addEventListener("contextmenu", e => {
    if (menuState && !e.target.closest(".menu")) closeMenu();
  }, true);
}
function moveSelection(delta) {
  const list = activePane === 2 ? pane2.entries : displayList(entries, 1);
  const sel = activeSelected();
  if (!list.length) return;
  const cur = sel.size ? list.findIndex(e => e.path === [...sel][sel.size - 1]) : -1;
  const next = Math.max(0, Math.min(list.length - 1, (cur < 0 ? 0 : cur + delta)));
  selectOnly(list[next].path, activePane);
  scrollToEntry(list[next].path, activePane);
}
function moveSelectionTo(index) {
  const list = activePane === 2 ? pane2.entries : displayList(entries, 1);
  if (!list.length) return;
  const next = Math.max(0, Math.min(list.length - 1, index));
  selectOnly(list[next].path, activePane);
  scrollToEntry(list[next].path, activePane);
}
function pageDelta() {
  if (cfg.view === "gallery" && activePane === 1) return 8;
  if (cfg.view === "grid" || activePane === 2) return gridColumns() * 4;
  return 12;
}
if (IS_BROWSER) document.addEventListener("keydown", e => {
  if (ql.open) {
    if (e.key === "Escape" || e.key === " ") { e.preventDefault(); closeQuickLook(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); qlStep(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); qlStep(-1); }
    return;
  }
  if (pickerState) { pickerKey(e); return; }
  const tag = document.activeElement?.tagName;
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "g") { e.preventDefault(); toggleGitPanel(); return; }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); codeSearchDialog(); return; }
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (modalOpen() && e.key !== "Escape") return;
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (ctrl && e.key === "Tab") { e.preventDefault(); syncTab(); loadTab((activeTabIdx + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length); }
  else if (ctrl && key === "t") { e.preventDefault(); newTab(); }
  else if (ctrl && key === "w") { e.preventDefault(); closeTab(activeTabIdx); }
  else if (e.altKey && /^[1-9]$/.test(e.key)) { const i = +e.key - 1; if (tabs[i]) { syncTab(); loadTab(i); } }
  else if (ctrl && ["1","2","3","4"].includes(e.key)) {
    e.preventDefault(); setView(VIEW_MODES[+e.key - 1]);
  }
  else if (ctrl && key === "l") { e.preventDefault(); startPathEdit(); }
  else if (e.key === "F3") { e.preventDefault(); setDualPane(!pane2Enabled()); }
  else if (e.key === "Tab" && pane2Enabled()) { e.preventDefault(); activePane = activePane === 1 ? 2 : 1; renderAll(); }
  else if (e.key === "F5" && pane2Enabled()) { e.preventDefault(); transferToOtherPane("copy"); }
  else if (e.key === "F6" && pane2Enabled()) { e.preventDefault(); transferToOtherPane("move"); }
  else if (ctrl && key === "d") { e.preventDefault(); const p = [...activeSelected()][0]; addBookmark(p && activeEntries().find(x => x.path === p && x.is_dir) ? p : activeFolder()); }
  else if (ctrl && key === "i") { e.preventDefault(); const p = [...activeSelected()][0]; if (p) propertiesDialog(p); }
  else if (ctrl && key === "z") { e.preventDefault(); doUndo(); }
  else if (ctrl && key === ",") { e.preventDefault(); settingsDialog(); }
  else if (ctrl && e.shiftKey && key === "p") { e.preventDefault(); paletteDialog(); }
  else if (ctrl && (e.key === "+" || e.key === "=")) { e.preventDefault(); setIconSize((cfg.iconSize || 104) + 8); }
  else if (ctrl && (e.key === "-" || e.key === "_")) { e.preventDefault(); setIconSize((cfg.iconSize || 104) - 8); }
  else if (ctrl && e.key === "0") { e.preventDefault(); setIconSize(104); }
  else if (e.key === "F1" || e.key === "?") { e.preventDefault(); shortcutsDialog(); }
  else if (e.key === " " && activeSelected().size && !["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName)) {
    e.preventDefault(); openQuickLook([...activeSelected()][0]);
  }
  else if (ctrl && key === "b") { e.preventDefault(); toggleSidebar(); }
  else if (ctrl && key === "k") { e.preventDefault(); $("search-input").focus(); $("search-input").select(); }
  else if (ctrl && e.shiftKey && key === "n") { e.preventDefault(); newFolderModal(); }
  else if (ctrl && key === "a") { e.preventDefault(); selectAll(); }
  else if (ctrl && key === "c") setClipboard("copy");
  else if (ctrl && key === "x") setClipboard("cut");
  else if (ctrl && key === "v") doPaste();
  else if (ctrl && key === "h") { cfg.showHidden = !cfg.showHidden; saveCfg(); refreshBoth(); }
  else if (ctrl && key === "r") { e.preventDefault(); refreshBoth(); }
  else if (e.key === "F5") { e.preventDefault(); refreshBoth(); }
  else if (e.key === "Delete" && activeSelected().size && view.kind !== "archive") {
    if (activePane === 1 && view.kind === "trash" && !searchQuery)
      confirmModal(t("deletePerm") + "?", `${selected.size} ${t("deleteForeverShort")}`, t("deletePerm"), () => doDeletePermanent([...selected]));
    else doTrash([...activeSelected()]);
  }
  else if (e.key === "F2" && activeSelected().size === 1 && view.kind !== "archive") startRename([...activeSelected()][0]);
  else if (e.key === "Enter" && activeSelected().size === 1) openEntry([...activeSelected()][0], activePane);
  else if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); $("back-btn").click(); }
  else if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); $("fwd-btn").click(); }
  else if (cfg.view === "columns" && activePane === 1 && view.kind === "folder" && !searchQuery &&
           ["ArrowRight","ArrowLeft","ArrowDown","ArrowUp"].includes(e.key)) {
    e.preventDefault();
    if (e.key === "ArrowRight") columnKey(1, 0);
    else if (e.key === "ArrowLeft") columnKey(-1, 0);
    else if (e.key === "ArrowDown") columnKey(0, 1);
    else columnKey(0, -1);
  }
  else if (e.key === "Home") { e.preventDefault(); moveSelectionTo(0); }
  else if (e.key === "End") { e.preventDefault(); moveSelectionTo(Number.MAX_SAFE_INTEGER); }
  else if (e.key === "PageDown") { e.preventDefault(); moveSelection(pageDelta()); }
  else if (e.key === "PageUp") { e.preventDefault(); moveSelection(-pageDelta()); }
  else if (e.key === "ArrowRight") { e.preventDefault(); moveSelection(1); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); moveSelection(-1); }
  else if (e.key === "ArrowDown") {
    e.preventDefault();
    moveSelection(activePane === 1 && cfg.view === "gallery" ? 1
      : (cfg.view === "grid" || activePane === 2) && virtState[activePane]?.mode === "grid" ? gridColumns() : 1);
  }
  else if (e.key === "ArrowUp") {
    e.preventDefault();
    moveSelection(activePane === 1 && cfg.view === "gallery" ? -1
      : (cfg.view === "grid" || activePane === 2) && virtState[activePane]?.mode === "grid" ? -gridColumns() : -1);
  }
  else if (e.key === "Escape") {
    closeMenu();
    if (modalOpen()) hideModal();
    else if (searchQuery) { $("search-input").value = ""; onSearchInput(""); }
    else selectOnly(null, activePane);
  }
  else if (e.key === "Backspace") { e.preventDefault(); $("up-btn").click(); }
});
function setIconSize(n) {
  cfg.iconSize = Math.max(64, Math.min(160, n));
  saveFolderPref(); saveCfg(); renderAll();
}
async function transferToOtherPane(mode) {
  const sel = [...activeSelected()];
  if (!sel.length) return;
  const dest = activePane === 1 ? cfg.pane2.path : (view.kind === "folder" ? view.path : null);
  if (!dest || view.kind === "archive") { toast(t("openOtherPaneFirst")); return; }
  await transferWithConflict(sel, dest, mode);
}

/* drag & drop from outside (Tauri) — copy with conflict dialog + progress */
async function initDragDrop() {
  try {
    const { getCurrentWebview } = window.__TAURI__.webview;
    await getCurrentWebview().onDragDropEvent(async event => {
      const p = event.payload;
      if (p.type === "over" || p.type === "enter") $("drop-hint").classList.add("show");
      else if (p.type === "leave") $("drop-hint").classList.remove("show");
      else if (p.type === "drop") {
        $("drop-hint").classList.remove("show");
        if (!p.paths?.length) return;
        let dest = view.kind === "folder" ? view.path : null;
        if (pane2Enabled() && p.position) {
          const r = $("pane2").getBoundingClientRect();
          const scale = window.devicePixelRatio || 1;
          const x = p.position.x / scale, y = p.position.y / scale;
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) dest = cfg.pane2.path;
        }
        if (!dest) return;
        await transferWithConflict(p.paths, dest, "copy");
      }
    });
  } catch { /* drag-drop unavailable */ }
}

/* ---------------- idle memory trim ----------------
   Setelah 60 dtk tanpa interaksi (atau jendela hidden), lepaskan cache
   frontend non-esensial. Seleksi/tab/scroll tidak disentuh; thumbnail
   dimuat ulang cepat dari disk cache saat render berikutnya. */
let lastActivity = Date.now(), idleTrimmed = false;
let idleTimer = null, idleDeadline = 0;
function cancelIdleTimer() {
  if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
  idleDeadline = 0;
}
/* Single-shot 60 dtk, bukan interval: setelah trim tidak ada timer yang
   bangun sampai aktivitas berikutnya. markActivity (termasuk wheel saat
   scroll) hanya memasang ulang bila sisa waktu < 55 dtk, jadi gerakan
   beruntun tidak clear/setTimeout terus-menerus; timer yang terlanjur
   jalan lebih awal menjadwal ulang sisa waktunya sekali. */
function scheduleIdleTrim() {
  if (cfg.reduceMemory === false || idleTrimmed || document.hidden) return;
  const now = Date.now();
  if (idleTimer && idleDeadline - now >= 55000) return;
  cancelIdleTimer();
  idleDeadline = now + 60000;
  idleTimer = setTimeout(onIdleTimer, 60000);
}
function onIdleTimer() {
  idleTimer = null; idleDeadline = 0;
  if (cfg.reduceMemory === false || idleTrimmed || document.hidden) return;
  const remaining = 60000 - (Date.now() - lastActivity);
  if (remaining > 250) {
    idleDeadline = Date.now() + remaining;
    idleTimer = setTimeout(onIdleTimer, remaining);
    return;
  }
  idleTrim();
}
function markActivity() {
  lastActivity = Date.now();
  if (idleTrimmed) {
    idleTrimmed = false;
    document.body.classList.remove("idle-trimmed");
    renderContent(); if (pane2Enabled()) renderPane2();
    // Polling berhenti selama idle-trim; segarkan sekali agar perubahan
    // eksternal selama idle langsung terlihat (signature diperbarui
    // refresh(), jadi polling berikutnya tidak refresh dobel).
    if (!searchQuery && !modalOpen()) refreshBoth();
  }
  scheduleIdleTrim();
}
function idleTrim() {
  cancelIdleTimer();
  if (cfg.reduceMemory === false || idleTrimmed) return;
  idleTrimmed = true;
  document.body.classList.add("idle-trimmed");
  const inDom = new Set([...document.querySelectorAll("[data-thumb]")].map(el => el.dataset.thumb));
  for (const k of [...thumbCache.keys()]) if (!inDom.has(k)) thumbCache.delete(k);
  thumbQueue.length = 0;
  if (!gitOpen && typeof gitState !== "undefined") { gitState.log = []; gitState.branches = []; }
  if (typeof smartCache !== "undefined" && view.kind !== "smart") smartCache = null;
  if (typeof buildSizeCache !== "undefined") buildSizeCache.clear();
  if (typeof runLogs !== "undefined") for (const [id, log] of runLogs) {
    if (!log.running && log.lines.length > 200) log.lines = log.lines.slice(-200);
    if (!tabs.some(tb => tb.id === id) && !log.running) runLogs.delete(id);
  }
  if (entryByPath.size > 2000) {
    const keep = new Set([...entries, ...pane2.entries].map(e => e.path));
    for (const k of [...entryByPath.keys()]) if (!keep.has(k)) entryByPath.delete(k);
  }
  invoke("trim_memory").catch(() => {});
}
function initIdleTrim() {
  ["pointerdown","keydown","wheel"].forEach(ev =>
    document.addEventListener(ev, markActivity, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("doc-hidden", document.hidden);
    if (document.hidden) { cancelIdleTimer(); idleTrim(); }
    else markActivity();
  });
  scheduleIdleTrim();
}

/* Auto-refresh polling: hanya saat jendela fokus dan belum idle-trim.
   Saat tidak fokus / idle, nol panggilan dir_signature (folder 5.000 file
   = ±33 ms + ribuan stat per panggilan); perubahan eksternal ditangkap
   refresh sekali saat window focus / aktivitas pertama setelah trim. */
let pollTick = 0;
function initPolling() {
  setInterval(async () => {
    pollTick++;
    if (document.hidden || idleTrimmed || !document.hasFocus()) return;
    if (modalOpen() || searchQuery || menuOpen()) return;
    if (document.querySelector(".rename-input")) return;
    if (document.activeElement?.id === "path-input") return;
    try {
      if (view.kind === "folder") {
        const sig = await invoke("dir_signature", { path: view.path });
        if (mainSig !== null && sig !== mainSig) { mainSig = sig; await refresh(true); }
        else mainSig = sig;
      }
      if (gitOpen) refreshGit();
      // Drive muncul/hilang/mount berubah: cek tiap 10 dtk, hanya saat
      // fokus & belum idle-trim (guard di atas), lsblk murah.
      if (pollTick % 5 === 0) refreshDrives();
      if (pane2Enabled() && cfg.pane2.path) {
        const sig = await invoke("dir_signature", { path: cfg.pane2.path });
        if (pane2.sig !== null && sig !== pane2.sig) { pane2.sig = sig; await refreshPane2(); }
        else pane2.sig = sig;
      }
    } catch {}
  }, 2000);
}


/* ---------------- v1.3.0: git / project run / build / code search /
   smart folders / automation / secret files ---------------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
async function copyText(text, okMsg) {
  try { await invoke("clipboard_write_text", { text }); }
  catch { try { await navigator.clipboard.writeText(text); } catch { toast(text); return; } }
  if (okMsg) toast(okMsg);
}
const isSecretName = name => /(^\.env($|\.)|\.pem$|\.key$|^id_rsa|^id_ed25519|^credentials)/i.test(String(name || ""));
const revealedSecrets = new Set();
const secretBadge = e => (!e.is_dir && isSecretName(e.name))
  ? `<span class="secret-badge" title="${esc(t("secretFile"))}">${ico("lock", 11, 2)}</span>` : "";
function secretBannerHTML(r, path) {
  if (!r || !r.secret) return "";
  const revealed = revealedSecrets.has(path);
  return `<div class="secret-banner">${ico("lock", 15)}<span>${esc(t("sensitiveHidden"))}</span>
    <button class="mini-btn" data-secret-copy>${esc(t("copyVarNames"))}</button>
    ${revealed ? "" : `<button class="mini-btn" data-secret-reveal>${esc(t("reveal"))}</button>`}</div>`;
}
function bindSecretButtons(root, r, path, rerender) {
  if (!root || !r || !r.secret) return;
  const cp = root.querySelector("[data-secret-copy]");
  if (cp) cp.onclick = ev => { ev.stopPropagation(); copyText((r.var_names || []).join("\n"), t("varNamesCopied")); };
  const rv = root.querySelector("[data-secret-reveal]");
  if (rv) rv.onclick = ev => {
    ev.stopPropagation();
    confirmModal(t("revealConfirmTitle"), t("revealConfirmBody") + " " + baseName(path),
      t("reveal"), async () => { revealedSecrets.add(path); if (rerender) await rerender(); }, false);
  };
}

/* ---- build folder sizes ---- */
const buildSizeCache = new Map();   // folderPath -> Map(name -> size)
const buildSizePending = new Set();
function buildSizeOf(e) {
  if (!e || !e.is_dir) return null;
  const parent = parentPath(e.path);
  const map = parent && buildSizeCache.get(parent);
  return map && map.has(e.name) ? map.get(e.name) : null;
}
const buildChip = e => {
  const size = buildSizeOf(e);
  return size == null ? "" : `<span class="build-chip" title="${esc(e.name)} · ${esc(fmtSize(size))}">${esc(fmtSize(size))}</span>`;
};
function patchBuildBadges() {
  document.querySelectorAll("[data-path]").forEach(el => {
    const e = entryByPath.get(el.dataset.path);
    if (!e || !e.is_dir) return;
    const size = buildSizeOf(e);
    let chip = el.querySelector(":scope .build-chip");
    if (size == null) { if (chip) chip.remove(); return; }
    if (!chip) {
      chip = document.createElement("span");
      chip.className = "build-chip";
      const host = el.querySelector(".cell-name") || el;
      host.appendChild(chip);
    }
    chip.textContent = fmtSize(size);
    chip.title = e.name + " · " + fmtSize(size);
  });
}
async function fetchBuildSizes(folder) {
  if (!folder || buildSizePending.has(folder)) return;
  buildSizePending.add(folder);
  try {
    const rows = await invoke("build_folder_sizes", { path: folder }) || [];
    const map = new Map(rows.map(r => [r.name, r.size]));
    const old = buildSizeCache.get(folder);
    buildSizeCache.set(folder, map);
    const changed = !old || old.size !== map.size ||
      [...map].some(([k, v]) => old.get(k) !== v);
    if (changed && !document.querySelector(".rename-input")) {
      patchBuildBadges();
      const d = detailCache;
      if (d && d.is_dir && parentPath(d.path) === folder && map.has(d.name) && cfg.details && !gitOpen)
        renderDetails();
    }
  } catch { /* backend without build support: no badges */ }
  finally { buildSizePending.delete(folder); }
}
async function cleanBuildDialog(root) {
  root = root || activeFolder() || home.home;
  const m = showModal(`<h3>${esc(t("cleanBuildTitle"))}</h3>
    <p class="body">${esc(root)}</p>
    <div id="clean-list" style="margin-top:14px"><span class="spinner"></span> ${esc(t("calculating"))}</div>
    <div class="actions"><span id="clean-total" style="margin-right:auto;color:var(--muted)"></span>
    <button class="btn" id="clean-cancel">${esc(t("cancel"))}</button>
    <button class="btn danger" id="clean-go" disabled>${esc(t("moveTrash"))}</button></div>`, true);
  m.querySelector("#clean-cancel").onclick = hideModal;
  let rows = [];
  try { rows = await invoke("build_folders", { path: root, showHidden: cfg.showHidden }) || []; }
  catch (e) { m.querySelector("#clean-list").innerHTML = `<p class="body">${esc(String(e && e.message || e))}</p>`; return; }
  const listEl = m.querySelector("#clean-list");
  if (!rows.length) { listEl.innerHTML = `<p class="body">${esc(t("noBuildFolders"))}</p>`; return; }
  listEl.innerHTML = `<div class="finder-list">` + rows.map((r, i) => `
    <label class="check-row"><input type="checkbox" data-clean="${i}" ${r.tracked ? "disabled" : "checked"}>
      <span class="f-path" title="${esc(r.path)}">${esc(r.name)}${r.tracked ? ` <span class="tracked-lbl">${esc(t("trackedByGit"))}</span>` : ""}</span>
      <span class="f-meta">${esc(fmtSize(r.size))}</span></label>`).join("") + `</div>`;
  const update = () => {
    const sel = [...listEl.querySelectorAll("[data-clean]:checked")].map(c => rows[+c.dataset.clean]);
    const total = sel.reduce((s, r) => s + (r.size || 0), 0);
    m.querySelector("#clean-total").textContent = sel.length
      ? `${t("totalSelected")}: ${fmtSize(total)} (${sel.length})` : "";
    m.querySelector("#clean-go").disabled = !sel.length;
    return sel;
  };
  listEl.querySelectorAll("[data-clean]").forEach(c => c.onchange = update);
  update();
  m.querySelector("#clean-go").onclick = async () => {
    const sel = update(); if (!sel.length) return;
    const paths = sel.map(r => r.path);
    hideModal();
    try {
      const res = await invoke("trash_paths", { paths });
      if (Array.isArray(res) && res.length && res[0].trashed) {
        const trashed = res.map(r => r.trashed);
        pushUndo(t("cleanBuild") + " " + paths.length + " " + t("items"),
          async () => { await invoke("restore_trash", { paths: trashed }); });
      }
      toast(paths.length + " " + t("movedToTrashMany") + " · " + fmtSize(sel.reduce((s, r) => s + (r.size || 0), 0)));
      buildSizeCache.delete(root);
      await refreshBoth();
    } catch (e) { errToast(e); }
  };
}

/* ---- git panel ---- */
let gitOpen = false;
let gitState = { status: null, path: null, branches: [], log: [], tab: "changes",
  diff: null, commitMsg: "", busy: false, output: "", token: 0, logLoading: false };
const gitFolder = () => (activePane === 2 && pane2Enabled()) ? cfg.pane2.path
  : view.kind === "folder" ? view.path : null;
async function refreshGit() {
  const folder = gitFolder();
  const token = ++gitState.token;
  if (!folder) { gitState.status = null; gitState.path = null; renderGitButton(); return; }
  try {
    const st = await invoke("git_status", { path: folder });
    if (token !== gitState.token) return;
    gitState.status = st || null; gitState.path = folder;
    if (!st) { gitState.branches = []; gitState.log = []; }
    else if (gitOpen) {
      try { gitState.branches = await invoke("git_branches", { path: st.root || folder }) || []; } catch {}
      if (gitState.tab === "log") {
        try { gitState.log = await invoke("git_log", { path: st.root || folder, limit: 30 }) || []; } catch {}
      }
    }
  } catch (e) {
    if (token !== gitState.token) return;
    gitState.status = null; gitState.path = folder;
    if (gitOpen) gitState.output = String(e && e.message || e);
  }
  renderGitButton();
  if (gitOpen) renderGitPanel();
}
function renderGitButton() {
  const btn = $("git-btn"); if (!btn) return;
  const st = gitState.status;
  btn.style.display = st ? "" : "none";
  btn.classList.toggle("active", gitOpen);
  const n = st && st.changes ? st.changes.length : 0;
  btn.innerHTML = ico("branch", 19) + (n ? `<span class="git-count">${n > 99 ? "99+" : n}</span>` : "");
  btn.title = t("gitPanel") + (st ? " · " + (st.branch || "") : "") + " (Ctrl+Shift+G)";
}
function toggleGitPanel(force) {
  const next = force !== undefined ? force : !gitOpen;
  if (next && !gitState.status) { toast(t("noGitRepo")); refreshGit(); return; }
  gitOpen = next;
  renderAll();
  if (gitOpen) { renderGitPanel(); refreshGit(); }
}
const gitRoot = () => (gitState.status && gitState.status.root) || gitState.path || gitFolder();
async function gitOp(fn, refreshFiles = false) {
  if (gitState.busy) return;
  gitState.busy = true; renderGitPanel();
  try {
    const out = await fn();
    if (typeof out === "string" && out.trim()) { gitState.output = out.trim(); toast(out.trim().split("\n")[0].slice(0, 140)); }
  } catch (e) {
    gitState.output = String(e && e.message || e);
    errToast(e);
  } finally {
    gitState.busy = false;
    if (refreshFiles) { await refreshBoth(); await refreshGit(); } else await refreshGit();
    renderGitPanel();
  }
}
function diffHTML(text) {
  return String(text || "").split("\n").map(line => {
    let cls = "diff-ctx";
    if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("diff ") ||
        line.startsWith("index ") || line.startsWith("commit ") || line.startsWith("Author:") ||
        line.startsWith("Date:")) cls = "diff-head";
    else if (line.startsWith("@@")) cls = "diff-hunk";
    else if (line.startsWith("+")) cls = "diff-add";
    else if (line.startsWith("-")) cls = "diff-del";
    return `<div class="${cls}">${esc(line) || " "}</div>`;
  }).join("");
}
function gitChangeRow(c, group) {
  const letter = group === "untracked" ? "?" : group === "staged" ? c.index_status : c.worktree_status;
  const cls = letter === "?" ? "st-untracked" : letter === "D" ? "st-del" : letter === "A" ? "st-add" : "st-mod";
  const staged = group === "staged";
  return `<div class="git-row" data-git-file="${esc(c.path)}" data-git-staged="${staged ? 1 : 0}" title="${esc(c.path)}">
    <span class="git-letter ${cls}">${esc(letter || "M")}</span>
    <span class="git-file"><span class="git-fname">${esc(baseName(c.path))}</span>
      <span class="git-fpath">${esc(c.orig_path ? c.orig_path + " → " + c.path : c.path)}</span></span>
    ${group === "staged"
      ? `<button class="git-act" data-git-unstage="${esc(c.path)}" title="${esc(t("unstage"))}">−</button>`
      : `<button class="git-act" data-git-stage="${esc(c.path)}" title="${esc(t("stage"))}">+</button>`}
    ${group === "unstaged" ? `<button class="git-act danger" data-git-discard="${esc(c.path)}" title="${esc(t("discard"))}">${ico("trash", 13)}</button>` : ""}
  </div>`;
}
function renderGitPanel() {
  const panel = $("git-panel"); if (!panel) return;
  panel.classList.toggle("hidden", !gitOpen);
  if (!gitOpen) return;
  const msgEl = panel.querySelector("#git-commit-msg");
  if (msgEl) gitState.commitMsg = msgEl.value;
  const st = gitState.status;
  if (!st) {
    panel.innerHTML = `<div class="head"><h3>${esc(t("gitPanel"))}</h3>
      <button class="icon-btn" id="git-close">${ico("x", 16)}</button></div>
      <p class="git-empty">${esc(t("noGitRepo"))}</p>
      ${gitState.output ? `<pre class="git-output">${esc(gitState.output)}</pre>` : ""}`;
    panel.querySelector("#git-close").onclick = () => toggleGitPanel(false);
    return;
  }
  const changes = st.changes || [];
  const staged = changes.filter(c => c.index_status && c.index_status !== " " && c.index_status !== "?");
  const unstaged = changes.filter(c => c.worktree_status && c.worktree_status !== " " && c.worktree_status !== "?");
  const untracked = changes.filter(c => c.index_status === "?" || c.worktree_status === "?");
  const ahead = st.ahead ? ` ↑${st.ahead}` : "", behind = st.behind ? ` ↓${st.behind}` : "";
  const branchOpts = (gitState.branches.length ? gitState.branches : [{ name: st.branch, current: true }])
    .map(b => `<option value="${esc(b.name)}" ${b.current || b.name === st.branch ? "selected" : ""}>${esc(b.name)}</option>`).join("");
  const identity = (st.user_name || st.user_email)
    ? `${esc(st.user_name || "")}${st.user_email ? " &lt;" + esc(st.user_email) + "&gt;" : ""}` : "";
  const group = (label, list, kind) => list.length
    ? `<div class="git-group">${esc(label)} (${list.length})</div>` + list.map(c => gitChangeRow(c, kind)).join("") : "";
  panel.innerHTML = `
    <div class="head"><h3>${ico("branch", 16)} ${esc(t("gitPanel"))}</h3>
      <span><button class="icon-btn" id="git-refresh" title="${esc(t("refresh"))}">${ico("refresh", 15)}</button>
      <button class="icon-btn" id="git-close" title="${esc(t("close"))}">${ico("x", 16)}</button></span></div>
    <div class="git-branch-row">
      <select id="git-branch" title="${esc(t("gitBranch"))}">${branchOpts}</select>
      <button class="mini-btn" id="git-new-branch" title="${esc(t("newBranch"))}">${ico("plus", 13)}</button>
      <span class="git-ahead" title="${esc(st.upstream || "")}">${esc((st.upstream || "") + ahead + behind)}</span>
    </div>
    <div class="git-sync-row">
      <button class="head-btn" id="git-pull" ${gitState.busy ? "disabled" : ""}>${gitState.busy ? `<span class="spinner"></span> ` : ""}${esc(t("pull"))}</button>
      <button class="head-btn" id="git-push" ${gitState.busy ? "disabled" : ""}>${esc(t("push"))}</button>
      <button class="head-btn" id="git-stage-all" ${gitState.busy || !(unstaged.length || untracked.length) ? "disabled" : ""}>${esc(t("stageAll"))}</button>
    </div>
    <div class="git-tabs">
      <button data-git-tab="changes" class="${gitState.tab === "changes" ? "active" : ""}">${esc(t("gitChanges"))}${changes.length ? " (" + changes.length + ")" : ""}</button>
      <button data-git-tab="log" class="${gitState.tab === "log" ? "active" : ""}">${esc(t("gitLog"))}</button>
    </div>
    <div class="git-scroll">
    ${gitState.tab === "log"
      ? (gitState.log.length ? gitState.log.map(c => `
          <button class="git-commit-row" data-git-show="${esc(c.hash)}" title="${esc(c.hash)}">
            <span class="git-short">${esc(c.short || String(c.hash).slice(0, 7))}</span>
            <span class="git-subject">${esc(c.subject)}</span>
            <span class="git-cmeta">${esc(c.author || "")} · ${esc(c.relative || "")}</span></button>`).join("")
        : gitState.logLoading
          ? `<p class="git-empty"><span class="spinner"></span> ${esc(t("loading"))}</p>`
          : `<p class="git-empty">${esc(t("nothingHere"))}</p>`)
      : (changes.length
          ? group(t("staged"), staged, "staged") + group(t("unstaged"), unstaged, "unstaged") +
            group(t("untracked"), untracked, "untracked")
          : `<p class="git-empty">${esc(t("noChanges"))}</p>`)}
    ${gitState.diff ? `<div class="git-diff-head"><span title="${esc(gitState.diff.title)}">${esc(gitState.diff.title)}</span>
        <button class="icon-btn" id="git-diff-close">${ico("x", 13)}</button></div>
      <div class="git-diff">${diffHTML(gitState.diff.text)}</div>` : ""}
    ${gitState.output ? `<pre class="git-output">${esc(gitState.output)}</pre>` : ""}
    </div>
    <div class="git-commit-box">
      ${identity ? `<div class="git-identity">${identity}</div>`
        : `<div class="warn-box" style="margin:0 0 8px">${esc(t("noGitIdentity"))}</div>`}
      <textarea id="git-commit-msg" rows="2" placeholder="${esc(t("commitMessage"))}">${esc(gitState.commitMsg)}</textarea>
      <button class="btn primary" id="git-commit" ${gitState.busy || !staged.length || !gitState.commitMsg.trim() ? "disabled" : ""}>${esc(t("commit"))}${staged.length ? " (" + staged.length + ")" : ""}</button>
    </div>`;
  panel.querySelector("#git-close").onclick = () => toggleGitPanel(false);
  panel.querySelector("#git-refresh").onclick = () => refreshGit();
  panel.querySelector("#git-branch").onchange = e => {
    const branch = e.target.value;
    if (branch && branch !== st.branch)
      gitOp(() => invoke("git_checkout", { path: gitRoot(), branch }), true);
  };
  panel.querySelector("#git-new-branch").onclick = () =>
    promptModal(t("newBranch"), t("branchName"), "", async name => {
      if (!name.trim()) throw new Error(t("nameEmpty"));
      await gitOp(() => invoke("git_create_branch", { path: gitRoot(), name: name.trim() }), true);
    }, t("create"));
  panel.querySelector("#git-pull").onclick = () => gitOp(() => invoke("git_pull", { path: gitRoot() }), true);
  panel.querySelector("#git-push").onclick = () => gitOp(() => invoke("git_push", { path: gitRoot() }));
  panel.querySelector("#git-stage-all").onclick = () => gitOp(() => invoke("git_stage_all", { path: gitRoot() }));
  panel.querySelectorAll("[data-git-tab]").forEach(b => b.onclick = async () => {
    gitState.tab = b.dataset.gitTab; gitState.diff = null;
    if (gitState.tab === "log") gitState.logLoading = true;
    renderGitPanel();
    if (gitState.tab === "log") {
      try { gitState.log = await invoke("git_log", { path: gitRoot(), limit: 30 }) || []; }
      catch (e) { gitState.output = String(e && e.message || e); }
      gitState.logLoading = false;
      renderGitPanel();
    }
  });
  panel.querySelectorAll("[data-git-stage]").forEach(b => b.onclick = ev => {
    ev.stopPropagation(); gitOp(() => invoke("git_stage", { path: gitRoot(), files: [b.dataset.gitStage] }));
  });
  panel.querySelectorAll("[data-git-unstage]").forEach(b => b.onclick = ev => {
    ev.stopPropagation(); gitOp(() => invoke("git_unstage", { path: gitRoot(), files: [b.dataset.gitUnstage] }));
  });
  panel.querySelectorAll("[data-git-discard]").forEach(b => b.onclick = ev => {
    ev.stopPropagation();
    const file = b.dataset.gitDiscard;
    confirmModal(t("discard") + "?", t("discardConfirm") + " " + file, t("discard"),
      () => gitOp(() => invoke("git_discard", { path: gitRoot(), file }), true));
  });
  panel.querySelectorAll("[data-git-file]").forEach(row => row.onclick = async () => {
    const file = row.dataset.gitFile, stagedDiff = row.dataset.gitStaged === "1";
    gitState.diff = { title: file, text: t("loading") }; renderGitPanel();
    try {
      const text = await invoke("git_diff", { path: gitRoot(), file, staged: stagedDiff });
      gitState.diff = { title: file + (stagedDiff ? " (" + t("staged") + ")" : ""), text: text || t("noChanges") };
    } catch (e) { gitState.diff = { title: file, text: String(e && e.message || e) }; }
    renderGitPanel();
  });
  panel.querySelectorAll("[data-git-show]").forEach(b => b.onclick = async () => {
    const hash = b.dataset.gitShow;
    gitState.diff = { title: hash.slice(0, 7), text: t("loading") }; renderGitPanel();
    try { gitState.diff = { title: hash.slice(0, 7), text: await invoke("git_show", { path: gitRoot(), hash }) }; }
    catch (e) { gitState.diff = { title: hash.slice(0, 7), text: String(e && e.message || e) }; }
    renderGitPanel();
  });
  const diffClose = panel.querySelector("#git-diff-close");
  if (diffClose) diffClose.onclick = () => { gitState.diff = null; renderGitPanel(); };
  const msg = panel.querySelector("#git-commit-msg");
  msg.oninput = () => {
    gitState.commitMsg = msg.value;
    panel.querySelector("#git-commit").disabled = gitState.busy || !staged.length || !msg.value.trim();
  };
  msg.onkeydown = e => e.stopPropagation();
  panel.querySelector("#git-commit").onclick = () => {
    const message = gitState.commitMsg.trim(); if (!message) return;
    gitOp(async () => {
      const out = await invoke("git_commit", { path: gitRoot(), message });
      gitState.commitMsg = "";
      return out || t("commitDone");
    }, true);
  };
}

/* ---- project detect + run / output ---- */
let projectState = null, projectToken = 0;
const runLogs = new Map();   // tabId -> {runId,lines:[{text,stream}],running,code,title,open}
const tabId = () => { const tab = tabs[activeTabIdx]; if (tab && !tab.id) tab.id = uid(); return tab ? tab.id : "tab"; };
async function detectProject() {
  const folder = view.kind === "folder" ? view.path : null;
  const token = ++projectToken;
  if (!folder) { projectState = null; renderProjectBar(); return; }
  try {
    const p = await invoke("detect_project", { path: folder });
    if (token !== projectToken) return;
    projectState = p || null;
  } catch { if (token === projectToken) projectState = null; }
  renderProjectBar();
}
function renderProjectBar() {
  const bar = $("project-bar"); if (!bar) return;
  const p = projectState;
  if (!p || view.kind !== "folder") { bar.classList.add("hidden"); bar.innerHTML = ""; return; }
  bar.classList.remove("hidden");
  const actions = p.actions || [];
  const primary = actions[0];
  const log = runLogs.get(tabId());
  bar.innerHTML = `
    <span class="project-chip" title="${esc(p.root || "")}">${ico("code", 13)} ${esc(p.label || p.kind || "")}</span>
    ${primary ? `<button class="head-btn project-run" id="project-run" title="${esc(primary.display || "")}">
      ${ico("play", 13)} ${esc(primary.label)}${log && log.running ? ` <span class="spinner"></span>` : ""}</button>` : ""}
    ${actions.length > 1 ? `<button class="head-btn" id="project-more" title="${esc(t("projectActions"))}">${ico("chevD", 14)}</button>` : ""}
    ${primary ? `<span class="project-display" title="${esc(primary.display || "")}">${esc(primary.display || "")}</span>` : ""}
    <button class="head-btn" id="output-toggle" title="${esc(t("output"))}">${ico("terminal", 14)} ${esc(t("output"))}</button>`;
  if (primary) bar.querySelector("#project-run").onclick = () => startRun(primary);
  const more = bar.querySelector("#project-more");
  if (more) more.onclick = ev => {
    ev.stopPropagation();
    const r = ev.currentTarget.getBoundingClientRect();
    showMenu(r.left, r.bottom + 4, actions.map(a => ({
      label: a.label + (a.display ? " — " + a.display : ""), icon: "play", action: () => startRun(a) })),
      { anchor: ev.currentTarget, event: ev });
  };
  bar.querySelector("#output-toggle").onclick = () => {
    const l = runLogs.get(tabId()) || { lines: [], running: false, code: null, title: "", open: false };
    l.open = !l.open; runLogs.set(tabId(), l); renderOutputPanel();
  };
}
async function startRun(action) {
  const p = projectState;
  if (!p || !action) { toast(t("noProject")); return; }
  const id = tabId();
  const existing = runLogs.get(id);
  if (existing && existing.running) { toast(t("alreadyRunning"), true); return; }
  const runId = id + "-" + Date.now();
  const log = { runId, lines: [], running: true, code: null,
    title: (action.display || action.label || ""), open: true };
  runLogs.set(id, log);
  renderOutputPanel(); renderProjectBar();
  try {
    await invoke("run_project_action", { path: p.root || view.path, actionId: action.id, runId });
  } catch (e) {
    if (log.running) { log.running = false; log.code = -1; }
    log.lines.push({ text: String(e && e.message || e), stream: "stderr" });
    renderOutputPanel(); renderProjectBar();
  }
}
const stripAnsi = s => String(s || "").replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\x1b\][^\x07]*\x07/g, "");
function renderOutputPanel() {
  const panel = $("output-panel"); if (!panel) return;
  const log = runLogs.get(tabId());
  if (!log || !log.open) { panel.classList.add("hidden"); return; }
  panel.classList.remove("hidden");
  const body = $("output-body");
  const wasBottom = !body || body.scrollHeight - body.scrollTop - body.clientHeight < 40;
  $("output-title").textContent = log.title || t("output");
  $("output-copy").textContent = t("copyLog");
  $("output-clear").textContent = t("clearLog");
  $("output-stop").textContent = t("stop");
  $("output-close").innerHTML = ico("x", 15);
  $("output-close").title = t("close");
  $("output-status").textContent = log.running ? t("running")
    : log.code != null ? t("exitCode") + " " + log.code : "";
  $("output-stop").disabled = !log.running;
  body.innerHTML = log.lines.length
    ? log.lines.map(l => `<div class="${l.stream === "stderr" ? "out-err" : ""}">${esc(l.text) || " "}</div>`).join("")
    : `<div class="out-dim">${esc(t("outputEmpty"))}</div>`;
  if (wasBottom) body.scrollTop = body.scrollHeight;
}
function initRunEvents() {
  try {
    const listen = window.__TAURI__.event.listen;
    listen("run-output", ev => {
      const p = ev.payload || {};
      for (const [id, log] of runLogs) {
        if (log.runId !== p.run_id) continue;
        stripAnsi(p.line).split("\n").forEach(text => log.lines.push({ text, stream: p.stream || "stdout" }));
        if (log.lines.length > 2000) log.lines = log.lines.slice(-2000);
        if (id === tabId() && log.open) renderOutputPanel();
        break;
      }
    });
    listen("run-exit", ev => {
      const p = ev.payload || {};
      for (const [id, log] of runLogs) {
        if (log.runId !== p.run_id) continue;
        log.running = false; log.code = p.code;
        if (id === tabId()) { renderOutputPanel(); renderProjectBar(); }
        break;
      }
    });
  } catch { /* events unavailable */ }
  const stop = $("output-stop"), clear = $("output-clear"), copy = $("output-copy"), close = $("output-close");
  if (stop) stop.onclick = async () => {
    const log = runLogs.get(tabId());
    if (log && log.running) { try { await invoke("stop_run", { runId: log.runId }); } catch (e) { errToast(e); } }
  };
  if (clear) clear.onclick = () => { const log = runLogs.get(tabId()); if (log) { log.lines = []; renderOutputPanel(); } };
  if (copy) copy.onclick = () => {
    const log = runLogs.get(tabId());
    if (log) copyText(log.lines.map(l => l.text).join("\n"), t("urlCopied"));
  };
  if (close) close.onclick = () => { const log = runLogs.get(tabId()); if (log) { log.open = false; renderOutputPanel(); } };
}

/* ---- code search ---- */
let codeSearchState = null;
function highlightText(text, query, caseSensitive) {
  const safe = esc(text);
  if (!query) return safe;
  try {
    const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), caseSensitive ? "g" : "gi");
    return safe.replace(re, m => `<mark>${m}</mark>`);
  } catch { return safe; }
}
function codeSearchDialog(root) {
  root = root || activeFolder() || home.home;
  codeSearchState = { root, running: false, token: 0, preset: null };
  const m = showModal(`<h3>${esc(t("codeSearchTitle"))}</h3>
    <p class="body">${esc(root)}</p>
    <div class="code-search-form">
      <input type="text" id="cs-query" placeholder="${esc(t("searchCodePlaceholder"))}" autocomplete="off" spellcheck="false">
      <button class="btn primary" id="cs-go">${esc(t("searchFiles"))}</button>
      <button class="btn" id="cs-cancel" style="display:none">${esc(t("cancelSearch"))}</button>
    </div>
    <div class="code-search-opts">
      <label class="toggle-lbl"><input type="checkbox" id="cs-case"> ${esc(t("caseSensitive"))}</label>
      <label class="toggle-lbl"><input type="checkbox" id="cs-word"> ${esc(t("wholeWord"))}</label>
      <label class="toggle-lbl"><input type="checkbox" id="cs-regex"> ${esc(t("regex"))}</label>
      <button class="chip" id="cs-preset">TODO / FIXME / HACK / XXX</button>
      <span id="cs-counts" style="color:var(--muted)"></span>
    </div>
    <div id="cs-results" class="cs-results"></div>
    <div class="actions"><button class="btn" id="cs-close">${esc(t("close"))}</button></div>`, true);
  const q = m.querySelector("#cs-query"), resultsEl = m.querySelector("#cs-results");
  const cancelBtn = m.querySelector("#cs-cancel");
  const stop = () => {
    if (codeSearchState) { codeSearchState.token++; codeSearchState.running = false; }
    invoke("cancel_code_search").catch(() => {});
    cancelBtn.style.display = "none";
  };
  const run = async preset => {
    const query = q.value.trim();
    if (!query && !preset) { q.focus(); return; }
    const token = ++codeSearchState.token;
    codeSearchState.running = true; codeSearchState.preset = preset || null;
    cancelBtn.style.display = "";
    m.querySelector("#cs-counts").textContent = "";
    resultsEl.innerHTML = `<p class="body"><span class="spinner"></span> ${esc(t("searchingCode"))}</p>`;
    try {
      const rows = await invoke("code_search", { path: root, query,
        caseSensitive: m.querySelector("#cs-case").checked,
        wholeWord: m.querySelector("#cs-word").checked,
        regex: m.querySelector("#cs-regex").checked,
        preset: preset || null, showHidden: cfg.showHidden }) || [];
      if (!codeSearchState || token !== codeSearchState.token) return;
      codeSearchState.running = false; cancelBtn.style.display = "none";
      if (preset) {
        const counts = { TODO: 0, FIXME: 0, HACK: 0, XXX: 0 };
        rows.forEach(r => { const mm = String(r.text || "").match(/\b(TODO|FIXME|HACK|XXX)\b/g);
          if (mm) mm.forEach(k => counts[k]++); });
        m.querySelector("#cs-counts").textContent =
          Object.entries(counts).map(([k, v]) => k + " " + v).join(" · ");
      }
      if (!rows.length) { resultsEl.innerHTML = `<p class="body">${esc(t("noCodeResults"))}</p>`; return; }
      const limit = 500, shown = rows.slice(0, limit);
      const groups = new Map();
      shown.forEach(r => { if (!groups.has(r.path)) groups.set(r.path, []); groups.get(r.path).push(r); });
      resultsEl.innerHTML =
        `<p class="body" style="margin-bottom:8px">${rows.length} ${esc(t("results"))}${rows.length > limit ? " · " + esc(t("limitedResults")) + " " + limit : ""}</p>` +
        [...groups.entries()].map(([path, list]) => `
          <div class="cs-group"><div class="cs-file" title="${esc(path)}">${esc(list[0].rel || path)}</div>
          ${list.map(r => `<button class="cs-row" data-cs-path="${esc(path)}">
            <span class="cs-line">${r.line}</span>
            <span class="cs-text">${preset
              ? esc(String(r.text || "").trim()).replace(/\b(TODO|FIXME|HACK|XXX)\b/g, "<mark>$1</mark>")
              : highlightText(String(r.text || "").trim(), query, m.querySelector("#cs-case").checked)}</span>
          </button>`).join("")}</div>`).join("");
      resultsEl.querySelectorAll("[data-cs-path]").forEach(b => b.onclick = () => {
        const path = b.dataset.csPath;
        if (!entryByPath.has(path))
          regEntries([{ name: baseName(path), path, is_dir: false, size: 0, modified: 0, ext: extOf(baseName(path)) }]);
        hideModal(); openQuickLook(path, 1);
      });
    } catch (e) {
      if (!codeSearchState || token !== codeSearchState.token) return;
      codeSearchState.running = false; cancelBtn.style.display = "none";
      resultsEl.innerHTML = `<p class="body" style="color:var(--danger)">${esc(String(e && e.message || e))}</p>`;
    }
  };
  m.querySelector("#cs-go").onclick = () => run(null);
  m.querySelector("#cs-preset").onclick = () => run("todo");
  cancelBtn.onclick = stop;
  m.querySelector("#cs-close").onclick = () => { stop(); hideModal(); };
  q.onkeydown = e => {
    e.stopPropagation();
    if (e.key === "Enter") run(null);
    else if (e.key === "Escape") { stop(); hideModal(); }
  };
  m.addEventListener("keydown", e => {
    if (e.key === "Escape") { stop(); hideModal(); }
    e.stopPropagation();
  });
  q.focus();
}

/* ---- smart folders ---- */
let smartLoading = false, smartToken = 0, smartCache = null, smartSearchOnly = false;
const smartById = id => (cfg.smartFolders || []).find(s => s.id === id);
function smartSpec(s) {
  const exts = Array.isArray(s.extensions) ? s.extensions
    : String(s.extensions || "").split(",").map(x => x.trim().replace(/^\./, "")).filter(Boolean);
  return { root: s.root || home.home, extensions: exts,
    category: s.category || null, keyword: s.keyword || "",
    content_keyword: s.contentKeyword || "",
    min_size: s.minSizeMB ? Math.round(s.minSizeMB * 1048576) : 0,
    modified_days: s.modifiedDays || 0,
    tag_paths: s.tag ? Object.keys(cfg.tags || {}).filter(p => (cfg.tags[p] || []).includes(s.tag)) : [],
    show_hidden: !!cfg.showHidden };
}
async function refreshSmart() {
  const s = smartById(view.smartId);
  if (!s) { entries = []; searchRaw = []; smartLoading = false; return; }
  if (smartSearchOnly && smartCache && smartCache.id === s.id) {
    smartSearchOnly = false;
    const q = searchQuery.toLowerCase();
    entries = q ? smartCache.entries.filter(e => e.name.toLowerCase().includes(q)) : [...smartCache.entries];
    searchRaw = entries; smartLoading = false;
    return;
  }
  smartSearchOnly = false;
  const token = ++smartToken;
  smartLoading = true;
  entries = []; searchRaw = [];
  renderAll(); updateStatus();
  try {
    const rows = await invoke("smart_folder_results", { spec: smartSpec(s) }) || [];
    if (token !== smartToken || view.kind !== "smart" || view.smartId !== s.id) return;
    entries = rows.map(e => ({ ...e, name: e.name || baseName(e.path),
      ext: e.ext || (e.is_dir ? "" : extOf(e.name || baseName(e.path))) }));
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      smartCache = { id: s.id, entries: [...entries] };
      entries = entries.filter(e => e.name.toLowerCase().includes(q));
    } else smartCache = { id: s.id, entries: [...entries] };
    searchRaw = entries;
  } catch (e) {
    if (token === smartToken) { errToast(e); entries = []; searchRaw = []; }
  } finally {
    if (token === smartToken) smartLoading = false;
  }
}
function cancelSmart() {
  smartToken++; smartLoading = false;
  invoke("cancel_smart").catch(() => {});
  if (smartCache && view.kind === "smart" && smartCache.id === view.smartId) {
    entries = [...smartCache.entries]; searchRaw = entries; sortList(entries); regEntries(entries);
  }
  renderAll(); updateStatus();
}
function smartFolderDialog(existing) {
  const s = existing || { name: "", root: activeFolder() || home.home, extensions: [],
    category: "", keyword: "", contentKeyword: "", minSizeMB: 0, modifiedDays: 0, tag: "" };
  const cats = [["", t("anyCategory")], ["folders", t("folders")], ["images", t("images")],
    ["documents", t("documentsC")], ["videos", t("videos")], ["audio", t("audio")], ["archives", t("archives")]];
  const field = (label, control) => `<div class="field"><label>${esc(label)}</label>${control}</div>`;
  const m = showModal(`<h3>${esc(existing ? t("editSmartFolder") : t("newSmartFolder"))}</h3>
    ${field(t("smartName"), `<input type="text" id="sf-name" value="${esc(s.name)}">`)}
    ${field(t("rootFolder"), `<input type="text" id="sf-root" value="${esc(s.root)}">`)}
    <div class="form-grid">
      ${field(t("extensions") + " (" + t("extensionsHint") + ")",
        `<input type="text" id="sf-ext" value="${esc((s.extensions || []).join(", "))}" placeholder="pdf, docx">`)}
      ${field(t("category"), `<select id="sf-cat">${cats.map(([v, l]) =>
        `<option value="${v}" ${v === (s.category || "") ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`)}
      ${field(t("keyword"), `<input type="text" id="sf-kw" value="${esc(s.keyword || "")}">`)}
      ${field(t("contentKeyword"), `<input type="text" id="sf-ckw" value="${esc(s.contentKeyword || "")}">`)}
      ${field(t("minSizeMB"), `<input type="number" id="sf-min" min="0" step="any" value="${s.minSizeMB || 0}">`)}
      ${field(t("modifiedDays"), `<input type="number" id="sf-days" min="0" step="1" value="${s.modifiedDays || 0}">`)}
    </div>
    ${field(t("tagOptional"), `<input type="text" id="sf-tag" value="${esc(s.tag || "")}">`)}
    <div class="err" id="sf-err"></div>
    <div class="actions"><button class="btn" id="sf-cancel">${esc(t("cancel"))}</button>
    <button class="btn primary" id="sf-save">${esc(t("save"))}</button></div>`, true);
  m.querySelector("#sf-cancel").onclick = hideModal;
  m.querySelector("#sf-save").onclick = () => {
    const val = id => m.querySelector(id).value.trim();
    const name = val("#sf-name"), root = val("#sf-root");
    const err = m.querySelector("#sf-err");
    if (!name || !root) { err.textContent = t("nameEmpty"); err.style.display = "block"; return; }
    const data = { id: existing ? existing.id : uid(), name, root,
      extensions: val("#sf-ext").split(",").map(x => x.trim().replace(/^\./, "").toLowerCase()).filter(Boolean),
      category: m.querySelector("#sf-cat").value, keyword: val("#sf-kw"),
      contentKeyword: val("#sf-ckw"), minSizeMB: Math.max(0, parseFloat(val("#sf-min")) || 0),
      modifiedDays: Math.max(0, parseInt(val("#sf-days"), 10) || 0), tag: val("#sf-tag") };
    cfg.smartFolders = cfg.smartFolders || [];
    if (existing) cfg.smartFolders = cfg.smartFolders.map(x => x.id === existing.id ? data : x);
    else cfg.smartFolders.push(data);
    saveCfg(); hideModal();
    smartCache = null;
    if (view.kind === "smart" && view.smartId === data.id) refresh(true); else renderSidebar();
  };
  m.querySelectorAll("input,select").forEach(el => el.addEventListener("keydown", e => e.stopPropagation()));
  m.querySelector("#sf-name").focus();
}

/* ---- automation ---- */
const automationSeen = new Map();       // ruleId|path -> {firstSeen,size,modified}
const automationProcessed = new Set();  // ruleId|path|size|modified
const automationBusy = new Set();
function ruleToBackend(r) {
  return { watch_dir: r.watchDir, extensions: r.extensions || [],
    name_contains: r.nameContains || "", min_size: Math.round((r.minSizeMB || 0) * 1048576),
    action: r.action, rename_pattern: r.renamePattern || "",
    dest_dir: r.destDir || "", tag: r.tag || "" };
}
function automationLoopError(r) {
  if ((r.action === "move" || r.action === "copy") && r.watchDir && r.destDir) {
    const w = r.watchDir.replace(/\/+$/, ""), d = r.destDir.replace(/\/+$/, "");
    if (d === w || d.startsWith(w + "/")) return t("destInsideWatch");
  }
  return null;
}
function processAutomationResults(rule, results, onlyPaths) {
  const now = Date.now();
  let logged = 0;
  (results || []).forEach(res => {
    if (onlyPaths && !onlyPaths.includes(res.path)) return;
    if (rule.action === "tag" && res.ok && rule.tag) {
      const target = res.result_path || res.path;
      cfg.tags[target] = [...new Set([...(cfg.tags[target] || []), rule.tag])];
    }
    cfg.automationLog = cfg.automationLog || [];
    cfg.automationLog.unshift({ id: uid(), time: now, ruleId: rule.id, ruleName: rule.name,
      path: res.path, action: res.action || rule.action, result_path: res.result_path || "",
      ok: !!res.ok, message: res.message || "", tag: rule.tag || "", undone: false });
    logged++;
  });
  cfg.automationLog = (cfg.automationLog || []).slice(0, 100);
  saveCfg();
  return logged;
}
async function automationRunNow(rule, reopenSettings) {
  const loopErr = automationLoopError(rule);
  if (loopErr) { toast(loopErr, true); return; }
  let paths = [];
  try { paths = await invoke("automation_preview", { rule: ruleToBackend(rule) }) || []; }
  catch (e) { errToast(e); return; }
  if (!paths.length) { toast(t("noMatchingFiles")); return; }
  const m = showModal(`<h3>${esc(t("previewFiles"))} — ${esc(rule.name)}</h3>
    <div class="conflict-list">${paths.map(p => esc(p)).join("<br>")}</div>
    <div class="actions"><button class="btn" id="auto-cancel">${esc(t("cancel"))}</button>
    <button class="btn primary" id="auto-apply">${esc(t("applyAutomation"))} (${paths.length})</button></div>`, true);
  m.querySelector("#auto-cancel").onclick = () => { hideModal(); if (reopenSettings) settingsDialog(); };
  m.querySelector("#auto-apply").onclick = async () => {
    hideModal();
    try {
      const results = await invoke("automation_apply", { rule: ruleToBackend(rule) }) || [];
      const n = processAutomationResults(rule, results);
      toast(t("automationDone") + ": " + n);
      await refreshBoth();
    } catch (e) { errToast(e); }
    if (reopenSettings) settingsDialog();
  };
}
async function automationUndo(entry) {
  try {
    if (entry.action === "tag") {
      const target = entry.result_path || entry.path;
      if (entry.tag) cfg.tags[target] = (cfg.tags[target] || []).filter(x => x !== entry.tag);
    } else if (entry.result_path) {
      if (entry.action === "copy") {
        let originalExists = false;
        try { originalExists = (await invoke("stat_paths", { paths: [entry.path] }) || []).length > 0; } catch {}
        if (originalExists) await invoke("trash_paths", { paths: [entry.result_path] });
        else await invoke("move_paths", { paths: [entry.result_path], destDir: parentPath(entry.path) });
      } else if (entry.action === "rename" && parentPath(entry.result_path) === parentPath(entry.path)) {
        await invoke("rename_path", { path: entry.result_path, newName: baseName(entry.path) });
      } else {
        const destDir = parentPath(entry.path);
        await invoke("move_paths", { paths: [entry.result_path], destDir });
        if (baseName(entry.result_path) !== baseName(entry.path))
          await invoke("rename_path", { path: joinPath(destDir, baseName(entry.result_path)), newName: baseName(entry.path) });
      }
    }
    entry.undone = true; saveCfg();
    toast(t("undone") + ": " + baseName(entry.path));
    await refreshBoth();
    if (document.querySelector("#automation-section")) settingsDialog();
  } catch (e) { errToast(e); }
}
function automationRuleDialog(existing) {
  const r = existing || { name: "", enabled: false, watchDir: home.downloads, extensions: [],
    nameContains: "", minSizeMB: 0, action: "move", destDir: home.documents, tag: "", renamePattern: "" };
  const field = (label, control) => `<div class="field"><label>${esc(label)}</label>${control}</div>`;
  const actions = [["move", t("moveAction")], ["copy", t("copyAction")],
    ["rename", t("renameAction")], ["tag", t("tagAction")]];
  const m = showModal(`<h3>${esc(existing ? t("editRule") : t("addRule"))}</h3>
    ${field(t("ruleName"), `<input type="text" id="ar-name" value="${esc(r.name)}">`)}
    ${field(t("watchDir"), `<input type="text" id="ar-watch" value="${esc(r.watchDir || "")}">`)}
    <div class="form-grid">
      ${field(t("extensions") + " (" + t("extensionsHint") + ")",
        `<input type="text" id="ar-ext" value="${esc((r.extensions || []).join(", "))}">`)}
      ${field(t("nameContains"), `<input type="text" id="ar-contains" value="${esc(r.nameContains || "")}">`)}
      ${field(t("minSizeMB"), `<input type="number" id="ar-min" min="0" step="any" value="${r.minSizeMB || 0}">`)}
      ${field(t("action"), `<select id="ar-action">${actions.map(([v, l]) =>
        `<option value="${v}" ${v === r.action ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`)}
      ${field(t("destDir"), `<input type="text" id="ar-dest" value="${esc(r.destDir || "")}">`)}
      ${field(t("tagOptional"), `<input type="text" id="ar-tag" value="${esc(r.tag || "")}">`)}
    </div>
    ${field(t("renamePattern"), `<input type="text" id="ar-pattern" value="${esc(r.renamePattern || "")}" placeholder="{name}_{n}">`)}
    <label class="toggle-lbl"><input type="checkbox" id="ar-enabled" ${r.enabled ? "checked" : ""}> ${esc(t("enabled"))}</label>
    <div class="err" id="ar-err"></div>
    <div class="actions"><button class="btn" id="ar-cancel">${esc(t("cancel"))}</button>
    <button class="btn primary" id="ar-save">${esc(t("save"))}</button></div>`, true);
  m.querySelector("#ar-cancel").onclick = () => { hideModal(); settingsDialog(); };
  m.querySelector("#ar-save").onclick = () => {
    const val = id => m.querySelector(id).value.trim();
    const data = { id: existing ? existing.id : uid(), name: val("#ar-name") || t("automation"),
      enabled: m.querySelector("#ar-enabled").checked, watchDir: val("#ar-watch"),
      extensions: val("#ar-ext").split(",").map(x => x.trim().replace(/^\./, "").toLowerCase()).filter(Boolean),
      nameContains: val("#ar-contains"), minSizeMB: Math.max(0, parseFloat(val("#ar-min")) || 0),
      action: m.querySelector("#ar-action").value, destDir: val("#ar-dest"),
      tag: val("#ar-tag"), renamePattern: val("#ar-pattern") };
    const err = m.querySelector("#ar-err");
    const loopErr = automationLoopError(data);
    if (!data.watchDir || loopErr) {
      err.textContent = loopErr || t("nameEmpty"); err.style.display = "block"; return;
    }
    cfg.automationRules = cfg.automationRules || [];
    if (existing) cfg.automationRules = cfg.automationRules.map(x => x.id === existing.id ? data : x);
    else cfg.automationRules.push(data);
    saveCfg(); syncAutomationTimer(); hideModal(); settingsDialog();
  };
  m.querySelectorAll("input,select").forEach(el => el.addEventListener("keydown", e => e.stopPropagation()));
}
function renderAutomationSettings(m) {
  const host = m.querySelector("#automation-section");
  if (!host) return;
  const rules = cfg.automationRules || [], log = cfg.automationLog || [];
  host.innerHTML = `
    <div class="set-row"><div class="s-lbl"><b>${esc(t("automation"))}</b>
      <small>${esc(t("automationSub"))}</small></div>
      <button class="btn" id="auto-add">${esc(t("addRule"))}</button></div>
    ${rules.length ? rules.map((r, i) => `
      <div class="auto-rule">
        <label class="toggle-lbl"><input type="checkbox" data-auto-toggle="${i}" ${r.enabled ? "checked" : ""}></label>
        <span class="auto-rule-main"><b>${esc(r.name)}</b>
          <small>${esc(r.watchDir)} → ${esc(r.action)}${r.destDir ? " " + esc(r.destDir) : ""}${r.tag ? " #" + esc(r.tag) : ""}</small></span>
        <button class="mini-btn" data-auto-run="${i}">${esc(t("runNow"))}</button>
        <button class="mini-btn" data-auto-edit="${i}">${esc(t("edit"))}</button>
        <button class="mini-btn" data-auto-del="${i}">${esc(t("deleteWord"))}</button>
      </div>`).join("") : `<p class="body">${esc(t("automationEmpty"))}</p>`}
    <div class="set-row"><div class="s-lbl"><b>${esc(t("automationLog"))}</b></div></div>
    ${log.length ? `<div class="auto-log">` + log.slice(0, 30).map((e, i) => `
      <div class="auto-log-row">
        <span class="auto-log-main" title="${esc(e.path)} → ${esc(e.result_path || "")}">
          ${e.ok ? "✓" : "✗"} ${esc(e.ruleName || "")} · ${esc(baseName(e.path))} · ${esc(e.action)}
          <small>${new Date(e.time).toLocaleString()}${e.message ? " · " + esc(e.message) : ""}</small></span>
        ${e.ok && !e.undone ? `<button class="mini-btn" data-auto-undo="${i}">${esc(t("undoEntry"))}</button>` : ""}
      </div>`).join("") + `</div>` : `<p class="body">${esc(t("logEmpty"))}</p>`}`;
  host.querySelector("#auto-add").onclick = () => automationRuleDialog(null);
  host.querySelectorAll("[data-auto-toggle]").forEach(c => c.onchange = () => {
    rules[+c.dataset.autoToggle].enabled = c.checked; saveCfg(); syncAutomationTimer();
  });
  host.querySelectorAll("[data-auto-run]").forEach(b => b.onclick = () => automationRunNow(rules[+b.dataset.autoRun], true));
  host.querySelectorAll("[data-auto-edit]").forEach(b => b.onclick = () => automationRuleDialog(rules[+b.dataset.autoEdit]));
  host.querySelectorAll("[data-auto-del]").forEach(b => b.onclick = () => {
    cfg.automationRules.splice(+b.dataset.autoDel, 1); saveCfg(); syncAutomationTimer(); settingsDialog();
  });
  host.querySelectorAll("[data-auto-undo]").forEach(b => b.onclick = () => automationUndo(log[+b.dataset.autoUndo]));
}
/* Interval automation hanya hidup bila ada rule enabled; tanpa rule aktif
   tidak ada timer yang bangun tiap 10 dtk. Run now manual tidak butuh timer. */
let automationTimer = null;
function syncAutomationTimer() {
  const on = (cfg.automationRules || []).some(r => r.enabled);
  if (on && !automationTimer)
    automationTimer = setInterval(() => { if (!document.hidden) automationTick(); }, 10000);
  else if (!on && automationTimer) { clearInterval(automationTimer); automationTimer = null; }
}
async function automationTick() {
  if (!home || modalOpen() || ql.open) return;
  const rules = (cfg.automationRules || []).filter(r => r.enabled);
  for (const rule of rules) {
    if (automationBusy.has(rule.id)) continue;
    if (automationLoopError(rule)) continue;
    automationBusy.add(rule.id);
    try {
      const paths = await invoke("automation_preview", { rule: ruleToBackend(rule) }) || [];
      const now = Date.now();
      const present = new Set(paths.map(p => rule.id + "|" + p));
      [...automationSeen.keys()].forEach(k => {
        if (k.startsWith(rule.id + "|") && !present.has(k)) automationSeen.delete(k);
      });
      if (!paths.length) continue;
      const stats = await invoke("stat_paths", { paths }) || [];
      const byPath = new Map(stats.map(e => [e.path, e]));
      const eligible = [];
      paths.forEach(p => {
        const st = byPath.get(p); if (!st) return;
        const key = rule.id + "|" + p;
        const seen = automationSeen.get(key);
        if (!seen) { automationSeen.set(key, { firstSeen: now, size: st.size, modified: st.modified }); return; }
        if (seen.size !== st.size || seen.modified !== st.modified) {
          automationSeen.set(key, { firstSeen: now, size: st.size, modified: st.modified }); return;
        }
        const processedKey = rule.id + "|" + p + "|" + st.size + "|" + st.modified;
        if (now - seen.firstSeen >= 5000 && !automationProcessed.has(processedKey))
          eligible.push({ path: p, processedKey });
      });
      for (const item of eligible) {
        /* Narrow the rule to this file so already-processed files that
           still match (copy/tag) are not applied again. */
        const narrowed = { ...rule, nameContains: baseName(item.path) };
        const results = await invoke("automation_apply", { rule: ruleToBackend(narrowed) }) || [];
        automationProcessed.add(item.processedKey);
        automationSeen.delete(rule.id + "|" + item.path);
        const n = processAutomationResults(rule, results, [item.path]);
        if (n) toast(t("automationDone") + ": " + baseName(item.path));
      }
      if (eligible.length) await refreshBoth();
    } catch { /* rule errors stay silent in polling; Run now surfaces them */ }
    finally { automationBusy.delete(rule.id); }
  }
}
function ensureV13Cfg() {
  cfg.smartFolders = cfg.smartFolders || [];
  cfg.automationRules = cfg.automationRules || [];
  cfg.automationLog = cfg.automationLog || [];
  let seeded = false;
  if (home && !cfg.smartSeeded) {
    cfg.smartSeeded = true; seeded = true;
    cfg.smartFolders.push(
      { id: uid(), name: "PDFs", root: home.home, extensions: ["pdf"], category: "",
        keyword: "", contentKeyword: "", minSizeMB: 0, modifiedDays: 0, tag: "" },
      { id: uid(), name: t("videosThisWeek"), root: home.home, extensions: [], category: "videos",
        keyword: "", contentKeyword: "", minSizeMB: 0, modifiedDays: 7, tag: "" },
      { id: uid(), name: t("filesOver500"), root: home.home, extensions: [], category: "",
        keyword: "", contentKeyword: "", minSizeMB: 500, modifiedDays: 0, tag: "" });
  }
  if (home && !cfg.automationSeeded) {
    cfg.automationSeeded = true; seeded = true;
    cfg.automationRules.push({ id: uid(), name: t("downloadsRule"), enabled: false,
      watchDir: home.downloads, extensions: ["pdf"], nameContains: "", minSizeMB: 0,
      action: "move", destDir: home.documents, tag: "", renamePattern: "" });
  }
  if (seeded) saveCfg();
}
let v13Timer = null;
function scheduleV13(token) {
  clearTimeout(v13Timer);
  const run = () => {
    if (token !== undefined && token !== navToken) return; // sudah pindah folder
    refreshGit();
    detectProject();
    if (view.kind === "folder" && !searchQuery) fetchBuildSizes(view.path);
    if (view.kind === "smart") { const sf = smartById(view.smartId); if (sf) fetchBuildSizes(sf.root); }
    if (pane2Enabled() && cfg.pane2.path) fetchBuildSizes(cfg.pane2.path);
  };
  // Sesudah paint pertama folder baru, bukan 60ms yang bisa menabrak frame
  // render: double rAF + jeda longgar; idle callback bila tersedia.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    v13Timer = setTimeout(run, 150);
  }));
}
function renderV13Chrome() {
  renderGitButton();
  renderProjectBar();
  renderOutputPanel();
  const gp = $("git-panel");
  if (gp) gp.classList.toggle("hidden", !gitOpen);
  if (gitOpen) $("details").classList.add("hidden");
  const db = $("details-btn"); if (db) db.classList.toggle("active", !!cfg.details && !gitOpen);
}

/* Target dari luar (argumen CLI, xdg-open, D-Bus FileManager1
   ShowFolders/ShowItems/ShowItemProperties, invocation kedua).
   Backend mengantrekan aksi; frontend mengambilnya lewat
   take_pending_targets — event "open-targets" hanya penanda bangun. */
let openTargetsBusy = false;
async function applyOpenActions(actions, errors) {
  for (const e of errors || []) {
    const label = e.reason === "remote-host" ? t("openRemote")
      : e.reason === "unsupported-uri" ? t("openUnsupported") : t("openMissing");
    toast(label + ": " + e.input, true);
  }
  if (!actions || !actions.length) return;
  syncTab();
  const firstIdx = tabs.length;
  for (const a of actions) {
    const v = a.kind === "archive"
      ? { kind: "archive", path: a.path, cwd: "", origin: parentPath(a.path) || home.home }
      : { kind: "folder", path: a.path };
    const tab = blankTab(v);
    tab.selected = a.select || [];
    tab.anchor = (a.select || [])[0] || null;
    tabs.push(tab);
    if (a.kind === "archive") touchRecent(a.path);
  }
  await loadTab(firstIdx);
  const first = actions[0];
  if (first.select && first.select.length) scrollToEntry(first.select[0], 1);
  if (first.properties) await propertiesDialog(first.properties);
}
async function drainOpenTargets() {
  if (openTargetsBusy) return;
  openTargetsBusy = true;
  try {
    const pending = await invoke("take_pending_targets").catch(() => null);
    if (pending) await applyOpenActions(pending.actions, pending.errors);
  } finally { openTargetsBusy = false; }
}

/* ---------------- portal FileChooser picker (v1.5.0) ----------------
   Dialog Open/Save untuk aplikasi lain lewat xdg-desktop-portal.
   Backend mengantrekan PickerRequest; frontend menampilkannya sebagai
   modal picker dan menjawab lewat picker_respond. Esc = batal
   (response 1), Enter = konfirmasi. */
function pickerFilterMatch(filter, e) {
  if (!filter || !filter.patterns || !filter.patterns.length) return true;
  return filter.patterns.some(([kind, pat]) => {
    if (kind === 1) { // MIME
      if (pat.endsWith("/*")) return (e.mime || "").startsWith(pat.slice(0, -1));
      return e.mime === pat;
    }
    return globMatch(pat, e.name);
  });
}
function pickerAcceptLabel(req) {
  const raw = (req.accept_label || "").replace(/_/g, "");
  if (raw) return raw;
  if (req.kind === "save" || req.kind === "save-files") return t("save");
  if (req.directory) return t("pickerChooseFolder");
  return t("pickerSelect");
}
async function drainPicker() {
  if (pickerState) return;
  const req = await invoke("take_picker_request").catch(() => null);
  if (req) showPicker(req);
}
function initPicker() {
  if (window.__TAURI__ && window.__TAURI__.event) {
    window.__TAURI__.event.listen("picker-request", () => drainPicker());
    window.__TAURI__.event.listen("picker-cancelled", ev => {
      if (pickerState && pickerState.req.id === ev.payload) {
        pickerState = null;
        hideModal();
        drainPicker();
      }
    });
  }
  drainPicker();
}
function showPicker(req) {
  let dir = req.current_folder || home.home;
  let name = req.current_name || "";
  if (req.current_file) {
    dir = parentPath(req.current_file) || dir;
    if (!name) name = baseName(req.current_file);
  }
  const filterIdx = Math.max(0, (req.filters || []).findIndex(f =>
    req.current_filter && f.name === req.current_filter.name));
  pickerState = { req, dir, entries: [], selected: new Set(), filterIdx,
                  showAll: false, query: "", name, confirm: null,
                  viewMode: cfg.defaultView === "list" ? "list" : "grid",
                  history: [], virtual: null, pathEdit: false,
                  choiceValues: (req.choices || []).map(c => c.initial) };
  // Judul jendela khas picker: window-rule compositor (niri open-floating)
  // mencocokkan judul ini, jendela utama Grove tetap "Grove" tiled.
  try {
    window.__TAURI__?.window?.getCurrentWindow?.()
      ?.setTitle("Grove — " + (req.title || pickerAcceptLabel(req)));
  } catch {}
  renderPicker();
  pickerLoad(dir, false);
}
async function pickerLoad(dir, push = true) {
  const st = pickerState;
  if (!st) return;
  let entries;
  try {
    entries = await invoke("list_dir", { path: dir, showHidden: !!cfg.showHidden });
  } catch {
    if (dir !== home.home) return pickerLoad(home.home, push);
    entries = [];
  }
  if (pickerState !== st) return;
  if (push && (st.virtual || st.dir !== dir))
    st.history.push({ dir: st.dir, virtual: st.virtual });
  st.virtual = null;
  st.dir = dir;
  st.query = "";
  st.entries = regEntries(entries.slice().sort((a, b) =>
    (b.is_dir - a.is_dir) || a.name.localeCompare(b.name)));
  st.selected = new Set([...st.selected].filter(p => parentPath(p) === dir));
  renderPicker();
}
async function pickerLoadVirtual(kind) {
  const st = pickerState;
  if (!st) return;
  const paths = (kind === "recent" ? cfg.recent : cfg.starred) || [];
  let entries = [];
  try { entries = await invoke("stat_paths", { paths }); } catch {}
  if (pickerState !== st) return;
  if (st.virtual !== kind) st.history.push({ dir: st.dir, virtual: st.virtual });
  st.virtual = kind;
  st.query = "";
  st.entries = regEntries(entries || []);
  st.selected = new Set([...st.selected].filter(p =>
    st.entries.some(e => e.path === p)));
  renderPicker();
}
function pickerBack() {
  const st = pickerState;
  const prev = st && st.history.pop();
  if (!prev) return;
  if (prev.virtual) {
    const keep = st.history;
    pickerLoadVirtual(prev.virtual).then(() => { if (pickerState) pickerState.history = keep; });
  } else {
    const keep = st.history;
    pickerLoad(prev.dir, false).then(() => { if (pickerState) pickerState.history = keep; });
  }
}
function pickerSelectable(e) {
  const st = pickerState, req = st.req;
  if (req.kind === "save-files") return false;
  if (req.directory) return e.is_dir;
  if (e.is_dir) return false;
  if (req.kind === "save") return true;
  const filter = (req.filters || [])[st.filterIdx];
  return st.showAll || pickerFilterMatch(filter, e);
}
function pickerChoicesHTML(req) {
  const values = pickerState.choiceValues || [];
  return (req.choices || []).map((c, i) => {
    if (!c.options || !c.options.length)
      return `<label class="picker-choice"><input type="checkbox" data-choice="${i}"
        ${values[i] === "true" ? "checked" : ""}> ${esc(c.label)}</label>`;
    return `<label class="picker-choice">${esc(c.label)}
      <select data-choice="${i}">${c.options.map(([v, l]) =>
        `<option value="${esc(v)}" ${v === values[i] ? "selected" : ""}>${esc(l)}</option>`).join("")}
      </select></label>`;
  }).join("");
}
function pickerThumb(e) {
  if (e.is_dir) return folderSVG(e.name, 88);
  if (needsThumb(e)) return thumbSlotHTML(e, "card");
  if (isImage(e)) return previewImgHTML(e.path, e.ext);
  return docSVG(e, 54);
}
function pickerVisibleEntries() {
  const st = pickerState;
  return st.entries.filter(e =>
    !st.query || e.name.toLowerCase().includes(st.query.toLowerCase()));
}
function pickerCrumbsHTML() {
  const st = pickerState;
  if (st.virtual)
    return `<span class="crumb last">${esc(t(st.virtual))}</span>`;
  const parts = st.dir.split("/").filter(Boolean);
  // Breadcrumb ringkas: sisakan 2 segmen terakhir agar nama folder
  // saat ini selalu terbaca di jendela dialog yang sempit.
  const start = Math.max(0, parts.length - 2);
  const crumbs = [];
  if (start > 0) crumbs.push(`<span class="crumb-sep" title="${esc(st.dir)}">…</span>`);
  let acc = start ? "/" + parts.slice(0, start).join("/") : "";
  if (!start)
    crumbs.push(`<button class="crumb" data-crumb="/">${ico("disk", 15)}<span>${esc(t("localDisk"))}</span></button>`);
  parts.slice(start).forEach((part, j) => {
    acc += "/" + part;
    const last = start + j === parts.length - 1;
    crumbs.push(`<span class="crumb-sep">${ico("chevR", 13)}</span>
      <button class="crumb ${last ? "last" : ""}" data-crumb="${esc(acc)}" title="${esc(acc)}"><span>${esc(part)}</span></button>`);
  });
  return crumbs.join("");
}
function pickerSidebarHTML() {
  const st = pickerState;
  const item = (icon, label, active, attrs) =>
    `<button class="side-item ${active ? "active" : ""}" ${attrs}>${ico(icon, 19)}<span class="lbl">${esc(label)}</span></button>`;
  const place = (icon, label, p) => p
    ? item(icon, label, !st.virtual && st.dir === p, `data-place="${esc(p)}" title="${esc(p)}"`) : "";
  let h = `<div class="brand"><div class="logo">${leafLogo}</div><h1>Grove</h1></div>
    <div class="side-scroll">
    <div class="side-label">${esc(t("library"))}</div>`;
  h += place("home", t("home"), home.home);
  h += item("clock", t("recent"), st.virtual === "recent", `data-virtual="recent"`);
  h += item("star", t("starred"), st.virtual === "starred", `data-virtual="starred"`);
  h += `<div class="side-label">${esc(t("favorites"))}</div>`;
  h += place("folder", t("projects"), home.projects);
  h += place("download", t("downloads"), home.downloads);
  h += place("doc", t("documents"), home.documents);
  h += place("image", t("pictures"), home.pictures);
  h += place("music", t("music"), home.music);
  (cfg.bookmarks || []).forEach(b => { h += place("bookmark", b.name, b.path); });
  h += `<div class="side-label">${esc(t("locations"))}</div>`;
  h += place("disk", t("localDisk"), "/");
  drives.forEach((d, i) => {
    h += `<button class="side-item drive-item ${d.mountpoint && !st.virtual && st.dir === d.mountpoint ? "active" : ""} ${d.mountpoint ? "" : "drive-unmounted"}"
      data-drive="${i}" title="${esc(driveTitle(d))}">${ico("disk", 19)}
      <span class="lbl">${esc(d.name)}</span>
      <span class="drive-dot ${d.mountpoint ? "on" : ""}"></span>
      <span class="drive-sub">${esc(driveSub(d))}</span></button>`;
  });
  (home.mounts || [])
    .filter(m => !drives.some(d => d.mountpoint === m.path))
    .forEach(m => { h += place("disk", m.name, m.path); });
  h += `</div>`;
  if (home.total) {
    const pct = Math.min(100, Math.round((home.used || 0) / home.total * 100));
    h += `<div id="storage" class="picker-storage"><div class="row">${ico("disk", 17)}
      <span>${esc(t("storage"))}</span><span class="pct">${pct}%</span></div>
      <div class="bar"><div class="fill" style="width:${pct}%"></div></div>
      <div class="sub">${esc(fmtSize(home.used))} ${esc(t("usedOf"))} ${esc(fmtSize(home.total))}</div></div>`;
  }
  return h;
}
function renderPicker() {
  const st = pickerState;
  if (!st) return;
  const req = st.req;
  const filter = (req.filters || [])[st.filterIdx];
  const visible = pickerVisibleEntries();
  const dimOf = e => !e.is_dir && req.kind === "open" && !req.directory &&
    filter && !st.showAll && !pickerFilterMatch(filter, e);
  const attrs = e => `data-path="${esc(e.path)}" data-dir="${e.is_dir ? 1 : 0}"
    data-sel="${pickerSelectable(e) ? 1 : 0}" title="${esc(e.name)}"`;
  let content;
  if (!visible.length) {
    content = `<div class="picker-empty">${folderSVG("", 92)}
      <h3>${esc(t(st.query ? "noMatches" : "emptyFolder"))}</h3></div>`;
  } else if (st.viewMode === "grid") {
    content = `<div class="grid picker-grid">${visible.map(e => `
      <button class="card picker-row ${st.selected.has(e.path) ? "selected" : ""} ${dimOf(e) ? "dim" : ""}" ${attrs(e)}>
        <span class="thumb">${pickerThumb(e)}${linkBadge(e)}</span>
        <span class="name">${esc(e.name)}</span>
        <span class="meta">${esc(entryMeta(e))}</span>
        ${gitChip(e)}
      </button>`).join("")}</div>`;
  } else {
    content = `<table class="list picker-table"><thead><tr>
      <th style="width:46%">${esc(t("sortName"))}</th><th style="width:22%">${esc(t("sortModified"))}</th>
      <th style="width:17%">${esc(t("sortType"))}</th><th style="width:15%">${esc(t("sortSize"))}</th></tr></thead>
      <tbody>${visible.map(e => `
      <tr class="picker-row ${st.selected.has(e.path) ? "selected" : ""} ${dimOf(e) ? "dim" : ""}" ${attrs(e)}>
        <td class="name"><span class="cell-name">${cellIconHTML(e)}<span class="nm">${esc(e.name)}</span>${gitChip(e)}</span></td>
        <td>${esc(fmtDate(e.modified))}</td><td>${esc(typeLabel(e))}</td>
        <td>${e.is_dir ? "—" : esc(fmtSize(e.size))}</td></tr>`).join("")}</tbody></table>`;
  }
  const folders = visible.filter(e => e.is_dir).length;
  const selNames = [...st.selected].map(baseName);
  const statusRight = selNames.length
    ? `${selNames.length} ${esc(t("selected"))}: ${esc(selNames.slice(0, 3).join(", "))}${selNames.length > 3 ? "…" : ""}`
    : esc(st.virtual ? t(st.virtual) : st.dir);
  const saveFilesNote = req.kind === "save-files"
    ? `<div class="picker-note">${esc(t("pickerSavingFiles"))}: ${req.files.map(esc).join(", ")}</div>` : "";
  const o = $("overlay");
  o.innerHTML = `<div class="picker-shell picker-modal">
    <aside class="picker-side">${pickerSidebarHTML()}</aside>
    <div class="picker-main">
      <div class="picker-topbar">
        <button class="nav-btn" id="picker-back" title="${esc(t("back"))} (Alt+Left)" ${st.history.length ? "" : "disabled"}>${ico("chevL", 18)}</button>
        <button class="nav-btn" id="picker-up" title="${esc(t("up"))} (Backspace)">${ico("chevU", 18)}</button>
        <div class="vdiv"></div>
        ${st.pathEdit
          ? `<input type="text" id="picker-path-input" value="${esc(st.dir)}" spellcheck="false">`
          : `<nav id="breadcrumb" class="picker-path" title="${esc(st.dir)}">${pickerCrumbsHTML()}</nav>`}
        <div id="search-box" class="picker-search">${ico("search", 16)}
          <input type="text" id="picker-search" placeholder="${esc(t("searchFiles"))}"
            value="${esc(st.query)}"></div>
        <div class="segmented">
          <button id="picker-view-grid" class="${st.viewMode === "grid" ? "active" : ""}" title="${esc(t("gridView"))}">${ico("grid", 17)}</button>
          <button id="picker-view-list" class="${st.viewMode === "list" ? "active" : ""}" title="${esc(t("listView"))}">${ico("list", 17)}</button>
        </div>
      </div>
      <div class="picker-head">
        <div><h2>${esc(req.title || pickerAcceptLabel(req))}</h2>
        <div class="sub">${req.app_id ? esc(req.app_id) + " · " : ""}${esc(st.virtual ? t(st.virtual) : baseName(st.dir))}</div></div>
      </div>
      <div class="picker-content" id="picker-list">${content}</div>
      ${saveFilesNote}
      ${req.kind === "save" ? `<div class="picker-name-row"><label>${esc(t("pickerFileName"))}</label>
        <input type="text" id="picker-name" value="${esc(st.name)}"></div>` : ""}
      ${st.confirm ? `<div class="picker-confirm">${esc(st.confirm)}
        <button class="btn danger" id="picker-replace">${esc(t("replace"))}</button>
        <button class="btn" id="picker-keep">${esc(t("cancel"))}</button></div>` : ""}
      <div class="err" id="picker-err"></div>
      <div class="picker-statusbar">
        <span>${visible.length} ${esc(t("items"))} · ${folders} ${esc(t(folders === 1 ? "folderOne" : "folderMany"))}</span>
        <span class="right">${statusRight}</span>
      </div>
      <div class="picker-foot">
        <div class="picker-choices">${pickerChoicesHTML(req)}</div>
        ${(req.filters || []).length ? `<select id="picker-filter">
          ${req.filters.map((f, i) => `<option value="${i}" ${i === st.filterIdx ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
          </select>
          <label class="picker-choice"><input type="checkbox" id="picker-showall"
            ${st.showAll ? "checked" : ""}> ${esc(t("pickerShowAll"))}</label>` : ""}
        <button class="btn" id="picker-cancel">${esc(t("cancel"))}</button>
        <button class="btn primary" id="picker-accept">${esc(pickerAcceptLabel(req))}</button>
      </div>
    </div>
  </div>`;
  o.classList.add("show");
  o.onclick = null; // klik luar tidak membatalkan dialog portal
  const m = o.querySelector(".picker-shell");
  m.querySelector("#picker-back").onclick = () => pickerBack();
  m.querySelector("#picker-up").onclick = () => {
    const parent = parentPath(st.dir);
    if (parent && parent !== st.dir) pickerLoad(parent);
  };
  m.querySelectorAll("[data-place]").forEach(b =>
    b.onclick = () => pickerLoad(b.dataset.place));
  m.querySelectorAll("[data-drive]").forEach(b =>
    b.onclick = async () => {
      const d = drives[+b.dataset.drive];
      if (!d) return;
      if (d.mountpoint) { pickerLoad(d.mountpoint); return; }
      const errEl = m.querySelector("#picker-err");
      if (errEl) errEl.textContent = `${t("mounting")} ${d.name}`;
      try {
        const mp = await invoke("mount_drive", { device: d.device });
        await refreshDrives(false);
        pickerLoad(mp);
      } catch (err) {
        if (errEl) errEl.textContent = String(err);
        refreshDrives(false).then(() => renderPicker());
      }
    });
  m.querySelectorAll("[data-virtual]").forEach(b =>
    b.onclick = () => pickerLoadVirtual(b.dataset.virtual));
  m.querySelectorAll("[data-crumb]").forEach(b =>
    b.onclick = () => pickerLoad(b.dataset.crumb));
  m.querySelector("#picker-view-grid").onclick = () => { st.viewMode = "grid"; renderPicker(); };
  m.querySelector("#picker-view-list").onclick = () => { st.viewMode = "list"; renderPicker(); };
  const search = m.querySelector("#picker-search");
  search.oninput = () => { st.query = search.value; renderPicker();
    const s2 = document.querySelector("#picker-search");
    if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); } };
  const pathInput = m.querySelector("#picker-path-input");
  if (pathInput) {
    pathInput.focus(); pathInput.select();
    pathInput.onkeydown = e => {
      if (e.key === "Enter") {
        e.preventDefault();
        const target = pathInput.value.trim().replace(/^file:\/\//, "");
        st.pathEdit = false;
        if (target) pickerLoad(target); else renderPicker();
      } else if (e.key === "Escape") {
        e.preventDefault(); e.stopPropagation();
        st.pathEdit = false; renderPicker();
      }
    };
    pathInput.onblur = () => { if (st.pathEdit) { st.pathEdit = false; renderPicker(); } };
  }
  const nameInput = m.querySelector("#picker-name");
  if (nameInput) {
    nameInput.oninput = () => { st.name = nameInput.value; };
    if (!st.name) nameInput.focus();
  }
  const filterSel = m.querySelector("#picker-filter");
  if (filterSel) filterSel.onchange = () => { st.filterIdx = +filterSel.value; renderPicker(); };
  m.querySelectorAll("[data-choice]").forEach(el => {
    el.onchange = () => {
      st.choiceValues[+el.dataset.choice] =
        el.type === "checkbox" ? String(el.checked) : el.value;
    };
  });
  const showAll = m.querySelector("#picker-showall");
  if (showAll) showAll.onchange = () => { st.showAll = showAll.checked; renderPicker(); };
  m.querySelectorAll(".picker-row").forEach(row => {
    row.onclick = ev => pickerRowClick(row, ev);
    row.ondblclick = () => pickerRowActivate(row);
  });
  m.querySelector("#picker-cancel").onclick = () => pickerAnswer(1, []);
  m.querySelector("#picker-accept").onclick = () => pickerAccept(false);
  const replace = m.querySelector("#picker-replace");
  if (replace) replace.onclick = () => pickerAccept(true);
  const keep = m.querySelector("#picker-keep");
  if (keep) keep.onclick = () => { st.confirm = null; renderPicker(); };
  scanThumbs(m.querySelector("#picker-list"));
}
function pickerRowClick(row, ev) {
  const st = pickerState, req = st.req;
  const path = row.dataset.path, isDir = row.dataset.dir === "1";
  if (req.kind === "save" && !isDir) {
    st.name = baseName(path);
    st.selected = new Set([path]);
    renderPicker();
    return;
  }
  if (row.dataset.sel !== "1") {
    if (!isDir) return;
    if (req.directory) { /* folder terpilih di bawah */ }
    else return;
  }
  if (req.multiple && (ev.ctrlKey || ev.metaKey)) {
    st.selected.has(path) ? st.selected.delete(path) : st.selected.add(path);
  } else if (req.multiple && ev.shiftKey && st.anchor) {
    const paths = st.entries.filter(pickerSelectable).map(e => e.path);
    const a = paths.indexOf(st.anchor), b = paths.indexOf(path);
    if (a >= 0 && b >= 0)
      paths.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(p => st.selected.add(p));
  } else {
    st.selected = new Set([path]);
  }
  st.anchor = path;
  renderPicker();
}
function pickerRowActivate(row) {
  const st = pickerState;
  if (row.dataset.dir === "1" && !(st.req.directory && st.selected.has(row.dataset.path)
      && st._lastDbl === row.dataset.path)) {
    // Double-click folder: masuk. Di mode directory, klik pertama
    // memilih; double-click berikutnya pada folder yang sama masuk,
    // tombol Pilih yang mengonfirmasi folder terpilih.
    pickerLoad(row.dataset.path);
    return;
  }
  if (row.dataset.sel === "1") {
    st.selected = new Set([row.dataset.path]);
    pickerAccept(false);
  }
}
function pickerError(msg) {
  const err = document.querySelector("#picker-err");
  if (err) { err.textContent = msg; err.style.display = "block"; }
}
function pickerChoices() {
  const st = pickerState;
  return (st.req.choices || []).map((c, i) =>
    [c.id, (st.choiceValues || [])[i] ?? c.initial]);
}
async function pickerAnswer(response, paths) {
  const st = pickerState;
  if (!st) return;
  const req = st.req;
  const answer = { id: req.id, response, paths,
    choices: response === 0 ? pickerChoices() : [],
    current_filter: response === 0 ? (req.filters || [])[st.filterIdx] || null : null };
  pickerState = null;
  hideModal();
  await invoke("picker_respond", { answer }).catch(() => {});
  drainPicker();
}
function pickerAccept(confirmed) {
  const st = pickerState, req = st.req;
  if (!st) return;
  if (req.kind === "save") {
    const name = (st.name || "").trim();
    if (!name || name.includes("/")) return pickerError(t("pickerNameRequired"));
    const target = (st.dir === "/" ? "" : st.dir) + "/" + name;
    const exists = st.entries.some(e => e.path === target);
    if (exists && !confirmed) {
      st.confirm = `${name} ${t("pickerOverwrite")}`;
      return renderPicker();
    }
    return pickerAnswer(0, [target]);
  }
  if (req.kind === "save-files") {
    const targets = req.files.map(n => (st.dir === "/" ? "" : st.dir) + "/" + n);
    const conflicts = targets.filter(p => st.entries.some(e => e.path === p));
    if (conflicts.length && !confirmed) {
      st.confirm = `${conflicts.length} ${t("pickerOverwriteMany")}`;
      return renderPicker();
    }
    return pickerAnswer(0, targets);
  }
  // open
  let paths = [...st.selected];
  if (!paths.length && req.directory) paths = [st.dir];
  if (!paths.length) return pickerError(t("pickerNoSelection"));
  pickerAnswer(0, paths);
}
function pickerKey(e) {
  const st = pickerState;
  const tag = document.activeElement?.tagName;
  const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  if (e.key === "Escape") {
    if (st.pathEdit) return; // ditangani input path sendiri
    e.preventDefault(); pickerAnswer(1, []); return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
    e.preventDefault(); st.pathEdit = true; renderPicker(); return;
  }
  if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); pickerBack(); return; }
  if (e.key === "Enter") {
    if (tag === "SELECT" || document.activeElement?.id === "picker-search"
        || document.activeElement?.id === "picker-path-input") return;
    e.preventDefault();
    pickerAccept(false);
    return;
  }
  if (inInput) return;
  if (e.key === "Backspace") {
    e.preventDefault();
    const parent = parentPath(st.dir);
    if (parent && parent !== st.dir) pickerLoad(parent);
    return;
  }
  const navKeys = ["ArrowDown","ArrowUp","ArrowLeft","ArrowRight","Home","End"];
  if (navKeys.includes(e.key)) {
    e.preventDefault();
    const rows = [...document.querySelectorAll(".picker-row")];
    if (!rows.length) return;
    let cols = 1;
    if (st.viewMode === "grid" && rows.length > 1) {
      const top = rows[0].offsetTop;
      cols = rows.filter(r => r.offsetTop === top).length || 1;
    }
    const cur = rows.findIndex(r => r.dataset.path === st.anchor)
      ?? rows.findIndex(r => st.selected.has(r.dataset.path));
    const curIdx = cur >= 0 ? cur : rows.findIndex(r => st.selected.has(r.dataset.path));
    let next;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = rows.length - 1;
    else if (curIdx < 0) next = 0;
    else if (e.key === "ArrowRight") next = curIdx + 1;
    else if (e.key === "ArrowLeft") next = curIdx - 1;
    else if (e.key === "ArrowDown") next = curIdx + cols;
    else next = curIdx - cols;
    next = Math.max(0, Math.min(rows.length - 1, next));
    const row = rows[next];
    if (row.dataset.sel === "1" || row.dataset.dir === "1") {
      if (st.req.kind === "save" && row.dataset.dir !== "1") st.name = baseName(row.dataset.path);
      st.selected = new Set([row.dataset.path]);
    }
    st.anchor = row.dataset.path;
    renderPicker();
    document.querySelector(`.picker-row[data-path="${CSS.escape(row.dataset.path)}"]`)
      ?.scrollIntoView({ block: "nearest" });
    return;
  }
  // Type-ahead: ketik huruf langsung mencari.
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    st.query = (st.query || "") + e.key;
    renderPicker();
    const s2 = document.querySelector("#picker-search");
    if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); }
  }
}

function initOpenTargets() {
  if (window.__TAURI__ && window.__TAURI__.event)
    window.__TAURI__.event.listen("open-targets", () => drainOpenTargets());
}

const PICKER_ONLY = IS_BROWSER && /[?&]picker=1/.test(location.search);
async function init() {
  try {
    const loaded = JSON.parse(await invoke("load_config"));
    cfg = { ...cfg, ...loaded,
      listCols: { ...cfg.listCols, ...(loaded.listCols || {}) },
      colWidths: { ...(loaded.colWidths || {}) },
      pane2: { ...cfg.pane2, ...(loaded.pane2 || {}) } };
  } catch {}
  if (!cfg.themeMode) cfg.themeMode = cfg.theme || "dark";   // migrate old cfg.theme
  if (cfg.pane2Width && !cfg.pane2.width) cfg.pane2.width = cfg.pane2Width;
  cfg.pane2Width = cfg.pane2.width || 420;
  if (!cfg.defaultView) cfg.defaultView = cfg.view || "grid";
  cfg.bookmarks = cfg.bookmarks || [];
  cfg.folderPrefs = cfg.folderPrefs || {};
  if (cfg.perFolder === undefined) cfg.perFolder = true;
  if (cfg.animations === undefined) cfg.animations = true;
  if (!VIEW_MODES.includes(cfg.view)) cfg.view = "grid";
  if (!VIEW_MODES.includes(cfg.defaultView)) cfg.defaultView = "grid";
  if (!ACCENTS[cfg.accent]) cfg.accent = "grove";
  if (!["compact", "comfortable"].includes(cfg.density)) cfg.density = "comfortable";
  applyTheme();
  home = await invoke("home_info");
  await refreshDrives(false);
  if (PICKER_ONLY) {
    document.body.classList.add("picker-only");
    initPicker();
    if (window.__TAURI__?.window?.getCurrentWindow) {
      window.__TAURI__.window.getCurrentWindow().onCloseRequested(async e => {
        if (pickerState) { e.preventDefault(); await pickerAnswer(1, []); }
      }).catch(() => {});
    }
    return;
  }
  ensureV13Cfg();
  initStatic();
  initRunEvents();
  syncAutomationTimer();
  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { if (cfg.themeMode === "system") { applyTheme(); renderAll(); } };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
  }
  initTransferEvents();
  refreshNetwork(false);
  if (cfg.restoreTabs && Array.isArray(cfg.tabs) && cfg.tabs.length) {
    tabs = cfg.tabs.map(tab => ({ ...blankTab(tab.view), ...tab }));
    activeTabIdx = Math.min(cfg.activeTab || 0, tabs.length - 1);
  } else {
    tabs = [blankTab({ kind:"folder", path: cfg.lastPath || home.projects })];
    activeTabIdx = 0;
  }
  initOpenTargets();
  await loadTab(activeTabIdx);
  await drainOpenTargets();
  refreshNetwork(true);
  if (pane2Enabled()) await refreshPane2();
  if (cfg.selectedPath && entries.some(e => e.path === cfg.selectedPath) && !selected.size)
    selectOnly(cfg.selectedPath);
  initDragDrop();
  initPolling(); initIdleTrim();
  if (cfg.mountOnStart) {
    // Pilihan eksplisit user di Settings; default OFF, tidak pernah
    // mount diam-diam. Hanya internal, removable tidak disentuh.
    (async () => {
      for (const d of drives.filter(x => !x.removable && !x.mountpoint)) {
        try { await invoke("mount_drive", { device: d.device }); }
        catch (err) { errToast(err); }
      }
      await refreshDrives(false);
      renderSidebar();
    })();
  }
}
/* Hook kecil untuk harness uji timer (tests/timer-harness.mjs). */
if (typeof window !== "undefined") window.__groveTest = {
  automationTimerOn: () => !!automationTimer,
  idleTimerOn: () => !!idleTimer,
  isIdleTrimmed: () => idleTrimmed,
  markActivity,
  picker: () => pickerState,
  pickerFilterMatch,
  globMatch,
};
if (IS_BROWSER) init().catch(showFatalError);
if (typeof module !== "undefined" && module.exports) {
  module.exports = { globMatch, bulkPreview, groupBucket, categoryOf, formatPerm,
                     permBits, fuzzyMatch, tagColor, mdToHtml, splitExt };
}
