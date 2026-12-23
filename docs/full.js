// Full (Conversations), the browser add-on, browser tabs and big-upload warnings.
// Everything here stays on this computer; a household hub never sees conversations.

const kb = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " bytes";
const fmWhen = (ts) => new Date(ts * 1000).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
let fullQuery = "", fullDays = 7;

function bullets(items) {
  const ul = el("ul", "plain");
  for (const t of items) ul.appendChild(el("li", "", t));
  return ul;
}

async function loadFull() {
  const body = document.getElementById("full-body");
  if (!body) return;
  if (typeof current !== "undefined" && current !== "this") {
    body.replaceChildren(el("p", "muted", "Conversations stay on the computer they happened on. Open Frogmouth there to see them."));
    return;
  }
  let st;
  try { st = await api("/api/full"); } catch (e) { return; }
  const pill = document.getElementById("full-pill");
  pill.textContent = st.on ? "Full is on" : "Full is off";
  pill.className = "pill" + (st.on ? " partly" : "");
  if (typeof setTabCount === "function") setTabCount("full", st.on ? (st.saved || "") : "");
  if (!st.on) return renderFullOff(body, st);
  const data = await api("/api/conversations?days=" + fullDays + "&q=" + encodeURIComponent(fullQuery));
  renderFullOn(body, st, data.conversations || []);
}

function renderFullOff(body, st) {
  const nodes = [];
  nodes.push(el("p", "lead", "Full lets you read what's actually said to AI on this computer: your prompts, the answers, the model, which program sent it, and the names of files you upload."));
  const grid = el("div", "means-grid");
  const col = (h, items) => { const c = el("div", "means-col"); c.append(el("h3", "", h), bullets(items)); grid.appendChild(c); };
  col("What it does", ["Only AI sites go through Frogmouth's inspector on this computer. Every other site, your bank included, goes straight out as before.",
    "Some apps refuse to be inspected on purpose. Frogmouth notices and lets them through untouched."]);
  col("Your data", ["Conversations stay on this computer, never sent to a household hub or anywhere else.",
    "Passwords, keys and card numbers are masked before saving, and you get a warning if one was sent.",
    "Deleted automatically after the days you pick below, or any time you click Delete."]);
  col("How to back out", ["One click turns it off: the certificate is removed, its key deleted, and your old proxy setting put back.",
    "Anyone who logs on to this computer is told Full is on."]);
  nodes.push(grid);
  if (st.needs && st.needs.length) {
    nodes.push(el("p", "warnline", "First, on Linux, browsers need one small tool. Paste this in a terminal, then come back:"));
    nodes.push(codeLine(st.needs[0]));
  }
  if (!st.openssl) nodes.push(el("p", "warnline", "Full needs the openssl command. On Windows, install Git for Windows (it includes it), then come back."));
  const form = el("div", "full-form");
  const agree = document.createElement("input");
  agree.type = "checkbox"; agree.id = "full-agree";
  const lab = el("label", "check");
  lab.append(agree, el("span", "", "I understand Full records what I (and anyone using this account) say to AI on this computer, and I'll tell anyone else who uses it."));
  const keep = document.createElement("select");
  keep.id = "full-keep";
  for (const d of [1, 3, 7, 14, 30, 90]) {
    const o = document.createElement("option"); o.value = d; o.textContent = "Keep for " + d + (d === 1 ? " day" : " days");
    if (d === 7) o.selected = true;
    keep.appendChild(o);
  }
  const go = el("button", "btn primary", "Switch on Full");
  go.disabled = true;
  agree.addEventListener("change", () => { go.disabled = !agree.checked; });
  const out = el("div", "msg");
  go.addEventListener("click", async () => {
    go.disabled = true; go.textContent = "Switching on… (your computer may ask you to confirm)";
    const r = await api("/api/full", { action: "on", agree: true, keep_days: Number(keep.value) });
    out.replaceChildren(...(r.steps || []).map(([what, ok, why]) => el("div", ok ? "ok-line" : "bad-line", (ok ? "✓ " : "✗ ") + what + (why && !ok ? " (" + why + ")" : ""))));
    if (r.ok) { out.appendChild(el("p", "lead", r.next || "Done.")); setTimeout(loadFull, 1500); }
    else { out.appendChild(el("p", "bad-line", r.error || "Didn't switch on. Nothing was changed.")); go.disabled = false; go.textContent = "Switch on Full"; }
  });
  form.append(lab, el("div", "row", ""), keep, go, out);
  nodes.push(form);
  body.replaceChildren(...nodes);
}

function renderFullOn(body, st, convs) {
  const bar = el("div", "full-bar");
  const q = document.createElement("input");
  q.type = "search"; q.placeholder = "Search prompts, answers, apps…"; q.value = fullQuery;
  q.addEventListener("change", () => { fullQuery = q.value; loadFull(); });
  const days = document.createElement("select");
  for (const d of [1, 3, 7, 30, 90]) {
    const o = document.createElement("option"); o.value = d; o.textContent = "Last " + d + (d === 1 ? " day" : " days");
    if (d === fullDays) o.selected = true; days.appendChild(o);
  }
  days.addEventListener("change", () => { fullDays = Number(days.value); loadFull(); });
  const keep = document.createElement("select");
  for (const d of [1, 3, 7, 14, 30, 90]) {
    const o = document.createElement("option"); o.value = d; o.textContent = "Keep " + d + (d === 1 ? " day" : " days");
    if (d === st.keep_days) o.selected = true; keep.appendChild(o);
  }
  keep.addEventListener("change", async () => { await api("/api/full", { action: "keep", days: Number(keep.value) }); loadFull(); });
  const delAll = el("button", "btn danger", "Delete all conversations");
  delAll.addEventListener("click", async () => {
    if (!confirm("Delete every saved conversation? This can't be undone.")) return;
    await api("/api/full", { action: "delete", all: true }); loadFull();
  });
  const off = el("button", "btn", "Turn Full off…");
  off.addEventListener("click", async () => {
    const also = confirm("Turn Full off?\n\nOK also deletes the saved conversations. Cancel keeps them (they still expire).");
    const r = await api("/api/full", { action: "off", delete: also });
    alert((r.steps || []).join("\n") + "\n\nRestart your browsers and AI apps.");
    loadFull(); if (typeof loadRights === "function") loadRights(); if (typeof renderHome === "function") renderHome();
  });
  bar.append(q, days, keep, delAll, off);
  const nodes = [el("p", "muted small", "Full has been on since " + new Date(st.since * 1000).toLocaleDateString() +
    ". Only AI sites are inspected; everything stays on this computer. " + st.saved + " saved."), bar];
  if (st.refused && st.refused.length) {
    const r = el("div", "note-line");
    r.append(el("span", "", "These refused inspection and are passed through untouched: " + st.refused.join(", ") + ". "));
    const again = el("button", "btn quiet", "Try them again");
    again.addEventListener("click", async () => { await api("/api/full", { action: "retry" }); loadFull(); });
    r.appendChild(again);
    nodes.push(r);
  }
  if (!convs.length) nodes.push(el("p", "muted", fullQuery ? "Nothing matches." : "Nothing yet. Restart your browser and AI apps, then use one: it shows up here within a few seconds."));
  if (convs.length) nodes.push(convTable(convs));
  body.replaceChildren(...nodes);
}

function clip(text, n) {
  const box = el("div", "conv-text");
  if (!text) return box;
  if (text.length <= n) { box.textContent = text; return box; }
  box.textContent = text.slice(0, n) + "…";
  const more = el("button", "linkbtn", "Show all");
  more.addEventListener("click", () => { box.textContent = text; });
  const wrap = el("div", "");
  wrap.append(box, more);
  return wrap;
}

// Conversations as one table: who asked what, where, flags and size; click a row to read it all
function convTable(convs) {
  const short = (t, n) => !t ? "" : t.length > n ? t.slice(0, n) + "…" : t;
  return fmTable({ id: "convs", rows: convs, page: 25, rowKey: (c) => c.id, rowClass: (c) => c.flags.length ? "flagged" : "",
    columns: [
      { key: "ts", label: "When", fixed: true, sort: (c) => c.ts, render: (c) => fmWhen(c.ts) },
      { key: "program", label: "Program", get: (c) => (typeof niceName === "function" ? niceName(c.program) : c.program) || "An app",
        render: (c) => c.program ? exLink("program", c.program, (typeof niceName === "function" ? niceName(c.program) : c.program), "strong") : "An app" },
      { key: "service", label: "AI service", render: (c) => exLink("service", c.service, c.service, "strong"), get: (c) => c.service },
      { key: "model", label: "Model", auto: true },
      { key: "prompt", cls: "fmt-wrap", label: "Asked", get: (c) => short(c.prompt, 140) },
      { key: "answer", cls: "fmt-wrap", label: "Answer", def: false, get: (c) => short(c.answer, 140) },
      { key: "files", label: "Files", num: true, auto: true, get: (c) => c.files.length || null },
      { key: "flags", label: "Flags", auto: true, get: (c) => c.flags,
        render: (c) => { const b = el("span", "fmt-badges"); for (const x of c.flags) b.appendChild(el("span", "svc rag-red", x)); return b; } },
      { key: "up", label: "Sent", num: true, def: false, render: (c) => kb(c.up), sort: (c) => c.up },
      { key: "down", label: "Received", num: true, def: false, render: (c) => kb(c.down), sort: (c) => c.down },
      { key: "del", label: "", fixed: true, cls: "fmt-sticky", render: (c) => {
        const d = el("button", "linkbtn", "Delete");
        d.addEventListener("click", async () => { await api("/api/full", { action: "delete", ids: [c.id] }); loadFull(); });
        return d;
      } },
    ],
    expand: (c, box) => box.appendChild(convCard(c)) });
}

function convCard(c) {
  const card = el("article", "conv" + (c.flags.length ? " flagged" : ""));
  const head = el("div", "conv-head");
  const who = (typeof niceName === "function" ? niceName(c.program) : c.program) || "An app";
  head.append(c.program ? exLink("program", c.program, who, "strong") : el("b", "", who), el("span", "muted", " → "),
    exLink("service", c.service, c.service, "strong"),
    c.model ? el("span", "chip", c.model) : el("span", ""), el("span", "muted small conv-when", fmWhen(c.ts)));
  const del = el("button", "linkbtn", "Delete");
  del.addEventListener("click", async () => { await api("/api/full", { action: "delete", ids: [c.id] }); card.remove(); });
  head.appendChild(del);
  card.appendChild(head);
  if (c.flags.length) {
    const f = el("div", "conv-flags");
    for (const x of c.flags) f.appendChild(el("span", "svc rag-red", x));
    card.appendChild(f);
  }
  if (c.prompt) { card.appendChild(el("div", "conv-label", "Asked")); card.appendChild(clip(c.prompt, 400)); }
  if (c.files.length) {
    const fl = el("div", "conv-files");
    for (const f of c.files) fl.appendChild(el("span", "chip", "📎 " + f.name + " · " + kb(f.size)));
    card.appendChild(fl);
  }
  if (c.answer) { card.appendChild(el("div", "conv-label", "Answer")); card.appendChild(clip(c.answer, 600)); }
  card.appendChild(el("div", "muted small", "Sent " + kb(c.up) + " · received " + kb(c.down)));
  return card;
}

// ---- Browser add-on and tabs ----
async function loadAddon() {
  let a;
  try { a = await api("/api/addon"); } catch (e) { return; }
  const pill = document.getElementById("addon-pill");
  const fresh = a.last_seen && Date.now() / 1000 - a.last_seen < 3 * 86400;
  pill.textContent = fresh ? "connected" : "not connected";
  pill.className = "pill" + (fresh ? " blocked" : "");
  const b = document.getElementById("addon-body");
  if (b && a.key) {
    const ua = navigator.userAgent;
    const ff = /Firefox\//.test(ua);
    const steps = ff ? [
      "Open about:debugging#/runtime/this-firefox in a new tab",
      "Click Load Temporary Add-on… and pick manifest.json in the folder below (Firefox forgets it when it restarts, until it's published)",
      "Click the Frogmouth icon in the toolbar and enter the pairing code",
    ] : [
      "Open " + (/Edg\//.test(ua) ? "edge://extensions" : /Brave/.test(ua) || navigator.brave ? "brave://extensions" : "chrome://extensions") + " in a new tab",
      "Turn on Developer mode (top right), then click Load unpacked and pick the folder below",
      "Click the Frogmouth icon (puzzle piece › pin it) and enter the pairing code",
    ];
    const ol = el("ol", "steps123");
    for (const s of steps) ol.appendChild(el("li", "", s));
    const code = el("div", "pair");
    code.append(el("span", "muted small", "Pairing code "), el("b", "paircode", a.key));
    const newk = el("button", "linkbtn", "Make a new code");
    newk.addEventListener("click", async () => { await api("/api/addon", { action: "new_key" }); loadAddon(); });
    code.appendChild(newk);
    b.replaceChildren(ol, codeLine(a.folder), code);
    const mb = document.getElementById("upl-mb");
    if (mb && document.activeElement !== mb) mb.value = a.upload_alert_mb;
  }
  const list = document.getElementById("tabs-list");
  if (!list) return;
  if (!a.sites || !a.sites.length) {
    const p = el("p", "muted", fresh ? "No AI use from browser tabs in the last 24 hours." : "Add the browser add-on to see which tab and site is talking to AI. ");
    if (!fresh) { const l = el("a", "", "Set it up"); l.href = "#sec-addon"; p.appendChild(l); }
    list.replaceChildren(p);
    return;
  }
  list.replaceChildren(fmTable({ id: "tabs", rows: a.sites, page: 10, rowKey: (s) => s.site + "|" + (s.title || ""),
    columns: [
      { key: "site", label: "Site", fixed: true, render: (s) => { const l = el("button", "linkbtn strong", s.site); l.addEventListener("click", () => openExplore("tab", s.site)); return l; } },
      { key: "title", label: "Tab", cls: "fmt-wrap", get: (s) => s.title || "" },
      { key: "services", label: "AI used", get: (s) => Object.keys(s.services).join(", "), render: (s) => {
        const b = el("span", "fmt-badges");
        for (const [name, n] of Object.entries(s.services)) b.appendChild(el("span", "svc rag-amber", name + (n > 1 ? " ×" + n : "")));
        return b;
      } },
      { key: "sent", label: "Sent", num: true, get: (s) => s.sent || null, render: (s) => s.sent ? kb(s.sent) : "" },
      { key: "pastes", label: "Big pastes", num: true, auto: true, get: (s) => s.pastes || null },
      { key: "files", label: "Files", cls: "fmt-wrap", auto: true, get: (s) => s.files.map((f) => f.name).slice(0, 4).join(", ") },
    ] }));
}

async function loadLocks() {
  const box = document.getElementById("locks-list");
  if (!box) return;
  let s;
  try { s = await api("/api/lockdown"); } catch (e) { return; }
  if (typeof setTabCount === "function" && s.rules && s.rules.length) setTabCount("blocks", s.rules.length);
  if (!s.rules || !s.rules.length) { box.replaceChildren(el("p", "muted", "No AI lockdowns. Everything is allowed through.")); return; }
  box.replaceChildren(...s.rules.map((r) => {
    const row = el("div", "ex-row");
    row.append(el("div", "", ""), el("div", "", ""));
    row.firstChild.append(el("b", "", "🔒 " + r.label), el("div", "small muted", "since " + new Date(r.since * 1000).toLocaleDateString() + " · " + r.refused + (r.refused === 1 ? " attempt" : " attempts") + " refused this week"));
    const undo = el("button", "btn", "Undo");
    undo.addEventListener("click", async () => { await api("/api/lockdown", { action: "remove", scope: r.scope, target: r.target, service: r.service || null }); loadLocks(); });
    row.lastChild.appendChild(undo);
    return row;
  }));
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => { loadFull(); loadAddon(); loadLocks(); }, 600);
  setInterval(() => {
    if (typeof currentPage === "undefined") return;
    if (currentPage === "full") loadFull();
    if (currentPage === "activity" || currentPage === "settings") loadAddon();
    if (currentPage === "blocks") loadLocks();
  }, 15000);
  const mb = document.getElementById("upl-mb");
  if (mb) mb.addEventListener("change", async () => {
    const r = await api("/api/settings", { upload_alert_mb: Number(mb.value) });
    document.getElementById("upl-note").textContent = r.error || (Number(mb.value) ? "Saved. You'll get a desktop warning above " + mb.value + " MB." : "Saved. Upload warnings are off.");
  });
  window.addEventListener("hashchange", () => { if (location.hash === "#full" || location.hash === "#sec-full") loadFull(); });
});
