// Frogmouth home: answers the three questions people actually have, in plain words, with the
// switches they use most right there. Everything else is one tab away.
//   1. Is anything wrong?   2. What's using AI?   3. Where did it go?
// Friendly names for the programs people actually run
const NICE = { code: "VS Code", "code-insiders": "VS Code Insiders", cursor: "Cursor", chrome: "Chrome", "google-chrome": "Chrome",
  chromium: "Chromium", brave: "Brave", "brave-browser": "Brave", firefox: "Firefox", msedge: "Edge", "microsoft-edge": "Edge",
  safari: "Safari", python3: "A Python script", python: "A Python script", node: "A Node.js program", claude: "Claude",
  ollama: "Ollama (on this PC)", "lm-studio": "LM Studio", discord: "Discord", slack: "Slack", teams: "Microsoft Teams",
  zed: "Zed", windsurf: "Windsurf", curl: "curl (command line)", wget: "wget (command line)", java: "A Java program" };
const niceName = (w) => NICE[String(w).toLowerCase().replace(/\.exe$/, "")] || w;
// "What this means for you": every switch says what it does, what it means for your data,
// and how to back out. Same three questions every time, in the same order.
const MEANS = {
  updates: [
    ["What it does", "Once a day Frogmouth asks Antlia's public page on GitHub if there's a newer version. With Update automatically ticked, it installs it by itself. Unticked, it tells you and waits for you."],
    ["Your data", "The check sends nothing about you, this computer or your AI use. GitHub sees an ordinary download, like opening any web page, and Antlia only sees a total count. Only updates signed by Antlia are installed; anything else is thrown away. Your settings and history are kept."],
    ["How to back out", "Untick Update automatically, here or by right-clicking the Frogmouth icon. Or set Updates to Off in Settings and it never checks at all."],
  ],
  sharing: [
    ["What it does", "Off unless you turn it on. You can join a household hub (so a parent can see this computer), or send Antlia anonymous counts to help improve Frogmouth."],
    ["Your data", "Never your name, email, prompts or anything you typed. Before you turn anything on, Frogmouth shows exactly what would be sent. Antlia's collector isn't running yet, so right now nothing goes to Antlia even if you opt in."],
    ["How to back out", "Set Sharing back to Off at any time and sending stops straight away. To remove what a household hub holds: Household › Erase my data on the hub. You get a signed PDF receipt."],
  ],
  level: [
    ["What it does", "Basic sees your own programs only. Medium adds a small locked-down sensor that sees every account, virtual machine and container on this computer. Full, if you switch it on, also records what you say to AI sites and the answers."],
    ["Your data", "At every level it stays on this computer. Basic and Medium never read what you say to AI. Full does, for your own account only, with passwords and keys masked, deleted after the days you choose. Medium asks for your admin password once, through your system; Frogmouth never sees it."],
    ["How to back out", "Move up or back down at any time (here, or right-click the icon). Going back to Basic removes the sensor."],
  ],
};
function meansBox(key) {
  const d = el("details", "means");
  d.appendChild(el("summary", "", "What this means for you"));
  for (const [h, t] of MEANS[key]) {
    const row = el("div", "means-row");
    row.append(el("div", "means-h", h), el("div", "", t));
    d.appendChild(row);
  }
  return d;
}

const fmtN = (n, one, many) => n + " " + (n === 1 ? one : many);

// Where a What's new card goes. Never "the page you're already on": that looks broken.
function featureCard(f) {
  const c = el("a", "feature");
  c.href = f.where.startsWith("#") || f.where.startsWith("/") ? f.where : "#";
  if (f.where === "explore:top") c.addEventListener("click", (e) => {
    e.preventDefault();
    const evs = ((liveData && (liveData.events || liveData.recent)) || []);
    const by = {};
    for (const x of evs) { const w = typeof whoOf === "function" ? whoOf(x) : x.process; by[w] = (by[w] || 0) + 1; }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    if (top && typeof openExplore === "function") openExplore("program", top[0]);
    else openDash("activity");
  });
  if (f.where === "menu:") c.addEventListener("click", (e) => {
    e.preventDefault();
    const m = document.getElementById("pages");
    if (!m) return;
    m.classList.add("pulse");
    m.querySelector("button, a")?.focus();
    setTimeout(() => m.classList.remove("pulse"), 2400);
  });
  c.append(el("b", "", f.title), el("div", "small", f.what), el("span", "feature-go", f.action + " ›"));
  return c;
}

let homeRag = null;   // which colour the What used AI today list is showing (null: all)
async function renderHome() {
  if (typeof liveData === "undefined") return;
  const box = document.getElementById("home");
  if (!box) return;
  let s = {}, u = {}, r = {}, fs = [];
  try {
    [s, u, r, fs] = await Promise.all([api("/api/summary"), api("/api/updates").catch(() => ({})),
      api("/api/rights").catch(() => ({})), api("/api/findings").catch(() => [])]);
  } catch (e) { return; }
  // RAG for each AI service, from your own Allow / Warn / Block choice
  //   red:   you blocked it, but something still reached it
  //   amber: not reviewed yet, or set to Warn
  //   green: you've allowed it
  const choice = {};
  for (const f of (Array.isArray(fs) ? fs : fs.findings || [])) if (f.kind === "service") choice[f.key] = f.choice;
  const ragOf = (svc) => choice[svc] === "block" ? "red" : choice[svc] === "allow" ? "green" : "amber";
  const worst = (list) => list.includes("red") ? "red" : list.includes("amber") ? "amber" : "green";
  const events = ((liveData && (liveData.events || liveData.recent)) || []).filter((c) => Date.now() / 1000 - c.ts < 86400);
  const high = Object.values(s.counts || {}).reduce((a, c) => a + (c.high || 0), 0);
  const progs = {};
  for (const c of events) {
    const w = whoOf(c);
    (progs[w] ||= { n: 0, to: {} }).n += 1;
    progs[w].to[c.service] = (progs[w].to[c.service] || 0) + 1;
  }
  const RANK = { red: 0, amber: 1, green: 2 };
  for (const p of Object.values(progs)) p.rag = worst(Object.keys(p.to).map(ragOf));
  const top = Object.entries(progs).sort((a, b) => RANK[a[1].rag] - RANK[b[1].rag] || b[1].n - a[1].n);
  const reds = top.filter(([, p]) => p.rag === "red").length, ambers = top.filter(([, p]) => p.rag === "amber").length;
  const services = new Set(events.map((c) => c.service));

  // 1. The headline: one sentence, coloured by how worried you should be
  let flagged = 0;
  if (r.full && r.full.on) {
    try {
      const cv = await api("/api/conversations?days=1&limit=200");
      flagged = (cv.conversations || []).filter((c) => c.flags.some((f) => !f.includes("(in the answer)"))).length;
    } catch (e) { /* the rest of the page still works */ }
  }
  const level = high || reds || flagged ? "red" : ambers ? "amber" : "green";
  const head = el("div", "home-head rag-" + level);
  head.append(el("div", "home-dot"), el("div", "home-say",
    flagged ? fmtN(flagged, "conversation", "conversations") + " today sent a password, key or card number to AI."
      : reds ? fmtN(reds, "program reached", "programs reached") + " an AI service you blocked."
      : high ? fmtN(high, "thing needs", "things need") + " a look."
        : ambers ? fmtN(ambers, "program uses", "programs use") + " AI you haven't reviewed yet."
          : events.length ? "All good. Everything that used AI today is something you've allowed."
            : "All quiet. No AI activity seen today."));
  if (flagged || high) {
    const go = el("a", "btn primary", "Show me");
    go.href = flagged ? "#full" : "#sec-check";
    head.appendChild(go);
  }

  // On this PC: the same 1-2-3 a person sees when they log on
  const pc = el("div", "card onpc");
  pc.appendChild(el("h2", "", "What's recorded on " + (s.hostname || "this PC")));
  const ol = el("ol", "steps123");
  for (const t of (s.this_pc && s.this_pc.steps) || []) ol.appendChild(el("li", "", t));
  pc.appendChild(ol);

  // 2. Quick switches: the things people come back for
  const quick = el("div", "quick");
  const card = (title, value, cls) => {
    const c = el("div", "qcard " + (cls || ""));
    c.append(el("div", "qt", title), el("div", "qv", value));
    quick.appendChild(c);
    return c;
  };
  // Updates, with the auto switch right here
  const upd = card("Updates", s.update_line ? s.update_line.charAt(0).toUpperCase() + s.update_line.slice(1) : "v" + (s.version || ""),
    s.update ? "attn" : "");
  const sw = el("label", "switch");
  const cb = document.createElement("input");
  cb.type = "checkbox"; cb.checked = u.mode === "auto"; cb.disabled = !u.channel;
  cb.addEventListener("change", async () => {
    await api("/api/updates", { action: "mode", mode: cb.checked ? "auto" : "notify" });
    if (typeof loadUpdates === "function") loadUpdates();
    renderHome();
  });
  sw.append(cb, el("span", "slider"), el("span", "", "Update automatically"));
  upd.appendChild(sw);
  const urow = el("div", "qrow");
  if (s.update) {
    const b = el("button", "btn primary", "Install v" + s.update);
    b.addEventListener("click", async () => { b.disabled = true; b.textContent = "Installing…"; await api("/api/updates", { action: "install" }); renderHome(); });
    urow.appendChild(b);
  } else if (u.channel && u.mode !== "off") {
    const b = el("button", "btn", "Check now");
    b.addEventListener("click", async () => { b.disabled = true; b.textContent = "Checking…"; await api("/api/updates", { action: "check" }); renderHome(); });
    urow.appendChild(b);
  }
  upd.append(urow, meansBox("updates"));
  // Sharing
  const sh = s.sharing || {};
  const shc = card("Sharing", sh.active ? sh.line || "On" : "Off. Nothing leaves this computer.", sh.active ? "attn" : "");
  const shb = el("a", "btn", "Change");
  shb.href = "#sharing"; shc.appendChild(el("div", "qrow")).appendChild(shb);
  shc.appendChild(meansBox("sharing"));
  // Level
  const lv = { standard: "Basic", enhanced: "Medium" }[r.current] || "Basic";
  const fullOn = r.full && r.full.on;
  const lvc = card("What Frogmouth can see", lv + (lv === "Basic" ? ": your programs only" : ": every account on this computer") +
    (fullOn ? ". Full is on: conversations are recorded." : ""), fullOn ? "attn" : "");
  if (r.sensor_behind && r.can_update_sensor) {
    const up = el("button", "btn primary", "Update the sensor");
    up.addEventListener("click", async () => { up.disabled = true; up.textContent = "Waiting for your password…"; await api("/api/tier", { action: "update_sensor" }); setTimeout(renderHome, 4000); });
    lvc.appendChild(el("div", "small warn-text", r.sensor_note || ("The sensor is older than Frogmouth (v" + r.sensor.version + ").")));
    lvc.appendChild(el("div", "qrow")).appendChild(up);
  }
  if (fullOn) {
    const cv = el("a", "btn", "Conversations");
    cv.href = "#full";
    lvc.appendChild(el("div", "qrow")).appendChild(cv);
  }
  const lvb = el("a", "btn", "Change");
  lvb.href = "#sec-rights"; lvc.appendChild(el("div", "qrow")).appendChild(lvb);
  lvc.appendChild(meansBox("level"));

  // 3. Today in three numbers, each one a door into the detail
  const nums = el("div", "nums");
  const num = (n, label, onClick) => {
    const b = el("button", "num");
    b.type = "button";
    b.append(el("div", "nn", String(n)), el("div", "nl", label));
    b.addEventListener("click", onClick);
    nums.appendChild(b);
  };
  const toActivity = (view, filter) => () => openDash("activity", () => {
    const vb = document.querySelector('[data-live-view="' + view + '"]');
    if (vb) vb.click();
    $("live-filter").value = filter || "";
    renderLive();
  });
  num(events.length, "AI calls today", toActivity("timeline"));
  num(top.length, top.length === 1 ? "program used AI" : "programs used AI", toActivity("source"));
  num(services.size, services.size === 1 ? "AI company" : "AI companies", toActivity("provider"));

  // Who used AI today: one line each, plain names, tap for the detail
  const who = el("div", "card who");
  who.appendChild(el("h2", "", "What used AI today"));
  // Red / amber / green: each one is a filter for the list below, with where to act on it
  const counts = { red: 0, amber: 0, green: 0 };
  for (const [, p] of top) counts[p.rag] = (counts[p.rag] || 0) + 1;
  const RAG = {
    red: ["Blocked, still getting through", "You blocked these, but something still reached them. Check the block worked and lock it down.", "Policies and blocks", "#blocks"],
    amber: ["Not reviewed, or Warn", "You haven't decided on these yet, or set them to Warn. Choose Allow, Warn or Block for each.", "Review them", "#sec-svc"],
    green: ["Allowed", "You allowed these. Change your mind any time.", "See your rules", "#blocks"],
  };
  const key = el("div", "rag-key small");
  key.setAttribute("role", "group");
  key.setAttribute("aria-label", "Show only");
  for (const r of ["red", "amber", "green"]) {
    const b = el("button", "svc rag-" + r + " rag-chip" + (homeRag === r ? " on" : ""), RAG[r][0] + " · " + counts[r]);
    b.type = "button";
    b.setAttribute("aria-pressed", String(homeRag === r));
    b.title = homeRag === r ? "Show everything again" : "Show only these";
    b.addEventListener("click", () => { homeRag = homeRag === r ? null : r; renderHome(); });
    key.appendChild(b);
  }
  const rv = el("a", "", "Review them");
  rv.href = "#sec-svc";
  key.appendChild(rv);
  who.appendChild(key);
  const shown = homeRag ? top.filter(([, p]) => p.rag === homeRag) : top;
  if (homeRag) {
    const bar = el("div", "rag-focus rag-" + homeRag);
    bar.appendChild(el("div", "small", RAG[homeRag][1]));
    const go = el("a", "btn small-btn", RAG[homeRag][2] + " ›");
    go.href = RAG[homeRag][3];
    const clear = btn("Show everything", "small-btn", () => { homeRag = null; renderHome(); });
    const acts = el("div", "rag-focus-acts");
    acts.append(go, clear);
    bar.appendChild(acts);
    who.appendChild(bar);
  }
  if (!top.length) who.appendChild(el("p", "muted", "Nothing yet today. Frogmouth keeps watching in the background."));
  else if (!shown.length) who.appendChild(el("p", "muted", "Nothing in this group today."));
  for (const [w, p] of shown.slice(0, homeRag ? 50 : 6)) {
    const row = el("div", "who-row");
    row.tabIndex = 0;
    row.setAttribute("role", "button");
    row.setAttribute("aria-label", "More about " + niceName(w));
    row.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openExplore("program", w); } });
    const to = Object.entries(p.to).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    row.classList.add("rag-" + p.rag);
    const toBox = el("div", "who-to small");
    for (const svc of to.slice(0, 4)) toBox.appendChild(exLink("service", svc, svc, "svc rag-" + ragOf(svc)));
    if (to.length > 4) toBox.appendChild(el("span", "muted", "+" + (to.length - 4) + " more"));
    row.append(el("div", "who-name", niceName(w)), toBox,
      el("div", "who-n", fmtN(p.n, "call", "calls")), el("div", "who-go", "›"));
    row.addEventListener("click", () => openExplore("program", w));
    who.appendChild(row);
  }
  if (!homeRag && top.length > 6) {
    const more = el("button", "btn", "See all " + top.length);
    more.addEventListener("click", toActivity("source"));
    who.appendChild(more);
  }

  // You're in charge: the promises, each with the button that keeps it
  const charge = el("div", "card charge");
  charge.appendChild(el("h2", "", "You're in charge"));
  const promise = (text, label, href, cls) => {
    const row = el("div", "charge-row");
    row.appendChild(el("div", "", text));
    const a = el("a", "btn " + (cls || ""), label);
    a.href = href;
    row.appendChild(a);
    charge.appendChild(row);
  };
  promise("Move between Basic and Medium at any time, up or back down. Switch Full on or off whenever you like.", "Change level", "#sec-rights");
  promise("Stop sharing at any time. It's off unless you turned it on.", "Sharing", "#sharing");
  promise("Turn automatic updates on or off at any time.", "Updates", "#updates");
  promise("See everything Frogmouth keeps, export it, or delete some or all of it at any time. Each delete gives you a signed PDF receipt.", "Your data", "#sec-data");
  const un = el("div", "charge-row un");
  const ud = el("details", "means");
  ud.appendChild(el("summary", "", "Remove Frogmouth completely, at any time"));
  ud.appendChild(el("div", "means-row", "Paste this in a terminal (PowerShell on Windows). It asks before doing anything, and your history is kept:"));
  ud.appendChild(el("pre", "cmd", "frogmouth uninstall"));
  ud.appendChild(el("div", "means-row", "To remove your history and settings as well:"));
  ud.appendChild(el("pre", "cmd", "frogmouth uninstall --delete-data"));
  un.appendChild(ud);
  charge.appendChild(un);
  charge.appendChild(el("p", "muted small", "Frogmouth never asks for your name or email, and never blocks or changes your network traffic by itself. It reads what you say to AI only if you switch on Full, and then on this computer only, with passwords and keys masked."));

  let wn = null;   // What's new lives behind the button at the top now, so Home stays uncluttered

  // Admin overview: on a hub, lead with the fleet dashboard
  let admin = null;
  if (s.is_hub && typeof adminDash === "function") {
    let hh = {};
    try { hh = await api("/api/household"); } catch (e) { /* show what we can */ }
    admin = adminDash(s, hh, events);
  }

  // The one-page report
  const rep = el("div", "card report-row");
  rep.append(el("div", "", ""));
  rep.firstChild.append(el("b", "", "AI exposure report"), el("div", "muted small",
    "One page: what used AI this week, which companies and countries, what's flagged and blocked. No prompts, no names."));
  const dl = el("a", "btn primary", "Download PDF");
  dl.href = "/api/report.pdf" + (typeof current !== "undefined" && current !== "this" ? "?device=" + encodeURIComponent(current) : "");
  rep.appendChild(dl);

  // On a hub, admin overview leads; the personal controls fold into a details so Home stays an admin view
  let personal = charge;
  if (admin) {
    const det = el("details", "card charge-fold");
    det.appendChild(el("summary", "", "Personal controls for this computer"));
    const inner = el("div", "charge-fold-inner");
    inner.append(pc, charge);
    det.appendChild(inner);
    personal = det;
    box.replaceChildren(...[head, admin, who, nums, quick, rep, personal].filter(Boolean));
  } else {
    box.replaceChildren(...[head, wn, pc, quick, nums, who, rep, charge].filter(Boolean));
  }

  // The admin dashboard carries its own "Where AI data went" map, so hide the
  // standalone overview map on a hub to avoid showing two maps.
  const ovSec = document.getElementById("ov");
  if (ovSec) ovSec.style.display = admin ? "none" : "";
  // Density: the Computers panel is only meaningful on a hub; the Conversations
  // panel only when Full inspection is on.
  const hh = document.getElementById("panel-household");
  if (hh) hh.style.display = admin ? "" : "none";
  const fp = document.getElementById("panel-full");
  if (fp) fp.style.display = (s.full && s.full.on) ? "" : "none";
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(renderHome, 800);
  setInterval(() => { if (typeof currentPage === "undefined" || currentPage === "overview") renderHome(); }, 30000);
});
