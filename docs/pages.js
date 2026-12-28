// Frogmouth pages: one screen at a time instead of one long scroll. A tab bar under the header
// says what's on each page, with a count, and every old link (#sharing, #updates, #household…)
// still lands on the right page.
// The dashboard is the one place you look: a summary up top, then the detail folded into
// collapsible panels you expand in place. The other top-level pages are where you *do*
// things (policies, reports, your data, settings), styled to match.
const DASH_PANELS = [
  { id: "activity", title: "AI activity", secs: ["sec-live", "sec-tabs"], open: false },
  { id: "full", title: "Conversations", secs: ["sec-full"], open: false, needs: "full" },
  { id: "apps", title: "Apps and tools", secs: ["tiles", "sec-svc", "sec-mcp", "sec-local", "sec-ext", "sec-app", "sec-gone"], open: false },
  { id: "connectors", title: "Connectors", secs: ["sec-connectors"], open: false },
  { id: "household", title: "Computers", secs: ["household"], open: false, needs: "hub" },
];
const PAGES = [
  { id: "overview", label: "Dashboard", parts: ["scene", "home-pending", "home", "sec-check", "ov",
      "panel-activity", "panel-full", "panel-apps", "panel-connectors", "panel-household"] },
  { id: "blocks", label: "Policies and blocks", parts: ["sec-effect", "sec-policies", "sec-locks", "sec-changes", "blocks", "blocks-empty", "legend"] },
  { id: "reports", label: "Reports", parts: ["sec-reports"] },
  { id: "data", label: "Your data", parts: ["privacy-banner", "sharing", "sec-data"] },
  { id: "settings", label: "Settings", parts: ["settings-nav", "sec-names", "updates", "sec-rights", "sec-mfa", "sec-addon", "sec-uploads", "settings-two", "feedback"] },
];
// Old anchors/page-ids for the folded views now all land on the dashboard (and open their panel).
const ANCHOR_PAGE = { sharing: "data", "sec-data": "data", data: "data", settings: "settings", ports: "settings", updates: "settings", feedback: "settings",
  rights: "settings", "sec-rights": "settings", "sec-check": "overview", blocks: "blocks", "sec-addon": "settings",
  "sec-uploads": "settings", "sec-mfa": "settings", "sec-reports": "reports", "sec-policies": "blocks", "sec-effect": "blocks",
  // folded views → dashboard
  activity: "overview", "sec-live": "overview", "sec-tabs": "overview", full: "overview", conversations: "overview",
  "sec-full": "overview", apps: "overview", "sec-svc": "overview", "sec-mcp": "overview", "sec-local": "overview",
  "sec-ext": "overview", "sec-app": "overview", connectors: "overview", "sec-connectors": "overview", household: "overview" };
// An old anchor that lives inside a dashboard panel → which panel to open when we jump to it
const ANCHOR_PANEL = { activity: "activity", "sec-live": "activity", "sec-tabs": "activity", full: "full",
  conversations: "full", "sec-full": "full", apps: "apps", "sec-svc": "apps", "sec-mcp": "apps", "sec-local": "apps",
  "sec-ext": "apps", "sec-app": "apps", connectors: "connectors", "sec-connectors": "connectors", household: "household" };
let currentPage = "overview";

// Build the collapsible dashboard panels, moving each view's existing sections into them.
// Moving the DOM by id doesn't affect the render functions (they look up by id).
function buildDashPanels() {
  let after = document.getElementById("ov");
  for (const s of DASH_PANELS) {
    const panel = el("section", "card dashpanel" + (s.open ? " open" : ""));
    panel.id = "panel-" + s.id;
    const h = el("button", "dashpanel-h"); h.type = "button"; h.setAttribute("aria-expanded", String(!!s.open));
    h.append(el("span", "dashpanel-chev", "\u25B8"), el("span", "dashpanel-t", s.title), (() => { const c = el("span", "dashpanel-c"); c.id = "panelc-" + s.id; return c; })());
    const body = el("div", "dashpanel-b"); body.id = "panelb-" + s.id;
    for (const secId of s.secs) { const e = document.getElementById(secId); if (e) { e.style.display = ""; body.appendChild(e); } }
    h.addEventListener("click", () => { const open = panel.classList.toggle("open"); h.setAttribute("aria-expanded", String(open)); if (open) onPanelOpen(s.id); });
    panel.append(h, body);
    if (after && after.parentNode) { after.parentNode.insertBefore(panel, after.nextSibling); after = panel; }
    else document.getElementById("main").appendChild(panel);
  }
}

// Some folded views load their data lazily; kick their loader when their panel opens.
function onPanelOpen(id) {
  if (id === "connectors" && typeof loadConnectors === "function") loadConnectors();
  if (id === "full" && typeof loadFull === "function") loadFull();
}

// Expand a dashboard panel (and jump the dashboard into view), optionally running a follow-up
// (e.g. set a filter) once it's open. Replaces the old "navigate to that page" behaviour.
function openDash(panelId, after) {
  showPage("overview");
  const panel = document.getElementById("panel-" + panelId);
  if (panel) {
    const wasOpen = panel.classList.contains("open");
    panel.classList.add("open");
    const h = panel.querySelector(".dashpanel-h"); if (h) h.setAttribute("aria-expanded", "true");
    if (!wasOpen) onPanelOpen(panelId);
    setTimeout(() => panel.scrollIntoView({ block: "start" }), 60);
  }
  if (typeof after === "function") setTimeout(after, 90);
}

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
  const title = document.getElementById("topbar-title");
  if (title) title.textContent = (PAGES.find((p) => p.id === id) || {}).label || "";
  if (anchor && anchor !== id) {
    // If the anchor lives inside a folded dashboard panel, open that panel first.
    const panelId = ANCHOR_PANEL[anchor];
    if (panelId) { const pn = document.getElementById("panel-" + panelId); if (pn) { pn.classList.add("open"); const ph = pn.querySelector(".dashpanel-h"); if (ph) ph.setAttribute("aria-expanded", "true"); } }
    const t = document.getElementById(anchor) || document.getElementById("panel-" + (panelId || anchor));
    if (t) setTimeout(() => t.scrollIntoView({ block: "start" }), 50);
  } else {
    window.scrollTo(0, 0);
  }
  const want = "#" + (anchor || id);
  if (location.hash !== want) history.replaceState(null, "", want);
  // Re-run the Home render so hub-only adjustments (e.g. hiding the duplicate
  // map) apply immediately instead of flashing until the next refresh tick.
  if (id === "overview" && typeof renderHome === "function") renderHome();
}

function setTabCount(id, text, warn) {
  const val = text == null || text === "" ? "" : String(text);
  const c = document.getElementById("tabc-" + id);
  if (c) { c.textContent = val; c.className = "tc" + (warn ? " warn" : ""); }
  // The folded views feed their count straight to the dashboard panel header.
  const pc = document.getElementById("panelc-" + id);
  if (pc) { pc.textContent = val; pc.className = "dashpanel-c" + (warn ? " warn" : ""); }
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
  buildDashPanels();                 // fold the view sections into dashboard panels first
  fitMenu();
  window.addEventListener("resize", fitMenu);
  if (window.ResizeObserver && document.querySelector(".topbar")) new ResizeObserver(fitMenu).observe(document.querySelector(".topbar"));
  const bar = document.getElementById("pages");
  // Flat nav now that the views are folded into the dashboard: Dashboard + the action pages.
  const GROUP = {};
  // Little line icons for each page, so the sidebar reads at a glance
  const ICON = {
    overview: "M3 11 12 3l9 8M5 9.5V21h14V9.5", activity: "M3 12h4l3 8 4-16 3 8h4",
    full: "M4 5h16v11H8l-4 4z", apps: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    reports: "M7 3h7l4 4v14H7zM14 3v4h4M9 13h6M9 17h6", connectors: "M14 7l3-3 3 3-3 3M10 17l-3 3-3-3 3-3M8.5 15.5l7-7",
    blocks: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", household: "M3 5h18v11H3zM8 20h8M12 16v4",
    data: "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6",
    settings: "M12 9a3 3 0 100 6 3 3 0 000-6zM4 12l-1.5-1 1-3 1.8.3a7 7 0 011.6-1l.3-1.8h3l.3 1.8a7 7 0 011.6 1L15 7l1 3-1.5 1 1.5 1-1 3-1.8-.3a7 7 0 01-1.6 1L11 21H8l-.3-1.8",
    help: "M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 014.5 1.5c0 1.7-2 2-2 3.5M12 17h.01",
  };
  const navIcon = (id) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", "ptab-i");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", ICON[id] || ICON.overview);
    svg.appendChild(path);
    return svg;
  };
  const makeTab = (p) => {
    const a = document.createElement("a");
    a.href = "#" + p.id; a.id = "tab-" + p.id; a.className = "ptab";
    a.append(navIcon(p.id), el("span", "ptab-l", p.label));
    const c = document.createElement("span");
    c.id = "tabc-" + p.id; c.className = "tc";
    a.appendChild(c);
    a.addEventListener("click", (e) => { e.preventDefault(); showPage(p.id); });
    return a;
  };
  // Workspace card at the top of the sidebar (desktop): mark, name, and a live one-line stat
  const ws = el("div", "side-ws");
  ws.innerHTML = '<svg class="side-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="4" width="26" height="24" rx="7.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 12.4 Q16 7.4 24.5 12.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle class="logo-eye" cx="12" cy="16" r="3" fill="var(--accent)"/><circle class="logo-eye" cx="20" cy="16" r="3" fill="var(--accent)"/><path d="M12.3 21.4 L16 24.6 L19.7 21.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const wsText = el("div", "side-ws-t");
  wsText.append(el("div", "side-ws-n", "Frogmouth"), el("div", "side-ws-s small muted", "\u00a0"));
  ws.appendChild(wsText);
  bar.appendChild(ws);
  let collapsed = {};
  try { collapsed = JSON.parse(localStorage.getItem("fm-nav-collapsed") || "{}") || {}; } catch (e) { /* fine */ }
  let itemsBox = bar;                     // ungrouped tabs (Home) go straight in
  for (const p of PAGES) {
    if (p.id === "settings") continue;    // pinned at the bottom instead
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
    itemsBox.appendChild(makeTab(p));
  }
  // Pinned at the bottom: Settings and Help & feedback
  const bottom = el("div", "side-bottom");
  const settingsPage = PAGES.find((p) => p.id === "settings");
  if (settingsPage) bottom.appendChild(makeTab(settingsPage));
  const help = el("a", "ptab");
  help.href = "#settings";
  help.append(navIcon("help"), el("span", "ptab-l", "Help & feedback"));
  help.addEventListener("click", (e) => { e.preventDefault(); showPage("settings", "feedback"); });
  bottom.appendChild(help);
  bar.appendChild(bottom);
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
