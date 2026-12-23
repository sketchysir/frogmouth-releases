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
    usage.sort((a, b) => String(b.day).localeCompare(String(a.day)));
    const spent = usage.reduce((t, r) => t + (r.cost || 0), 0);
    const title = usage.some((r) => r.cost != null) ? "Usage and cost · " + usd(spent) + (conCur.code !== "USD" ? " (" + local(spent) + ")" : "") + " in total" : "Usage";
    nodes.push(fmTable({ id: "con-usage", title, rows: usage, page: 15, tools: [conPickService(list, draw)],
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
    nodes.push(fmTable({ id: "con-activity", title: "Activity (who did what)", rows: activity, page: 15, tools: [conPickService(list, draw)],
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
}

document.addEventListener("DOMContentLoaded", () => {
  setInterval(() => { if (typeof currentPage !== "undefined" && currentPage === "connectors" && !conState.loaded) loadConnectors(); }, 500);
  setInterval(() => { if (typeof currentPage !== "undefined" && currentPage === "connectors") loadConnectors(); }, 30000);
});
