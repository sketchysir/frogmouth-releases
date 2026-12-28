"use strict";

const $ = (id) => document.getElementById(id);

// ---- Theme: Auto (follows the computer), Light or Dark. Remembered in this browser and by Frogmouth.
// Three themes only: Auto, Light, Dark. Dark IS the flat, data-dense "console" look
// (the old separate "Console"/"enterprise" option was folded into Dark). A saved
// "enterprise" from before maps to Dark.
const THEMES = ["auto", "light", "dark"];
const GLYPH = { auto: "◐", light: "☀", dark: "☾" };
const darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
let themePref = "auto";
function applyTheme(pref, save) {
  if (pref === "enterprise") pref = "dark";       // old saved value → Dark
  themePref = THEMES.includes(pref) ? pref : "auto";
  const dark = themePref === "dark" || (themePref === "auto" && darkQuery && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  if (dark) document.documentElement.dataset.chrome = "enterprise";   // dark == the console look
  else delete document.documentElement.dataset.chrome;
  if (typeof paintScene === "function") paintScene(dark ? "none" : themePref, dark);
  try { localStorage.setItem("pl-theme", themePref); } catch (e) { /* private window: fine */ }
  for (const s of document.querySelectorAll("[data-theme-select]")) s.value = themePref;
  if (save) fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: themePref }) });
}
try { applyTheme(localStorage.getItem("pl-theme") || "auto", false); } catch (e) { applyTheme("auto", false); }
if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener("change", () => { if (themePref === "auto") applyTheme("auto", false); });
let hhOpen = false;
let current = "this";      // which computer the page shows: "this" or a household device id
let viewingRemote = false;
const openMore = new Set();
let lastHH = null;            // latest household view, for jobs on other computers   // items whose More panel is open, kept across refreshes

const LABELS = {
  transport: "Runs", command: "Command or address", config_file: "Config file", project: "Project",
  powers: "Can use", secrets_in_config: "Credentials in its config (names only)", whole_home_or_disk: "Reaches whole home folder or disk",
  pid: "Process ID", process: "Process", exe: "Program file", cmdline: "Command line", runtime: "Runtime",
  running: "Running", ports: "Ports", listens_on_network: "Reachable from other devices", models: "Models",
  browser: "Browser", id: "Extension ID", reads_all_sites: "Can read every site", active: "Enabled",
  kind: "Type", path: "Location", confidence: "Confidence", processes: "Used by", guessed: "Guessed from its name",
  name: "Name", app: "Set up in", user: "User", exe_guess: "Program file is a best guess",
};

function fmt(v) {
  if (v === true) return "Yes";
  if (v === false) return "No";
  if (v === null || v === undefined || v === "") return "";
  if (Array.isArray(v)) {
    return v.map((x) => (x && typeof x === "object")
      ? [x.name, x.size ? (x.size / 1e9).toFixed(1) + " GB" : null].filter(Boolean).join(" ") : String(x)).join(", ");
  }
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function kv(pairs) {
  const dl = el("dl", "kv");
  for (const [k, v, mono] of pairs) {
    const val = fmt(v);
    if (!val) continue;
    dl.appendChild(el("dt", null, k));
    dl.appendChild(el("dd", mono ? "mono" : null, val));
  }
  return dl;
}

function when(ts) {
  return ts ? new Date(ts * 1000).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
}

function renderMore(d) {
  const box = el("div", "more");
  if (d.kind === "service") {
    const perBrowser = Object.entries(d.visits_by_browser || {}).map(([b, n]) => b + " " + n).join(", ");
    box.appendChild(kv([["Browsers", d.browsers.length ? d.browsers : null], ["Hostnames it matches", d.hosts],
      ["Website visits today", d.visits ? d.visits + (perBrowser ? " (" + perBrowser + ")" : "") : null],
      ["Middleman site", d.middleman || null], ["Confidence", d.detail.confidence]]));
    box.appendChild(el("h4", null, "Programs using it (last 24 hours)"));
    if (!d.programs.length) box.appendChild(el("div", "muted small", "No live connections seen, only website visits."));
    for (const p of d.programs) {
      const card = el("div", "sub");
      card.appendChild(el("div", "title", p.process || "unknown"));
      card.appendChild(kv([["Browser", p.browser], ["User", p.user], ["Process IDs", p.pids],
        [p.exe_guess ? "Program file (best guess)" : "Program file", p.exe, true],
        ["Command line", p.cmdline, true], ["Largest send", bytes(p.largest_send)],
        ["First seen today", when(p.first_seen)], ["Last seen", when(p.last_seen)]]));
      box.appendChild(card);
    }
    if (d.addresses.length) {
      box.appendChild(el("h4", null, "Addresses it connected to"));
      const t = el("div", "addrs");
      for (const a of d.addresses) {
        const r = el("div", "addr");
        r.append(el("span", "mono", a.address), el("span", "muted small", a.process || ""),
          el("span", "muted small", "seen " + a.times_seen + "× · last " + ago(a.last_seen)));
        t.appendChild(r);
      }
      box.appendChild(t);
    }
  } else {
    const order = Object.keys(d.detail);
    box.appendChild(kv(order.map((k) => [LABELS[k] || k, d.detail[k], ["command", "cmdline", "exe", "path", "config_file"].includes(k)])));
  }
  box.appendChild(kv([["First found", when(d.first_seen)], ["Last confirmed", when(d.last_seen)]]));
  box.appendChild(el("p", "muted small", "Keys, tokens and passwords in command lines are masked (•••) before they're stored."));
  return box;
}

function codeLine(cmd) {
  const wrap = el("div", "code");
  wrap.appendChild(el("code", null, cmd));
  const b = el("button", "btn small-btn", "Copy");
  b.type = "button";
  b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(cmd); b.textContent = "Copied"; }
    catch (e) { b.textContent = "Select and copy"; }
    setTimeout(() => { b.textContent = "Copy"; }, 2000);
  });
  wrap.appendChild(b);
  return wrap;
}

function renderBlock(f, d, row) {
  const box = el("div", "blockpanel");
  const st = d.status || {};
  const pill = el("span", "pill " + (st.state || "not"),
    { blocked: "✓ Blocked", partly: "Partly blocked", not: "Not blocked yet", remote: "On that computer" }[st.state] || "");
  const head = el("div", "bp-head");
  head.append(el("strong", null, "How to block it"), pill);
  box.appendChild(head);
  if (st.text) box.appendChild(el("p", "small", st.text));
  if (d.summary) box.appendChild(el("p", null, d.summary));
  if (d.level) box.appendChild(el("p", "muted small", (d.level.tier === "enhanced" ? "Medium: " : "Basic: ") + d.level.text));
  if (!viewingRemote) {
    const vb = el("div");
    vb.appendChild(btn("Verify the block", "", async (e) => {
      e.target.disabled = true; e.target.textContent = "Checking…";
      const res = await runVerify(f.kind, f.key);
      vb.textContent = "";
      vb.appendChild(verifyList(res));
      loadBlocks();
    }));
    box.appendChild(vb);
  }
  for (const step of d.how || []) {
    box.appendChild(el("p", "small", step.text));
    if (step.cmd) box.appendChild(codeLine(step.cmd));
  }
  const acts = el("div", "row");
  const msg = el("div", "msg");
  for (const a of d.actions || []) {
    const label = a === "disable_mcp" ? "Turn it off" : "Turn it back on";
    acts.appendChild(btn(label, a === "disable_mcp" ? "danger" : "primary", async () => {
      if (a === "disable_mcp" && !confirm("Turn off " + f.title + "? Frogmouth takes it out of the settings file (keeping a backup) and can put it back any time.")) return;
      const r = await api("/api/mcp", { action: a === "disable_mcp" ? "disable" : "enable", key: f.key });
      if (r.error) { msg.className = "msg err"; msg.textContent = r.error; return; }
      msg.className = "msg";
      msg.textContent = (a === "disable_mcp" ? "Turned off. " : "Turned back on. ") + "Restart " + r.app + " so it notices.";
      setTimeout(refresh, 2500);
    }));
  }
  if (acts.children.length) box.append(acts, msg);
  if ((d.undo || []).length) {
    for (const u of d.undo) { box.appendChild(el("p", "muted small", u.text)); if (u.cmd) box.appendChild(codeLine(u.cmd)); }
  }
  if ((d.caveats || []).length) {
    const ul = el("ul", "caveats small");
    for (const c of d.caveats) ul.appendChild(el("li", null, c));
    box.appendChild(ul);
  }
  row.querySelector(".blockpanel")?.remove();
  row.appendChild(box);
}

async function loadBlock(f, row) {
  const dq = current === "this" ? "" : "&device=" + encodeURIComponent(current);
  const d = await api("/api/block?kind=" + encodeURIComponent(f.kind) + "&key=" + encodeURIComponent(f.key) + dq);
  renderBlock(f, d, row);
}

async function loadMore(f, row) {
  const dq = current === "this" ? "" : "&device=" + encodeURIComponent(current);
  const d = await api("/api/details?kind=" + encodeURIComponent(f.kind) + "&key=" + encodeURIComponent(f.key) + dq);
  row.querySelector(".more")?.remove();
  row.appendChild(renderMore(d));
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}

async function api(path, body) {
  const opts = body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  };
  const r = await fetch(path, opts);
  if (r.status === 401) { document.body.textContent = "Session expired. Open Frogmouth again with the link from `frogmouth url`."; throw new Error("auth"); }
  return r.json();
}

function ago(ts) {
  if (!ts) return "not yet";
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return "just now";
  if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago";
  return Math.round(s / 86400) + " days ago";
}

function bytes(n) {
  if (!n) return null;
  if (n < 1024) return n + " B";
  if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
  return (n / 1048576).toFixed(1) + " MB";
}

function choiceControl(f) {
  const wrap = el("div", "seg");
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", "Setting for " + f.title);
  for (const c of ["allow", "warn", "block"]) {
    const b = el("button", c, c[0].toUpperCase() + c.slice(1));
    b.type = "button";
    b.disabled = viewingRemote;
    b.setAttribute("aria-pressed", String(f.choice === c));
    b.addEventListener("click", async () => {
      await api("/api/choice", { kind: f.kind, key: f.key, choice: c });
      f.choice = c;
      const row = f._host ? f._host() : wrap.parentElement;
      const note = row && row.querySelector(".choice-note");
      if (note) note.remove();
      if (row && c !== "block") row.querySelector(".blockpanel")?.remove();
      if (row && c === "warn") {
        const n = el("div", "choice-note small", f.kind === "service"
          ? "You'll get a desktop warning when this is used (at most every 30 minutes)."
          : "You'll get a desktop warning if this comes back, starts running or gets new powers.");
        n.setAttribute("role", "status");
        row.appendChild(n);
      }
      if (row && c === "block") loadBlock(f, row);
      for (const sib of wrap.children) sib.setAttribute("aria-pressed", String(sib === b));
    });
    wrap.appendChild(b);
  }
  return wrap;
}

function item(f, extraDetail) {
  const row = el("div", "item " + (f.severity || ""));
  const body = el("div", "body");
  const title = el("div", "title", f.title);
  if (f.severity === "high") title.appendChild(el("span", "badge high", "Check this"));
  else if (f.severity === "medium") title.appendChild(el("span", "badge medium", "Worth knowing"));
  if (f.detail && f.detail.meaning && f.detail.meaning.startsWith("A middleman")) title.appendChild(el("span", "badge", "middleman"));
  if (f.detail && f.detail.confidence === "possible" && !f.detail.guessed) title.appendChild(el("span", "badge", "possible"));
  if (f.detail && f.detail.guessed) title.appendChild(el("span", "badge", "not in the list yet"));
  body.appendChild(title);
  if (f.detail && f.detail.connects_to) title.appendChild(el("span", "badge", "→ " + f.detail.connects_to));
  if (f.detail && f.detail.middleman) title.appendChild(el("span", "badge high", "middleman: " + f.detail.middleman));
  if (f.detail && f.detail.meaning) body.appendChild(el("div", "meaning", f.detail.meaning));
  if (f.detail && f.detail.warning) body.appendChild(el("div", "warning", f.detail.warning));
  const bits = (extraDetail || []).filter(Boolean);
  if (bits.length) body.appendChild(el("div", "detail", bits.join(" · ")));
  const id = current + "|" + f.kind + "|" + f.key;
  const more = el("button", "linkish", openMore.has(id) ? "Less ▴" : "More ▾");
  more.type = "button";
  more.setAttribute("aria-expanded", String(openMore.has(id)));
  more.addEventListener("click", async () => {
    if (openMore.has(id)) {
      openMore.delete(id);
      row.querySelector(".more")?.remove();
      more.textContent = "More ▾";
    } else {
      openMore.add(id);
      more.textContent = "Less ▴";
      await loadMore(f, row);
    }
    more.setAttribute("aria-expanded", String(openMore.has(id)));
  });
  body.appendChild(more);
  row.appendChild(body);
  row.appendChild(choiceControl(f));
  if (openMore.has(id)) loadMore(f, row);
  if (f.choice === "block" || (f.detail && f.detail.disabled)) loadBlock(f, row);
  return row;
}

// A list of found items (AI services, MCP tools, local models, extensions, apps) as one table
const SEV_LABEL = { high: "Check this", medium: "Worth knowing", low: "" };
function findingTable(listId, findings, act, emptyText, extraCols) {
  const list = $(listId);
  if (!findings.length) { list.replaceChildren(...(emptyText ? [el("div", "empty", emptyText)] : [])); return; }
  const kinds = new Set(findings.map((f) => f.kind));
  const badges = (f) => {
    const b = el("span", "fmt-badges");
    const d = f.detail || {};
    if (f.severity === "high") b.appendChild(el("span", "badge high", "Check this"));
    else if (f.severity === "medium") b.appendChild(el("span", "badge medium", "Worth knowing"));
    if (d.meaning && d.meaning.startsWith("A middleman")) b.appendChild(el("span", "badge", "middleman"));
    if (d.middleman) b.appendChild(el("span", "badge high", "middleman: " + d.middleman));
    if (d.connects_to) b.appendChild(el("span", "badge", "→ " + d.connects_to));
    if (d.confidence === "possible" && !d.guessed) b.appendChild(el("span", "badge", "possible"));
    if (d.guessed) b.appendChild(el("span", "badge", "not in the list yet"));
    return b;
  };
  const a = (f) => act[f.key] || {};
  const cols = [
    { key: "title", label: "Name", fixed: true, get: (f) => f.title, render: (f) => el("b", "", f.title) },
    { key: "flags", label: "Flags", render: badges, sort: (f) => ({ high: 3, medium: 2 }[f.severity] || 0) },
    { key: "kind", label: "Kind", def: kinds.size > 1, get: (f) => ({ service: "AI service", mcp: "MCP tool", local_model: "Local model", extension: "Browser extension", app: "App or tool" }[f.kind] || f.kind) },
    { key: "meaning", cls: "fmt-wrap", label: "What it is", get: (f) => (f.detail || {}).meaning || "" },
    { key: "details", cls: "fmt-wrap", label: "Details", def: !extraCols, get: (f) => details(f, act).filter(Boolean).join(" · ") },
    { key: "warning", cls: "fmt-wrap", label: "Warning", auto: true, get: (f) => (f.detail || {}).warning || "" },
    ...(extraCols || []),
    { key: "last", label: "Last seen", def: false, sort: (f) => a(f).last_seen || f.last_seen || 0, render: (f) => (a(f).last_seen || f.last_seen) ? ago(a(f).last_seen || f.last_seen) : "" },
    { key: "choice", label: "Setting", fixed: true, cls: "fmt-sticky", sort: (f) => f.choice, render: (f) => {
      const wrap = choiceControl(f);
      f._host = () => {
        const tr = wrap.closest("tr");
        if (tr && !tr.classList.contains("open")) tr.querySelector(".fmt-xb").click();
        return tr && tr.nextElementSibling ? tr.nextElementSibling.firstChild : wrap.parentElement;
      };
      return wrap;
    } },
  ];
  list.replaceChildren(fmTable({ id: "find:" + listId, rows: findings, page: 25, columns: cols,
    rowKey: (f) => current + "|" + f.kind + "|" + f.key, rowClass: (f) => "sev-" + (f.severity || "low"),
    expand: (f, box) => { loadMore(f, box); if (f.choice === "block" || (f.detail && f.detail.disabled)) loadBlock(f, box); } }));
}

function fill(listId, rows, emptyText) {
  const list = $(listId);
  list.replaceChildren();
  if (!rows.length) { list.appendChild(el("div", "empty", emptyText)); return; }
  for (const r of rows) list.appendChild(r);
}

function details(f, act) {
  const d = f.detail || {};
  switch (f.kind) {
    case "service": {
      const a = act[f.key] || {};
      return [
        a.browsers && a.browsers.length ? "in " + a.browsers.join(", ") : null,
        a.minutes_active ? "active about " + a.minutes_active + " min today" : null,
        a.visits ? a.visits + " website visits" : null,
        (a.processes || d.processes || []).length ? "used by " + (a.processes || d.processes).join(", ") : null,
        bytes(a.largest_upload_bytes) ? "largest send " + bytes(a.largest_upload_bytes) : null,
        Date.now() / 1000 - (a.last_seen || 0) < 60 ? "in use now" : "last seen " + ago(a.last_seen || f.last_seen),
      ];
    }
    case "mcp":
      return [d.transport, d.config_file, d.project ? "project " + d.project : null,
              (d.powers || []).length ? "can use: " + d.powers.join(", ") : null, d.command || d.cmdline];
    case "local_model":
      return [d.running ? "running" : "not running",
              (d.ports || []).length ? "port " + d.ports.join(", ") : null,
              d.models ? d.models.length + " models: " + d.models.map((m) => m.name).join(", ") : null];
    case "extension":
      return [d.browser, d.reads_all_sites ? "can read all sites" : "limited sites", d.active === false ? "disabled" : null];
    case "app":
      return [d.kind, d.path];
    default:
      return [];
  }
}

function btn(label, cls, onClick) {
  const b = el("button", "btn " + (cls || ""), label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

async function hhAction(body, msgEl) {
  const r = await api("/api/household", body);
  if (r.error) { if (msgEl) { msgEl.className = "msg err"; msgEl.textContent = r.error; } return false; }
  await refresh();
  return r;
}

function renderHousehold(h) {
  lastHH = h;
  document.querySelector(".hh-toggle")?.remove();
  const body = $("hh-body");
  const status = $("hh-status");
  body.replaceChildren();
  status.textContent = "";
  const msg = el("div", "msg");
  if (h.error) { msg.className = "msg err"; msg.textContent = h.error; }

  // Computer switcher (hub only)
  const sel = $("device");
  if (h.role === "hub") {
    $("switcher").hidden = false;
    const want = ["this", ...h.computers.filter((c) => c.id !== "this").map((c) => c.id)];
    if (!want.includes(current)) current = "this";
    sel.replaceChildren(...h.computers.map((c) => {
      const o = el("option", null, c.id === "this" ? "This PC" : c.name);
      o.value = c.id;
      o.selected = c.id === current;
      return o;
    }));
  } else {
    $("switcher").hidden = true;
    current = "this";
  }

  // Say plainly where data goes: it changes once a computer is in a household
  const privacy = $("privacy");
  const strong = el("strong");
  if (h.role === "member") {
    strong.textContent = "Everything stays in your home.";
    privacy.replaceChildren(strong, document.createTextNode(" This computer shares what it sees with your household hub (" +
      (h.hub_name || "the hub") + ") over an encrypted connection. Your data never goes to the internet; see What's shared."));
  } else if (h.role === "hub") {
    strong.textContent = "Everything stays in your home.";
    privacy.replaceChildren(strong, document.createTextNode(" The other computers in your household send what they see to this one over an encrypted connection. Their data never goes to the internet; see What's shared."));
  } else {
    strong.textContent = "Everything stays on this computer.";
    privacy.replaceChildren(strong, document.createTextNode(" Frogmouth never sends your data anywhere; see What's shared."));
  }

  status.className = "muted small";
  if (h.role === "none") {
    status.textContent = "This computer is on its own.";
    const toggle = btn(hhOpen ? "Hide" : "Set up a household", hhOpen ? "quiet" : "", () => { hhOpen = !hhOpen; renderHousehold(h); });
    toggle.setAttribute("aria-expanded", String(hhOpen));
    toggle.classList.add("hh-toggle", "small-btn");
    status.parentElement.appendChild(toggle);
    if (!hhOpen && !h.error) return;
    const cols = el("div", "hh-cols");
    const a = el("div");
    a.appendChild(el("h3", null, "Make this the hub"));
    a.appendChild(el("p", "muted small", "The other computers at home send what they see to this one, so you can check them all here. Best on a computer that's usually on."));
    const r1 = el("div", "row");
    r1.appendChild(btn("Make this the household hub", "primary", () => hhAction({ action: "enable_hub" }, msg)));
    a.appendChild(r1);
    const b = el("div");
    b.appendChild(el("h3", null, "Join a household"));
    b.appendChild(el("p", "muted small", "Paste the join code from the hub (it starts with FM1. and works from any network), or type the short code and Frogmouth finds a hub on this network by itself."));
    const code = el("input", "code");
    code.type = "text"; code.placeholder = "FM1.… or K7QM-3XRD-9PWB"; code.autocomplete = "off"; code.setAttribute("aria-label", "Join code");
    const addr = el("input");
    addr.type = "text"; addr.placeholder = "Hub address (only with a short code)"; addr.setAttribute("aria-label", "Hub address (optional)");
    const proxy = el("input");
    proxy.type = "text"; proxy.placeholder = "Proxy, e.g. http://proxy:3128 (optional)"; proxy.setAttribute("aria-label", "Proxy (optional)");
    const adv = el("details", "adv");
    adv.appendChild(el("summary", "small", "Through a company proxy or ZTNA connector?"));
    adv.appendChild(proxy);
    const r2 = el("div", "row");
    const joinBtn = btn("Join", "primary", async () => {
      joinBtn.disabled = true; msg.className = "msg"; msg.textContent = "Connecting to the hub…";
      const ok = await hhAction({ action: "join", code: code.value, address: addr.value, proxy: proxy.value }, msg);
      joinBtn.disabled = false;
      if (ok) { msg.textContent = "Joined. This computer now shows up on the hub."; }
    });
    r2.append(code, addr, joinBtn);
    b.append(r2, adv);
    cols.append(a, b);
    body.append(cols, msg);
    return;
  }

  if (h.role === "member") {
    status.textContent = "Part of the household on " + (h.hub_name || "the hub") + " · last synced " + ago(h.last_sync);
    const p = el("p", "muted small", "Everything is recorded on this computer first, then sent to the hub about once a minute. If the hub is off, it catches up later.");
    const auto = el("label", "toggle");
    const cb = el("input");
    cb.type = "checkbox"; cb.checked = h.auto_update;
    cb.addEventListener("change", () => hhAction({ action: "auto_update", on: cb.checked }, msg));
    auto.append(cb, document.createTextNode(" Install Frogmouth updates from the hub automatically"));
    const prox = el("p", "muted small", "Reached at " + (h.hub_address || "?") + (h.proxy ? " through " + h.proxy : "") + ".");
    body.append(prox);
    const remote = el("label", "toggle");
    const rc = el("input");
    rc.type = "checkbox"; rc.checked = h.allow_remote;
    rc.addEventListener("change", () => hhAction({ action: "allow_remote", on: rc.checked }, msg));
    remote.append(rc, document.createTextNode(" Let the hub rescan, update and reset this computer"));
    body.append(remote);
    if (h.last_remote) {
      body.append(el("p", "muted small", "Last job from the hub: " + h.last_remote.label + ", " + ago(h.last_remote.at) +
        (h.last_remote.status === "refused" ? " (refused, because this is switched off)" : " (done)")));
    }
    const row = el("div", "row");
    row.append(btn("Sync now", "", () => hhAction({ action: "sync_now" }, msg)),
      btn("Leave household…", "quiet danger", () => {
        if (confirm("Leave the household? This computer keeps watching on its own, and the hub stops getting updates from it.")) hhAction({ action: "leave" }, msg);
      }));
    body.append(p, auto, row, msg);
    return;
  }

  // Hub
  const n = h.computers.length;
  const behind = h.computers.filter((c) => c.behind).length, sensOld = h.computers.filter((c) => c.sensor_behind).length;
  status.textContent = "This computer is the hub · " + n + " computer" + (n === 1 ? "" : "s") + " · " +
    (behind ? behind + " out of date" : "all on the newest version" + (n ? " (v" + h.computers[0].newest + ")" : "")) +
    (sensOld ? " · " + sensOld + " sensor" + (sensOld === 1 ? "" : "s") + " need updating" : "");
  status.className = "muted small" + (behind || sensOld ? " warn-text" : "");
  // Pick computers, then act on them all at once (the same pattern a company console needs)
  const picked = window.hhPicked || (window.hhPicked = new Set());
  for (const id of [...picked]) if (!h.computers.some((c) => c.id === id)) picked.delete(id);
  const bar = el("div", "fleet-bar");
  const count = el("span", "small", "");
  const upd = btn("Update selected", "primary", async () => {
    const ids = [...picked];
    if (!ids.length) return;
    if (!confirm(fleetWhat("update", ids))) return;
    upd.disabled = true;
    msg.className = "msg"; msg.textContent = "Sending the update to " + ids.length + " computer" + (ids.length === 1 ? "" : "s") + "…";
    for (const id of ids) await api("/api/household", { action: "remote", id, command: "update" });
    msg.textContent = "Sent. Each computer installs the signed update on its next sync (about a minute) and restarts Frogmouth. Watch the version column change.";
    upd.disabled = false;
    setTimeout(() => api("/api/household").then(renderHousehold).catch(() => {}), 1500);
  });
  // Before anything is sent: which computers, and exactly what happens on each
  function fleetWhat(job, ids) {
    const rows = h.computers.filter((c) => ids.includes(c.id));
    const names = rows.map((c) => "  • " + c.name + (c.id === "this" ? " (this computer)" : "") +
      (job === "update" ? ": v" + (c.version || "?") + (c.behind ? " → v" + c.newest : " (already current: nothing happens)") : "") +
      (job === "update_sensor" ? ": sensor " + ((c.agent || {}).sensor_version ? "v" + c.agent.sensor_version : "not installed (nothing happens)") : "") +
      ((c.agent || {}).allow_remote === false && c.id !== "this" ? "  ✗ refuses hub jobs: nothing will happen" : "") +
      (!c.online && c.id !== "this" ? "  (off right now: it happens when it's next on)" : "")).join("\n");
    const what = {
      update: "Update Frogmouth on these computers?\n\n" + names + "\n\nEach downloads the version signed by Antlia, checks it, installs it and restarts Frogmouth (a few seconds). Records and settings are kept. The network sensor isn't touched.",
      restart: "Restart Frogmouth on these computers?\n\n" + names + "\n\nFrogmouth stops and starts again on each (a few seconds). Nothing is lost.",
      update_sensor: "Ask these computers to update their network sensor?\n\n" + names + "\n\nThe sensor is admin-owned, so each computer shows its own password box to whoever is at it. Nothing changes until someone there types the admin password.",
    }[job];
    return what;
  }
  function bulk(job, label) {
    const b = btn(label, "small-btn", async () => {
      const ids = [...picked];
      if (!ids.length) return;
      if (!confirm(fleetWhat(job, ids))) return;
      for (const id of ids) await api("/api/household", { action: "remote", id, command: job });
      msg.className = "msg";
      msg.textContent = (job === "update_sensor"
        ? "Asked. The sensor needs an admin password, so each computer's own password box pops up for whoever is at it."
        : "Sent. Each computer restarts Frogmouth on its next sync (about a minute).");
      setTimeout(() => api("/api/household").then(renderHousehold).catch(() => {}), 1500);
    });
    b.dataset.bulk = "1";
    return b;
  }
  const sync = () => {
    count.textContent = picked.size ? picked.size + " selected" : "Tick computers to act on them";
    upd.disabled = !picked.size;
    for (const b of bar.querySelectorAll("[data-bulk]")) b.disabled = !picked.size;
    for (const cb of list.querySelectorAll("input.pick")) cb.checked = picked.has(cb.value);
  };
  const pickWhere = (fn) => { picked.clear(); for (const c of h.computers) if (fn(c)) picked.add(c.id); sync(); };
  bar.append(el("span", "small muted", "Select:"),
    btn("All", "small-btn", () => pickWhere(() => true)),
    btn("Out of date", "small-btn", () => pickWhere((c) => c.behind)),
    btn("None", "small-btn", () => pickWhere(() => false)), count,
    bulk("restart", "Restart selected"), bulk("update_sensor", "Update sensors"), upd);
  const list = el("div", "pcs");
  const sendJob = async (c, command, done) => {
    await api("/api/household", { action: "remote", id: c.id, command });
    msg.className = "msg"; msg.textContent = done;
    setTimeout(() => api("/api/household").then(renderHousehold).catch(() => {}), 1500);
  };
  const UPD = { auto: "automatic", notify: "tells you", off: "off" };
  const sensorText = (a) => !(a.sensor_version || a.sensor_files) ? "not installed" :
    "v" + (a.sensor_version || "?") + (a.sensor_running === false ? " · not running" : "") +
    (a.sensor_waiting ? " · waiting for password" : "");
  const pcActions = (c) => {
    const box = el("div", "fmt-acts");
    box.appendChild(btn(c.id === current ? "Showing" : "View", "small-btn", () => { current = c.id; refresh(); }));
    const acts = el("select", "pc-acts");
    acts.setAttribute("aria-label", "Actions for " + c.name);
    for (const [v, t] of [["", "Actions…"], ["update", "Update Frogmouth"], ["restart", "Restart Frogmouth"],
      ["update_sensor", "Update the sensor"], ["scan", "Scan now"]].concat(c.id === "this" ? [] : [["uninstall", "Uninstall Frogmouth…"]])) {
      const o = el("option", "", t); o.value = v; acts.appendChild(o);
    }
    acts.addEventListener("change", () => {
      const v = acts.value; acts.value = "";
      if (!v) return;
      if (v === "update_sensor" && c.id === "this") { tierAction("update_sensor"); return; }
      if (v === "uninstall") {
        const typed = prompt("Uninstall Frogmouth from " + c.name + "? It stops watching and removes the program there (its own records stay on that computer). The network sensor, if any, needs an admin there to remove.\n\nType the computer's name to confirm:");
        if (typed !== c.name) { if (typed !== null) alert("The name didn't match, so nothing was sent."); return; }
      }
      sendJob(c, v, { update: "Update sent: it installs the signed update on its next sync.", restart: "Restart sent: Frogmouth restarts there on its next sync.",
        update_sensor: "Asked: the password box pops up for whoever is at " + c.name + ".", scan: "Scan sent.",
        uninstall: "Uninstall sent: " + c.name + " removes Frogmouth on its next sync." }[v]);
    });
    box.appendChild(acts);
    return box;
  };
  const pcDetail = (c, box) => {
    const a = c.agent || {};
    if (c.reasons && c.reasons.length) box.appendChild(el("p", "small rag-why rag-" + c.rag, "Why it's " + (c.rag || "this colour") + ": " + c.reasons.join(" · ")));
    const parts = el("div", "pc-parts small");
    const part = (name, value, bad) => { const p = el("span", "part" + (bad ? " bad" : "")); p.append(el("b", "", name + " "), document.createTextNode(value)); parts.appendChild(p); };
    part("Frogmouth", "v" + (c.version || "?") + (a.updates ? " · updates: " + (UPD[a.updates] || a.updates) : ""), c.behind);
    if (a.sensor_version || a.sensor_files) {
      part("Sensor", "v" + (a.sensor_version || "?") + (a.sensor_running === false ? " · not running" : " · running") +
        (a.sensor_files && a.sensor_files !== a.sensor_version ? " · v" + a.sensor_files + " installed" : "") +
        (a.sensor_self_update ? " · self-update: " + (String(a.sensor_self_update).includes("failed") ? "failing" : "on") : " · self-update: not yet") +
        (a.sensor_waiting ? " · waiting for the password there" : ""), c.sensor_behind);
    } else part("Sensor", "not installed (Basic)");
    if (a.addon) part("Browser add-on", a.addon, a.addon !== "working" && a.addon !== "not set up");
    if (a.allow_remote === false) part("Hub jobs", "switched off on that computer", true);
    box.appendChild(parts);
    if (c.behind && c.update_how) box.appendChild(el("p", "small vhow", c.update_how));
    if (c.sensor_behind) box.appendChild(el("p", "small vhow", (a.sensor_note || "Sensor out of date.") +
      (c.id === "this" ? "" : " The sensor needs a password, so do this at that computer: Home › Update the sensor.")));
    const job = (c.commands || []).slice().reverse().find((j) => j.action === "update");
    if (job && Date.now() / 1000 - job.created < 3 * 86400) box.appendChild(el("p", "small muted",
      "Update " + ({ waiting: "waiting to be sent", sent: "sent, installing on next sync", done: "done", refused: "refused: that computer doesn't let the hub run jobs" }[job.status] || job.status) + " · " + ago(job.created)));
    if (c.uninstalled) box.appendChild(el("p", "small warn-text", "Frogmouth was uninstalled here " + ago(c.uninstalled) + ". Remove it from the list when you're ready."));
    if (c.id !== "this") {
      box.appendChild(btn("Remove from household…", "quiet danger", () => {
        if (confirm("Remove " + c.name + " from the household? It stops syncing straight away. To add it back you'll need a new code.")) hhAction({ action: "remove", id: c.id }, msg);
      }));
    }
  };
  list.appendChild(fmTable({ id: "computers", rows: h.computers, page: 50, rowKey: (c) => c.id,
    rowClass: (c) => c.id === current ? "sel" : "",
    columns: [
      { key: "pick", label: "", fixed: true, render: (c) => {
        const pick = el("input", "pick");
        pick.type = "checkbox"; pick.value = c.id; pick.checked = picked.has(c.id);
        pick.setAttribute("aria-label", "Select " + c.name);
        pick.addEventListener("change", () => { pick.checked ? picked.add(c.id) : picked.delete(c.id); sync(); });
        return pick;
      } },
      { key: "rag", label: "Status", sort: (c) => ({ red: 0, amber: 1, green: 2 }[c.rag || (c.online ? "green" : "red")]), render: (c) => {
        const rag = c.rag || (c.online ? "green" : "red");
        const w = el("span", "");
        const dot = el("span", "dot rag-" + rag);
        dot.title = (c.reasons && c.reasons.length) ? c.reasons.join(", ") : "All good";
        w.append(dot, document.createTextNode(" " + ((c.reasons && c.reasons[0]) || "All good")));
        return w;
      } },
      { key: "name", label: "Computer", fixed: true, render: (c) => el("b", "", c.name) },
      { key: "version", label: "Frogmouth", sort: (c) => c.version, render: (c) =>
        el("span", "vtag" + (c.behind ? " behind" : " ok"), "v" + (c.version || "?") + (c.behind ? " · behind" : "")) },
      { key: "sensor", label: "Sensor", get: (c) => sensorText(c.agent || {}), render: (c) =>
        el("span", c.sensor_behind ? "vtag behind" : "", sensorText(c.agent || {})) },
      { key: "addon", label: "Browser add-on", def: false, get: (c) => (c.agent || {}).addon || "" },
      { key: "level", label: "Level", get: (c) => (c.agent || {}).level === "enhanced" ? "Medium" : "Basic" },
      { key: "os", label: "System", auto: true, get: (c) => (c.agent || {}).os || "" },
      { key: "updates", label: "Updates", def: false, get: (c) => UPD[(c.agent || {}).updates] || (c.agent || {}).updates || "" },
      { key: "seen", label: "Last seen", sort: (c) => c.id === "this" ? Infinity : c.last_seen, get: (c) => c.id === "this" ? "here" : ago(c.last_seen) },
      { key: "high", label: "To check", num: true, def: false, render: (c) => el("span", c.high ? "warn-text" : "", String(c.high || 0)), sort: (c) => c.high || 0 },
      { key: "services_today", label: "AI services today", num: true },
      { key: "mcp", label: "MCP tools", num: true, def: false },
      { key: "jobs", label: "Hub jobs", def: false, get: (c) => (c.agent || {}).allow_remote === false ? "off" : "on" },
      { key: "do", label: "", fixed: true, cls: "fmt-sticky", render: pcActions },
    ],
    expand: pcDetail }));
  body.append(bar, list);
  sync();
  // Each action says what it does, right under it
  const row = el("div", "act-row");
  const act = (b, text) => { const a = el("div", "act"); a.append(b, el("div", "small", text)); return a; };
  row.append(
    act(btn("Add a computer", "primary", () => hhAction({ action: "new_code" }, msg)),
      "Makes a one-use code (10 minutes) to paste into Frogmouth on the other computer."),
    act(btn("Stop being the hub…", "quiet danger", () => {
      if (confirm("Stop being the hub?\n\n• The other computers stop sending to this one, and they disappear from this page.\n• They keep recording on their own, and catch up if you turn the hub back on.\n• Nothing is deleted.")) hhAction({ action: "disable_hub" }, msg);
    }), "The other computers keep recording on their own and catch up if you turn it back on. Nothing is deleted."));
  body.appendChild(row);
  // Move or back up the hub: rebuild it on a new computer without every member re-joining
  const backup = el("details", "hub-backup");
  backup.appendChild(el("summary", "", "Move or back up this hub"));
  backup.appendChild(el("p", "small muted", "Save the hub's identity (its certificate and the list of members) to an encrypted file, so you can rebuild the hub on a new computer and every member reconnects on its own, no re-joining. The file holds the hub's private key, so it's encrypted with a passphrase you choose; keep both safe. It does not include your AI history or conversations."));
  backup.appendChild(el("p", "small", "On this hub, in a terminal:"));
  backup.appendChild(el("pre", "cmd", "frogmouth hub-backup"));
  backup.appendChild(el("p", "small", "On the new computer (after installing Frogmouth), copy the file across and run:"));
  backup.appendChild(el("pre", "cmd", "frogmouth hub-restore frogmouth-hub-backup.fmhub"));
  backup.appendChild(el("p", "small muted", "Lost the hub with no backup? Members aren't stuck: each can leave and join a fresh hub with a new code. A backup just saves them that step."));
  body.appendChild(backup);
  // Adding a computer, as steps anyone can follow
  if (h.code) {
    const box = el("div", "codebox steps-box");
    const left = Math.max(0, Math.round((h.code_expires - Date.now() / 1000) / 60));
    box.appendChild(el("h3", "", "Add a computer in 3 steps"));
    box.appendChild(el("p", "small muted", "This code works once and runs out in " + left + " minute" + (left === 1 ? "" : "s") +
      ". Need another? Press Add a computer again."));
    const step = (n, title, ...kids) => {
      const s = el("div", "step");
      s.append(el("span", "step-n", String(n)));
      const b = el("div", "step-b");
      b.append(el("b", "", title), ...kids);
      s.appendChild(b);
      return s;
    };
    box.appendChild(step(1, "On the other computer, install Frogmouth (skip this if it's already there)",
      el("div", "small", "Mac or Linux, in Terminal:"),
      codeLine("curl -fsSL https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python3 -"),
      el("div", "small", "Windows, in PowerShell:"),
      codeLine("irm https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python -")));
    const local = (h.tokens || []).find((t) => t.label === "this network") || (h.tokens || [])[0];
    const pubTok = (h.tokens || []).find((t) => t.label !== "this network");
    box.appendChild(step(2, "Join this hub. Pick whichever is easier:",
      el("div", "small", "Easiest, on the same network: open Frogmouth there › Computers › Set up a household › Join a household, and type this code:"),
      el("div", "big", h.code),
      el("div", "small", "Or paste this whole line in its Terminal / PowerShell (works from anywhere this hub can be reached):"),
      local ? codeLine("frogmouth join " + local.token) : el("span"),
      pubTok ? el("div", "small", "From another network (via " + pubTok.address + "):") : el("span"),
      pubTok ? codeLine("frogmouth join " + pubTok.token) : el("span")));
    box.appendChild(step(3, "Check it appears in the list above",
      el("div", "small", "Usually within a minute. It shows a green, amber or red dot like this computer. If it doesn't show up, check both computers are on and on the same network, then try a new code.")));
    const why = el("details", "means");
    why.appendChild(el("summary", "", "Is this safe?"));
    why.appendChild(el("div", "means-row", "The code includes this hub's address and the fingerprint of its security certificate, so the other computer checks it's really this hub before sending anything. Everything between them is encrypted. Nothing goes to the internet."));
    box.appendChild(why);
    body.appendChild(box);
  }
  // Computers somewhere else (cloud, another office): an advanced setting, out of the way
  const adv = el("details", "means adv-net");
  adv.appendChild(el("summary", "", "Advanced: computers on other networks"));
  adv.appendChild(el("p", "small", "Only needed if a computer isn't on this network (a cloud VM, another office). Give the address they can reach this hub at, such as a VPN or Tailscale address, or a public name with port " + h.port + " open only to them. Then new join codes include it."));
  const pub = el("div", "row");
  const pubIn = el("input");
  pubIn.type = "text"; pubIn.value = h.public || ""; pubIn.placeholder = "e.g. 100.101.102.103 or hub.example.com:" + h.port;
  pubIn.setAttribute("aria-label", "Address other networks use");
  pub.append(pubIn, btn("Save address", "small-btn", () => hhAction({ action: "set_public", address: pubIn.value }, msg)));
  adv.append(pub, el("p", "muted small", "Listening on " + h.bind + ":" + h.port + (h.public ? ". Currently: " + h.public : ". Not set: this network only.")));
  body.appendChild(adv);
  body.appendChild(msg);
}

// ---- AI activity (Live): timeline, by provider, by source
let liveOn = false, liveTimer = null, liveData = null, liveView = "table", liveHours = 24;
const liveCats = new Set();
const openCalls = new Set(), openGroups = new Set();
const CAT_LABEL = { chat: "Chat", api: "API", coding: "Coding", cloud: "Cloud AI", "self-hosted": "Self-hosted",
  local: "On this PC", middleman: "Middleman", media: "Image/voice", models: "Model downloads", tooling: "Tracing",
  writing: "Writing", other: "Other" };
const catOf = (c) => c.category || (c.local ? "local" : "other");
const whoOf = (c) => {
  if (c.source && c.source !== "this computer") return c.source;
  const name = c.browser || c.process || "unknown program";
  return name + (c.browser && c.process && !c.browser.toLowerCase().startsWith(String(c.process).toLowerCase()) ? " (" + c.process + ")" : "");
};
// A person is a login account, on a computer. "jake" on reception-pc is a different person from "jake" on his own laptop.
const deviceOf = (c) => (c.source && c.source !== "this computer") ? c.source : "";
const personKey = (c) => (deviceOf(c) ? deviceOf(c) + "::" : "") + (c.user || "unknown");
function personLabel(c) {
  const labels = (liveData && liveData.context && liveData.context.labels) || {};
  const key = typeof c === "string" ? c : personKey(c);
  if (labels[key]) return labels[key];
  const dev = key.includes("::") ? key.split("::")[0] : "";
  const acct = key.includes("::") ? key.split("::")[1] : key;
  return (acct === "unknown" ? "Unknown account" : acct) + (dev ? " on " + dev : "");
}

function evBadge(c) {
  const map = { "TLS name": "name from the connection", "DNS answer": "name from DNS", "known address": "known address",
    "probed server": "server identified itself", "plain HTTP request": "request seen", "local model port": "local model port",
    "incoming connection": "incoming" };
  return c.evidence ? el("span", "badge ev", map[c.evidence] || c.evidence) : null;
}

function callRow(c, isOpen) {
  const kind = c.kind || "call";
  const vm = c.source && c.source !== "this computer";
  const row = el("div", "call" + (isOpen ? " open" : "") + (vm ? " vm" : ""));
  row.appendChild(el("span", "when", fmtTime(isOpen ? c.first_seen : c.ts)));
  const who = el("span", "who");
  if (kind !== "call") who.appendChild(el("span", "kind", kind));
  who.appendChild(typeof exLink === "function" ? exLink("program", whoOf(c), whoOf(c), "strong") : document.createTextNode(whoOf(c)));
  if (c.count > 1) who.appendChild(document.createTextNode(" · " + c.count + " connections"));
  if (vm && c.source_kind) who.appendChild(el("div", "src small", c.source_kind));
  row.appendChild(who);
  const where = el("span", "where");
  if (kind === "request") {
    where.appendChild(document.createTextNode((c.method || "") + " " + (c.path || "") + (c.model ? " · model " + c.model : "") + " → " + (c.host || c.remote)));
    where.appendChild(el("div", "why", "a request to an AI server on your network, seen in plain HTTP (the prompt itself isn't kept)"));
  } else if (kind === "lookup") {
    where.appendChild(document.createTextNode("looked up " + (c.name || c.service) + " (" + c.service + ")"));
    if (c.purpose) where.appendChild(el("div", "why", c.purpose));
  } else {
    const ab = ((liveData && liveData.context && liveData.context.about) || {})[c.service];
    where.appendChild(document.createTextNode("→ "));
    where.appendChild(typeof exLink === "function" ? exLink("service", c.service, c.service, "strong") : document.createTextNode(c.service));
    where.appendChild(document.createTextNode((ab && ab.country ? " (" + ab.country + ")" : "") + (c.hosts && c.hosts.length ? " · " + c.hosts.join(", ") : "")));
    const why = el("div", "why", (c.purpose || "") + (c.models && c.models.length ? " · models: " + c.models.slice(0, 4).join(", ") : ""));
    if (why.textContent) where.appendChild(why);
  }
  const b = evBadge(c);
  if (b) where.appendChild(b);
  if (c.middleman || c.category === "middleman") where.appendChild(el("span", "badge high ev", "middleman"));
  if (isNewService(c)) where.appendChild(el("span", "badge new ev", "new"));
  const ctx = (liveData && liveData.context) || {};
  if (ctx.read_history && c.browser && !(ctx.visits || {})[c.service]) where.appendChild(el("span", "badge ev", "not in your history"));
  row.appendChild(where);
  const id = kind + "|" + (c.pid || c.process || c.source) + "|" + (c.remote || c.name) + "|" + (c.first_seen || c.ts);
  const more = el("button", "linkish", openCalls.has(id) ? "Less ▴" : "More ▾");
  more.type = "button";
  const panel = () => callDetail(c, isOpen);
  more.addEventListener("click", () => {
    if (openCalls.has(id)) { openCalls.delete(id); row.querySelector(".more")?.remove(); more.textContent = "More ▾"; }
    else { openCalls.add(id); row.appendChild(panel()); more.textContent = "Less ▴"; }
  });
  row.appendChild(more);
  if (openCalls.has(id)) row.appendChild(panel());
  return row;
}

function callDetail(c, isOpen) {
  {
    const box = el("div", "more");
    box.appendChild(kv([["Kind", CAT_LABEL[catOf(c)] || catOf(c)], ["From", c.source && c.source !== "this computer" ? c.source : null],
      ["Command", c.cmdline, true], ["Program file", c.exe, true], ["Process ID", c.pid], ["User", c.user],
      ["Address", c.remote, true], ["Addresses (DNS)", c.addresses], ["Transport", c.transport],
      ["Model", c.model], ["Models on the server", c.models], ["Server", c.server], ["Client", c.user_agent],
      ["How Frogmouth knows", c.evidence], ["Name hidden by the browser (ECH)", c.encrypted_name ? "yes" : null],
      ["Sent (largest)", c.bytes_sent ? bytes(c.bytes_sent) : null],
      ["Still open", isOpen ? "yes, since " + ago(c.first_seen) : null],
      ["Started by", c.parent],
      ["Confidence", c.confidence === "possible" ? "possible (shared servers)" : (c.guessed ? "guessed from its name" : null)]]));
    const why = el("div", "why-box");
    why.appendChild(el("h5", null, "Why did this happen?"));
    for (const [k, v] of whyHappened(c)) { const p = el("p", "small"); p.append(el("b", null, k + ": "), document.createTextNode(v)); why.appendChild(p); }
    box.appendChild(why);
    return box;
  }
}

// Every call as one row: pick the columns you want, sort by any of them, click a row for the details
function callTable(rows) {
  const about = (liveData && liveData.context && liveData.context.about) || {};
  const ctx = (liveData && liveData.context) || {};
  const flags = (c) => {
    const b = el("span", "fmt-badges");
    if (c.middleman || c.category === "middleman") b.appendChild(el("span", "badge high", "middleman"));
    if (isNewService(c)) b.appendChild(el("span", "badge new", "new"));
    if (ctx.read_history && c.browser && !(ctx.visits || {})[c.service]) b.appendChild(el("span", "badge", "not in your history"));
    if (c.confidence === "possible") b.appendChild(el("span", "badge", "possible"));
    return b;
  };
  const link = (type, v) => v && typeof exLink === "function" ? exLink(type, v, v, "strong") : (v || "");
  return [fmTable({ id: "calls", rows, page: 50, empty: "Nothing matches.",
    rowKey: (c) => (c.kind || "call") + "|" + (c.pid || c.process || c.source) + "|" + (c.remote || c.name) + "|" + c.ts,
    columns: [
      { key: "ts", label: "When", fixed: true, sort: (c) => c.ts, render: (c) => fmtTime(c.ts) },
      { key: "source", label: "Computer, VM or container", auto: true, get: (c) => c.source && c.source !== "this computer" ? c.source : "" },
      { key: "person", label: "Person (account)", get: (c) => personLabel(c), render: (c) => typeof exLink === "function" ? exLink("person", personKey(c), personLabel(c), "strong") : personLabel(c) },
      { key: "program", label: "Program", get: whoOf, render: (c) => link("program", whoOf(c)) },
      { key: "browser", label: "Browser", def: false, get: (c) => c.browser || "" },
      { key: "kind", label: "Kind", get: (c) => CAT_LABEL[catOf(c)] || catOf(c) },
      { key: "service", label: "AI service", render: (c) => link("service", c.service) , get: (c) => c.service },
      { key: "country", label: "Country", get: (c) => (about[c.service] || {}).country || "" },
      { key: "hosts", label: "Address", get: (c) => (c.hosts && c.hosts.length ? c.hosts.join(", ") : c.name || c.host || "") },
      { key: "purpose", cls: "fmt-wrap", label: "What it's for", get: (c) => c.purpose || "" },
      { key: "model", label: "Model", auto: true, get: (c) => c.model || (c.models || []).slice(0, 3).join(", ") },
      { key: "sent", label: "Sent", num: true, auto: true, get: (c) => c.bytes_sent || null, render: (c) => c.bytes_sent ? bytes(c.bytes_sent) : "" },
      { key: "flags", label: "Flags", render: flags, sort: (c) => (c.middleman ? 2 : 0) + (isNewService(c) ? 1 : 0) },
      { key: "evidence", label: "How Frogmouth knows", def: false, get: (c) => c.evidence || "" },
      { key: "remote", label: "IP address", def: false, get: (c) => c.remote || "" },
      { key: "pid", label: "Process ID", def: false, num: true, get: (c) => c.pid || null },
      { key: "user", label: "User", def: false, get: (c) => c.user || "" },
      { key: "cmdline", cls: "fmt-wrap", label: "Command", def: false, get: (c) => c.cmdline || "" },
      { key: "exe", label: "Program file", def: false, get: (c) => c.exe || "" },
    ],
    expand: (c, box) => box.appendChild(callDetail(c, false)) })];
}

function matches(c, q) {
  if (liveCats.size && !liveCats.has(catOf(c))) return false;
  if (typeof fmCountry !== "undefined" && fmCountry && countryOf(c) !== fmCountry) return false;
  return !q || [c.process, c.browser, c.service, (c.hosts || []).join(" "), c.remote, c.cmdline, c.purpose, c.source,
    c.model, (c.models || []).join(" "), c.name, c.path].some((v) => v && String(v).toLowerCase().includes(q));
}

function groupCard(key, title, items, kindLine) {
  const box = el("div", "group");
  const top = el("div", "group-top");
  const name = el("div");
  const typ = key.startsWith("p|") ? "service" : key.startsWith("s|") ? "program" : key.startsWith("u|") ? "person" : null;
  const exKey = typ === "person" ? key.slice(2) : title;
  name.appendChild(typ && typeof exLink === "function" ? exLink(typ, exKey, title, "gname") : el("span", "gname", title));
  const cats = [...new Set(items.map(catOf))];
  for (const c of cats) name.appendChild(el("span", "badge" + (c === "middleman" ? " high" : ""), " " + (CAT_LABEL[c] || c)));
  top.appendChild(name);
  const calls = items.filter((i) => (i.kind || "call") === "call").length;
  const stats = el("div", "stats");
  stats.append(el("span", null, calls + " call" + (calls === 1 ? "" : "s")),
    el("span", null, items.length - calls + " lookups/requests"), el("span", null, "last " + ago(Math.max(...items.map((i) => i.ts)))));
  top.appendChild(stats);
  box.appendChild(top);
  const cols = el("div", "cols");
  const list = (head, vals) => {
    if (!vals.length) return;
    const d = el("div");
    d.appendChild(el("h5", null, head));
    const ul = el("ul");
    for (const [v, n] of vals.slice(0, 8)) ul.appendChild(el("li", null, v + (n > 1 ? " ×" + n : "")));
    d.appendChild(ul);
    cols.appendChild(d);
  };
  const tally = (fn) => Object.entries(items.reduce((m, i) => { for (const v of [].concat(fn(i) || [])) if (v) m[v] = (m[v] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  kindLine(list, tally);
  box.appendChild(cols);
  const toggle = el("button", "linkish", openGroups.has(key) ? "Hide the calls ▴" : "Show the calls ▾");
  toggle.type = "button";
  const callsBox = el("div", "calls");
  const fill = () => callsBox.replaceChildren(...items.slice(0, 50).map((c) => callRow(c, false)));
  toggle.addEventListener("click", () => {
    if (openGroups.has(key)) { openGroups.delete(key); callsBox.replaceChildren(); toggle.textContent = "Show the calls ▾"; }
    else { openGroups.add(key); fill(); toggle.textContent = "Hide the calls ▴"; }
  });
  box.append(toggle, callsBox);
  if (openGroups.has(key)) fill();
  return box;
}

function renderLive() {
  if (!liveData) return;
  const q = $("live-filter").value.trim().toLowerCase();
  const all = liveData.events || liveData.recent || [];
  // Category chips, only for kinds actually seen
  const counts = {};
  for (const c of all) counts[catOf(c)] = (counts[catOf(c)] || 0) + 1;
  $("live-cats").replaceChildren(...Object.keys(CAT_LABEL).filter((k) => counts[k]).map((k) => {
    const b = el("button", "chip");
    b.type = "button";
    b.setAttribute("aria-pressed", String(liveCats.has(k)));
    b.append(document.createTextNode(CAT_LABEL[k]), el("span", "c", String(counts[k])));
    b.addEventListener("click", () => { liveCats.has(k) ? liveCats.delete(k) : liveCats.add(k); renderLive(); });
    return b;
  }));
  const rows = all.filter((c) => matches(c, q));
  const providers = new Set(rows.map((r) => r.service)), sources = new Set(rows.map(whoOf));
  $("live-summary").textContent = rows.length ? rows.length + " records · " + providers.size + " AI services · " + sources.size + " programs, VMs or containers" : "";
  // Open right now (grouped per program and destination)
  const grouped = {};
  for (const c of (liveData.open || []).filter((c) => matches(c, q))) {
    const k = [c.pid || c.process, c.service, (c.hosts || []).join(",")].join("|");
    if (!grouped[k]) grouped[k] = { ...c, count: 0, remotes: [] };
    grouped[k].count += 1;
    grouped[k].first_seen = Math.min(grouped[k].first_seen, c.first_seen);
    if (!grouped[k].remotes.includes(c.remote)) grouped[k].remotes.push(c.remote);
    grouped[k].remote = grouped[k].remotes.join(", ");
  }
  const open = Object.values(grouped).sort((a, b) => b.first_seen - a.first_seen);
  $("live-open-h").hidden = !open.length || !["timeline", "table"].includes(liveView);
  $("live-open").replaceChildren(...(liveView === "timeline" ? open.map((c) => callRow(c, true))
    : liveView === "table" && open.length ? [fmTable({ id: "calls-open", rows: open, page: 10,
      rowKey: (c) => (c.pid || c.process) + "|" + c.service + "|" + c.remote,
      columns: [{ key: "since", label: "Open since", fixed: true, sort: (c) => c.first_seen, render: (c) => ago(c.first_seen) },
        { key: "program", label: "Program", get: whoOf }, { key: "service", label: "AI service" },
        { key: "count", label: "Connections", num: true }, { key: "hosts", label: "Address", get: (c) => (c.hosts || []).join(", ") },
        { key: "remote", label: "IP address", def: false }],
      expand: (c, box) => box.appendChild(callDetail(c, true)) })] : []));
  // Main list
  let nodes;
  if (liveView === "table") {
    nodes = callTable(rows);
  } else if (liveView === "provider") {
    const by = {};
    for (const r of rows) (by[r.service] ||= []).push(r);
    nodes = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([svc, items]) =>
      groupCard("p|" + svc, svc, items, (list, tally) => {
        list("Used by", tally(whoOf));
        list("Addresses and what they're for", tally((i) => (i.hosts || [i.name]).filter(Boolean).map((h) => h + (i.purpose ? " — " + i.purpose : ""))));
        list("Models", tally((i) => i.model || i.models));
        list("How Frogmouth knows", tally((i) => i.evidence));
      }));
  } else if (liveView === "source") {
    const by = {};
    for (const r of rows) (by[whoOf(r)] ||= []).push(r);
    nodes = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([who, items]) =>
      groupCard("s|" + who, who, items, (list, tally) => {
        list("AI services", tally((i) => i.service));
        list("Commands", tally((i) => i.cmdline));
        list("Models", tally((i) => i.model || i.models));
        list("Program file", tally((i) => i.exe));
      }));
  } else if (liveView === "person") {
    const by = {};
    for (const r of rows) (by[personKey(r)] ||= []).push(r);
    nodes = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([key, items]) =>
      groupCard("u|" + key, personLabel(key), items, (list, tally) => {
        list("AI services", tally((i) => i.service));
        list("Programs", tally(whoOf));
        list("Countries their data went to", tally((i) => (((liveData && liveData.context && liveData.context.about) || {})[i.service] || {}).country));
        list("Models", tally((i) => i.model || i.models));
      }));
  } else if (liveView === "map") {
    nodes = mapView(rows);
  } else if (liveView === "world") {
    nodes = worldView(rows);
  } else {
    nodes = dayTimeline(rows);
  }
  $("live-recent-h").textContent = { table: "Every call (" + tzName() + ")", timeline: "Timeline by day (" + tzName() + ")", provider: "By provider", source: "By program, VM or container", person: "By person (login account)", map: "Map: what touches what, and where your data goes", world: "World: where your AI data goes" }[liveView];
  if (typeof fmCountry !== "undefined" && fmCountry) {
    const chip = el("button", "chip", "Only: " + fmCountry + " ✕");
    chip.type = "button";
    chip.setAttribute("aria-pressed", "true");
    chip.addEventListener("click", () => { fmCountry = null; renderLive(); });
    $("live-summary").appendChild(document.createTextNode(" "));
    $("live-summary").appendChild(chip);
  }
  $("live-recent").replaceChildren(...(nodes.length ? nodes : [el("div", "empty", q || liveCats.size ? "Nothing matches those filters."
    : (liveData.remote ? "Nothing synced from that computer in this period." : "No AI activity seen in this period yet. Press Watch live, then use an AI app to see it appear."))]));
  $("live-pill").hidden = !liveOn;
  if (typeof setTabCount === "function") setTabCount("activity", all.length || "");
  // Overview: the World picture of the last 24 hours, whatever view the activity page is on
  const ow = $("ov-world");
  if (ow && typeof worldView === "function") {
    const day = all.filter((c) => Date.now() / 1000 - c.ts < 86400);
    ow.replaceChildren(...(day.length ? worldView(day) : [el("p", "muted small", "No AI activity in the last 24 hours.")]));
  }
  const sp = $("live-sensor");
  sp.textContent = liveData.sensor ? "sensor on" : "";
  sp.className = "pill" + (liveData.sensor ? " blocked" : "");
  sp.hidden = !liveData.sensor;
  const dq = current === "this" ? "" : "&device=" + encodeURIComponent(current);
  $("live-export").href = "/api/export?hours=" + liveHours + dq;
}

async function loadLive() {
  const dq = current === "this" ? "" : "&device=" + encodeURIComponent(current);
  liveData = await api("/api/live?hours=" + liveHours + dq);
  renderLive();
  if (typeof renderHome === "function" && typeof currentPage !== "undefined" && currentPage === "overview") renderHome();
}

function setLive(on) {
  liveOn = on;
  $("live-toggle").textContent = on ? "Stop watching" : "Watch live";
  $("live-toggle").classList.toggle("primary", !on);
  clearInterval(liveTimer);
  if (on) { loadLive(); liveTimer = setInterval(loadLive, 3000); }
  renderLive();
}

// ---- What Frogmouth can see: the three levels, and moving between them ----
let tierPoll = null;
function renderRights(r) {
  const box = $("tiers"), pill = $("tier-pill"), msg = $("tier-msg");
  box.textContent = "";
  const now = r.tiers.find((t) => t.current);
  pill.textContent = r.remote ? "changed on that computer" : (now ? now.name : "");
  pill.className = "pill" + (r.current === "enhanced" ? " blocked" : "");
  $("tier-lead").textContent = r.remote
    ? "Each computer picks its own level. To change it, open Frogmouth on that computer."
    : "Three levels. You choose, and you can move up or back at any time. Your system asks for the admin password, never Frogmouth.";
  const job = r.job || {};
  const busy = job.state === "running";
  for (const t of r.tiers) {
    const fullOn = t.id === "full" && r.full && r.full.on;
    const c = el("div", "tier" + (t.current || fullOn ? " now" : "") + (t.available ? "" : " off"));
    const h = el("h3", null, t.name);
    if (t.current) h.appendChild(el("span", "badge", "this computer"));
    if (fullOn) h.appendChild(el("span", "badge", "on"));
    if (!t.available) h.appendChild(el("span", "badge", "planned · switched off"));
    c.appendChild(h);
    c.appendChild(el("div", "needs muted", t.rights));
    c.appendChild(el("div", "sub", "Sees"));
    const ul = el("ul"); for (const x of t.sees) ul.appendChild(el("li", null, x)); c.appendChild(ul);
    c.appendChild(el("div", "sub", "Limits"));
    const ul2 = el("ul"); for (const x of t.limits) ul2.appendChild(el("li", null, x)); c.appendChild(ul2);
    const act = el("div", "act");
    if (!r.remote && t.id === "enhanced" && r.current === "standard") {
      if (r.can_upgrade) act.appendChild(btn(busy ? "Waiting for your password…" : "Move up to Medium", "primary", () => tierAction("upgrade")));
      else act.appendChild(codeLine(r.manual.upgrade));
    } else if (!r.remote && t.id === "standard" && r.sensor.installed) {
      if (r.can_downgrade) act.appendChild(btn(busy ? "Waiting for your password…" : "Back to Basic", "", () => tierAction("downgrade")));
      else act.appendChild(codeLine(r.manual.downgrade));
    } else if (t.id === "enhanced" && r.sensor_behind) {
      act.appendChild(el("div", "small warn-text", (r.sensor_note || "The sensor is on v" + r.sensor.version + ", older than Frogmouth.") + " It's admin-owned, so it needs your password."));
      if (r.can_update_sensor) act.appendChild(btn(busy ? "Waiting for your password…" : "Update the sensor", "primary", () => tierAction("update_sensor")));
      else act.appendChild(codeLine(r.manual.upgrade));
    } else if (t.id === "enhanced" && t.current && r.sensor_note) {
      act.appendChild(el("div", "small muted", r.sensor_note));
    } else if (!r.remote && t.id === "full") {
      const go = el("a", "btn" + (fullOn ? "" : " primary"), fullOn ? "See conversations or turn off" : "Switch on Full…");
      go.href = "#sec-full";
      act.appendChild(go);
    } else if (!t.available) {
      act.appendChild(el("div", "muted small", "Not in this version. It would only ever be turned on by you, with everyone in the house agreeing."));
    }
    for (const b of act.querySelectorAll("button")) b.disabled = busy;
    if (act.childNodes.length) c.appendChild(act);
    box.appendChild(c);
  }
  if (r.old_sensor && !r.remote) {
    const n = el("div", "banner");
    n.appendChild(el("span", null, "The old Porchlight sensor is still installed. Use Move up to Medium to swap it for Frogmouth's: that removes the old one."));
    box.prepend(n);
  }
  if (r.choices && !r.remote) {
    const f = document.querySelector("footer span");
    if (f) f.textContent = [r.choices.allow, r.choices.warn, r.choices.block, r.choices.never].join(" ");
  }
  const nv = $("never"); nv.textContent = "";
  for (const x of r.never) nv.appendChild(el("li", null, x));
  msg.textContent = "";
  if (job.state && job.state !== "idle" && !r.remote) {
    const fresh = Date.now() / 1000 - (job.finished || job.started) < 600;
    if (busy || fresh) {
      msg.appendChild(el("span", null, job.message || ""));
      if (job.state === "failed") msg.appendChild(codeLine(r.manual[job.action] || ""));
    }
  }
  clearTimeout(tierPoll);
  if (busy) tierPoll = setTimeout(loadRights, 3000);
}

async function loadRights() {
  const dq = current === "this" ? "" : "?device=" + encodeURIComponent(current);
  try { renderRights(await api("/api/rights" + dq)); } catch (e) { /* shown on next refresh */ }
}

async function tierAction(action) {
  const r = await api("/api/tier", { action });
  if (r.error) {
    $("tier-msg").textContent = r.error + " ";
    if (r.manual) $("tier-msg").appendChild(codeLine(r.manual));
    return;
  }
  loadRights();
}

async function refresh() {
  const hh = await api("/api/household");
  renderHousehold(hh);
  const dq = current === "this" ? "" : "device=" + encodeURIComponent(current);
  const [sum, findings, actList, removed] = await Promise.all([
    api("/api/summary" + (dq ? "?" + dq : "")), api("/api/findings" + (dq ? "?" + dq : "")),
    api("/api/activity?hours=24" + (dq ? "&" + dq : "")), api("/api/removed" + (dq ? "?" + dq : ""))]);
  viewingRemote = !!sum.remote;
  // Frogmouth was updated while this page was open: reload so the new version shows, no click needed
  if (!viewingRemote) {
    if (window.fmVersion && sum.version && window.fmVersion !== sum.version) { location.reload(); return; }
    window.fmVersion = sum.version;
  }
  if (!liveOn) loadLive();
  loadRights();
  renderShareBadge(sum.sharing);
  loadData();
  loadUpdates();
  loadBlocks();
  for (const b of document.querySelectorAll(".seg button")) b.disabled = viewingRemote;
  $("viewing").hidden = !viewingRemote;
  // Troubleshooting works on whichever computer is showing; for another one the hub sends it a job
  const target = viewingRemote && lastHH ? (lastHH.computers || []).find((c) => c.id === current) : null;
  $("trouble-for").textContent = target ? "for " + target.name + " (sent from the hub, done on its next check-in)" : "";
  const jobs = $("jobs");
  jobs.hidden = !(target && target.commands && target.commands.length);
  if (target && target.commands) {
    const words = { waiting: "waiting for it to check in", sent: "sent, waiting for it to finish", done: "done", refused: "refused (it has hub jobs switched off)" };
    jobs.replaceChildren(el("h4", null, "Recent jobs for " + target.name), ...target.commands.slice().reverse().map((c) => {
      const r = el("div", "job " + c.status);
      r.append(el("span", null, c.label), el("span", "muted small", words[c.status] + " · asked " + ago(c.created)));
      return r;
    }));
  }
  const kindLabel = { mcp: "MCP tool", app: "AI app or tool", extension: "browser extension", local_model: "local AI model" };
  $("sec-gone").hidden = !removed.length;
  $("list-gone").replaceChildren(...removed.map((r) => {
    const row = el("div", "item gone");
    const b = el("div", "body");
    b.appendChild(el("div", "title", r.title));
    b.appendChild(el("div", "detail", (kindLabel[r.kind] || r.kind) + " · " + (r.stopped ? "stopped running " : "no longer found ") + ago(r.ts)));
    row.appendChild(b);
    return row;
  }));
  if (viewingRemote) {
    $("viewing").textContent = "Showing " + sum.hostname + ", last synced " + ago(sum.last_sync) +
      ". Allow, Warn and Block for that computer are changed on that computer for now.";
  }
  $("host").textContent = sum.hostname;
  const wsN = document.querySelector(".side-ws-n"), wsS = document.querySelector(".side-ws-s");
  if (wsN) wsN.textContent = sum.hostname || "Frogmouth";
  if (wsS) wsS.textContent = sum.is_hub ? "Household hub" : "This computer";
  if (!viewingRemote && $("name-input")) {
    const ni = $("name-input");
    if (document.activeElement !== ni) ni.value = sum.display_name || "";
    ni.placeholder = sum.real_hostname || "e.g. Study PC";
    $("name-clear").hidden = !sum.display_name;
    if ($("names-lead")) $("names-lead").textContent = sum.is_hub
      ? "Give this hub a friendly name instead of its system one (" + (sum.real_hostname || "system name") + "). The other computers see this as the hub's name, and it shows in reports."
      : "Give this computer a friendly name instead of its system one (" + (sum.real_hostname || "system name") + "). It shows here, in reports, and to the other computers in your household.";
  }
  $("ver").textContent = "v" + sum.version;
  const vp = $("ver-pill");
  vp.textContent = sum.remote ? "v" + sum.version + " on that computer" : "v" + sum.version + (sum.update_line ? " · " + sum.update_line : "");
  vp.className = "ver-pill" + (sum.update && !sum.remote ? " up" : "");
  const ls = $("lastscan");
  ls.textContent = "Scanned " + ago(sum.last_discovery);
  ls.title = "Last full scan " + ago(sum.last_discovery) + " · network checked " + ago(sum.last_connection_scan);
  $("history").checked = sum.read_history;
  const ports = sum.ports || {};
  const setPort = (id, v) => { const e = $(id); if (e && v && document.activeElement !== e) e.value = v; };
  setPort("port-portal", ports.portal);
  setPort("port-hub", ports.hub);
  setPort("port-fullinspect", ports.fullinspect);
  const hubRow = $("port-hub-row");
  if (hubRow) hubRow.style.display = sum.is_hub ? "" : "none";   // only the hub's own port is editable here
  const viewer = sum.role === "viewer";
  document.body.classList.toggle("role-viewer", viewer);
  const vb = $("viewer-banner"); if (vb) vb.hidden = !viewer;
  const stab = $("tab-settings"); if (stab) stab.style.display = viewer ? "none" : "";   // no settings for a read-only link
  if (sum.theme && sum.theme !== themePref && THEMES.includes(sum.theme)) applyTheme(sum.theme, false);
  const sen = sum.sensor || {}, pill = $("sensor-pill"), stext = $("sensor-text");
  if (sen.running) {
    const old = sen.version && sen.version !== sum.version;
    pill.textContent = old ? "running · needs update" : "running"; pill.className = "pill " + (old ? "partly" : "blocked");
    stext.textContent = "Seeing exact names, VMs and containers. " + (sen.recorded || 0) + " AI records since it started." +
      (old ? " It's on v" + sen.version + ": run  sudo ./install-sensor.sh  from the new package to update it (tray updates don't touch it, on purpose)." : "");
  } else {
    pill.textContent = sen.installed ? "stopped" : "not installed"; pill.className = "pill " + (sen.installed ? "not" : "");
    stext.textContent = (sen.installed ? "It's installed but not running. Try Back to Basic and Move up to Medium again. " : "") +
      "Optional: it's what Medium adds. See What Frogmouth can see, above, to move up.";
  }
  const auto = sum.autostart || {};
  for (const [id, kind] of [["auto-service", "service"], ["auto-tray", "tray"]]) {
    $(id).checked = !!auto[kind];
    $(id).disabled = auto[kind] === null || auto[kind] === undefined;
  }

  const act = {};
  for (const a of actList) act[a.service] = a;
  const byKind = (k) => findings.filter((f) => f.kind === k);

  // Services: anything with activity in the last 24 h, plus visit-only sightings
  const svcKeys = new Set(actList.map((a) => a.service));
  const svc = byKind("service").filter((f) => svcKeys.has(f.key));
  for (const a of actList) {
    if (!svc.some((f) => f.key === a.service)) {
      svc.push({ kind: "service", key: a.service, title: a.service, severity: "low", choice: "allow",
                 detail: { meaning: "Visited in a web browser today." } });
    }
  }
  const high = findings.filter((f) => f.severity === "high");

  const tiles = [
    ["Things to check", high.length, high.length ? "warn" : "", high.length ? "#sec-check" : "#sec-svc"],
    ["AI services today", svc.length, "", "#sec-svc"],
    ["MCP tools", byKind("mcp").length, "", "#sec-mcp"],
    ["Local models", byKind("local_model").length, "", "#sec-local"],
    ["AI extensions", byKind("extension").length, "", "#sec-ext"],
    ["AI apps and tools", byKind("app").length, "", "#sec-app"],
  ];
  $("tiles").replaceChildren(...tiles.map(([label, n, cls, href]) => {
    const t = el("a", "tile " + (cls || ""));
    t.href = href;
    t.appendChild(el("div", "n", String(n)));
    t.appendChild(el("div", "muted small", label));
    return t;
  }));

  $("sec-check").hidden = !high.length;
  if (typeof setTabCount === "function") {
    setTabCount("overview", high.length || "", high.length > 0);
    setTabCount("apps", byKind("mcp").length + byKind("local_model").length + byKind("extension").length + byKind("app").length + svc.length);
  }
  findingTable("list-check", high, act, "");
  findingTable("list-svc", svc, act, "No AI services seen in the last 24 hours.", [
    { key: "browsers", label: "Browsers", auto: true, get: (f) => ((act[f.key] || {}).browsers || []).join(", ") },
    { key: "minutes", label: "Minutes today", num: true, auto: true, get: (f) => (act[f.key] || {}).minutes_active || null },
    { key: "visits", label: "Visits", num: true, auto: true, get: (f) => (act[f.key] || {}).visits || null },
    { key: "upload", label: "Largest send", num: true, auto: true, sort: (f) => (act[f.key] || {}).largest_upload_bytes || 0,
      get: (f) => (act[f.key] || {}).largest_upload_bytes || null, render: (f) => bytes((act[f.key] || {}).largest_upload_bytes) || "" }]);
  // MCP tools grouped by the app they're set up in
  // MCP tools: one table, with the app each one is set up in as a column you can sort by
  findingTable("list-mcp", byKind("mcp"), act, "No MCP tools found in any app's settings.", [
    { key: "app", label: "Set up in", get: (f) => f.detail.app || "Running, not in any config" },
    { key: "transport", label: "Runs", get: (f) => (f.detail.transport || "").startsWith("remote") ? "on the internet" : (f.detail.transport || "") },
    { key: "powers", cls: "fmt-wrap", label: "Can use", auto: true, get: (f) => (f.detail.powers || []).join(", ") },
    { key: "project", label: "Project", auto: true, get: (f) => f.detail.project || "" },
    { key: "config", label: "Settings file", def: false, get: (f) => f.detail.config_file || "" },
    { key: "command", label: "Command", def: false, get: (f) => f.detail.command || f.detail.cmdline || "" }]);
  findingTable("list-local", byKind("local_model"), act, "No local AI models found.");
  findingTable("list-ext", byKind("extension"), act, "No AI browser extensions found.");
  findingTable("list-app", byKind("app"), act, "No AI apps or command-line tools found.");
}

document.addEventListener("DOMContentLoaded", () => {
  $("scan").addEventListener("click", async () => {
    if (viewingRemote) {   // from the hub: ask that computer to scan
      await api("/api/household", { action: "remote", id: current, command: "scan" });
      $("lastscan").textContent = "Scan sent, it runs when that computer next checks in";
      refresh();
      return;
    }
    $("scan").disabled = true;
    await api("/api/scan", {});
    setTimeout(async () => { await refresh(); $("scan").disabled = false; }, 4000);
  });
  $("history").addEventListener("change", (e) => api("/api/settings", { read_history: e.target.checked }));
  const portSave = $("port-save");
  if (portSave) portSave.addEventListener("click", async () => {
    const msg = $("port-msg");
    const body = {};
    for (const [id, key] of [["port-portal", "portal_port"], ["port-hub", "hub_port"], ["port-fullinspect", "fullinspect_port"]]) {
      const e = $(id);
      if (!e || (id === "port-hub" && $("port-hub-row").style.display === "none")) continue;
      const v = parseInt(e.value, 10);
      if (v) body[key] = v;
    }
    portSave.disabled = true; msg.textContent = "Saving…"; msg.className = "muted small";
    try {
      const r = await api("/api/settings", body);
      if (r && r.error) {
        msg.textContent = r.error + (r.suggest ? " Try " + r.suggest + "." : ""); msg.className = "small warn-text";
        if (r.suggest && r.field) { const f = { portal_port: "port-portal", hub_port: "port-hub", fullinspect_port: "port-fullinspect" }[r.field]; if (f) $(f).value = r.suggest; }
      } else {
        msg.textContent = (r && r.notes && r.notes.length) ? r.notes.join(" ") : "Saved.";
        msg.className = "small ok-text";
      }
    } catch (err) {
      msg.textContent = "Couldn't save — is Frogmouth still running?"; msg.className = "small warn-text";
    }
    portSave.disabled = false;
  });
  async function renderViewerLink() {
    const offV = $("viewer-off-view"), onV = $("viewer-on-view");
    if (!offV || !onV) return;
    let r = {};
    try { r = await api("/api/viewer-link"); } catch (e) { return; }
    offV.hidden = !!r.on; onV.hidden = !r.on;
    if (r.on) $("viewer-url").value = r.url || "";
  }
  const vCreate = $("viewer-create");
  if (vCreate) {
    const act = async (action) => {
      const r = await api("/api/viewer-link", { action });
      await renderViewerLink();
      const m = $("viewer-msg"); if (m && action === "rotate") { m.textContent = "New link made — the old one no longer works."; m.className = "small ok-text"; }
    };
    vCreate.addEventListener("click", () => act("create"));
    $("viewer-rotate").addEventListener("click", () => act("rotate"));
    $("viewer-off").addEventListener("click", () => act("off"));
    $("viewer-copy").addEventListener("click", () => {
      const inp = $("viewer-url"); inp.select();
      navigator.clipboard?.writeText(inp.value);
      const m = $("viewer-msg"); if (m) { m.textContent = "Copied."; m.className = "small ok-text"; }
    });
    renderViewerLink();
  }
  for (const [id, kind] of [["auto-service", "service"], ["auto-tray", "tray"]]) {
    $(id).addEventListener("change", (e) => api("/api/settings", { ["autostart_" + kind]: e.target.checked }));
  }
  for (const b of document.querySelectorAll("#settings-nav [data-goto]")) {
    b.addEventListener("click", () => { const t = $(b.dataset.goto); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
  }
  $("live-toggle").addEventListener("click", () => setLive(!liveOn));
  $("live-filter").addEventListener("input", renderLive);
  $("live-hours").addEventListener("change", (e) => { liveHours = Number(e.target.value); loadLive(); });
  for (const b of document.querySelectorAll("[data-live-view]")) {
    b.addEventListener("click", () => {
      liveView = b.dataset.liveView;
      for (const x of document.querySelectorAll("[data-live-view]")) x.setAttribute("aria-pressed", String(x === b));
      renderLive();
    });
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && liveOn) setLive(false); });
  for (const s of document.querySelectorAll("[data-theme-select]")) {
    s.value = themePref;
    s.addEventListener("change", () => applyTheme(s.value, true));
  }
  applyTheme(themePref, false);
  if (location.hash === "#household") hhOpen = true;
  $("device").addEventListener("change", (e) => { current = e.target.value; refresh(); });
  const resetAsk = {
    history: "Clear the history and logs? Your Allow/Warn/Block choices and household are kept.",
    all: "Reset Frogmouth to how it was when first installed? Your choices and settings are cleared; household membership is kept.",
  };
  for (const b of document.querySelectorAll("[data-reset]")) {
    b.addEventListener("click", async () => {
      const level = b.dataset.reset;
      const who = viewingRemote && lastHH ? ((lastHH.computers || []).find((c) => c.id === current) || {}).name : null;
      if (resetAsk[level] && !confirm((who ? "On " + who + ": " : "") + resetAsk[level])) return;
      if (viewingRemote) {
        const r = await api("/api/household", { action: "remote", id: current, command: level });
        $("reset-msg").className = r.error ? "msg err" : "msg";
        $("reset-msg").textContent = r.error || "Sent. It runs when that computer next checks in (within a minute).";
        refresh();
        return;
      }
      for (const x of document.querySelectorAll("[data-reset]")) x.disabled = true;
      $("reset-msg").textContent = "Scanning again…";
      await api("/api/reset", { level });
      setTimeout(async () => {
        await refresh();
        $("reset-msg").textContent = "Done. What's listed now is what's on this computer right now.";
        for (const x of document.querySelectorAll("[data-reset]")) x.disabled = false;
      }, 5000);
    });
  }
  // Name this computer / hub
  const saveName = async (value) => {
    await api("/api/settings", { display_name: value });
    $("name-msg").textContent = value ? "Saved. Showing as “" + value + "” everywhere." : "Back to the system name.";
    await refresh();
    setTimeout(() => { $("name-msg").textContent = ""; }, 4000);
  };
  if ($("name-save")) $("name-save").addEventListener("click", () => saveName($("name-input").value.trim()));
  if ($("name-input")) $("name-input").addEventListener("keydown", (e) => { if (e.key === "Enter") saveName($("name-input").value.trim()); });
  if ($("name-clear")) $("name-clear").addEventListener("click", () => { $("name-input").value = ""; saveName(""); });
  // #pc=<id> opens straight onto one computer (hub only)
  const m = location.hash.match(/^#pc=([0-9a-f]+)$/);
  if (m) current = m[1];
  wireData();
  refresh();
  setInterval(refresh, 15000);
});
