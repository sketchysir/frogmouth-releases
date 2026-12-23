// Languages. English (Australian) is the original; other languages swap on-screen text for their
// translation as the dashboard draws it. Phrases not translated yet stay in English.
// Translations live in i18n/<code>.txt, one per line, in the same order as i18n-keys.json.
const FM_LANGS = [
  ["en", "English"], ["ar", "العربية"], ["cs", "Čeština"], ["de", "Deutsch"], ["el", "Ελληνικά"], ["es", "Español"],
  ["fil", "Filipino"], ["fr", "Français"], ["he", "עברית"], ["hi", "हिन्दी"], ["id", "Bahasa Indonesia"],
  ["it", "Italiano"], ["ja", "日本語"], ["ko", "한국어"], ["ms", "Bahasa Melayu"], ["nl", "Nederlands"],
  ["pl", "Polski"], ["pt", "Português"], ["ru", "Русский"], ["sv", "Svenska"], ["th", "ไทย"], ["tr", "Türkçe"],
  ["uk", "Українська"], ["vi", "Tiếng Việt"], ["zh-Hans", "中文（简体）"], ["zh-Hant", "中文（繁體）"],
];
let fmLang = "en";
try { fmLang = localStorage.getItem("fm-lang") || (navigator.language || "en").split("-")[0]; } catch (e) { /* fine */ }
if (navigator.language && /^zh-(TW|HK|Hant)/i.test(navigator.language) && !localStorage.getItem("fm-lang")) fmLang = "zh-Hant";
if (navigator.language && /^zh/i.test(navigator.language) && fmLang === "zh") fmLang = "zh-Hans";
if (!FM_LANGS.some(([c]) => c === fmLang)) fmLang = "en";

const fmDict = new Map();
let fmKeysSorted = [];
const FM_SKIP = new Set(["SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA", "INPUT", "OPTION"]);

function fmTr(text) {
  const t = text.trim();
  if (!t || !fmDict.size) return null;
  const hit = fmDict.get(t);
  if (hit) return text.replace(t, hit);
  // A phrase followed by a number or name ("Last full scan 4 min ago", "Sensors out of date on: x")
  for (const k of fmKeysSorted) {
    if (k.length < 10 && !k.endsWith(":")) continue;   // never swap a short word at the start of a sentence
    if (t.length > k.length && t.startsWith(k) && /[\s:·(0-9]/.test(t[k.length] || (k.endsWith(":") ? " " : ""))) {
      return text.replace(k, fmDict.get(k));
    }
  }
  return null;
}

let fmBusy = false;
function fmTranslate(root) {
  if (!fmDict.size || fmBusy) return;
  fmBusy = true;
  try {
    const walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || FM_SKIP.has(p.tagName) || p.closest("[translate=no], .cmd, .code, code, pre")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const todo = [];
    while (walker.nextNode()) todo.push(walker.currentNode);
    for (const n of todo) {
      if (n.__fmDone === n.nodeValue) continue;
      const out = fmTr(n.nodeValue);
      if (out !== null && out !== n.nodeValue) n.nodeValue = out;
      n.__fmDone = n.nodeValue;
    }
    for (const e of (root || document.body).querySelectorAll("[placeholder],[aria-label],[title],option")) {
      for (const attr of ["placeholder", "aria-label", "title"]) {
        const v = e.getAttribute(attr);
        if (!v || e.dataset["fm" + attr.replace("-", "")] === v) continue;
        const out = fmTr(v);
        if (out !== null) e.setAttribute(attr, out);
        e.dataset["fm" + attr.replace("-", "")] = e.getAttribute(attr);
      }
      if (e.tagName === "OPTION" && e.__fmDone !== e.textContent) {
        const out = fmTr(e.textContent);
        if (out !== null) e.textContent = out;
        e.__fmDone = e.textContent;
      }
    }
  } finally { fmBusy = false; }
}

let fmQueued = false;
function fmSchedule() {
  if (fmQueued) return;
  fmQueued = true;
  requestAnimationFrame(() => { fmQueued = false; fmTranslate(); });
}

async function fmLoad() {
  document.documentElement.lang = fmLang === "en" ? "en-AU" : fmLang;
  if (fmLang === "en") return;
  try {
    const base = (document.querySelector('script[src$="i18n.js"]') || {}).src || "i18n.js";
    const root = base.replace(/i18n\.js(\?.*)?$/, "");
    const [keys, text] = await Promise.all([
      fetch(root + "i18n-keys.json").then((r) => r.json()),
      fetch(root + "i18n/" + fmLang + ".txt").then((r) => r.ok ? r.text() : ""),
    ]);
    const lines = text.split("\n");
    keys.forEach((k, i) => { const v = (lines[i] || "").trim(); if (v) fmDict.set(k, v); });
    fmKeysSorted = [...fmDict.keys()].sort((a, b) => b.length - a.length);
  } catch (e) { return; }
  fmTranslate();
  new MutationObserver(() => { if (!fmBusy) fmSchedule(); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
}

function fmPicker() {
  const sel = document.getElementById("lang-select");
  if (!sel) return;
  sel.replaceChildren(...FM_LANGS.map(([c, n]) => { const o = document.createElement("option"); o.value = c; o.textContent = n; return o; }));
  sel.value = fmLang;
  sel.addEventListener("change", () => {
    try { localStorage.setItem("fm-lang", sel.value); } catch (e) { /* private window */ }
    fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang: sel.value }) }).catch(() => {});
    location.reload();
  });
}

document.addEventListener("DOMContentLoaded", () => { fmPicker(); fmLoad(); });
