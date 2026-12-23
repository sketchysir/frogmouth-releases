// Reports: pick what to group by, the period, the computers and filters; see it, or download it.
const repState = { loaded: false, computers: new Set(["this"]) };

function repParams(format) {
  const p = new URLSearchParams();
  p.set("group", $("rep-group").value || "program");
  const per = $("rep-period").value;
  const now = Date.now() / 1000;
  if (per === "custom") {
    const f = $("rep-from").value, t = $("rep-to").value;
    if (f) p.set("from", String(new Date(f + "T00:00:00").getTime() / 1000));
    if (t) p.set("to", String(new Date(t + "T23:59:59").getTime() / 1000));
  } else p.set("from", String(now - Number(per) * 86400));
  if ($("rep-only").value) p.set("only", $("rep-only").value);
  if ($("rep-service").value) p.set("service", $("rep-service").value);
  p.set("devices", [...repState.computers].join(",") || "this");
  if (format) p.set("format", format);
  return p;
}

function repDescribe() {
  const g = $("rep-group").selectedOptions[0];
  const per = $("rep-period").selectedOptions[0];
  const comps = repState.all ? repState.all.filter((c) => repState.computers.has(c.id)).map((c) => c.name) : ["this computer"];
  const svc = $("rep-service").value, only = $("rep-only").value;
  $("rep-summary").textContent = "This report: AI use by " + (g ? g.textContent.toLowerCase() : "app") + ", " +
    (per.value === "custom" ? "from " + ($("rep-from").value || "the start") + " to " + ($("rep-to").value || "now") : per.textContent.toLowerCase()) +
    ", on " + (comps.length ? comps.join(", ") : "no computers (tick at least one)") +
    (svc ? ", only " + svc : "") + (only ? ", " + (only === "blocked" ? "blocked only" : "not reviewed only") : "") + ".";
  for (const [id, f] of [["rep-csv", "csv"], ["rep-pdf", "pdf"], ["rep-html", "html"]]) $(id).href = "/api/reports?" + repParams(f).toString();
}

function repKb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " B"; }

async function repRun() {
  const out = $("rep-out");
  out.replaceChildren(el("p", "muted", "Working it out…"));
  let r;
  try { r = await api("/api/reports?" + repParams().toString()); } catch (e) { out.replaceChildren(el("p", "warn-text", "Couldn't make the report.")); return; }
  if (r.error) { out.replaceChildren(el("p", "warn-text", r.error)); return; }
  const t = r.totals;
  const tiles = el("div", "rep-tiles");
  for (const [n, l] of [[t.calls, "AI calls"], [repKb(t.bytes), "sent"], [t.blocked, "blocked attempts"], [r.rows.length, r.group_label.toLowerCase()]]) {
    const d = el("div", "rep-tile"); d.append(el("b", "", String(n)), el("span", "small muted", l)); tiles.appendChild(d);
  }
  if (!r.rows.length) { out.replaceChildren(tiles, el("p", "muted", "Nothing recorded for this choice. Try a longer period or more computers.")); return; }
  const mx = Math.max(...r.rows.map((x) => x.calls + x.blocked), 1);
  const tbl = el("table", "rep-table");
  const head = el("tr");
  for (const h of [r.group_label, "AI calls", "Sent", "Blocked", "AI companies", "Apps or browsers", "Computers", "Last seen"]) head.appendChild(el("th", "", h));
  tbl.appendChild(head);
  const clickType = { program: "program", browser: "program", service: "service", country: "country", tab: "tab" }[r.group];
  for (const x of r.rows.slice(0, 300)) {
    const tr = el("tr");
    const k = el("td");
    if (clickType && typeof exLink === "function" && !String(x.key).startsWith("(")) k.appendChild(exLink(clickType, x.key, x.key));
    else k.textContent = x.key;
    tr.appendChild(k);
    const c = el("td", "n", String(x.calls));
    const bar = el("div", "rep-bar"); bar.style.width = Math.round(100 * (x.calls + x.blocked) / mx) + "%"; c.appendChild(bar);
    tr.append(c, el("td", "n", repKb(x.bytes)), el("td", "n" + (x.blocked ? " warn-text" : ""), x.blocked ? String(x.blocked) : ""));
    const svcs = el("td", "small");
    for (const s of x.services.slice(0, 5)) svcs.appendChild(typeof exLink === "function" ? exLink("service", s, s, "svc") : el("span", "", s + " "));
    if (x.services.length > 5) svcs.appendChild(el("span", "muted", " +" + (x.services.length - 5)));
    tr.append(svcs, el("td", "small", x.programs.slice(0, 4).join(", ")), el("td", "small", x.computers.join(", ")),
      el("td", "small", new Date(x.last * 1000).toLocaleString()));
    tbl.appendChild(tr);
  }
  out.replaceChildren(tiles, tbl, el("p", "small muted", "Click a name to see its story and act on it. The downloads above contain every row."));
}

async function repInit() {
  if (repState.loaded) return;
  let r;
  try { r = await api("/api/reports?group=service&devices=all&from=" + (Date.now() / 1000 - 30 * 86400)); } catch (e) { return; }
  repState.loaded = true;
  const g = $("rep-group");
  g.replaceChildren(...Object.entries(r.groups).map(([k, v]) => { const o = el("option", "", v); o.value = k; return o; }));
  g.value = "program";
  const sv = $("rep-service");
  for (const row of r.rows) { const o = el("option", "", row.key); o.value = row.key; sv.appendChild(o); }
  repState.all = r.all_computers;
  const box = $("rep-computers");
  if (r.hub && r.all_computers.length > 1) {
    box.hidden = false;
    repState.computers = new Set(r.all_computers.map((c) => c.id));
    box.appendChild(el("span", "small", "Computers: "));
    for (const c of r.all_computers) {
      const lab = el("label", "pol-chip");
      const cb = el("input"); cb.type = "checkbox"; cb.checked = true;
      cb.addEventListener("change", () => { cb.checked ? repState.computers.add(c.id) : repState.computers.delete(c.id); repDescribe(); });
      lab.append(cb, document.createTextNode(" " + c.name));
      box.appendChild(lab);
    }
  }
  for (const id of ["rep-group", "rep-period", "rep-only", "rep-service", "rep-from", "rep-to"]) {
    $(id).addEventListener("change", () => { $("rep-dates").hidden = $("rep-period").value !== "custom"; repDescribe(); repRun(); });
  }
  $("rep-run").addEventListener("click", repRun);
  repDescribe();
  repRun();
}

document.addEventListener("DOMContentLoaded", () => {
  setInterval(() => { if (typeof currentPage !== "undefined" && currentPage === "reports") repInit(); }, 500);
});
