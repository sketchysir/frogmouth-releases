// Frogmouth pages: one screen at a time instead of one long scroll. A tab bar under the header
// says what's on each page, with a count, and every old link (#sharing, #updates, #household…)
// still lands on the right page.
const PAGES = [
  { id: "overview", label: "Home", parts: ["scene", "home-pending", "home", "sec-check", "ov"] },
  { id: "activity", label: "AI activity", parts: ["sec-live", "sec-tabs"] },
  { id: "full", label: "Conversations", parts: ["sec-full"] },
  { id: "apps", label: "Apps and tools", parts: ["tiles", "sec-svc", "sec-mcp", "sec-local", "sec-ext", "sec-app", "sec-gone"] },
  { id: "reports", label: "Reports", parts: ["sec-reports"] },
  { id: "connectors", label: "Connectors", parts: ["sec-connectors"] },
  { id: "blocks", label: "Policies and blocks", parts: ["sec-effect", "sec-policies", "sec-locks", "sec-changes", "blocks", "blocks-empty", "legend"] },
  { id: "household", label: "Computers", parts: ["household"] },
  { id: "data", label: "Your data", parts: ["privacy-banner", "sharing", "sec-data"] },
  { id: "settings", label: "Settings", parts: ["sec-names", "updates", "sec-rights", "sec-mfa", "sec-addon", "sec-uploads", "settings-two", "feedback"] },
];
// Which page each old anchor lives on
const ANCHOR_PAGE = { sharing: "data", "sec-data": "data", data: "data", updates: "settings", feedback: "settings",
  rights: "settings", "sec-rights": "settings", household: "household", "sec-check": "overview", "sec-svc": "apps",
  "sec-mcp": "apps", "sec-local": "apps", "sec-ext": "apps", "sec-app": "apps", blocks: "blocks", "sec-live": "activity",
  "sec-full": "full", conversations: "full", "sec-tabs": "activity", "sec-addon": "settings", "sec-uploads": "settings", "sec-mfa": "settings", "sec-reports": "reports", "sec-connectors": "connectors", "sec-policies": "blocks", "sec-effect": "blocks" };
let currentPage = "overview";

function showPage(id, anchor) {
  if (!PAGES.some((p) => p.id === id)) id = "overview";
  currentPage = id;
  for (const p of PAGES) {
    for (const part of p.parts) {
      const e = document.getElementById(part);
      if (e) e.style.display = p.id === id ? "" : "none";
    }
    const tab = document.getElementById("tab-" + p.id);
    if (tab) tab.setAttribute("aria-current", p.id === id ? "page" : "false");
  }
  if (anchor && anchor !== id) {
    const t = document.getElementById(anchor);
    if (t) setTimeout(() => t.scrollIntoView({ block: "start" }), 50);
  } else {
    window.scrollTo(0, 0);
  }
  const want = "#" + (anchor || id);
  if (location.hash !== want) history.replaceState(null, "", want);
}

function setTabCount(id, text, warn) {
  const c = document.getElementById("tabc-" + id);
  if (!c) return;
  c.textContent = text == null || text === "" ? "" : String(text);
  c.className = "tc" + (warn ? " warn" : "");
}

function pageFromHash() {
  const h = location.hash.replace(/^#/, "");
  if (!h || h.startsWith("pc=")) return ["overview", null];
  if (PAGES.some((p) => p.id === h)) return [h, null];
  return [ANCHOR_PAGE[h] || "overview", h];
}

// The menu sits just below the header, however tall the header gets (it wraps on smaller windows)
function fitMenu() {
  const top = document.querySelector(".topbar");
  if (top) document.documentElement.style.setProperty("--topbar-h", Math.ceil(top.getBoundingClientRect().height) + "px");
}

document.addEventListener("DOMContentLoaded", () => {
  fitMenu();
  window.addEventListener("resize", fitMenu);
  if (window.ResizeObserver && document.querySelector(".topbar")) new ResizeObserver(fitMenu).observe(document.querySelector(".topbar"));
  const bar = document.getElementById("pages");
  const GROUP = { activity: ["See", "what AI is doing"], blocks: ["Control", "allow, block, lock down, update"], data: ["Manage", "your data and setup"] };
  let collapsed = {};
  try { collapsed = JSON.parse(localStorage.getItem("fm-nav-collapsed") || "{}") || {}; } catch (e) { /* fine */ }
  let itemsBox = bar;                     // ungrouped tabs (Home) go straight in
  for (const p of PAGES) {
    if (GROUP[p.id]) {
      const [label, cap] = GROUP[p.id];
      const grp = el("div", "pgrp");
      const hdr = el("button", "pgroup");
      hdr.type = "button";
      const isOpen = () => !collapsed[label];
      const txt = el("span", "pgroup-tc");
      txt.append(el("span", "pgroup-t", label), el("span", "pgroup-c", cap));
      hdr.append(el("span", "pgroup-chev", "▾"), txt);
      const items = el("div", "pgroup-items");
      const sync = () => { grp.classList.toggle("collapsed", !isOpen()); hdr.setAttribute("aria-expanded", String(isOpen())); };
      hdr.addEventListener("click", () => {
        collapsed[label] = isOpen();      // flip
        try { localStorage.setItem("fm-nav-collapsed", JSON.stringify(collapsed)); } catch (e) { /* fine */ }
        sync();
      });
      grp.append(hdr, items);
      sync();
      bar.appendChild(grp);
      itemsBox = items;
    }
    const a = document.createElement("a");
    a.href = "#" + p.id;
    a.id = "tab-" + p.id;
    a.className = "ptab";
    a.append(document.createTextNode(p.label));
    const c = document.createElement("span");
    c.id = "tabc-" + p.id;
    c.className = "tc";
    a.appendChild(c);
    a.addEventListener("click", (e) => { e.preventDefault(); showPage(p.id); });
    itemsBox.appendChild(a);
  }
  // Any in-page link to an old anchor switches page first
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href^='#']");
    if (!a || a.classList.contains("ptab")) return;
    const h = a.getAttribute("href").slice(1);
    if (ANCHOR_PAGE[h]) { e.preventDefault(); showPage(ANCHOR_PAGE[h], h); }
  });
  window.addEventListener("hashchange", () => { const [p, a] = pageFromHash(); if (p !== currentPage || a) showPage(p, a); });
  // A link to where the page already is doesn't change the address, so the browser does nothing.
  // Handle every in-page link here instead, so it always goes (and scrolls) where it says.
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return;
    const h = a.getAttribute("href").slice(1);
    if (!h) return;
    const [p, anc] = PAGES.some((x) => x.id === h) ? [h, null] : [ANCHOR_PAGE[h] || null, h];
    if (!p && !document.getElementById(h)) return;
    e.preventDefault();
    if (typeof closeExplore === "function" && document.getElementById("explore")?.classList.contains("open")) closeExplore();
    showPage(p || currentPage, anc);
  });
  const [p, a] = pageFromHash();
  showPage(p, a);
});
