// Two buttons at the top: What's new (the app) and Events (what happened on your computers).
// Each opens a short summary, one line per item with "Take me there"; nothing clutters Home.
let tnOpen = null;

function tnPanel() {
  let p = document.getElementById("tn-panel");
  if (!p) {
    p = el("div", "tn-panel");
    p.id = "tn-panel";
    p.setAttribute("role", "dialog");
    p.hidden = true;
    document.body.appendChild(p);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") tnClose(); });
    document.addEventListener("click", (e) => {
      if (!p.hidden && !p.contains(e.target) && !e.target.closest(".tn-btn")) tnClose();
    });
  }
  return p;
}
function tnClose() { const p = document.getElementById("tn-panel"); if (p) p.hidden = true; tnOpen = null; }

function tnRow(title, detail, where, action, tag) {
  const r = el("div", "tn-row");
  const t = el("div", "tn-t");
  if (tag) t.appendChild(el("span", "chg-kind k-" + tag.toLowerCase(), tag));
  t.appendChild(document.createTextNode((tag ? " " : "") + title));
  if (detail) t.appendChild(el("div", "small muted", detail));
  r.appendChild(t);
  if (where) {
    const a = el("a", "btn small-btn", (action || "Take me there") + " ›");
    a.href = where.startsWith("#") || where.startsWith("/") ? where : "#";
    a.addEventListener("click", (e) => {
      if (where === "explore:top" || where === "menu:") { e.preventDefault(); }
      tnClose();
    });
    r.appendChild(a);
  }
  return r;
}

async function tnShowNew() {
  const p = tnPanel();
  let w, c;
  try { [w, c] = await Promise.all([api("/api/whatsnew"), api("/api/changelog")]); } catch (e) { return; }
  if (typeof changeData !== "undefined") changeData = c;
  const from = w.from && w.from !== w.version ? w.from : null;
  const vs = (c.versions || []).filter((v) => !from || (typeof verGt === "function" ? verGt(v.version, from) : true)).slice(0, from ? 50 : 1);
  const items = [];
  for (const v of vs) for (const s of v.sections) for (const it of s.items) items.push([v.version, s.kind, it.title]);
  const head = el("div", "tn-head");
  head.append(el("h3", "", "What's new in Frogmouth"), btn("Close ✕", "small-btn", tnClose));
  const lead = el("p", "small muted", from
    ? "You're on v" + w.version + ", updated from v" + from + ": " + items.length + " change" + (items.length === 1 ? "" : "s") + "."
    : "You're on v" + w.version + ". The changes in this version:");
  const list = el("div", "tn-list");
  // The headline features first (each with where to find it), then the rest as one line each
  const feats = (w.new && w.new.length ? w.new : w.highlights || []).slice(0, 4);
  for (const f of feats) list.appendChild(tnRow(f.title, f.what, f.where, f.action, "New"));
  const shown = new Set(feats.map((f) => f.title.toLowerCase()));
  for (const [ver, kind, title] of items.slice(0, 8)) {
    if (shown.has(title.toLowerCase())) continue;
    list.appendChild(tnRow(title, "v" + ver, null, null, kind));
  }
  const foot = el("div", "tn-foot");
  const all = el("a", "small", "Every change in detail (pick any two versions) ›");
  all.href = "#updates";
  all.addEventListener("click", tnClose);
  const ok = btn("Got it", "primary small-btn", async () => { await api("/api/whatsnew", { action: "seen" }); tnBadges(); tnClose(); });
  foot.append(all, ok);
  p.replaceChildren(head, lead, list, foot);
  p.hidden = false;
  tnOpen = "new";
}

async function tnShowEvents() {
  const p = tnPanel();
  let ev;
  try { ev = await api("/api/events" + (typeof current !== "undefined" && current !== "this" ? "?device=" + encodeURIComponent(current) : "")); } catch (e) { return; }
  const head = el("div", "tn-head");
  head.append(el("h3", "", "Events"), btn("Close ✕", "small-btn", tnClose));
  const lead = el("p", "small muted", "What happened on this computer in the last 3 days that's worth a look. For everything, see AI activity or Reports.");
  const list = el("div", "tn-list");
  const TAG = { new_ai: "New", upload: "Upload", blocked: "Blocked", change: "Change", hub: "Hub", first_seen: "First" };
  if (!ev.events.length) list.appendChild(el("p", "muted", "Nothing worth a look. All quiet."));
  for (const x of ev.events.slice(0, 12)) {
    const r = tnRow(x.title, (x.detail ? x.detail + " · " : "") + new Date(x.ts * 1000).toLocaleString(), x.where, x.action, TAG[x.kind] || "Event");
    if (x.new) r.classList.add("unseen");
    list.appendChild(r);
  }
  const foot = el("div", "tn-foot");
  const more = el("a", "small", "All AI activity ›");
  more.href = "#activity";
  more.addEventListener("click", tnClose);
  foot.append(more);
  p.replaceChildren(head, lead, list, foot);
  p.hidden = false;
  tnOpen = "events";
  api("/api/events", { action: "seen" }).then(tnBadges).catch(() => {});
}

async function tnBadges() {
  try {
    const [w, ev] = await Promise.all([api("/api/whatsnew"), api("/api/events")]);
    const setB = (id, n) => { const b = document.getElementById(id); if (b) { b.textContent = n ? String(n) : ""; b.hidden = !n; } };
    setB("tn-new-n", (w.new || []).length);
    setB("tn-ev-n", ev.unseen || 0);
  } catch (e) { /* not essential */ }
}

document.addEventListener("DOMContentLoaded", () => {
  const nb = document.getElementById("tn-new"), eb = document.getElementById("tn-ev");
  if (nb) nb.addEventListener("click", (e) => { e.stopPropagation(); tnOpen === "new" ? tnClose() : tnShowNew(); });
  if (eb) eb.addEventListener("click", (e) => { e.stopPropagation(); tnOpen === "events" ? tnClose() : tnShowEvents(); });
  setTimeout(tnBadges, 900);
  setInterval(tnBadges, 60000);
});
