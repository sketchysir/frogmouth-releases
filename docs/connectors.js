// Connectors: link the hub to AI companies' own admin APIs (read-only). Keys stay on this computer.
const conState = { loaded: false, open: null };
const LEVEL_LABEL = { usage: "Usage", activity: "Activity (who did what)", chats: "Chats" };

function conTable(rows, cols) {
  const t = el("table", "rep-table");
  const h = el("tr");
  for (const [, label] of cols) h.appendChild(el("th", "", label));
  t.appendChild(h);
  for (const r of rows.slice(0, 60)) {
    const tr = el("tr");
    for (const [k] of cols) tr.appendChild(el("td", typeof r[k] === "number" ? "n" : "small", r[k] == null ? "" : String(r[k])));
    t.appendChild(tr);
  }
  return t;
}

function conCard(c, p) {
  const card = el("div", "con");
  const head = el("div", "con-head");
  head.append(el("b", "", c.name), el("span", "small muted", "key " + c.key_hint + " · added " + new Date(c.added * 1000).toLocaleDateString()));
  card.appendChild(head);
  // What it fetches: tick to change, each with what it means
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
  card.appendChild(lv);
  const last = c.last;
  card.appendChild(el("p", "small " + (last && !last.ok ? "warn-text" : "muted"),
    !last ? "Fetching for the first time…" : last.ok ? "Fetched " + ago(last.at) + ". Every 6 hours by itself." : "Last try " + ago(last.at) + " didn't work: " + last.error));
  const d = (last && last.data) || {};
  if (d.usage && d.usage.length) {
    card.appendChild(el("h4", "", "Usage"));
    const cols = d.usage[0].note != null ? [["day", "Day"], ["model", "What"], ["note", "Details"]]
      : [["day", "Day"], ["model", "Model"], ["requests", "Requests"], ["tokens_in", "Tokens in"], ["tokens_out", "Tokens out"]];
    card.appendChild(conTable(d.usage, cols));
  }
  if (d.activity && d.activity.length) {
    card.appendChild(el("h4", "", "Activity"));
    const cc = d.activity[0].sessions != null;
    card.appendChild(conTable(d.activity, cc
      ? [["day", "Day"], ["who", "Person"], ["sessions", "Sessions"], ["commits", "Commits"], ["pull_requests", "Pull requests"], ["lines_added", "Lines added"], ["lines_removed", "Lines removed"]]
      : [["day", "Day"], ["who", "Person"], ["what", "What they did"]]));
  }
  if (p.missing) card.appendChild(el("p", "small muted", "Not available here: " + p.missing));
  const row = el("div", "act-row");
  const act = (b, text) => { const a = el("div", "act"); a.append(b, el("div", "small", text)); return a; };
  row.append(
    act(btn("Fetch now", "", async () => { await api("/api/connectors", { action: "refresh", id: c.id }); loadConnectors(); }),
      "Asks " + c.name + " for the last 7 days. Read-only: nothing is changed there."),
    act(btn("Remove…", "quiet danger", async () => {
      if (!confirm("Remove " + c.name + "?\n\nThe key is deleted from this computer and Frogmouth stops fetching. What was already fetched is removed too. The key itself still works at " + c.name + ": revoke it there if you no longer need it.")) return;
      await api("/api/connectors", { action: "remove", id: c.id }); loadConnectors();
    }), "Deletes the key from this computer. Revoke it at " + c.name + " too if you're done with it."));
  card.appendChild(row);
  return card;
}

function conAddForm(id, p) {
  const box = el("div", "con-add");
  if (p.unavailable) { box.appendChild(el("p", "small", p.missing)); return box; }
  box.appendChild(el("p", "small", "Where to get it: " + p.where + "."));
  const picks = [];
  for (const level of ["usage", "activity", "chats"]) {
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
  const mine = s.connectors.map((c) => conCard(c, s.providers[c.provider]));
  box.replaceChildren(...(mine.length ? mine : [el("p", "muted", "Nothing connected yet. Pick a service below.")]));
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
