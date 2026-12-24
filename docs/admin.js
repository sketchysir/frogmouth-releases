// Admin overview: the enterprise front page for a hub. Alert tiles, a fleet status table, and the
// world map, all built from data the hub already has. Shown at the top of Home when this is a hub.
function adminTile(opts) {
  const a = el(opts.href ? "a" : "button", "atile " + (opts.tone || ""));
  if (opts.href) a.href = opts.href; else { a.type = "button"; if (opts.onClick) a.addEventListener("click", opts.onClick); }
  a.append(el("div", "atile-n", String(opts.n)));
  a.append(el("div", "atile-l", opts.label));
  if (opts.sub) a.append(el("div", "atile-s small", opts.sub));
  return a;
}

function adminDash(s, hh, events) {
  const wrap = el("section", "card admin");
  const comps = (hh && hh.computers) || [];
  const head = el("div", "admin-head");
  head.append(el("h2", "", "Admin overview"),
    el("span", "admin-env", (s.display_name || s.hostname || "This hub") + " · household"));
  wrap.appendChild(head);

  // Alert tiles, from the fleet
  const attention = comps.filter((c) => c.rag === "red" || c.rag === "amber");
  const reds = comps.filter((c) => c.rag === "red").length;
  const offline = comps.filter((c) => c.id !== "this" && c.online === false).length;
  const toReview = comps.reduce((t, c) => t + (c.high || 0), 0);
  const svcActive = comps.reduce((t, c) => t + (c.services_today || 0), 0);
  const behind = comps.filter((c) => c.behind).length;
  const tiles = el("div", "atiles");
  tiles.append(
    adminTile({ n: comps.length, label: comps.length === 1 ? "Computer" : "Computers",
      sub: offline ? offline + " offline" : "all online", onClick: () => showPage("household") }),
    adminTile({ n: attention.length, label: "Need attention", tone: reds ? "bad" : attention.length ? "warn" : "ok",
      sub: reds ? reds + " urgent" : attention.length ? "review soon" : "all clear", onClick: () => showPage("household") }),
    adminTile({ n: toReview, label: "New AI to review", tone: toReview ? "warn" : "ok",
      sub: "across the fleet", onClick: () => showPage("blocks") }),
    adminTile({ n: svcActive, label: "AI services active", sub: "today, all computers", onClick: () => showPage("activity") }),
    adminTile({ n: behind, label: "Behind on updates", tone: behind ? "warn" : "ok",
      sub: behind ? "push an update" : "all current", onClick: () => showPage("household") }),
  );
  wrap.appendChild(tiles);

  const cols = el("div", "admin-cols");

  // Fleet status table
  const left = el("div", "admin-col");
  left.appendChild(el("h3", "admin-h3", "Computers"));
  left.appendChild(fmTable({
    id: "admin-fleet", rows: comps, page: 8, rowKey: (c) => c.id,
    columns: [
      { key: "rag", label: "", fixed: true, sort: (c) => ({ red: 0, amber: 1, green: 2 }[c.rag || "green"]),
        render: (c) => { const d = el("span", "dot rag-" + (c.rag || (c.online ? "green" : "red"))); d.title = (c.reasons || []).join(", ") || "All good"; return d; } },
      { key: "name", label: "Computer", fixed: true, render: (c) => el("b", "", c.name) },
      { key: "version", label: "Version", render: (c) => el("span", c.behind ? "warn-text" : "", "v" + (c.version || "?")) },
      { key: "services_today", label: "AI services today", num: true },
      { key: "high", label: "To review", num: true, render: (c) => el("span", c.high ? "warn-text" : "", String(c.high || 0)) },
      { key: "seen", label: "Last seen", sort: (c) => c.id === "this" ? Infinity : c.last_seen, get: (c) => c.id === "this" ? "here" : (typeof ago === "function" ? ago(c.last_seen) : "") },
      { key: "do", label: "", fixed: true, render: (c) => { const b = el("button", "small-btn", "Open"); b.type = "button"; b.addEventListener("click", () => { if (typeof current !== "undefined") { current = c.id; } showPage("household"); }); return b; } },
    ],
  }));
  cols.appendChild(left);

  // Where the data goes (world map), from the last 24h this hub saw
  const right = el("div", "admin-col");
  right.appendChild(el("h3", "admin-h3", "Where AI data went"));
  const day = (events || []).filter((c) => Date.now() / 1000 - c.ts < 86400);
  if (typeof worldView === "function" && day.length) right.append(...worldView(day));
  else right.appendChild(el("p", "muted small", "No AI activity on this hub in the last 24 hours. Member computers keep their own detail; open one above."));
  cols.appendChild(right);

  wrap.appendChild(cols);
  return wrap;
}
