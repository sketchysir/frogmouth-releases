// Policies: ready-made AI rules. All of them only ever block AI, can be undone with one click,
// and count what they refused (see Blocks and lockdowns below).
const POL_BROWSERS = ["Google Chrome", "Microsoft Edge", "Firefox", "Brave", "Safari", "Opera", "Vivaldi", "Chromium"];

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
  setTimeout(() => { loadPolicies(); loadHomePending(); loadChanges(); }, 700);
  setInterval(() => {
    if (typeof currentPage === "undefined") return;
    if (currentPage === "blocks") { loadPolicies(); loadChanges(); }
    if (currentPage === "overview") loadHomePending();
  }, 15000);
});
