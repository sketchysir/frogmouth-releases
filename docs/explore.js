// Explore: click anything (a program, browser, tab, AI company or country) and a panel tells its
// story in plain words: who, what it talked to, when, how much, why, and the switches to control it.
// Every name in the panel is itself clickable, with Back, so you can follow the trail.
let exStack = [], exCache = { t: 0 };

async function exData() {
  if (Date.now() - exCache.t < 20000) return exCache;
  const [find, addonS, full, lock] = await Promise.all([
    api("/api/findings").catch(() => []), api("/api/addon").catch(() => ({ sites: [] })), api("/api/full").catch(() => ({})),
    api("/api/lockdown").catch(() => ({ rules: [] }))]);
  const choice = {}, mcp = [];
  for (const f of (Array.isArray(find) ? find : find.findings || [])) {
    if (f.kind === "service") choice[f.key] = f.choice;
    if (f.kind === "mcp") mcp.push(f);
  }
  let convs = [];
  if (full.on) convs = ((await api("/api/conversations?days=1&limit=300").catch(() => ({}))).conversations) || [];
  exCache = { t: Date.now(), choice, mcp, sites: addonS.sites || [], convs, fullOn: !!full.on, locks: lock.rules || [], addonOn: !!(addonS.last_seen && Date.now() / 1000 - addonS.last_seen < 3 * 86400) };
  return exCache;
}

function exEvents() {
  const all = (liveData && (liveData.events || liveData.recent)) || [];
  return all.filter((c) => Date.now() / 1000 - c.ts < 86400);
}
const exAbout = (svc) => ((liveData && liveData.context && liveData.context.about) || {})[svc] || {};
const exNice = (w) => (typeof niceName === "function" ? niceName(w) : w);
const exKb = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " bytes";
const exTime = (ts) => new Date(ts * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function exLink(type, key, label, cls) {
  const b = el("button", "exlink " + (cls || ""), label || key);
  b.type = "button";
  b.addEventListener("click", (e) => { e.stopPropagation(); openExplore(type, key); });
  return b;
}

function exSection(title, ...kids) {
  const s = el("section", "ex-sec");
  s.appendChild(el("h3", "", title));
  for (const k of kids) if (k) s.appendChild(k);
  return s;
}

// Today, hour by hour: when this happened
function exHours(evs) {
  const box = el("div", "ex-hours");
  const counts = new Array(24).fill(0);
  for (const c of evs) counts[new Date(c.ts * 1000).getHours()] += 1;
  const max = Math.max(1, ...counts);
  const now = new Date().getHours();
  counts.forEach((n, h) => {
    const bar = el("span", "ex-bar" + (h === now ? " now" : ""));
    bar.style.height = (n ? 6 + Math.round(34 * n / max) : 2) + "px";
    bar.title = (h % 12 || 12) + (h < 12 ? "am" : "pm") + ": " + n + (n === 1 ? " call" : " calls");
    box.appendChild(bar);
  });
  const axis = el("div", "ex-axis small muted");
  axis.append(el("span", "", "midnight"), el("span", "", "6am"), el("span", "", "noon"), el("span", "", "6pm"), el("span", "", "now"));
  const wrap = el("div", "");
  wrap.append(box, axis);
  return wrap;
}

// Allow / Warn / Block, saying what each does
function exControl(svc, d) {
  const box = el("div", "ex-control");
  const cur = d.choice[svc];
  const seg = el("div", "seg");
  for (const [c, label] of [["allow", "Allow"], ["warn", "Warn me"], ["block", "Block"]]) {
    const b = el("button", "", label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(cur === c));
    b.addEventListener("click", async () => {
      await api("/api/choice", { kind: "service", key: svc, choice: c });
      exCache.t = 0;
      if (c === "block") { showPage("blocks"); closeExplore(); return; }
      renderExplore();
      if (typeof renderHome === "function") renderHome();
    });
    seg.appendChild(b);
  }
  const note = el("div", "small muted", cur === "block" ? "Blocked. Frogmouth shows how, checks it worked, and warns you if anything still gets through."
    : cur === "warn" ? "You get a desktop warning when something uses it."
    : cur === "allow" ? "Allowed: listed, no warnings."
    : "Not reviewed yet. Block takes you to the steps, and checks they worked.");
  box.append(seg, note);
  return box;
}

// The rule maker: pick what to do, then where. Blocks only ever stop AI, never the browser or the website.
const EX_BROWSERS = ["Google Chrome", "Microsoft Edge", "Firefox", "Brave", "Safari", "Opera", "Vivaldi", "Chromium"];
function exRule(svc, mine, d) {
  const box = el("div", "ex-rule");
  const mineRules = d.locks.filter((r) => (r.scope === "service" && r.target === svc) || r.service === svc);
  if (mineRules.length) {
    box.appendChild(el("div", "small", "Rules in place:"));
    for (const r of mineRules) {
      const row = el("div", "ex-row");
      const undo = btn("Undo", "", async () => {
        await api("/api/lockdown", { action: "remove", scope: r.scope, target: r.target, service: r.service || null });
        exCache.t = 0; renderExplore();
      });
      row.append(el("div", "", "🔒 " + r.label + " · " + r.refused + " refused this week"), undo);
      box.appendChild(row);
    }
  }
  const cur = d.choice[svc];
  let what = "block";
  const whatSeg = el("div", "seg");
  whatSeg.setAttribute("role", "group");
  whatSeg.setAttribute("aria-label", "What to do");
  const whereBox = el("div", "ex-where");
  const msg = el("p", "small");
  const browsers = Array.from(new Set([...mine.map((c) => c.browser).filter(Boolean), ...EX_BROWSERS]));
  const apps = Array.from(new Set(mine.filter((c) => !c.browser).map((c) => c.process).filter(Boolean)));
  const sites = d.sites.filter((s) => s.services && s.services[svc]).map((s) => s.site);
  const pick = (opts) => {
    const s = el("select");
    for (const o of opts) { const op = el("option", "", o); op.value = o; s.appendChild(op); }
    return s;
  };

  function drawWhere() {
    const opts = [];
    if (what !== "block") {
      whereBox.replaceChildren(el("p", "small muted", what === "allow"
        ? "Allowed on the whole computer: no warnings, and it counts as approved if you use the Approved AI only policy. Any blocks on it above are left as they are until you undo them."
        : "A desktop warning each time something on this computer uses it. Nothing is blocked."));
      return;
    }
    const radio = (id, label, extra) => {
      const lab = el("label", "ex-opt");
      const r = el("input"); r.type = "radio"; r.name = "ex-where"; r.value = id; if (!opts.length) r.checked = true;
      lab.append(r, document.createTextNode(" " + label + " "));
      if (extra) lab.appendChild(extra);
      opts.push({ id, r, extra });
      return lab;
    };
    const bSel = pick(browsers), aSel = apps.length ? pick(apps) : null, sSel = sites.length ? pick(sites) : null;
    const parts = [
      radio("everywhere", "Everywhere on this computer (every app and browser)"),
      radio("browser", "Only in this browser:", bSel),
    ];
    if (aSel) parts.push(radio("app", "Only in this app:", aSel));
    if (sSel) parts.push(radio("tab", "Only from tabs on this website:", sSel));
    else parts.push(el("p", "small muted", d.addonOn ? "No website tabs have used it yet." : "Want it per website tab? Add the browser add-on (Settings)."));
    whereBox.replaceChildren(...parts);
    whereBox._get = () => {
      const o = opts.find((x) => x.r.checked);
      if (o.id === "everywhere") return { scope: "service", target: svc, service: null, label: "everywhere" };
      if (o.id === "browser") return { scope: "program_service", target: bSel.value, service: svc, label: "in " + bSel.value };
      if (o.id === "app") return { scope: "program_service", target: aSel.value, service: svc, label: "in " + aSel.value };
      return { scope: "tab_service", target: sSel.value, service: svc, label: "from " + sSel.value + " tabs" };
    };
  }

  for (const [c, label] of [["block", "Block"], ["allow", "Allow"], ["warn", "Warn me"]]) {
    const b = el("button", "", label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(c === what));
    b.addEventListener("click", () => {
      what = c;
      for (const o of whatSeg.children) o.setAttribute("aria-pressed", String(o === b));
      drawWhere(); go.textContent = c === "block" ? "Block it" : c === "allow" ? "Allow it" : "Warn me";
    });
    whatSeg.appendChild(b);
  }
  const go = btn("Block it", "primary", async () => {
    go.disabled = true;
    if (what !== "block") {
      await api("/api/choice", { kind: "service", key: svc, choice: what });
      msg.textContent = what === "allow" ? "Allowed." : "You'll get a warning when it's used.";
    } else {
      const w = whereBox._get();
      const r = await api("/api/lockdown", { action: "add", scope: w.scope, target: w.target, service: w.service });
      if (r.ok === false || r.error) { msg.textContent = "Couldn't make that rule: " + (r.message || r.error) + ". Nothing changed."; go.disabled = false; return; }
      if (w.scope === "service") await api("/api/choice", { kind: "service", key: svc, choice: "block" });
      msg.textContent = "Done: " + svc + " is blocked " + w.label + ". Undo it here or under Policies and blocks.";
    }
    go.disabled = false;
    exCache.t = 0;
    setTimeout(renderExplore, 900);
    if (typeof renderHome === "function") renderHome();
  });
  drawWhere();
  box.append(el("div", "small", "1. What should happen?"), whatSeg, el("div", "small", "2. Where?"), whereBox, go, msg,
    el("p", "small muted", "Now: " + (cur === "allow" ? "allowed" : cur === "warn" ? "warn me" : cur === "block" ? "blocked" : "not reviewed yet") +
      ". Blocks stop only " + svc + "; the browser and every other website keep working."));
  return box;
}

function exPrograms(evs) {
  const by = {};
  for (const c of evs) { const w = whoOf(c); (by[w] ||= []).push(c); }
  const list = el("div", "ex-list");
  for (const [w, items] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
    const row = el("div", "ex-row");
    row.append(exLink("program", w, exNice(w), "strong"), el("span", "muted small", items.length + (items.length === 1 ? " call" : " calls") + " · last " + exTime(Math.max(...items.map((i) => i.ts)))));
    list.appendChild(row);
  }
  return list;
}

// Which people (login accounts) did this, most active first
function exPeople(evs) {
  const by = {};
  for (const c of evs) { const k = personKey(c); (by[k] ||= []).push(c); }
  if (Object.keys(by).length <= 1 && evs.every((c) => !c.user)) return null;
  const list = el("div", "ex-list");
  for (const [k, items] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
    const svcs = new Set(items.map((i) => i.service));
    const row = el("div", "ex-row");
    row.append(exLink("person", k, personLabel(k), "strong"),
      el("span", "muted small", items.length + (items.length === 1 ? " call" : " calls") + " · " + svcs.size + " service" + (svcs.size === 1 ? "" : "s") + " · last " + exTime(Math.max(...items.map((i) => i.ts)))));
    list.appendChild(row);
  }
  return list;
}

function exServices(evs, d) {
  const by = {};
  for (const c of evs) (by[c.service] ||= []).push(c);
  const list = el("div", "ex-list");
  for (const [svc, items] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
    const a = exAbout(svc);
    const rag = d.choice[svc] === "block" ? "red" : d.choice[svc] === "allow" ? "green" : "amber";
    const row = el("div", "ex-row");
    const left = el("div", "");
    left.append(exLink("service", svc, svc, "strong svc rag-" + rag));
    if (a.country) { left.append(el("span", "muted small", " based in "), exLink("country", a.country, a.country, "small")); }
    const sent = items.reduce((n, i) => n + (i.bytes_sent || 0), 0);
    row.append(left, el("span", "muted small", items.length + (items.length === 1 ? " call" : " calls") + (sent ? " · sent " + exKb(sent) : "") + " · last " + exTime(Math.max(...items.map((i) => i.ts)))));
    list.appendChild(row);
  }
  return list;
}

function exWhy(evs) {
  const reasons = {};
  for (const c of evs) {
    const k = (c.purpose || c.category || "AI request") + (c.hosts && c.hosts.length ? " (" + c.hosts.slice(0, 2).join(", ") + ")" : "");
    reasons[k] = (reasons[k] || 0) + 1;
  }
  const ul = el("ul", "plain");
  for (const [r, n] of Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 6)) ul.appendChild(el("li", "", r + (n > 1 ? " ×" + n : "")));
  const ev = [...new Set(evs.map((c) => c.evidence).filter(Boolean))];
  const how = ev.length ? el("div", "small muted", "How Frogmouth knows: " + ev.join(", ") + ".") : null;
  const parent = evs.find((c) => c.parent);
  const started = parent ? el("div", "small muted", "Started by " + parent.parent + ".") : null;
  const box = el("div", "");
  box.append(ul);
  if (started) box.appendChild(started);
  if (how) box.appendChild(how);
  return box;
}

function exConvs(list) {
  if (!list.length) return null;
  const box = el("div", "ex-list");
  for (const c of list.slice(0, 4)) {
    const row = el("div", "ex-conv" + (c.flags.length ? " flagged" : ""));
    row.append(el("div", "small muted", exTime(c.ts) + " · " + exNice(c.program || "an app") + " → " + c.service + (c.flags.length ? " · " + c.flags.join(", ") : "")),
      el("div", "", (c.prompt || (c.files[0] ? "📎 " + c.files[0].name : "")).slice(0, 160)));
    box.appendChild(row);
  }
  const more = el("a", "btn quiet", "Open Conversations");
  more.href = "#full";
  more.addEventListener("click", closeExplore);
  box.appendChild(more);
  return box;
}

function exTabs(sites, filterSvc) {
  const rows = sites.filter((s) => !filterSvc || s.services[filterSvc]);
  if (!rows.length) return null;
  const list = el("div", "ex-list");
  for (const s of rows.slice(0, 8)) {
    const row = el("div", "ex-row");
    row.append(exLink("tab", s.site, s.site + (s.title ? " · " + s.title : ""), "strong"),
      el("span", "muted small", (s.sent ? "sent " + exKb(s.sent) : "") + (s.files.length ? " · " + s.files.length + " file" + (s.files.length > 1 ? "s" : "") : "")));
    list.appendChild(row);
  }
  return list;
}

async function renderExplore() {
  const top = exStack[exStack.length - 1];
  if (!top) return;
  const d = await exData();
  const evs = exEvents();
  const body = document.getElementById("ex-body");
  const title = document.getElementById("ex-title");
  const kind = document.getElementById("ex-kind");
  document.getElementById("ex-back").hidden = exStack.length < 2;
  const nodes = [];
  if (top.type === "program") {
    const mine = evs.filter((c) => whoOf(c) === top.key);
    const svcs = new Set(mine.map((c) => c.service));
    const sent = mine.reduce((n, c) => n + (c.bytes_sent || 0), 0);
    kind.textContent = mine.some((c) => c.browser) ? "Browser" : "Program";
    title.textContent = exNice(top.key);
    nodes.push(el("p", "ex-story", exNice(top.key) + " talked to " + svcs.size + (svcs.size === 1 ? " AI company " : " AI companies ") +
      mine.length + (mine.length === 1 ? " time" : " times") + " today" + (sent ? ", sending " + exKb(sent) : "") + "."));
    const isBrowser = mine.some((c) => c.browser);
    const progName = (mine.find((c) => c.browser) || {}).browser || (mine[0] || {}).process || top.key;
    const myConvs = d.convs.filter((c) => (c.program || "").toLowerCase().includes(String(progName).toLowerCase()));
    const app = exNice(top.key).toLowerCase();
    const myMcp = d.mcp.filter((f) => app && (f.detail.app || "").toLowerCase().startsWith(app.split(" ")[0]));
    nodes.push(exBlast(mine, myConvs, isBrowser ? d.sites : [], myMcp));
    nodes.push(exSection("What it talked to", exServices(mine, d)));
    nodes.push(exSection("AI lockdown", exLock(isBrowser ? "browser" : "program", progName,
      "Lock down all AI in " + exNice(top.key), d),
      el("p", "small muted", isBrowser ? "Only AI sites are blocked. " + exNice(top.key) + " and every other website keep working." :
        "Only its AI connections are blocked; the app itself keeps working."),
      ...[...svcs].slice(0, 6).map((svc) => exLock("program_service", progName, "Lock down " + svc + " in " + exNice(top.key), d, svc))));
    nodes.push(exSection("When, today", exHours(mine)));
    if (isBrowser) nodes.push(exSection("Tabs (from the browser add-on)", exTabs(d.sites) || addonHint()));
    nodes.push(exSection("Why", exWhy(mine)));
    nodes.push(exSection("What was said", d.fullOn ? exConvs(d.convs.filter((c) => (c.program || "").toLowerCase().includes(String(top.key).toLowerCase()))) || el("p", "muted small", "Nothing recorded from this one today.") : fullHint()));
  } else if (top.type === "service") {
    const mine = evs.filter((c) => c.service === top.key);
    const a = exAbout(top.key);
    kind.textContent = "AI company";
    title.textContent = top.key;
    const who = new Set(mine.map(whoOf));
    const story = el("p", "ex-story", "");
    story.append(document.createTextNode((a.company ? "Run by " + a.company + (a.country ? ", based in " : "") : a.country ? "Based in " : "")));
    if (a.country) story.appendChild(exLink("country", a.country, a.country));
    story.append(document.createTextNode((a.company || a.country ? ". " : "") + (a.what ? a.what + " " : "") +
      "Used by " + who.size + (who.size === 1 ? " program " : " programs ") + mine.length + (mine.length === 1 ? " time" : " times") + " today."));
    nodes.push(story);
    nodes.push(exBlast(mine, d.convs.filter((c) => c.service === top.key), d.sites.filter((s) => s.services[top.key]), []));
    nodes.push(exSection("Make a rule for " + top.key, exRule(top.key, mine, d)));
    const svcPeople = exPeople(mine);
    if (svcPeople) nodes.push(exSection("Which people used it", svcPeople));
    nodes.push(exSection("Which programs used it", exPrograms(mine)));
    nodes.push(exSection("When, today", exHours(mine)));
    const tabs = exTabs(d.sites, top.key);
    if (tabs) nodes.push(exSection("Browser tabs that used it", tabs));
    nodes.push(exSection("Why, and where exactly", exWhy(mine)));
    nodes.push(exSection("What was said", d.fullOn ? exConvs(d.convs.filter((c) => c.service === top.key)) || el("p", "muted small", "Nothing recorded with this one today.") : fullHint()));
  } else if (top.type === "country") {
    const mine = evs.filter((c) => (exAbout(c.service).country || "") === top.key);
    kind.textContent = "Where the company is based";
    title.textContent = top.key;
    const pct = evs.length ? Math.round(100 * mine.length / evs.length) : 0;
    nodes.push(el("p", "ex-story", pct + "% of today's AI use went to companies based in " + top.key + ". That decides whose laws apply; your data may be processed elsewhere."));
    nodes.push(exBlast(mine, d.convs.filter((c) => exAbout(c.service).country === top.key), [], []));
    nodes.push(exSection("AI lockdown", exLock("country", top.key, "Lock down AI companies based in " + top.key, d),
      el("p", "small muted", "Only AI companies based in " + top.key + " are blocked.")));
    nodes.push(exSection("AI companies", exServices(mine, d)));
    const ctPeople = exPeople(mine);
    if (ctPeople) nodes.push(exSection("Which people sent data there", ctPeople));
    nodes.push(exSection("Programs and browsers", exPrograms(mine)));
  } else if (top.type === "person") {
    const mine = evs.filter((c) => personKey(c) === top.key);
    kind.textContent = "Person (login account)";
    title.textContent = personLabel(top.key);
    const svcs = new Set(mine.map((c) => c.service));
    const progs = new Set(mine.map(whoOf));
    const countries = new Set(mine.map((c) => exAbout(c.service).country).filter(Boolean));
    const sent = mine.reduce((n, c) => n + (c.bytes_sent || 0), 0);
    nodes.push(el("p", "ex-story", personLabel(top.key) + " used " + svcs.size + (svcs.size === 1 ? " AI service " : " AI services ") +
      "across " + progs.size + (progs.size === 1 ? " program " : " programs ") + mine.length + (mine.length === 1 ? " time" : " times") + " today" +
      (sent ? ", sending " + exKb(sent) : "") + (countries.size ? ". Their data went to " + [...countries].join(", ") + "." : ".")));
    nodes.push(exName(top.key));
    const flagged = mine.filter((c) => c.middleman || c.category === "middleman" || isNewService(c));
    if (flagged.length) nodes.push(el("p", "ex-flag small", "⚠ Worth a look: used " +
      [...new Set(flagged.map((c) => c.service))].join(", ") + " (new or middleman service)."));
    const myConvs = d.convs.filter((c) => progs.has(exNice(c.program || "")) || [...progs].some((p) => String(c.program || "").toLowerCase().includes(String(p).toLowerCase())));
    nodes.push(exBlast(mine, myConvs, [], []));
    nodes.push(exSection("AI services they used", exServices(mine, d)));
    nodes.push(exSection("Programs they used", exPrograms(mine)));
    if (countries.size) nodes.push(exSection("Where their data went", exServices(mine, d) && (() => {
      const list = el("div", "ex-list");
      for (const ct of countries) { const row = el("div", "ex-row"); row.append(exLink("country", ct, ct, "strong")); list.appendChild(row); }
      return list;
    })()));
    nodes.push(exSection("When, today", exHours(mine)));
    nodes.push(exSection("What was said", d.fullOn ? exConvs(myConvs) || el("p", "muted small", "Nothing recorded for this account today.") : fullHint()));
  } else if (top.type === "tab") {
    const s = d.sites.find((x) => x.site === top.key) || { services: {}, files: [], sent: 0, pastes: 0 };
    kind.textContent = "Browser tab";
    title.textContent = top.key;
    nodes.push(el("p", "ex-story", (s.title ? "“" + s.title + "”. " : "") + "Talked to " + Object.keys(s.services).length + " AI service(s) today" + (s.sent ? ", sending " + exKb(s.sent) : "") + "."));
    const list = el("div", "ex-list");
    for (const svc of Object.keys(s.services)) list.appendChild(el("div", "ex-row")).appendChild(exLink("service", svc, svc, "strong"));
    nodes.push(exBlast([], [], [s], []));
    nodes.push(exSection("AI lockdown", d.addonOn ? exLock("tab", top.key, "Lock down AI started from " + top.key, d) : addonHint(),
      el("p", "small muted", "Blocks AI requests made from " + top.key + " pages. The website itself keeps working.")));
    nodes.push(exSection("What it talked to", list));
    if (s.files.length) {
      const ul = el("ul", "plain");
      for (const f of s.files) ul.appendChild(el("li", "", "📎 " + f.name + " · " + exKb(f.size)));
      nodes.push(exSection("Files uploaded (names only)", ul));
    }
    if (s.pastes) nodes.push(exSection("Big pastes", el("p", "", s.pastes + " (sizes only; the add-on reports how much, never the text)")));
  }
  body.replaceChildren(...nodes);
}

// Blast radius: if this went wrong, what's exposed? Data out, where it reached, who's involved, what it can do.
function exBlast(evs, convs, sites, mcp) {
  const sent = evs.reduce((n, c) => n + (c.bytes_sent || 0), 0) + sites.reduce((n, s) => n + (s.sent || 0), 0);
  const files = [...convs.flatMap((c) => c.files), ...sites.flatMap((s) => s.files)];
  const flagged = [...new Set(convs.flatMap((c) => c.flags.filter((f) => !f.includes("(in the answer)"))))];
  const domains = [...new Set(evs.flatMap((c) => c.hosts || []))];
  const ips = [...new Set(evs.map((c) => (c.remote || "").replace(/:\d+$/, "")).filter(Boolean))];
  const countries = [...new Set(evs.map((c) => exAbout(c.service).country).filter(Boolean))];
  const middle = evs.some((c) => c.category === "middleman" || c.middleman);
  const powerful = mcp.filter((f) => (f.detail.powers || []).some((p) => p === "shell" || p === "files"));
  const why = [];
  if (flagged.length) why.push("sent " + flagged.join(", "));
  if (files.length) why.push(files.length + (files.length === 1 ? " file uploaded" : " files uploaded"));
  if (powerful.length) why.push("AI tools that can " + [...new Set(powerful.flatMap((f) => f.detail.powers))].join(" and ") + " on this computer");
  if (middle) why.push("goes through a middleman");
  const level = why.length ? "High" : sent > 1048576 || countries.length > 1 || domains.length > 5 ? "Medium" : "Low";
  if (level === "Medium") why.push(sent > 1048576 ? exKb(sent) + " sent" : countries.length > 1 ? countries.length + " countries" : domains.length + " addresses");
  const box = el("div", "ex-blast blast-" + level.toLowerCase());
  box.appendChild(el("div", "blast-head", "Blast radius: " + level + (why.length ? " · " + why.join(" · ") : " · small amounts, nothing sensitive seen")));
  const grid = el("div", "blast-grid");
  const cell = (h, lines) => { const c = el("div", "blast-cell"); c.appendChild(el("b", "", h)); for (const l of lines) c.appendChild(typeof l === "string" ? el("div", "small", l) : l); grid.appendChild(c); };
  cell("Data out", [sent ? exKb(sent) + " sent" : "Amount not known on this system", ...files.slice(0, 3).map((f) => "📎 " + f.name), ...(flagged.length ? ["⚠ " + flagged.join(", ")] : [])]);
  cell("Reached", [...domains.slice(0, 4), ...(domains.length > 4 ? ["and " + (domains.length - 4) + " more addresses"] : []), ...(ips.length ? [ips.length + " IP address" + (ips.length === 1 ? "" : "es") + ": " + ips.slice(0, 2).join(", ")] : [])]);
  cell("Countries", countries.length ? countries.map((c) => exLink("country", c, c)) : ["Not known"]);
  cell("Can act on this computer", powerful.length ? powerful.slice(0, 3).map((f) => f.title + ": " + f.detail.powers.join(", ")) : ["No AI tools with file or command access"]);
  box.appendChild(grid);
  return box;
}

// AI lockdown: switch AI off here. Only AI; everything else keeps working.
function exLock(scope, target, label, d, service) {
  const box = el("div", "ex-lock");
  const rule = d.locks.find((r) => r.scope === scope && r.target === target && (r.service || null) === (service || null));
  const msg = el("div", "small");
  if (rule) {
    box.append(el("div", "lock-on", "🔒 Locked down since " + new Date(rule.since * 1000).toLocaleDateString() + " · " + rule.refused + (rule.refused === 1 ? " attempt" : " attempts") + " refused this week"));
    const undo = el("button", "btn", "Undo lockdown");
    undo.addEventListener("click", async () => {
      await api("/api/lockdown", { action: "remove", scope, target, service: service || null });
      exCache.t = 0; renderExplore();
    });
    box.appendChild(undo);
  } else {
    const b = el("button", "btn danger", "🔒 " + label);
    b.addEventListener("click", async () => {
      b.disabled = true; b.textContent = "Locking down… (a Mac may ask for your password once)";
      const r = await api("/api/lockdown", { action: "add", scope, target, service: service || null });
      exCache.t = 0;
      if (r.ok === false) { msg.textContent = "Couldn't lock it down: " + (r.message || "unknown reason") + ". Nothing was changed."; b.disabled = false; b.textContent = "🔒 " + label; return; }
      renderExplore();
    });
    box.appendChild(b);
  }
  box.appendChild(msg);
  return box;
}

// Give an account a friendly name (jake on reception-pc -> "Jake"). Just a label on what Frogmouth already sees.
function exName(key) {
  const labels = (liveData && liveData.context && liveData.context.labels) || {};
  const box = el("div", "ex-name");
  const cur = labels[key] || "";
  const input = el("input");
  input.type = "text"; input.placeholder = "Name this account (e.g. Jake)"; input.value = cur; input.maxLength = 60;
  input.setAttribute("aria-label", "Friendly name for this account");
  const save = btn(cur ? "Rename" : "Name this person", "primary", async () => {
    const r = await api("/api/identity", { key, name: input.value.trim() });
    if (liveData && liveData.context) liveData.context.labels = r.labels || {};
    exCache.t = 0;
    if (typeof renderLive === "function") renderLive();
    renderExplore();
  });
  const raw = key.includes("::") ? key.split("::")[1] + " on " + key.split("::")[0] : key;
  box.append(el("div", "small muted", "Account: " + raw), input, save);
  if (cur) {
    box.appendChild(btn("Clear name", "quiet", async () => {
      const r = await api("/api/identity", { remove: key });
      if (liveData && liveData.context) liveData.context.labels = r.labels || {};
      exCache.t = 0; if (typeof renderLive === "function") renderLive(); renderExplore();
    }));
  }
  return box;
}

function addonHint() {
  const p = el("p", "muted small", "Add the browser add-on to see which tab and website did it. ");
  const a = el("a", "", "Set it up");
  a.href = "#sec-addon";
  a.addEventListener("click", closeExplore);
  p.appendChild(a);
  return p;
}
function fullHint() {
  const p = el("p", "muted small", "Switch on Full to see what was actually said (off unless you choose). ");
  const a = el("a", "", "What Full does");
  a.href = "#full";
  a.addEventListener("click", closeExplore);
  p.appendChild(a);
  return p;
}

function openExplore(type, key) {
  let d = document.getElementById("explore");
  if (!d) {
    d = el("aside", "drawer");
    d.id = "explore";
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-labelledby", "ex-title");
    const head = el("div", "ex-head");
    const back = el("button", "btn quiet", "‹ Back");
    back.id = "ex-back";
    back.addEventListener("click", () => { exStack.pop(); renderExplore(); });
    const t = el("div", "ex-t");
    const k = el("div", "small muted"); k.id = "ex-kind";
    const h = el("h2", ""); h.id = "ex-title";
    t.append(k, h);
    const x = el("button", "btn quiet", "Close ✕");
    x.addEventListener("click", closeExplore);
    head.append(back, t, x);
    const body = el("div", "ex-body"); body.id = "ex-body";
    d.append(head, body);
    const shade = el("div", "drawer-shade"); shade.id = "ex-shade";
    shade.addEventListener("click", closeExplore);
    document.body.append(shade, d);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeExplore(); });
  }
  const top = exStack[exStack.length - 1];
  if (!top || top.type !== type || top.key !== key) exStack.push({ type, key });
  d.classList.add("open");
  document.getElementById("ex-shade").classList.add("open");
  renderExplore();
  setTimeout(() => document.getElementById("ex-title").focus && d.querySelector("button").focus(), 50);
}

function closeExplore() {
  exStack = [];
  const d = document.getElementById("explore");
  if (d) d.classList.remove("open");
  const s = document.getElementById("ex-shade");
  if (s) s.classList.remove("open");
}
