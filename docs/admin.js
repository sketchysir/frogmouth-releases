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
      sub: offline ? offline + " offline" : "all online", onClick: () => openDash("household") }),
    adminTile({ n: attention.length, label: "Need attention", tone: reds ? "bad" : attention.length ? "warn" : "ok",
      sub: reds ? reds + " urgent" : attention.length ? "review soon" : "all clear", onClick: () => openDash("household") }),
    adminTile({ n: toReview, label: "New AI to review", tone: toReview ? "warn" : "ok",
      sub: "across the fleet", onClick: () => showPage("blocks") }),
    adminTile({ n: svcActive, label: "AI services active", sub: "today, all computers", onClick: () => openDash("activity") }),
    adminTile({ n: behind, label: "Behind on updates", tone: behind ? "warn" : "ok",
      sub: behind ? "push an update" : "all current", onClick: () => openDash("household") }),
  );
  wrap.appendChild(tiles);

  // Data-viz grid, built from the AI activity this hub has seen (last 24h)
  const day = (events || []).filter((c) => Date.now() / 1000 - c.ts < 86400);
  const about = (typeof liveData !== "undefined" && liveData.context && liveData.context.about) || {};
  const ctryOf = (c) => (typeof countryOf === "function" ? countryOf(c) : ((about[c.service] || {}).country || "Not sure"));
  const goActivity = (view) => () => openDash("activity", () => { const vb = document.querySelector('[data-live-view="' + view + '"]'); if (vb) vb.click(); });
  if (typeof dvSankey === "function" && day.length) {
    const grid = el("div", "dv-grid");
    // Flow: program -> AI service -> country (the hero panel)
    const paths = day.map((c) => [typeof whoOf === "function" ? whoOf(c) : c.process, c.service, ctryOf(c)]);
    grid.appendChild(dvPanel("AI data flow", "program → AI service → country, last 24h",
      dvSankey(paths, ["Program", "AI service", "Country"]), "dv-wide"));
    // Calls over time (hourly, last 24h)
    const buckets = new Array(24).fill(0);
    const now = Date.now() / 1000;
    for (const c of day) { const h = Math.floor((now - c.ts) / 3600); if (h >= 0 && h < 24) buckets[23 - h]++; }
    const pts = buckets.map((n, i) => ({ n, label: i === 0 ? "24h ago" : i === 23 ? "now" : (i === 12 ? "12h" : "") }));
    grid.appendChild(dvPanel("AI calls over time", "last 24 hours", dvTrend(pts), "dv-wide"));
    // Donuts: by AI company, by kind
    grid.appendChild(dvPanel("By AI company", day.length + " calls",
      dvDonut(dvTally(day, (c) => c.service), { onPick: (s) => openDash("activity", () => { if ($("live-filter")) { $("live-filter").value = s; renderLive(); } }) })));
    grid.appendChild(dvPanel("By kind", "",
      dvDonut(dvTally(day, (c) => (typeof CAT_LABEL !== "undefined" && CAT_LABEL[catOf(c)]) || catOf(c)), {})));
    // Top programs, top people
    grid.appendChild(dvPanel("Top programs", "most AI calls",
      dvBars(dvTally(day, (c) => typeof whoOf === "function" ? whoOf(c) : c.process), { onPick: (w) => openExplore("program", w) })));
    const peopleEntries = dvTally(day, (c) => typeof personKey === "function" ? personKey(c) : c.user);
    if (peopleEntries.length) grid.appendChild(dvPanel("Top people", "by login account",
      dvBars(peopleEntries.map(([k, v]) => [typeof personLabel === "function" ? personLabel(k) : k, v]),
        { onPick: () => openDash("activity", () => { const vb = document.querySelector('[data-live-view="person"]'); if (vb) vb.click(); }) })));
    wrap.appendChild(grid);
  }

  const gridLow = el("div", "dv-grid");

  // Fleet status table (in the grid, so a one-computer fleet doesn't leave a void)
  const fleet = fmTable({
    id: "admin-fleet", rows: comps, page: 8, rowKey: (c) => c.id,
    columns: [
      { key: "rag", label: "", fixed: true, sort: (c) => ({ red: 0, amber: 1, green: 2 }[c.rag || "green"]),
        render: (c) => { const d = el("span", "dot rag-" + (c.rag || (c.online ? "green" : "red"))); d.title = (c.reasons || []).join(", ") || "All good"; return d; } },
      { key: "name", label: "Computer", fixed: true, render: (c) => el("b", "", c.name) },
      { key: "version", label: "Version", render: (c) => el("span", c.behind ? "warn-text" : "", "v" + (c.version || "?")) },
      { key: "services_today", label: "AI services today", num: true },
      { key: "high", label: "To review", num: true, render: (c) => el("span", c.high ? "warn-text" : "", String(c.high || 0)) },
      { key: "seen", label: "Last seen", sort: (c) => c.id === "this" ? Infinity : c.last_seen, get: (c) => c.id === "this" ? "here" : (typeof ago === "function" ? ago(c.last_seen) : "") },
      { key: "do", label: "", fixed: true, render: (c) => { const b = el("button", "small-btn", "Open"); b.type = "button"; b.addEventListener("click", () => { if (typeof current !== "undefined") { current = c.id; } showPage("overview"); if (typeof refresh === "function") refresh(); }); return b; } },
    ],
  });
  gridLow.appendChild(dvPanel("Computers", comps.length + (comps.length === 1 ? " computer" : " computers"), fleet, "dv-wide"));

  // Where the data goes (world map), capped so the country list doesn't run off the page
  const mapBody = el("div", "dv-mapwrap");
  if (typeof worldView === "function" && day.length) mapBody.append(...worldView(day));
  else mapBody.appendChild(el("p", "muted small", "No AI activity on this hub in the last 24 hours. Member computers keep their own detail; open one above."));
  gridLow.appendChild(dvPanel("Where AI data went", "by country, last 24h", mapBody, "dv-wide"));

  wrap.appendChild(gridLow);
  return wrap;
}
