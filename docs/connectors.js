// Connectors: link the hub to AI companies' own admin APIs (read-only). Keys stay on this computer.
const conState = { loaded: false, open: null };
const LEVEL_LABEL = { usage: "Usage", cost: "Cost ($)", activity: "Activity (who did what)", chats: "Chats" };
let conCur = { code: "USD", rate: 1 };

// Money: US dollars as the company bills it, plus your own currency when you pick one
function usd(v) { return v == null ? "" : "US$" + v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function local(v) {
  if (v == null || conCur.code === "USD") return "";
  try { return (v * conCur.rate).toLocaleString("en", { style: "currency", currency: conCur.code }); }
  catch (e) { return conCur.code + " " + (v * conCur.rate).toFixed(2); }
}
const localLabel = () => "Cost (" + conCur.code + ")";

const conFilter = { svc: "" };

function conLevels(c, p) {
  const lv = el("div", "con-levels");
  for (const level of p.levels) {
    const lab = el("label", "pol-chip");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = c.levels.includes(level);
    cb.addEventListener("change", async () => {
      const want = p.levels.filter((x) => x === level ? cb.checked : c.levels.includes(x));
      await api("/api/connectors", { action: "levels", id: c.id, levels: want });
      loadConnectors();
    });
    lab.append(cb, document.createTextNode(" " + LEVEL_LABEL[level]));
    lab.title = p.what[level] || "";
    lv.appendChild(lab);
  }
  return lv;
}

const conSum = (rows, k) => rows.reduce((t, r) => t + (typeof r[k] === "number" ? r[k] : 0), 0);

// One row per connected service: what it fetches, when, and the last 7 days in numbers
function conOverview(list, providers) {
  const rows = list.map((c) => {
    const d = (c.last && c.last.data) || {};
    const u = d.usage || [], a = d.activity || [];
    return { c, p: providers[c.provider] || { levels: [], what: {} }, name: c.name,
      fetches: c.levels.map((l) => LEVEL_LABEL[l].replace(" (who did what)", "")).join(", "),
      status: !c.last ? "Fetching…" : c.last.ok ? "OK" : "Not working", last: c.last ? c.last.at : null,
      requests: u.some((r) => typeof r.requests === "number") ? conSum(u, "requests") : null,
      tokens_in: u.some((r) => typeof r.tokens_in === "number") ? conSum(u, "tokens_in") : null,
      tokens_out: u.some((r) => typeof r.tokens_out === "number") ? conSum(u, "tokens_out") : null,
      cost: (d.cost || []).length ? conSum(d.cost, "cost") : null,
      people: new Set(a.map((r) => r.who).filter(Boolean)).size || null,
      key: c.key_hint, added: c.added };
  });
  return fmTable({ id: "con-overview", title: "Connected", rows, rowKey: (r) => r.c.id,
    empty: "Nothing connected yet. Pick a service below.",
    columns: [
      { key: "name", label: "Service", fixed: true, render: (r) => el("b", "", r.name) },
      { key: "fetches", label: "Fetches", def: false },
      { key: "status", label: "Status", render: (r) => el("span", "svc rag-" + (r.status === "OK" ? "green" : r.status === "Not working" ? "red" : "amber"), r.status) },
      { key: "last", label: "Last fetched", render: (r) => r.last ? ago(r.last) : "-" },
      { key: "requests", label: "Requests (7 days)", num: true, auto: true },
      { key: "tokens_in", label: "Tokens in", num: true, auto: true },
      { key: "tokens_out", label: "Tokens out", num: true, auto: true },
      { key: "cost", label: "Cost (US$, 7 days)", num: true, auto: true, render: (r) => usd(r.cost) },
      { key: "cost_local", label: localLabel(), num: true, def: conCur.code !== "USD", get: (r) => r.cost, render: (r) => local(r.cost) },
      { key: "people", label: "People active", num: true, auto: true },
      { key: "key", label: "Key", def: false },
      { key: "added", label: "Added", def: false, render: (r) => new Date(r.added * 1000).toLocaleDateString() },
      { key: "do", label: "", fixed: true, cls: "fmt-sticky", render: (r) => {
        const b = el("div", "fmt-acts");
        b.append(btn("Fetch now", "small-btn", async () => { await api("/api/connectors", { action: "refresh", id: r.c.id }); loadConnectors(); }),
          btn("Remove…", "small-btn quiet danger", async () => {
            if (!confirm("Remove " + r.name + "?\n\nThe key is deleted from this computer and Frogmouth stops fetching. What was already fetched is removed too. The key itself still works at " + r.name + ": revoke it there if you no longer need it.")) return;
            await api("/api/connectors", { action: "remove", id: r.c.id }); loadConnectors();
          }));
        return b;
      } },
    ],
    expand: (r, box) => {
      box.appendChild(el("p", "small", "What to fetch from " + r.name + " (tick to change):"));
      box.appendChild(conLevels(r.c, r.p));
      if (r.c.last && !r.c.last.ok) box.appendChild(el("p", "small warn-text", "Last try " + ago(r.c.last.at) + " didn't work: " + r.c.last.error));
      box.appendChild(el("p", "small muted", "Key " + r.key + " · added " + new Date(r.added * 1000).toLocaleDateString() +
        " · fetched every 6 hours by itself. Fetch now asks for the last 7 days. Read-only: nothing is changed at " + r.name + ". Remove deletes the key from this computer; revoke it at " + r.name + " too if you're done with it."));
      if (r.p.missing) box.appendChild(el("p", "small muted", "Not available here: " + r.p.missing));
    } });
}

function conPickService(list, redraw) {
  const s = el("select", "fmt-filter");
  s.setAttribute("aria-label", "Which service");
  for (const [v, t] of [["", "All services"], ...list.map((c) => [c.id, c.name])]) {
    const o = el("option", "", t); o.value = v; o.selected = conFilter.svc === v; s.appendChild(o);
  }
  s.addEventListener("change", () => { conFilter.svc = s.value; redraw(); });
  return s;
}

// Everything every service reported, in two tables you can filter and pick columns for
// The wheel: a donut you can flip between cost, tokens or requests, broken down by service, model or
// person. Click a slice (or a legend row) to drill the tables below down to just that.
const conView = { metric: "cost", dim: "service", pct: false, sel: null };
const WHEEL_COLORS = ["#0F766E", "#2563EB", "#D97706", "#DB2777", "#7C3AED", "#0891B2", "#65A30D", "#DC2626", "#4F46E5", "#CA8A04", "#9333EA", "#15803D"];

function conAgg(usage, activity, dim, metric) {
  const by = {};
  if (dim === "person") {
    for (const r of activity) { const k = r.who || "—"; by[k] = (by[k] || 0) + ((r.sessions || 0) || 1); }
  } else {
    const val = (r) => metric === "cost" ? (r.cost || 0) : metric === "tokens" ? ((r.tokens_in || 0) + (r.tokens_out || 0)) : (r.requests || 0);
    for (const r of usage) { const k = r[dim] || "—"; by[k] = (by[k] || 0) + val(r); }
  }
  return Object.entries(by).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
}

function conMetricVal(dim, metric, v) {
  if (dim === "person") return v.toLocaleString() + (v === 1 ? " session" : " sessions");
  return metric === "cost" ? usd(v) : v.toLocaleString() + (metric === "tokens" ? " tokens" : " requests");
}

function conDonut(slices, onPick, sel) {
  const total = slices.reduce((t, [, v]) => t + v, 0) || 1;
  const NS = "http://www.w3.org/2000/svg";
  const r = 66, cx = 90, cy = 90, C = 2 * Math.PI * r, sw = 26;
  const wrap = el("div", "con-donut-wrap");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 180 180"); svg.setAttribute("class", "con-donut");
  const bg = document.createElementNS(NS, "circle");
  for (const [a, b] of [["cx", cx], ["cy", cy], ["r", r]]) bg.setAttribute(a, b);
  bg.setAttribute("fill", "none"); bg.setAttribute("stroke", "var(--border)"); bg.setAttribute("stroke-width", sw);
  svg.appendChild(bg);
  let off = 0;
  slices.forEach(([k, v], i) => {
    const len = (v / total) * C;
    const c = document.createElementNS(NS, "circle");
    for (const [a, b] of [["cx", cx], ["cy", cy], ["r", r]]) c.setAttribute(a, b);
    c.setAttribute("fill", "none");
    c.setAttribute("stroke", WHEEL_COLORS[i % WHEEL_COLORS.length]);
    c.setAttribute("stroke-width", sel === k ? sw + 7 : sw);
    c.setAttribute("stroke-dasharray", (len - 1) + " " + (C - len + 1));
    c.setAttribute("stroke-dashoffset", String(-off));
    c.setAttribute("transform", "rotate(-90 " + cx + " " + cy + ")");
    c.style.cursor = "pointer";
    c.style.opacity = sel && sel !== k ? "0.35" : "1";
    c.addEventListener("click", () => onPick(k));
    const t = document.createElementNS(NS, "title"); t.textContent = k + ": " + Math.round(100 * v / total) + "%";
    c.appendChild(t);
    svg.appendChild(c);
    off += len;
  });
  const mid = el("div", "con-donut-mid");
  mid.append(el("b", "", slices.length + ""), el("span", "small muted", slices.length === 1 ? "slice" : "slices"));
  wrap.append(svg, mid);
  return wrap;
}

function conWheel(usage, activity, redraw) {
  const hasCost = usage.some((r) => r.cost != null);
  const hasReq = usage.some((r) => r.requests != null);
  if (conView.metric === "cost" && !hasCost) conView.metric = "tokens";
  if (conView.metric === "requests" && !hasReq) conView.metric = "tokens";
  const box = el("div", "con-wheel");
  const seg = (label, opts, cur, set) => {
    const s = el("div", "wheel-seg");
    s.append(el("span", "small muted wheel-lab", label));
    const g = el("div", "seg");
    for (const [v, t] of opts) {
      const b = el("button", "", t); b.type = "button"; b.setAttribute("aria-pressed", String(cur === v));
      b.addEventListener("click", () => { set(v); redraw(); });
      g.appendChild(b);
    }
    s.appendChild(g); return s;
  };
  const metricOpts = [["cost", "Cost ($)"], ["tokens", "Tokens"], ["requests", "Requests"]]
    .filter(([v]) => (v !== "cost" || hasCost) && (v !== "requests" || hasReq));
  const bar = el("div", "wheel-bar");
  if (conView.dim !== "person") bar.appendChild(seg("Measure", metricOpts, conView.metric, (v) => conView.metric = v));
  bar.appendChild(seg("Break down by", [["service", "Service"], ["model", "Model"], ["person", "Person"]], conView.dim, (v) => { conView.dim = v; conView.sel = null; }));
  bar.appendChild(seg("Show", [["value", "Value"], ["pct", "%"]], conView.pct ? "pct" : "value", (v) => conView.pct = v === "pct"));
  box.appendChild(bar);
  const slices = conAgg(usage, activity, conView.dim, conView.metric);
  if (!slices.length) { box.appendChild(el("p", "muted small", "Nothing to chart yet for that choice.")); return box; }
  const total = slices.reduce((t, [, v]) => t + v, 0) || 1;
  const pick = (k) => { conView.sel = conView.sel === k ? null : k; redraw(); };
  const row = el("div", "wheel-row");
  row.appendChild(conDonut(slices, pick, conView.sel));
  const legend = el("div", "wheel-legend");
  slices.forEach(([k, v], i) => {
    const li = el("button", "wheel-leg" + (conView.sel === k ? " on" : ""));
    li.type = "button";
    li.append(el("span", "wheel-dot"), el("span", "wheel-name", conView.dim === "person" ? personLabelMaybe(k) : k),
      el("span", "wheel-val", conView.pct ? Math.round(100 * v / total) + "%" : conMetricVal(conView.dim, conView.metric, v)));
    li.querySelector(".wheel-dot").style.background = WHEEL_COLORS[i % WHEEL_COLORS.length];
    li.addEventListener("click", () => pick(k));
    legend.appendChild(li);
  });
  row.appendChild(legend);
  box.appendChild(row);
  if (conView.sel) {
    const chip = el("div", "wheel-chip small");
    chip.append(document.createTextNode("Drilled into " + (conView.dim === "person" ? personLabelMaybe(conView.sel) : conView.sel) + " "),
      btn("Clear ✕", "small-btn", () => { conView.sel = null; redraw(); }));
    box.appendChild(chip);
  }
  return box;
}

function personLabelMaybe(who) { return who; }

function conData(list, box) {
  const draw = () => {
    const use = list.filter((c) => !conFilter.svc || c.id === conFilter.svc);
    const usage = [], activity = [];
    for (const c of use) {
      const d = (c.last && c.last.data) || {};
      const byKey = {};
      for (const r of d.usage || []) { const row = { ...r, service: c.name }; usage.push(row); byKey[r.day + "|" + r.model] = row; }
      for (const r of d.cost || []) {
        const hit = byKey[r.day + "|" + r.model];
        if (hit) hit.cost = (hit.cost || 0) + r.cost;
        else { const row = { day: r.day, model: r.model, cost: r.cost, service: c.name }; usage.push(row); byKey[r.day + "|" + r.model] = row; }
      }
      for (const r of d.activity || []) activity.push({ ...r, service: c.name });
    }
    const nodes = [];
    nodes.push(conWheel(usage, activity, draw));
    // The wheel's drill selection filters the tables below
    let uShow = usage, aShow = activity;
    if (conView.sel) {
      if (conView.dim === "person") aShow = activity.filter((r) => (r.who || "—") === conView.sel);
      else uShow = usage.filter((r) => (r[conView.dim] || "—") === conView.sel);
    }
    uShow.sort((a, b) => String(b.day).localeCompare(String(a.day)));
    const spent = uShow.reduce((t, r) => t + (r.cost || 0), 0);
    const title = usage.some((r) => r.cost != null) ? "Usage and cost · " + usd(spent) + (conCur.code !== "USD" ? " (" + local(spent) + ")" : "") + " in total" : "Usage";
    nodes.push(fmTable({ id: "con-usage", title, rows: uShow, page: 15, tools: [conPickService(list, draw)],
      empty: "No usage fetched yet.", rowKey: (r) => [r.service, r.day, r.model, r.note].join("|"),
      columns: [
        { key: "day", label: "Day", fixed: true },
        { key: "service", label: "Service", def: list.length > 1 },
        { key: "model", label: "Model" },
        { key: "requests", label: "Requests", num: true, auto: true },
        { key: "tokens_in", label: "Tokens in", num: true, auto: true },
        { key: "tokens_out", label: "Tokens out", num: true, auto: true },
        { key: "cost", label: "Cost (US$)", num: true, auto: true, render: (r) => usd(r.cost) },
        { key: "cost_local", label: localLabel(), num: true, def: conCur.code !== "USD", get: (r) => r.cost, render: (r) => local(r.cost) },
        { key: "note", label: "Details", auto: true, cls: "fmt-wrap" },
      ] }));
    nodes.push(fmTable({ id: "con-activity", title: "Activity (who did what)", rows: aShow, page: 15, tools: [conPickService(list, draw)],
      empty: "No activity fetched yet.", rowKey: (r) => [r.service, r.day, r.who, r.what].join("|"),
      columns: [
        { key: "day", label: "Day", fixed: true },
        { key: "service", label: "Service", def: list.length > 1 },
        { key: "who", label: "Person" },
        { key: "what", label: "What they did", auto: true },
        { key: "sessions", label: "Sessions", num: true, auto: true },
        { key: "commits", label: "Commits", num: true, auto: true },
        { key: "pull_requests", label: "Pull requests", num: true, auto: true },
        { key: "lines_added", label: "Lines added", num: true, auto: true },
        { key: "lines_removed", label: "Lines removed", num: true, auto: true },
      ] }));
    box.replaceChildren(...nodes);
  };
  draw();
}

function conAddForm(id, p) {
  const box = el("div", "con-add");
  if (p.unavailable) { box.appendChild(el("p", "small", p.missing)); return box; }
  box.appendChild(el("p", "small", "Where to get it: " + p.where + "."));
  const picks = [];
  for (const level of ["usage", "cost", "activity", "chats"]) {
    const ok = p.levels.includes(level);
    const lab = el("label", "con-pick" + (ok ? "" : " off"));
    const cb = el("input"); cb.type = "checkbox"; cb.checked = ok; cb.disabled = !ok;
    lab.append(cb, el("b", "", " " + LEVEL_LABEL[level] + ": "), document.createTextNode(ok ? p.what[level] : "not available from this company here yet."));
    if (ok) picks.push([level, cb]);
    box.appendChild(lab);
  }
  const key = el("input"); key.type = "password"; key.autocomplete = "off"; key.placeholder = p.key_name;
  key.setAttribute("aria-label", p.key_name);
  const fields = [key];
  let team = null, url = null;
  if (p.needs_team) { team = el("input"); team.placeholder = "Team ID"; team.setAttribute("aria-label", "Team ID"); fields.push(team); }
  if (p.needs_url) { url = el("input"); url.placeholder = "https://… usage or spend address"; url.setAttribute("aria-label", "Usage address"); fields.push(url); }
  const name = el("input"); name.placeholder = "Name it (optional)"; name.setAttribute("aria-label", "Name"); fields.push(name);
  const f = el("div", "con-fields"); f.append(...fields); box.appendChild(f);
  const msg = el("p", "small warn-text"); msg.setAttribute("role", "status");
  box.appendChild(btn("Connect " + p.name, "primary", async () => {
    const r = await api("/api/connectors", { action: "add", provider: id, key: key.value, name: name.value,
      team: team ? team.value : "", url: url ? url.value : "", levels: picks.filter(([, cb]) => cb.checked).map(([l]) => l) });
    if (r.error) { msg.textContent = r.error; return; }
    key.value = ""; conState.open = null; loadConnectors();
  }));
  box.appendChild(el("p", "small muted", "The key stays on this computer in a file only your account can read, is never shown again (last 4 characters only), and is only used to read."));
  box.appendChild(msg);
  return box;
}

async function loadConnectors() {
  const box = document.getElementById("con-list");
  if (!box) return;
  let s;
  try { s = await api("/api/connectors"); } catch (e) { return; }
  conState.loaded = true;
  conCur = s.currency || conCur;
  const curBox = document.getElementById("con-cur");
  if (curBox) {
    const sel = el("select", "fmt-filter");
    sel.setAttribute("aria-label", "Show costs in");
    for (const code of s.currencies || ["USD"]) { const o = el("option", "", code === "USD" ? "US dollars only" : "Also in " + code); o.value = code; o.selected = code === conCur.code; sel.appendChild(o); }
    const note = el("span", "small muted", conCur.code === "USD" ? "AI companies bill in US dollars."
      : "1 US$ = " + conCur.rate + " " + conCur.code + (conCur.date ? " on " + conCur.date : "") + ", from " + (conCur.source || "frankfurter.dev") + ". A guide only: your card or bank's rate and fees will differ.");
    sel.addEventListener("change", async () => {
      const r = await api("/api/connectors", { action: "currency", code: sel.value });
      if (r.error) { note.textContent = r.error; note.className = "small warn-text"; return; }
      loadConnectors();
    });
    curBox.replaceChildren(el("span", "small", "Show costs: "), sel, note);
  }
  if (conFilter.svc && !s.connectors.some((c) => c.id === conFilter.svc)) conFilter.svc = "";
  const data = el("div", "con-data");
  box.replaceChildren(conOverview(s.connectors, s.providers), ...(s.connectors.length ? [data] : []));
  if (s.connectors.length) conData(s.connectors, data);
  const add = document.getElementById("con-add");
  add.replaceChildren(...Object.entries(s.providers).map(([id, p]) => {
    const card = el("div", "con-provider" + (p.unavailable ? " off" : ""));
    const top = el("button", "con-ptop", "");
    top.type = "button";
    top.setAttribute("aria-expanded", String(conState.open === id));
    top.append(el("b", "", p.name), el("span", "small muted", p.unavailable ? "Not available yet" : p.levels.map((l) => LEVEL_LABEL[l]).join(" · ")));
    top.addEventListener("click", () => { conState.open = conState.open === id ? null : id; loadConnectors(); });
    card.appendChild(top);
    if (conState.open === id) card.appendChild(conAddForm(id, p));
    return card;
  }));
  // Honest cards for services without a simple key-based usage API: what to use instead, with a console link
  const more = document.getElementById("con-console");
  if (more) {
    const svcs = s.console_services || [];
    if (!svcs.length) { more.replaceChildren(); return; }
    const det = el("details", "con-more");
    det.appendChild(el("summary", "", "Other services (cloud and workplace suites)"));
    det.appendChild(el("p", "small muted", "These keep their usage in a cloud or admin console, not behind a single API key, so Frogmouth can't one-click them. Open the console, or if the service gives you a usage URL use \u201cOther service or middleman\u201d above."));
    const groups = {};
    for (const x of svcs) (groups[x.group] ||= []).push(x);
    for (const [g, items] of Object.entries(groups)) {
      det.appendChild(el("div", "con-more-g small muted", g));
      for (const x of items) {
        const row = el("div", "con-more-row");
        const a = el("a", "con-more-link"); a.href = x.console; a.target = "_blank"; a.rel = "noopener";
        a.textContent = x.name + " ↗";
        row.append(a, el("span", "small muted", x.why));
        det.appendChild(row);
      }
    }
    more.replaceChildren(det);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Connectors now live in a dashboard panel: load/refresh while that panel is open.
  const conOpen = () => document.getElementById("panel-connectors") && document.getElementById("panel-connectors").classList.contains("open");
  setInterval(() => { if (conOpen() && !conState.loaded) loadConnectors(); }, 500);
  setInterval(() => { if (conOpen()) loadConnectors(); }, 30000);
});
