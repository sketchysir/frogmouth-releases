// Frogmouth dashboard: time zone, the timeline by day, and the Map (what touches what, and where
// the data ends up). Loaded after app.js; uses its helpers ($, el, catOf, whoOf, CAT_LABEL, callRow).

// ---- Time zone: this computer's, UTC, or any offset (half hours included) ----
const TZ_KEY = "fm_tz";
const TZ_CHOICES = [["local", "This computer's time"], ["0", "UTC"]];
for (const m of [-720, -600, -480, -420, -360, -300, -240, -180, -60, 60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 420, 480, 540, 570, 600, 630, 660, 720, 780]) {
  const s = m < 0 ? "−" : "+", a = Math.abs(m);
  TZ_CHOICES.push([String(m), "UTC" + s + String(Math.floor(a / 60)).padStart(2, "0") + ":" + String(a % 60).padStart(2, "0")]);
}
let tzPref = "local";
try { tzPref = localStorage.getItem(TZ_KEY) || "local"; } catch (e) { /* private window */ }

function tzOffsetMin(ts) {
  return tzPref === "local" ? -new Date(ts * 1000).getTimezoneOffset() : Number(tzPref);
}
function tzName() {
  if (tzPref !== "local") return (TZ_CHOICES.find((c) => c[0] === tzPref) || [0, "UTC"])[1];
  const m = -new Date().getTimezoneOffset(), a = Math.abs(m);
  return "UTC" + (m < 0 ? "−" : "+") + String(Math.floor(a / 60)).padStart(2, "0") + ":" + String(a % 60).padStart(2, "0");
}
// A Date whose UTC fields read as the chosen zone's wall clock
function shifted(ts) { return new Date(ts * 1000 + tzOffsetMin(ts) * 60000); }
function fmtTime(ts) {
  const d = shifted(ts);
  let h = d.getUTCHours();
  const ap = h < 12 ? "am" : "pm";
  h = h % 12 || 12;
  return h + ":" + String(d.getUTCMinutes()).padStart(2, "0") + ":" + String(d.getUTCSeconds()).padStart(2, "0") + " " + ap;
}
function dayKey(ts) { const d = shifted(ts); return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0"); }
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dayLabel(key) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const today = dayKey(Date.now() / 1000), yest = dayKey(Date.now() / 1000 - 86400);
  const base = DAYS[dt.getUTCDay()] + " " + d + " " + MONTHS[m - 1] + " " + y;
  return key === today ? "Today · " + base : key === yest ? "Yesterday · " + base : base;
}

// ---- Timeline, one section per day, each with an hour-by-hour strip ----
const openDays = new Set();
function dayTimeline(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = dayKey(r.ts);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(r);
  }
  const keys = [...by.keys()].sort().reverse();
  if (keys.length && !openDays.size) openDays.add(keys[0]);
  return keys.map((k) => {
    const items = by.get(k);
    const det = el("details", "day");
    det.open = openDays.has(k);
    det.addEventListener("toggle", () => { det.open ? openDays.add(k) : openDays.delete(k); if (det.open && !det.dataset.filled) fill(); });
    const sum = el("summary");
    const calls = items.filter((i) => (i.kind || "call") === "call").length;
    const svcs = new Set(items.map((i) => i.service)).size;
    const mm = items.some((i) => catOf(i) === "middleman");
    sum.appendChild(el("span", "dname", dayLabel(k)));
    sum.appendChild(el("span", "dstat", calls + " call" + (calls === 1 ? "" : "s") + " · " + svcs + " AI service" + (svcs === 1 ? "" : "s") + (mm ? " · includes a middleman" : "")));
    // 24 bars, one per hour, height by activity, colour by the most common kind that hour
    const hours = Array.from({ length: 24 }, () => ({ n: 0, cats: {} }));
    for (const i of items) {
      const h = shifted(i.ts).getUTCHours();
      hours[h].n += 1;
      hours[h].cats[catOf(i)] = (hours[h].cats[catOf(i)] || 0) + 1;
    }
    const max = Math.max(1, ...hours.map((h) => h.n));
    const strip = el("div", "hours");
    strip.setAttribute("aria-hidden", "true");
    hours.forEach((h, idx) => {
      const bar = el("span", "hb");
      const top = Object.entries(h.cats).sort((a, b) => b[1] - a[1])[0];
      bar.style.height = (h.n ? 18 + 82 * h.n / max : 4) + "%";
      if (top) bar.dataset.cat = top[0];
      bar.title = String(idx).padStart(2, "0") + ":00 · " + h.n + " record" + (h.n === 1 ? "" : "s");
      strip.appendChild(bar);
    });
    sum.appendChild(strip);
    const hl = el("div", "hlabels");
    for (const t of ["midnight", "6am", "noon", "6pm"]) hl.appendChild(el("span", null, t));
    sum.appendChild(hl);
    det.appendChild(sum);
    const list = el("div", "calls");
    det.appendChild(list);
    function fill() {
      det.dataset.filled = "1";
      list.replaceChildren(...items.slice(0, 200).map((c) => callRow(c, false)));
      if (items.length > 200) list.appendChild(el("div", "muted small", "Showing the latest 200 of " + items.length + ". Use the filter to narrow it down."));
    }
    if (det.open) fill();
    return det;
  });
}

// ---- Map: who uses AI -> which AI service -> where the data ends up ----
const WHERE = {
  local: ["Stays on this PC", "#2fbf5b", "Handled by an AI model on this computer; nothing leaves it."],
  "self-hosted": ["Your own network", "#3aa0a0", "An AI server in your home or office network."],
  cloud: ["Your organisation's cloud", "#2f7fe0", "Your company's own AI deployment (Azure OpenAI, Bedrock, Vertex)."],
  middleman: ["Middleman (passes it on)", "#e5484d", "Sends your requests on to other AI companies, so more parties see them."],
  tooling: ["Tracing (keeps copies)", "#c05cd6", "A logging or tracing service that keeps copies of prompts."],
};
const AI_CO = ["AI company (internet)", "#f0a020", "Goes to the AI company over the internet."];
const whereOf = (c) => WHERE[catOf(c)] || AI_CO;

function mapView(rows) {
  const box = el("div", "map");
  if (!rows.length) { box.appendChild(el("div", "empty", "Nothing to draw for this period and filter.")); return [box]; }
  const intro = el("p", "muted small", "Each line is AI activity: from the program, VM or container on the left, to the AI service in the middle, to where your data ends up on the right. Thicker means more often. Click a name to see just that in the timeline.");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "flow");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Map of which programs use which AI services, and where the data goes");
  const legend = el("div", "legend");
  for (const [name, col, about] of [...Object.values(WHERE), AI_CO]) {
    const s = el("span"); const sw = el("i"); sw.style.background = col; s.append(sw, document.createTextNode(name)); s.title = about; legend.appendChild(s);
  }
  const wide = ($("live-recent").clientWidth || window.innerWidth) >= 620;
  if (!wide) {   // phones: the same picture as stacked bars, easier to read than a squeezed diagram
    box.append(intro, flowList(rows), legend);
    return [box];
  }
  box.append(intro, svg, legend);
  const draw = () => drawFlow(svg, rows);
  requestAnimationFrame(draw);
  if (!window._fmMapRO) window._fmMapRO = new ResizeObserver(() => { const s = document.querySelector("svg.flow"); if (s && s._rows) drawFlow(s, s._rows); });
  window._fmMapRO.observe(box);
  return [box];
}

function flowList(rows) {
  const out = el("div", "flowlist");
  const by = new Map();
  for (const r of rows) {
    const w = whereOf(r);
    if (!by.has(w[0])) by.set(w[0], { w, items: [] });
    by.get(w[0]).items.push(r);
  }
  const groups = [...by.values()].sort((a, b) => b.items.length - a.items.length);
  for (const g of groups) {
    const box = el("div", "fl");
    box.style.borderLeftColor = g.w[1];
    const head = el("div", "flh");
    head.append(el("b", null, g.w[0]), el("span", "muted small", " " + g.items.length + " · " + Math.round(100 * g.items.length / rows.length) + "%"));
    box.appendChild(head);
    box.appendChild(el("div", "muted small", g.w[2]));
    const svc = new Map();
    for (const r of g.items) {
      if (!svc.has(r.service)) svc.set(r.service, { n: 0, who: new Map() });
      const s = svc.get(r.service); s.n += 1; s.who.set(whoOf(r), (s.who.get(whoOf(r)) || 0) + 1);
    }
    const max = Math.max(...[...svc.values()].map((s) => s.n));
    for (const [name, s] of [...svc.entries()].sort((a, b) => b[1].n - a[1].n)) {
      const row = el("div", "flr");
      const bar = el("span", "flbar"); bar.style.width = Math.max(6, 100 * s.n / max) + "%"; bar.style.background = g.w[1];
      row.append(el("div", "fln", name + " · " + s.n), bar,
        el("div", "muted small", "from " + [...s.who.entries()].sort((a, b) => b[1] - a[1]).map(([w, n]) => w + (n > 1 ? " ×" + n : "")).join(", ")));
      out.appendChild(box); box.appendChild(row);
    }
  }
  return out;
}

function drawFlow(svg, rows) {
  svg._rows = rows;
  const W = Math.max(320, svg.parentElement.clientWidth || 700);
  const narrow = W < 560;
  const top = (list, n) => {
    const m = new Map();
    for (const v of list) m.set(v, (m.get(v) || 0) + 1);
    const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
    if (sorted.length <= n) return sorted;
    const rest = sorted.slice(n - 1).reduce((s, x) => s + x[1], 0);
    return [...sorted.slice(0, n - 1), ["Others", rest]];
  };
  const srcs = top(rows.map(whoOf), narrow ? 6 : 10), svcs = top(rows.map((r) => r.service), narrow ? 7 : 12);
  const dests = top(rows.map((r) => whereOf(r)[0]), 6);
  const keepS = new Set(srcs.map((x) => x[0])), keepV = new Set(svcs.map((x) => x[0]));
  const sKey = (r) => keepS.has(whoOf(r)) ? whoOf(r) : "Others", vKey = (r) => keepV.has(r.service) ? r.service : "Others";
  const total = rows.length, gap = 10, minH = 14;
  const colH = (n) => n * minH + (n - 1) * gap;
  const H = Math.max(260, Math.max(colH(srcs.length), colH(svcs.length), colH(dests.length)) + 160);
  const avail = (list) => H - 40 - (list.length - 1) * gap - list.length * minH;
  const layout = (list) => {
    let y = 30;
    const a = Math.max(0, avail(list));
    const out = new Map();
    for (const [name, n] of list) {
      const h = minH + a * n / total;
      out.set(name, { y, h, n, used0: 0, used1: 0 });
      y += h + gap;
    }
    return out;
  };
  const L = layout(srcs), M = layout(svcs), R = layout(dests);
  const nodeW = 12;
  const labelW = Math.min(200, W * 0.22);
  const x0 = labelW, x2 = W - labelW - nodeW, x1 = (x0 + x2) / 2;
  const ns = "http://www.w3.org/2000/svg";
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("width", W);
  svg.setAttribute("height", H);
  svg.replaceChildren();
  const mk = (tag, attrs, text) => { const e = document.createElementNS(ns, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; svg.appendChild(e); return e; };
  for (const [t, x] of [["Who", x0], ["AI service", x1], ["Where your data ends up", x2]]) {
    mk("text", { x: t === "Who" ? x : t === "AI service" ? x + nodeW / 2 : x + nodeW, y: 14, class: "colh", "text-anchor": t === "Who" ? "start" : t === "AI service" ? "middle" : "end" }, t);
  }
  // Links (thickness by count), drawn first so nodes sit on top
  const unit = (n, node) => node.h * n / node.n;
  const link = (a, ax, b, bx, n, col, aSide, bSide) => {
    const ha = unit(n, a), hb = unit(n, b);
    const ya = a.y + a[aSide] + ha / 2, yb = b.y + b[bSide] + hb / 2;
    a[aSide] += ha; b[bSide] += hb;
    const sx = ax + nodeW, ex = bx, mx = (sx + ex) / 2;
    mk("path", { d: `M${sx},${ya} C${mx},${ya} ${mx},${yb} ${ex},${yb}`, stroke: col, "stroke-width": Math.max(1.5, Math.min(ha, hb)), fill: "none", class: "lnk" });
  };
  const pairs = (fa, fb) => { const m = new Map(); for (const r of rows) { const k = fa(r) + "\u0000" + fb(r); m.set(k, (m.get(k) || 0) + 1); } return m; };
  for (const [k, n] of pairs(sKey, vKey)) {
    const [s, v] = k.split("\u0000");
    const r = rows.find((x) => sKey(x) === s && vKey(x) === v);
    link(L.get(s), x0, M.get(v), x1, n, whereOf(r)[1], "used0", "used0");
  }
  for (const [k, n] of pairs(vKey, (r) => whereOf(r)[0])) {
    const [v, d] = k.split("\u0000");
    const col = ([...Object.values(WHERE), AI_CO].find((x) => x[0] === d) || AI_CO)[1];
    link(M.get(v), x1, R.get(d) || R.get("Others"), x2, n, col, "used1", "used0");
  }
  const node = (map, x, side, colourOf) => {
    for (const [name, nd] of map) {
      const g = mk("rect", { x, y: nd.y, width: nodeW, height: nd.h, rx: 3, fill: colourOf(name), class: "node" });
      g.style.cursor = "pointer";
      const label = name.length > 30 ? name.slice(0, 28) + "…" : name;
      const lx = side === "left" ? (narrow ? x + nodeW + 4 : x - 6) : side === "mid" ? x + nodeW + 4 : (narrow ? x - 4 : x + nodeW + 6);
      const anchor = side === "left" ? (narrow ? "start" : "end") : side === "mid" ? "start" : (narrow ? "end" : "start");
      const t = mk("text", { x: lx, y: nd.y + nd.h / 2 + 4, "text-anchor": anchor, class: "lbl" + (side === "mid" ? " mid" : "") }, label + "  " + nd.n);
      const tip = document.createElementNS(ns, "title"); tip.textContent = name + ": " + nd.n + " record" + (nd.n === 1 ? "" : "s"); g.appendChild(tip);
      for (const e of [g, t]) e.addEventListener("click", () => {
        if (name === "Others") return;
        const f = $("live-filter");
        f.value = side === "right" ? "" : name;
        if (side === "right") { const cat = Object.entries(WHERE).find(([, v]) => v[0] === name); liveCats.clear(); if (cat) liveCats.add(cat[0]); }
        liveView = "timeline";
        for (const x of document.querySelectorAll("[data-live-view]")) x.setAttribute("aria-pressed", String(x.dataset.liveView === "timeline"));
        renderLive();
      });
    }
  };
  node(L, x0, "left", () => "#7d8b97");
  node(M, x1, "mid", (name) => { const r = rows.find((x) => x.service === name); return r ? whereOf(r)[1] : "#7d8b97"; });
  node(R, x2, "right", (name) => ([...Object.values(WHERE), AI_CO].find((x) => x[0] === name) || ["", "#7d8b97"])[1]);
}

// ---- Wire up: time zone picker in the activity toolbar ----
document.addEventListener("DOMContentLoaded", () => {
  const sel = $("live-tz");
  if (!sel) return;
  for (const [v, t] of TZ_CHOICES) {
    const o = el("option", null, v === "local" ? t + " (" + tzName() + ")" : t);
    o.value = v;
    sel.appendChild(o);
  }
  sel.value = TZ_CHOICES.some((c) => c[0] === tzPref) ? tzPref : "local";
  sel.addEventListener("change", () => {
    tzPref = sel.value;
    try { localStorage.setItem(TZ_KEY, tzPref); } catch (e) { /* fine */ }
    openDays.clear();
    renderLive();
  });
});

// ---- Why did this call happen? Plain-English reasons, from what Frogmouth actually saw ----
function isNewService(c) {
  const ctx = (liveData && liveData.context) || {};
  const first = (ctx.first_seen || {})[c.service];
  return first && Date.now() / 1000 - first < 2 * 86400;
}

function whyHappened(c) {
  const ctx = (liveData && liveData.context) || {};
  const out = [];
  const svc = c.service || "this service";
  const kind = c.kind || "call";
  const ab = (ctx.about || {})[c.service];
  if (ab) out.push(["Who is " + svc, ab.what + " Run by " + ab.company + (ab.country ? ", based in " + ab.country : "") + "."]);
  if (c.source && c.source !== "this computer") {
    out.push(["Where it came from", c.source + (c.source_kind ? " (" + c.source_kind + ")" : "") + " on this computer made it, not a program on your own desktop. Check what's running inside it."]);
  } else if (c.browser) {
    out.push(["Where it came from", "Your browser (" + c.browser + "). Frogmouth can't see which tab or page."]);
    const reasons = ["a website you visited loaded it in the background (search boxes, chat widgets and \"ask AI\" buttons often do)",
      "a browser extension called it", "the browser preloaded a link or suggestion"];
    const exts = (ctx.extensions || []).filter((e) => !e.browser || c.browser.toLowerCase().includes(String(e.browser).toLowerCase().split(" ")[0]));
    if (exts.length) reasons.splice(1, 1, "a browser extension called it. AI extensions in this browser: " + exts.map((e) => e.name).join(", "));
    out.push(["If you never went there", "Likely " + reasons.join("; or ") + "."]);
  } else if (c.process && c.process !== "unknown program") {
    let t = "The program " + c.process + (c.exe ? " (" + c.exe + ")" : "") + " made it";
    if (c.parent) t += ", started by " + c.parent;
    out.push(["Where it came from", t + ". " + (c.cmdline ? "Its command line is under Command, above." : "")]);
    out.push(["Why it might", "Apps and tools often call AI services in the background: built-in assistants, auto-complete, update checks or plug-ins."]);
  } else {
    out.push(["Where it came from", "Frogmouth couldn't tell which program made it. " + (ctx.sensor ? "It may have been very short-lived." : "Medium can name it (What Frogmouth can see, below).")]);
  }
  if (c.browser) out.push(["Which tab?", "Browsers don't tell other programs which tab made a request. The Frogmouth browser add-on (coming) can show the page and tab, by name only."]);
  if (kind === "lookup") out.push(["A lookup only", "Something asked for " + (c.name || svc) + "'s address. Programs and browsers do this just before connecting, or to preload. It doesn't always mean data was sent."]);
  if (catOf(c) === "middleman") out.push(["Why it matters", svc + " passes requests on to other AI companies, so more parties can see what's sent."]);
  if (catOf(c) === "tooling") out.push(["Why it matters", svc + " is a tracing service: it keeps copies of prompts and answers for developers."]);
  if (ctx.read_history) {
    const v = (ctx.visits || {})[c.service] || 0;
    out.push(["Your browser history", v ? "You visited " + svc + " " + v + " time" + (v === 1 ? "" : "s") + " in the last 30 days." : "You haven't visited " + svc + " in the last 30 days, so something else reached it."]);
  }
  const first = (ctx.first_seen || {})[c.service];
  if (first) out.push(["First seen on this computer", when2(first) + (isNewService(c) ? " (new)" : "")]);
  return out;
}
