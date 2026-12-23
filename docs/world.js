// Frogmouth World view: where your AI data goes on a map, by where each AI company is based.
// The map is a stylised dot map drawn here (no map service, nothing loaded from the internet).
// Where a company is based isn't always where your data is processed, and the map says so.

const LAND = "0:54+7|1:32+32|2:27+37,111+2|3:24+18,45+19,107+9|4:24+16,47+17,102+28|5:16+26,49+15,80+4,97+43|6:6+37,50+11,77+10,89+55|7:5+39,51+7,63+3,76+67|8:6+40,52+4,75+66|9:7+40,74+63|10:18+30,70+1,74+54,133+2|11:20+29,70+2,75+52|12:21+29,68+5,74+55|13:22+27,72+56|14:22+25,70+58|15:22+24,71+55|16:22+22,68+5,77+47,128+1|17:22+21,68+4,78+46,128+1|18:23+19,68+3,81+1,85+36,123+1,127+1|19:24+17,69+7,86+35|20:25+15,69+8,86+35,124+1|21:26+14,68+17,86+34|22:27+7,39+1,66+54|23:27+6,65+21,87+32|24:28+5,65+21,87+8,100+18|25:30+7,65+22,88+6,101+5,109+6|26:33+4,65+22,88+5,101+4,110+5,120+1|27:35+2,65+23,89+3,102+2,111+4,120+1|28:66+23,102+2,112+4,120+2|29:41+7,66+26,102+1,112+2,121+1|30:40+9,67+24,112+2,121+1|31:41+9,68+2,75+16,113+1,118+1|32:41+11,76+14,111+1,116+3|33:40+14,76+14,111+1,116+3|34:40+16,76+13,112+1,116+3,125+2|35:40+18,77+11,113+1,127+2|36:40+18,77+11,114+4,128+3|37:41+16,77+11|38:41+16,77+11,124+3|39:42+15,77+11,90+2,122+8|40:44+12,77+10,90+2,121+9|41:44+12,77+10,90+1,119+12|42:44+12,77+9,90+1,118+14|43:44+10,78+8,118+15|44:44+9,78+7,118+15|45:44+8,79+5,118+15|46:43+8,79+4,118+4,126+7|47:43+7,127+5|48:43+6,128+3,141+2|49:43+4,141+2|50:43+3,130+1,140+2|51:42+4,139+1|52:42+4|53:42+3|54:43+1";   // rows of 2.5-degree cells from 82.5N: "row:startCol+count,..."
const CITY = {
  USA: [37.77, -122.42, "USA"], China: [39.9, 116.4, "China"], France: [48.86, 2.35, "France"],
  Canada: [43.65, -79.38, "Canada"], Israel: [32.08, 34.78, "Israel"], Czechia: [50.08, 14.44, "Czechia"],
  Sweden: [59.33, 18.07, "Sweden"], UK: [51.5, -0.12, "UK"], Germany: [52.52, 13.4, "Germany"],
  Singapore: [1.35, 103.82, "Singapore"], Australia: [-33.87, 151.21, "Australia"],
};
const TZ_HOME = {
  "Australia/Brisbane": [-27.47, 153.03], "Australia/Sydney": [-33.87, 151.21], "Australia/Melbourne": [-37.81, 144.96],
  "Australia/Adelaide": [-34.93, 138.6], "Australia/Perth": [-31.95, 115.86], "Australia/Darwin": [-12.46, 130.84],
  "Australia/Hobart": [-42.88, 147.33], "Pacific/Auckland": [-36.85, 174.76], "Europe/London": [51.5, -0.12],
  "Europe/Paris": [48.86, 2.35], "Europe/Berlin": [52.52, 13.4], "America/New_York": [40.71, -74.0],
  "America/Chicago": [41.88, -87.63], "America/Denver": [39.74, -104.99], "America/Los_Angeles": [34.05, -118.24],
  "America/Toronto": [43.65, -79.38], "Asia/Singapore": [1.35, 103.82], "Asia/Tokyo": [35.68, 139.69],
  "Asia/Kolkata": [28.61, 77.2], "Asia/Shanghai": [31.23, 121.47], "Asia/Dubai": [25.2, 55.27],
};
let fmCountry = null;   // when set, the timeline shows only this country

function homePos() {
  let tz = "";
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* fine */ }
  if (TZ_HOME[tz]) return { lat: TZ_HOME[tz][0], lon: TZ_HOME[tz][1], name: tz.split("/").pop().replace(/_/g, " ") };
  if (tz.startsWith("Australia/")) return { lat: -33.87, lon: 151.21, name: "Australia" };
  return null;
}

function countryOf(c) {
  const cat = catOf(c);
  if (cat === "local" || cat === "self-hosted") return "Home";
  const ab = ((liveData && liveData.context && liveData.context.about) || {})[c.service];
  if (!ab) return "Not sure";
  if (ab.country === "Region you chose") return "Your cloud region";
  return ab.country || "Not sure";
}

function worldView(rows) {
  const box = el("div", "world");
  if (!rows.length) { box.appendChild(el("div", "empty", "Nothing to show for this period and filter.")); return [box]; }
  const by = new Map();
  for (const r of rows) {
    const k = countryOf(r);
    if (!by.has(k)) by.set(k, { n: 0, svcs: new Map(), cats: {} });
    const g = by.get(k);
    g.n += 1; g.svcs.set(r.service, (g.svcs.get(r.service) || 0) + 1);
    g.cats[catOf(r)] = (g.cats[catOf(r)] || 0) + 1;
  }
  const total = rows.length;
  const sorted = [...by.entries()].sort((a, b) => b[1].n - a[1].n);
  const home = homePos();
  const abroad = sorted.filter(([k]) => !["Home", "Your cloud region", "Not sure"].includes(k) && !(home && k === "Australia" && (homePos() || {}).lat < -10));
  // Headline in plain words
  const pct = (n) => Math.round(100 * n / total) + "%";
  const top = abroad.slice(0, 3).map(([k, g]) => k + " " + pct(g.n)).join(", ");
  box.appendChild(el("p", "world-head", total + " AI calls and lookups in this period. " +
    (abroad.length ? "Most went to companies based in " + top + "." : "None went overseas.") +
    (by.get("Home") ? " " + pct(by.get("Home").n) + " stayed in your home or office." : "")));
  // Stacked bar by country
  const bar = el("div", "cbar");
  const colours = ["#f0a020", "#e5484d", "#2f7fe0", "#7c3aed", "#3aa0a0", "#2fbf5b", "#c05cd6", "#8b9096"];
  sorted.forEach(([k, g], i) => {
    const seg = el("span");
    seg.style.width = (100 * g.n / total) + "%";
    seg.style.background = k === "Home" ? "#2fbf5b" : colours[i % colours.length];
    seg.title = k + ": " + g.n;
    bar.appendChild(seg);
  });
  box.appendChild(bar);
  // The map
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "worldmap");
  svg.setAttribute("viewBox", "0 0 1440 560");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "World map of where your AI data goes");
  const ns = "http://www.w3.org/2000/svg";
  const mk = (tag, attrs, text) => { const e = document.createElementNS(ns, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; svg.appendChild(e); return e; };
  const px = (lon) => (lon + 180) / 360 * 1440, py = (lat) => (82.5 - lat) / 2.5 * 10;
  let dots = "";
  for (const row of LAND.split("|")) {
    const [r, runs] = row.split(":");
    for (const run of runs.split(",")) {
      const [s, n] = run.split("+").map(Number);
      for (let c = s; c < s + n; c++) dots += "M" + (c * 10 + 5) + "," + (Number(r) * 10 + 5) + "h0.01";
    }
  }
  mk("path", { d: dots, class: "land" });
  const hp = home ? [px(home.lon), py(home.lat)] : null;
  const maxN = Math.max(...sorted.map(([, g]) => g.n));
  for (const [k, g] of sorted) {
    const city = CITY[k];
    if (!city) continue;
    const x = px(city[1]), y = py(city[0]);
    if (hp && !(Math.abs(x - hp[0]) < 30 && Math.abs(y - hp[1]) < 30)) {
      // arcs cross the Pacific when that's shorter, like a flight path
      let tx = x;
      if (Math.abs(x - hp[0]) > 720) tx = x < hp[0] ? x + 1440 : x - 1440;
      const mx = (hp[0] + tx) / 2, my = Math.min(hp[1], y) - Math.abs(tx - hp[0]) * 0.18 - 20;
      const p = mk("path", { d: `M${hp[0]},${hp[1]} Q${mx},${my} ${tx},${y}`, class: "arc", "stroke-width": (1.5 + 6 * g.n / maxN).toFixed(1) });
      if (k === "China") p.classList.add("arc-alt");
      if (tx !== x) mk("path", { d: `M${hp[0] + (tx > hp[0] ? -1440 : 1440)},${hp[1]} Q${mx + (tx > hp[0] ? -1440 : 1440)},${my} ${x},${y}`, class: "arc", "stroke-width": (1.5 + 6 * g.n / maxN).toFixed(1) });
    }
    const pin = mk("circle", { cx: x, cy: y, r: 6 + 10 * Math.sqrt(g.n / maxN), class: "pin" });
    const label = mk("text", { x: x + 14, y: y + 5, class: "plabel" }, k + " " + g.n);
    const tip = document.createElementNS(ns, "title");
    tip.textContent = k + ": " + [...g.svcs.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => s + " " + n).join(", ");
    pin.appendChild(tip);
    for (const e of [pin, label]) { e.style.cursor = "pointer"; e.addEventListener("click", () => filterCountry(k)); }
  }
  if (hp) {
    mk("circle", { cx: hp[0], cy: hp[1], r: 8, class: "home" });
    mk("text", { x: hp[0] - 12, y: hp[1] + 26, class: "plabel", "text-anchor": "end" }, "You (" + home.name + ")");
  }
  box.appendChild(svg);
  // Country list: who, what, how much; click to see those calls
  const list = el("div", "clist");
  for (const [k, g] of sorted) {
    const card = el("button", "ccard");
    card.type = "button";
    const head = el("div", "cch");
    head.append(el("b", null, k === "Home" ? "Stayed home (this PC or your network)" : k === "Not sure" ? "Not sure where" : k),
      el("span", "muted small", g.n + " · " + pct(g.n)));
    card.appendChild(head);
    card.appendChild(el("div", "small", [...g.svcs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([s, n]) => s + " " + n).join(" · ")));
    card.addEventListener("click", () => filterCountry(k));
    list.appendChild(card);
  }
  box.appendChild(list);
  box.appendChild(el("p", "muted small", "Countries are where each AI company is based, which sets whose laws apply. Your data may be processed in other regions. Your organisation's own cloud AI shows as \"Your cloud region\"."));
  return [box];
}

function filterCountry(k) {
  if (typeof openExplore === "function" && k && !/home|cloud|stay/i.test(k)) { openExplore("country", k); return; }
  fmCountry = k;
  if (typeof showPage === "function") showPage("activity");
  liveView = "timeline";
  for (const x of document.querySelectorAll("[data-live-view]")) x.setAttribute("aria-pressed", String(x.dataset.liveView === "timeline"));
  renderLive();
}
