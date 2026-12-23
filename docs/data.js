// Frogmouth dashboard: Your data, What's shared, Updates.
// Loaded after app.js and uses its helpers ($, el, api, btn, ago, viewingRemote, refresh).

function when2(ts) { return ts ? new Date(ts * 1000).toLocaleString() : "-"; }

function renderShareBadge(sh) {
  const p = $("share-pill");
  if (!sh || !p) return;
  p.className = "share-pill" + (sh.active ? " on" : "");
  p.textContent = sh.active ? "Sharing with " + sh.to.join(", ") : "Not sharing";
  p.title = sh.line;
}

let delWhat = null, dataTier = "standard";

function delText(what) {
  const enhanced = dataTier === "enhanced";
  const sensor = enhanced ? " The network sensor's own records are admin-owned: Back to Basic deletes those." : "";
  return {
    history: ["Delete history?", "Deletes the AI activity history and the current findings list on this computer. Frogmouth starts building them again from now." + sensor + " You'll get a signed receipt."],
    choices: ["Delete choices?", "Deletes your Allow, Warn and Block choices. Everything goes back to Allow until you choose again. Anything you blocked outside Frogmouth (hosts file, uninstalls) stays as it is. You'll get a signed receipt."],
    everything: ["Delete everything?", "Deletes history, findings, choices, settings and logs on this computer. Kept: the install ID, household membership and receipts." + sensor + " You'll get a signed receipt."],
  }[what];
}

async function loadData() {
  for (const id of ["sec-data", "sharing", "updates"]) $(id).hidden = viewingRemote;
  if (viewingRemote) return;
  const d = await api("/api/data");
  const inv = d.inventory;
  dataTier = d.tier || "standard";
  $("iid").textContent = "install " + inv.install_id;
  $("data-where").textContent = inv.where;
  const g = $("data-cats"); g.textContent = "";
  for (const c of inv.categories) {
    const b = el("div", "data-cat");
    b.appendChild(el("div", "n", String(c.records)));
    b.appendChild(el("div", "t", c.name));
    b.appendChild(el("div", "a", c.about + (c.from ? " From " + when2(c.from) + "." : "")));
    g.appendChild(b);
  }
  if (document.activeElement !== $("rename")) $("rename").value = inv.display_name || "";
  const rl = $("receipts"); rl.textContent = "";
  $("receipt-count").textContent = d.receipts.length;
  for (const r of d.receipts) {
    const row = el("div", "rc");
    row.appendChild(el("span", "w", r.id + " · " + when2(r.issued) + " · " + (r.what || r.type) + " · by " + r.issuer));
    const a1 = el("a", "btn small-btn", "PDF"); a1.href = "/api/receipt?id=" + encodeURIComponent(r.id); row.appendChild(a1);
    const a2 = el("a", "btn small-btn", "JSON"); a2.href = "/api/receipt?id=" + encodeURIComponent(r.id) + "&format=json"; row.appendChild(a2);
    rl.appendChild(row);
  }
  if (d.receipts.length) {
    rl.appendChild(btn("Delete all receipts…", "quiet danger", async () => {
      if (!confirm("Delete all receipts? You won't be able to download them again.")) return;
      await api("/api/data", { action: "delete_receipts" });
      loadData();
    }));
  }

  // What's shared
  renderShareBadge(d.sharing);
  $("share-state").textContent = d.sharing.active ? "sending" : "nothing sent";
  $("share-state").className = "pill" + (d.sharing.active ? " partly" : " blocked");
  const ds = $("share-dests"); ds.textContent = "";
  for (const x of d.shared) {
    const box = el("div", x.to.startsWith("Your household hub") ? "on" : "");
    box.appendChild(el("div", "to", x.to));
    if (x.since) box.appendChild(el("div", "muted small", "Since " + when2(x.since)));
    const ul = el("ul");
    for (const w of x.what) ul.appendChild(el("li", null, w));
    box.appendChild(ul);
    for (const k of ["how", "status"]) if (x[k]) box.appendChild(el("div", "muted small", x[k]));
    ds.appendChild(box);
  }
  const lv = $("share-levels"); lv.textContent = "";
  const showPreview = (id) => {
    const pv = d.previews[id];
    $("share-preview").textContent = pv ? "Exactly what this level would send:\n" + JSON.stringify(pv, null, 2) : "Nothing would be sent.";
  };
  for (const L of d.levels) {
    const lab = el("label", "lvl" + (L.id === d.share_level ? " sel" : ""));
    const r = el("input"); r.type = "radio"; r.name = "share"; r.value = L.id; r.checked = L.id === d.share_level;
    r.addEventListener("change", async () => {
      await api("/api/data", { action: "share_level", level: L.id });
      loadData();
    });
    lab.addEventListener("mouseenter", () => showPreview(L.id));
    lab.addEventListener("focusin", () => showPreview(L.id));
    lab.appendChild(r);
    const t = el("span");
    t.appendChild(el("b", null, L.name));
    t.appendChild(document.createTextNode(L.what));
    lab.appendChild(t);
    lv.appendChild(lab);
  }
  showPreview(d.share_level);
  const he = $("hub-erase"); he.textContent = "";
  if (d.member) {
    he.appendChild(el("h3", "sub-h", "Your data on the household hub"));
    he.appendChild(el("p", "muted small", "Ask the hub to delete everything it holds about this computer. It sends back a signed receipt, and this computer leaves the household."));
    he.appendChild(btn("Erase my data on the hub…", "danger", async () => {
      if (!confirm("Erase everything the hub holds about this computer, and leave the household? This computer keeps its own data.")) return;
      const r = await api("/api/data", { action: "erase_hub" });
      $("data-msg").textContent = r.error || ("Done. The hub's receipt " + r.receipt + " is under Your data › Receipts.");
      loadData(); refresh();
    }));
  }
}

async function loadUpdates() {
  if (viewingRemote) return;
  try {
    const w = await api("/api/whatsnew");
    const g = document.getElementById("wn-highlights");
    if (g && typeof featureCard === "function") g.replaceChildren(...w.highlights.map(featureCard));
  } catch (e) { /* not essential */ }
  const u = await api("/api/updates");
  for (const b of $("upd-mode").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.mode === u.mode));
  // What each choice does, in plain words, for the one that's on
  $("upd-mode-explain").textContent = {
    notify: "Now: Tell me. Frogmouth checks once a day and shows a notice when there's a new version. Nothing installs until you click Install.",
    auto: "Now: Install it. Frogmouth checks once a day and installs a new version by itself, then restarts (a few seconds). Your settings and history are kept.",
    off: "Now: Don't check. Frogmouth never looks for new versions. You can still update from the tray or with the install command.",
  }[u.mode] || "";
  $("upd-check").textContent = u.mode === "auto" ? "Check now (installs straight away if there's one)" : "Check now (just tells you)";
  const wt = document.getElementById("wn-title");
  if (wt) wt.textContent = "New in v" + u.version;
  // Each piece on this computer
  const tbl = $("upd-parts");
  const head = el("tr");
  for (const h of ["Part", "Version here", "Status", "How it updates"]) head.appendChild(el("th", "", h));
  tbl.replaceChildren(head, ...(u.parts || []).map((p) => {
    const tr = el("tr");
    tr.appendChild(el("td", "", p.name));
    tr.appendChild(el("td", "", p.version.startsWith("not") ? p.version : "v" + p.version));
    const st = el("td", p.ok ? "st-ok" : "st-bad", p.ok ? (p.newest ? "Up to date" : "") : "Out of date" + (p.newest ? " (newest v" + p.newest + ")" : ""));
    tr.appendChild(st);
    const how = el("td", "small", p.note && !p.ok ? p.note : p.how);
    if (p.action === "update_sensor") {
      how.appendChild(el("br"));
      how.appendChild(btn("Update the sensor (asks for your password)", "primary small-btn", () => tierAction("update_sensor")));
    }
    tr.appendChild(how);
    return tr;
  }));
  // On a hub: which of the other computers this affects, by name
  const fb = $("upd-fleet");
  const f = u.fleet;
  fb.hidden = !f;
  if (f) {
    const kids = [el("b", "", "The other " + f.total + " computer" + (f.total === 1 ? "" : "s") + " in this household")];
    kids.push(el("p", "small muted", "The setting above is for this computer only. Each computer has its own, and installs updates passed on by this hub unless it turned that off."));
    if (!f.behind.length) kids.push(el("p", "small st-ok", "All on the newest version."));
    else {
      kids.push(el("p", "small", f.behind.length + " out of date:"));
      const ul = el("ul", "small");
      for (const b of f.behind) ul.appendChild(el("li", "", b.name + ": v" + b.version + " → v" + b.newest));
      kids.push(ul);
      kids.push(btn("Update these " + f.behind.length + " now", "primary", async () => {
        if (!confirm("Update Frogmouth on: " + f.behind.map((b) => b.name).join(", ") + "?\n\nEach one installs the signed update on its next sync (about a minute) and restarts Frogmouth there. Their records and settings are kept. Computers that are off do it when they're next on.")) return;
        for (const b of f.behind) await api("/api/household", { action: "remote", id: b.id, command: "update" });
        $("upd-msg").textContent = "Sent to " + f.behind.map((b) => b.name).join(", ") + ". Watch their versions change under Computers.";
      }));
    }
    if (f.sensors.length) kids.push(el("p", "small warn-text", "Sensors out of date on: " + f.sensors.map((s) => s.name + " (v" + (s.version || "?") + ")").join(", ") +
      ". A sensor needs an admin password at that computer: use Computers › Actions › Update the sensor and the password box pops up there."));
    if (f.offline.length) kids.push(el("p", "small muted", "Not heard from lately (they'll catch up when they're on): " + f.offline.join(", ") + "."));
    const go = el("a", "btn", "Open Computers");
    go.href = "#household";
    kids.push(go);
    fb.replaceChildren(...kids);
  }
  const l = u.last || {};
  const pill = $("upd-pill"), inst = $("upd-install");
  inst.hidden = true;
  if (!u.channel) {
    pill.textContent = "v" + u.version; pill.className = "pill";
    $("upd-msg").textContent = "This copy wasn't installed from Antlia's releases page, so it updates from a file you download (tray › Install update) or from your household hub.";
  } else if (l.state === "available") {
    pill.textContent = "v" + l.version + " available"; pill.className = "pill partly";
    inst.hidden = false; inst.textContent = "Install v" + l.version;
    $("upd-msg").textContent = "Signed by Antlia and checked. What's new is below.";
    $("changelog-box").open = true;
  } else {
    pill.textContent = "v" + u.version + (l.state === "none" ? " · up to date" : "");
    pill.className = "pill" + (l.state === "none" ? " blocked" : "");
    const words = { none: "Up to date.", error: "Couldn't check: " + (l.error || ""), bad: "A release note failed its signature check, so it was ignored.", off: "Checks are off." };
    $("upd-msg").textContent = (words[l.state] || "") + (l.checked ? " (checked " + ago(l.checked) + ")" : "");
  }
  $("upd-check").disabled = u.busy || u.mode === "off" || !u.channel;
}

// ---- What's changed between two versions: a summary first, the detail a click away ----
let changeData = null;
const verKey = (v) => String(v).split(/[.-]/).map((x) => Number(x) || 0);
const verGt = (a, b) => { const x = verKey(a), y = verKey(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

function changesBetween(from, to) {
  return (changeData ? changeData.versions : []).filter((v) => verGt(v.version, from) && !verGt(v.version, to));
}

function renderChanges(box, from, to, compact) {
  const vs = changesBetween(from, to);
  const count = (k) => vs.reduce((n, v) => n + v.sections.filter((s) => s.kind === k).reduce((m, s) => m + s.items.length, 0), 0);
  const parts = [];
  const head = el("p", "small");
  head.append(el("b", "", "From v" + from + " to v" + to + ": "),
    document.createTextNode(vs.length + " version" + (vs.length === 1 ? "" : "s") + " · " + count("New") + " new · " +
      count("Fixed") + " fixed · " + count("Changed") + " changed"));
  parts.push(head);
  if (!vs.length) parts.push(el("p", "small muted", "Nothing changed in that range."));
  for (const v of vs) {
    const blk = el("div", "chg-ver");
    blk.appendChild(el("div", "chg-vh", "v" + v.version + (v.date ? " · " + v.date : "")));
    for (const sct of v.sections) {
      for (const it of sct.items) {
        const row = el(compact ? "div" : "details", "chg-item");
        const sum = el(compact ? "div" : "summary", "");
        sum.append(el("span", "chg-kind k-" + sct.kind.toLowerCase(), sct.kind), document.createTextNode(" " + it.title));
        row.appendChild(sum);
        if (!compact && it.detail) row.appendChild(el("p", "small muted", it.detail));
        blk.appendChild(row);
      }
    }
    parts.push(blk);
  }
  box.replaceChildren(...parts);
}

async function loadChanges2() {
  const box = document.getElementById("chg-box");
  if (!box) return;
  try { changeData = await api("/api/changelog"); } catch (e) { return; }
  const vs = changeData.versions.map((v) => v.version);
  if (!vs.length) return;
  const cur = changeData.current || vs[0];
  const start = changeData.updated_from && vs.includes(changeData.updated_from) ? changeData.updated_from : (vs[3] || vs[vs.length - 1]);
  const fromSel = document.getElementById("chg-from"), toSel = document.getElementById("chg-to");
  const fill = (sel, pick) => {
    sel.replaceChildren(...vs.map((v) => { const o = el("option", "", "v" + v); o.value = v; return o; }));
    sel.value = pick;
  };
  fill(fromSel, start); fill(toSel, cur);
  const draw = () => renderChanges(document.getElementById("chg-list"), fromSel.value, toSel.value, false);
  fromSel.onchange = draw; toSel.onchange = draw;
  document.getElementById("chg-note").textContent = changeData.updated_from
    ? "You updated from v" + changeData.updated_from + ": showing everything since then." : "Pick any two versions.";
  draw();
}
document.addEventListener("DOMContentLoaded", () => setTimeout(loadChanges2, 800));

function renderChangelog(text) {
  const box = $("changelog"); box.textContent = "";
  let ul = null;
  const clean = (s) => s.replace(/\*\*|`/g, "");
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) { box.appendChild(el("h4", null, line.slice(3))); ul = null; }
    else if (line.startsWith("### ")) { box.appendChild(el("p", "muted small", line.slice(4))); ul = null; }
    else if (line.startsWith("- ")) { if (!ul) { ul = el("ul"); box.appendChild(ul); } ul.appendChild(el("li", null, clean(line.slice(2)))); }
    else if (line.trim() && !line.startsWith("# ")) { box.appendChild(el("p", "small", clean(line))); ul = null; }
  }
}

function wireData() {
  for (const b of document.querySelectorAll("[data-del]")) {
    b.addEventListener("click", () => {
      delWhat = b.dataset.del;
      const [t, x] = delText(delWhat);
      $("del-title").textContent = t;
      $("del-text").textContent = x;
      $("del-confirm").hidden = false;
      $("del-yes").focus();
    });
  }
  $("del-no").addEventListener("click", () => { $("del-confirm").hidden = true; });
  $("del-yes").addEventListener("click", async () => {
    $("del-confirm").hidden = true;
    const r = await api("/api/data", { action: "delete", what: delWhat });
    const msg = $("data-msg"); msg.textContent = "";
    if (r.error) { msg.textContent = r.error; return; }
    msg.appendChild(el("span", null, "Deleted. Your receipt: "));
    const a = el("a", null, r.receipt + " (PDF)");
    a.href = "/api/receipt?id=" + encodeURIComponent(r.receipt);
    msg.appendChild(a);
    loadData(); refresh();
  });
  $("rename-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await api("/api/data", { action: "rename", name: $("rename").value });
    $("data-msg").textContent = r.name ? "Saved: this computer shows as " + r.name + "." : "Saved: using the computer's own name.";
    refresh();
  });
  for (const b of $("upd-mode").querySelectorAll("button")) {
    b.addEventListener("click", async () => { await api("/api/updates", { action: "mode", mode: b.dataset.mode }); loadUpdates(); });
  }
  $("upd-check").addEventListener("click", async () => {
    $("upd-msg").textContent = "Checking…";
    const r = await api("/api/updates", { action: "check" });
    if (r.error) $("upd-msg").textContent = r.error;
    loadUpdates();
  });
  $("upd-install").addEventListener("click", async () => {
    $("upd-msg").textContent = "Downloading and checking the signature…";
    const r = await api("/api/updates", { action: "install" });
    $("upd-msg").textContent = r.error || ("Installing v" + r.version + ". Frogmouth restarts in a few seconds; this page reconnects by itself.");
  });
  api("/api/changelog").then((c) => renderChangelog(c.text || ""));
  const target = { "#sharing": "sharing", "#data": "sec-data", "#updates": "updates", "#rights": "sec-rights", "#feedback": "feedback" }[location.hash];
  if (target) setTimeout(() => { const t = document.getElementById(target); if (t) t.scrollIntoView(); }, 1200);
}

// ---- Blocks: verify they really work, red / amber / green ----
const CK = (c) => "ck " + (c.ok === true ? "ok" : c.ok === false ? "no" : "na");

function verifyList(res) {
  const box = el("div", "verify-box");
  const head = el("div");
  head.appendChild(el("span", "rag " + res.rag, { green: "Green", amber: "Amber", red: "Red" }[res.rag]));
  head.appendChild(el("span", "small", "  " + res.summary));
  box.appendChild(head);
  const ul = el("ul");
  for (const c of res.checks) {
    const li = el("li", CK(c), c.label + ": " + c.detail);
    if (c.fix) li.appendChild(el("span", "fx", c.fix));
    ul.appendChild(li);
  }
  box.appendChild(ul);
  box.appendChild(el("div", "muted small", "Checked " + when2(res.checked) + ". The connection test opens a connection to the service and closes it without sending anything."));
  return box;
}

async function runVerify(kind, key) {
  return api("/api/verify", { kind, key, probe: true });
}

async function loadBlocks() {
  const dq = current === "this" ? "" : "?device=" + encodeURIComponent(current);
  const d = await api("/api/blocks" + dq);
  const sec = $("blocks"), tb = $("blocks-table").querySelector("tbody");
  sec.hidden = !d.blocks.length;
  const be = document.getElementById("blocks-empty");
  if (be) be.hidden = !!d.blocks.length;
  if (typeof setTabCount === "function") {
    const red = d.blocks.filter((b) => b.last && b.last.rag === "red").length;
    setTabCount("blocks", d.blocks.length || "", red > 0);
  }
  $("verify-all").hidden = !!d.remote;
  $("blocks-for").textContent = d.remote ? "on that computer (verified there)" : "";
  tb.textContent = "";
  for (const b of d.blocks) {
    const tr = el("tr");
    tr.appendChild(el("td", null, b.title + " (" + b.kind + ")"));
    const st = el("td");
    st.appendChild(b.last ? el("span", "rag " + b.last.rag, { green: "Green", amber: "Amber", red: "Red" }[b.last.rag]) : el("span", "muted small", "Not verified yet"));
    tr.appendChild(st);
    const ck = el("td"), mini = el("div", "checks-mini");
    for (const c of (b.last ? b.last.checks : [])) mini.appendChild(el("span", CK(c), c.label));
    ck.appendChild(mini);
    tr.appendChild(ck);
    tr.appendChild(el("td", "small", b.last ? ago(b.last.checked) : "-"));
    const act = el("td");
    if (!d.remote) act.appendChild(btn("Verify", "small-btn", async (e) => {
      e.target.disabled = true; e.target.textContent = "Checking…";
      await runVerify(b.kind, b.key);
      loadBlocks();
    }));
    tr.appendChild(act);
    tb.appendChild(tr);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("verify-all").addEventListener("click", async (e) => {
    e.target.disabled = true; e.target.textContent = "Checking…";
    const d = await api("/api/blocks");
    for (const b of d.blocks) await runVerify(b.kind, b.key);
    e.target.disabled = false; e.target.textContent = "Verify all";
    loadBlocks();
  });
});

// ---- Feedback: a pre-filled form on the public releases page (version and system only) ----
const FEEDBACK_REPO = "https://github.com/sketchysir/frogmouth-releases/issues/new";
document.addEventListener("DOMContentLoaded", () => {
  for (const a of document.querySelectorAll("[data-fb]")) {
    a.addEventListener("click", async (e) => {
      e.preventDefault();
      let line = "Frogmouth";
      try {
        const s = await api("/api/summary");
        line = "Frogmouth v" + s.version + " · " + navigator.platform + " · " + ((s.sensor || {}).running ? "Medium" : "Basic");
      } catch (err) { /* still open the form */ }
      const url = FEEDBACK_REPO + "?template=" + encodeURIComponent(a.dataset.fb) + "&version=" + encodeURIComponent(line);
      window.open(url, "_blank", "noopener");
    });
  }
});

// ---- Feedback box: kept on this computer, sent the way the person picks ----
document.addEventListener("DOMContentLoaded", async () => {
  const text = document.getElementById("fb-text");
  if (!text) return;
  let cfg = { email: "", github: FEEDBACK_REPO };
  try { cfg = await api("/api/feedback"); } catch (e) { /* defaults */ }
  const emailBtn = document.getElementById("fb-email"), ghBtn = document.getElementById("fb-github");
  const note = document.getElementById("fb-note");
  if (!cfg.email) { emailBtn.hidden = true; ghBtn.classList.add("primary"); note.textContent = "GitHub is public and needs a free account; you stay anonymous apart from your GitHub name. Each note is also kept on this computer."; }
  let kind = "Something isn't right";
  for (const b of document.querySelectorAll("#fb-kind button")) {
    b.addEventListener("click", () => {
      kind = b.dataset.kind;
      for (const o of document.querySelectorAll("#fb-kind button")) o.setAttribute("aria-pressed", o === b ? "true" : "false");
    });
  }
  const send = async (via) => {
    const words = text.value.trim();
    if (!words) { note.textContent = "Write something first."; text.focus(); return; }
    let line = "Frogmouth";
    try {
      const s = await api("/api/summary");
      line = "Frogmouth v" + s.version + " · " + navigator.platform + " · " + ((s.sensor || {}).running ? "Medium" : "Basic");
    } catch (err) { /* still send */ }
    await api("/api/feedback", { kind, text: words, via });
    const body = words + "\n\n---\n" + line;
    const url = via === "email"
      ? "mailto:" + cfg.email + "?subject=" + encodeURIComponent("Frogmouth feedback: " + kind) + "&body=" + encodeURIComponent(body)
      : cfg.github + "?title=" + encodeURIComponent(kind + ": " + words.slice(0, 60)) + "&body=" + encodeURIComponent(body);
    window.open(url, "_blank", "noopener");
    text.value = "";
    note.textContent = "Thanks! It opened in " + (via === "email" ? "your email app" : "GitHub") + "; press Send there to finish.";
  };
  emailBtn.addEventListener("click", () => send("email"));
  ghBtn.addEventListener("click", () => send("github"));
});
