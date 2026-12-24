// Policies: ready-made AI rules. All of them only ever block AI, can be undone with one click,
// and count what they refused (see Blocks and lockdowns below).
const POL_BROWSERS = ["Google Chrome", "Microsoft Edge", "Firefox", "Brave", "Safari", "Opera", "Vivaldi", "Chromium"];

// ---- What's in effect: every computer, every rule, one table ----
let effData = null;
async function loadEffect() {
  const box = document.getElementById("eff-table");
  if (!box) return;
  try { effData = await api("/api/in-effect"); } catch (e) { return; }
  const hub = effData.hub && effData.computers.length > 1;
  document.getElementById("eff-lead").textContent = hub
    ? "The rules running on each computer in this household. Each computer keeps its own; change one from its card below, or set it on several at once with Set on other computers."
    : "The rules running on this computer right now. Change them below.";
  const yes = (v) => v ? "On" : "Off";
  const cols = [
    ["Ask before new AI", (e) => yes(e.ask_new)],
    ["Approved AI only", (e) => yes(e.allowlist)],
    ["No middlemen", (e) => yes(e.middlemen)],
    ["Only these countries", (e) => e.countries || "Off"],
    ["No AI in browsers", (e) => e.no_ai_browsers.length ? e.no_ai_browsers.join(", ") : "Off"],
    ["Lockdowns", (e) => String(e.lockdowns)],
    ["Your choices", (e) => e.allowed + " allowed · " + e.warn + " warn · " + e.blocked + " blocked"],
    ["Full (conversations)", (e) => yes(e.full)],
    ["Sign-in codes", (e) => yes(e.mfa)],
    ["Updates", (e) => ({ auto: "Install", notify: "Tell me", off: "Off" }[e.updates] || e.updates)],
  ];
  const t = el("table", "eff");
  const head = el("tr");
  head.appendChild(el("th", "", "Computer"));
  for (const [h] of cols) head.appendChild(el("th", "", h));
  t.appendChild(head);
  for (const c of effData.computers) {
    const tr = el("tr");
    const name = el("td");
    name.append(el("b", "", c.name + (c.id === "this" ? " (this one)" : "")));
    if (c.version) name.append(el("div", "small muted", "v" + c.version + (c.online === false ? " · not heard from lately" : "")));
    if (c.allow_remote === false) name.append(el("div", "small warn-text", "doesn't accept hub changes"));
    if (c.pending && c.pending.length) name.append(el("div", "small", "Changing on next sync: " + c.pending.join("; ")));
    tr.appendChild(name);
    for (const [, f] of cols) {
      const v = c.in_effect ? f(c.in_effect) : "?";
      tr.appendChild(el("td", v === "On" ? "on" : v === "Off" || v === "0" ? "off" : "", v));
    }
    t.appendChild(tr);
  }
  const wrap = el("div", "eff-wrap");
  wrap.appendChild(t);
  box.replaceChildren(wrap, el("p", "small muted", c0note()));
}
function c0note() {
  return effData && effData.computers.some((c) => !c.in_effect)
    ? "? means that computer hasn't reported yet (it's on an older version or hasn't synced since updating)." : "";
}

// On a hub: set one policy on the computers you pick
function pushPanel(spec, label, extra) {
  const comps = (effData && effData.hub) ? effData.computers : [];
  if (comps.length < 2) return null;
  const det = el("details", "push");
  det.appendChild(el("summary", "small", "Set on other computers…"));
  const picks = [];
  const chips = el("div", "pol-chips");
  for (const c of comps) {
    const lab = el("label", "pol-chip");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = c.id !== "this";
    lab.append(cb, document.createTextNode(" " + c.name + (c.id === "this" ? " (this one)" : "")));
    picks.push([c, cb]);
    chips.appendChild(lab);
  }
  const go = (on) => async () => {
    const chosen = picks.filter(([, cb]) => cb.checked).map(([c]) => c);
    if (!chosen.length) return;
    const theSpec = typeof spec === "function" ? spec() : spec;
    const theLabel = typeof label === "function" ? label() : label;
    const txt = theLabel + ": " + (on ? "ON" : "OFF") + "\n\nOn:\n" + chosen.map((c) => "  • " + c.name +
      (c.allow_remote === false ? "  ✗ doesn't accept hub changes: nothing will happen" : "") +
      (c.online === false ? "  (off right now: it changes when it's next on)" : "")).join("\n") +
      "\n\nThis computer changes straight away; the others on their next sync (about a minute). Each records it in its Change history.";
    if (!confirm(txt)) return;
    const r = await api("/api/policy", { action: "push", devices: chosen.map((c) => c.id), spec: { ...theSpec, on } });
    const note = document.getElementById("pol-note");
    if (note) note.textContent = r.error || ("Sent to " + chosen.map((c) => c.name).join(", ") + ".");
    loadPolicies(); loadEffect();
  };
  const row = el("div", "data-actions");
  row.append(btn("Turn on for these", "primary small-btn", go(true)), btn("Turn off for these", "small-btn", go(false)));
  if (extra) det.appendChild(extra);
  det.append(chips, row);
  return det;
}

function polCard(title, what, on, onToggle, extra) {
  const c = el("div", "pol" + (on ? " on" : ""));
  const head = el("div", "pol-head");
  const sw = el("input", "switch");
  sw.type = "checkbox";
  sw.checked = !!on;
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-label", title);
  sw.addEventListener("change", () => { sw.checked = !!on; onToggle(!on); });
  head.append(el("b", "", title), sw);
  c.append(head, el("p", "small muted", what));
  if (extra) c.appendChild(extra);
  return c;
}

async function polSet(body) {
  const note = document.getElementById("pol-note");
  let r;
  try { r = await api("/api/policy", body); } catch (e) { r = { error: String(e) }; }
  if (note) note.textContent = r.error || (r.ok === false ? r.message : "");
  loadPolicies();
  setTimeout(loadChanges, 300);
  if (typeof loadLocks === "function") loadLocks();
  if (typeof loadHomePending === "function") loadHomePending();
}

// Add your own / a unique third-party AI by name + domain, so Frogmouth detects it and you can
// approve or block it like any other. Your own entries can be removed.
function polCustom(s) {
  const box = el("div", "pol-custom");
  const mine = s.custom || [];
  if (mine.length) {
    const list = el("div", "small");
    list.appendChild(el("div", "small muted", "Your own AI services:"));
    for (const c of mine) {
      const row = el("div", "pol-custom-row");
      row.append(el("b", "", c.name), el("span", "muted small", " " + (c.patterns || []).join(", ") + (c.country ? " · " + c.country : "")));
      const rm = el("button", "linkish", "Remove");
      rm.type = "button";
      rm.addEventListener("click", () => polSet({ action: "remove_custom", name: c.name }));
      row.appendChild(rm);
      list.appendChild(row);
    }
    box.appendChild(list);
  }
  const details = el("details", "pol-add");
  details.appendChild(el("summary", "", "＋ Add your own AI (self-hosted or a service Frogmouth doesn't know)"));
  const form = el("div", "pol-add-form");
  const name = el("input"); name.type = "text"; name.placeholder = "Name (e.g. Our internal LLM)"; name.maxLength = 60;
  const dom = el("input"); dom.type = "text"; dom.placeholder = "Website or domain (e.g. llm.mycompany.com, *.myai.io)";
  const country = el("input"); country.type = "text"; country.placeholder = "Country (optional, e.g. Australia)"; country.maxLength = 40;
  const add = btn("Add", "primary", () => {
    const pats = dom.value.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
    if (!name.value.trim() || !pats.length) { msgSet(box, "Give it a name and at least one domain.", true); return; }
    polSet({ action: "add_custom", name: name.value.trim(), patterns: pats, country: country.value.trim(), approve: true });
  });
  form.append(name, dom, country, add);
  details.appendChild(form);
  details.appendChild(el("p", "small muted", "The domain is matched against the AI traffic Frogmouth sees. Added services are approved straight away; untick them above to change that."));
  box.appendChild(details);
  return box;
}

function msgSet(box, text, warn) {
  let m = box.querySelector(".pol-custom-msg");
  if (!m) { m = el("div", "pol-custom-msg small"); box.appendChild(m); }
  m.textContent = text; m.className = "pol-custom-msg small " + (warn ? "warn-text" : "muted");
}

function polChips(all, picked, onChange) {
  const box = el("div", "pol-chips");
  for (const name of all) {
    const lab = el("label", "pol-chip");
    const cb = el("input");
    cb.type = "checkbox";
    cb.checked = picked.includes(name);
    cb.addEventListener("change", () => onChange(name, cb.checked));
    lab.append(cb, document.createTextNode(" " + name));
    box.appendChild(lab);
  }
  return box;
}

async function loadPolicies() {
  const box = document.getElementById("pol-list");
  if (!box) return;
  let s;
  try { s = await api("/api/policy"); } catch (e) { return; }
  const cards = [];

  // 1. Ask before any new AI
  const pend = el("div");
  if (s.ask_new && s.pending.length) pend.appendChild(polPending(s.pending));
  cards.push(polCard("Ask before any new AI",
    "The first time an AI company Frogmouth hasn't seen before turns up, you get a desktop warning and a choice here and on Home: Allow or Block. Companies you've already seen aren't affected.",
    s.ask_new, (on) => polSet({ name: "ask_new", on }), pend));

  // 2. Approved AI only
  const seen = Array.from(new Set([...(s.seen || []), ...(s.approved || [])])).sort();
  const ap = el("div");
  if (seen.length) {
    ap.appendChild(el("div", "small", "Approved (ticked AI is allowed):"));
    ap.appendChild(polChips(seen, s.approved, (svc, ok) =>
      polSet(ok ? { action: "approve", services: [svc] } : { action: "approve", unapprove: [svc] })));
  } else ap.appendChild(el("p", "small muted", "No AI seen yet. Use your AI apps for a bit, then tick the ones you trust."));
  ap.appendChild(polCustom(s));
  cards.push(polCard("Approved AI only",
    "Only the AI companies you tick can be reached. Everything else is locked down, including new ones. Tick your favourites before you switch this on.",
    !!s.allowlist, (on) => {
      if (on && !s.approved.length && !confirm("Nothing is ticked yet, so all AI would be blocked. Carry on?")) return;
      polSet({ name: "allowlist", on });
    }, ap));

  // 3. No middlemen
  cards.push(polCard("No middlemen",
    "Blocks services that sit between you and the AI company and pass your prompts on (AI gateways and resellers). Your words go straight to the company you chose, or not at all.",
    !!s.middlemen, (on) => polSet({ name: "middlemen", on })));

  // 4. Keep AI in these countries
  let picked = s.countries ? s.countries.target.split(",").map((x) => x.trim()) : ["Australia"];
  const cbox = polChips(s.all_countries, picked, (c, ok) => {
    picked = ok ? [...picked, c] : picked.filter((x) => x !== c);
    if (s.countries) polSet({ name: "countries", on: true, value: picked });
  });
  cards.push(polCard("Keep AI in these countries",
    "Only AI companies based in the countries you tick can be reached. Where a company is based says whose laws apply to your data. Companies Frogmouth isn't sure about are let through.",
    !!s.countries, (on) => polSet({ name: "countries", on, value: picked }), cbox));

  // 5. No AI in a browser
  const locked = (s.browsers || []).map((r) => r.target);
  cards.push(polCard("No AI in a browser",
    "Pick a browser (say, the kids' one) and AI sites stop working in it. Every other website keeps working, and other browsers are untouched.",
    locked.length > 0, (on) => {
      if (!on) for (const b of locked) api("/api/lockdown", { action: "remove", scope: "browser", target: b }).then(() => polSet({ name: "ask_new", on: s.ask_new }));
      else document.getElementById("pol-browsers").scrollIntoView({ behavior: "smooth" });
    },
    (() => {
      const w = el("div");
      w.id = "pol-browsers";
      w.appendChild(polChips(POL_BROWSERS, locked, async (b, ok) => {
        await api("/api/lockdown", { action: ok ? "add" : "remove", scope: "browser", target: b });
        polSet({ name: "ask_new", on: s.ask_new });   // refresh everything the same way
      }));
      return w;
    })()));

  // On a hub, each card can be set on other computers too
  const specs = [[{ name: "ask_new" }, "Ask before any new AI"], [{ name: "allowlist" }, "Approved AI only"],
    [{ name: "middlemen" }, "No middlemen"], [{ name: "countries", value: picked }, "Keep AI in these countries (" + picked.join(", ") + ")"]];
  specs.forEach(([spec, label], i) => { const p = pushPanel(spec, label); if (p) cards[i].appendChild(p); });
  const sel = el("select");
  sel.setAttribute("aria-label", "Which browser");
  for (const b of POL_BROWSERS) { const o = el("option", "", b); o.value = b; sel.appendChild(o); }
  const bp = pushPanel(() => ({ browser: sel.value }), () => "No AI in " + sel.value, sel);
  if (bp) cards[4].appendChild(bp);
  box.replaceChildren(...cards);
}

function polPending(list) {
  const w = el("div", "pol-pending");
  for (const p of list) {
    const row = el("div", "ex-row");
    const l = el("div"), r = el("div");
    l.append(el("b", "", "New AI: " + p.service), el("div", "small muted", (p.program || "Something") + " tried it · " + new Date(p.ts * 1000).toLocaleString()));
    r.append(btn("Allow", "", () => polSet({ action: "decide", service: p.service, choice: "allow" })),
             btn("Block", "danger", () => polSet({ action: "decide", service: p.service, choice: "block" })));
    row.append(l, r);
    w.appendChild(row);
  }
  return w;
}

// Home: waiting decisions go straight to the top, so nobody has to go looking
async function loadHomePending() {
  const box = document.getElementById("home-pending");
  if (!box) return;
  let s;
  try { s = await api("/api/policy"); } catch (e) { return; }
  if (!s.ask_new || !s.pending.length) { box.hidden = true; box.replaceChildren(); return; }
  box.hidden = false;
  box.replaceChildren(el("h2", "", "New AI is waiting for your OK"),
    el("p", "small muted", "You asked to be asked. Until you choose, it's allowed through."), polPending(s.pending));
}

async function loadChanges() {
  const box = document.getElementById("changes-list");
  if (!box) return;
  let s;
  try { s = await api("/api/changes"); } catch (e) { return; }
  if (!s.changes || !s.changes.length) { box.replaceChildren(el("p", "muted small", "No changes yet.")); return; }
  const t = el("table", "changes");
  const head = el("tr");
  for (const h of ["When", "Who", "Computer", "What", "How"]) head.appendChild(el("th", "", h));
  t.appendChild(head);
  for (const c of s.changes.slice(0, 40)) {
    const tr = el("tr");
    for (const v of [new Date(c.ts * 1000).toLocaleString(), c.user, c.computer, c.what, c.via]) tr.appendChild(el("td", "", v));
    t.appendChild(tr);
  }
  box.replaceChildren(t);
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => { loadEffect().then(loadPolicies); loadHomePending(); loadChanges(); }, 700);
  setInterval(() => {
    if (typeof currentPage === "undefined") return;
    if (currentPage === "blocks") { loadEffect(); loadPolicies(); loadChanges(); }
    if (currentPage === "overview") loadHomePending();
  }, 15000);
});
