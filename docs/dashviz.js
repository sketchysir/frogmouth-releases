// Enterprise dashboard visuals for the admin overview: a flow (Sankey) diagram, donuts, a trend line
// and top-N bars. All inline SVG, no libraries, themed with the app's CSS variables. Each returns a
// panel node so the admin page can tile them in a grid with no dead space.
const DV_COLORS = ["#0F766E", "#2563EB", "#D97706", "#DB2777", "#7C3AED", "#0891B2", "#65A30D", "#DC2626",
  "#4F46E5", "#CA8A04", "#9333EA", "#15803D", "#0EA5E9", "#E11D48", "#A16207", "#7C2D12"];
const NS = "http://www.w3.org/2000/svg";
function dvEl(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const k in (attrs || {})) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
}
function dvPanel(title, sub, body, cls) {
  const p = el("div", "dv-panel " + (cls || ""));
  const h = el("div", "dv-ph");
  h.append(el("h3", "dv-pt", title));
  if (sub) h.append(el("span", "dv-ps small muted", sub));
  p.append(h, body);
  return p;
}
function dvTally(rows, keyFn) {
  const by = {};
  for (const r of rows) { const k = keyFn(r); if (k == null || k === "") continue; by[k] = (by[k] || 0) + 1; }
  return Object.entries(by).sort((a, b) => b[1] - a[1]);
}
function dvCap(entries, n) {
  if (entries.length <= n) return entries;
  const head = entries.slice(0, n - 1);
  const rest = entries.slice(n - 1).reduce((t, [, v]) => t + v, 0);
  return rest ? [...head, ["Other", rest]] : head;
}

// Donut with a clickable legend
function dvDonut(entries, opts) {
  opts = opts || {};
  entries = dvCap(entries, 7);
  const total = entries.reduce((t, [, v]) => t + v, 0) || 1;
  const body = el("div", "dv-donut-row");
  const r = 54, cx = 66, cy = 66, C = 2 * Math.PI * r, sw = 22;
  const svg = dvEl("svg", { viewBox: "0 0 132 132", class: "dv-donut" });
  svg.appendChild(dvEl("circle", { cx, cy, r, fill: "none", stroke: "var(--border)", "stroke-width": sw }));
  let off = 0;
  entries.forEach(([k, v], i) => {
    const len = v / total * C;
    const c = dvEl("circle", { cx, cy, r, fill: "none", stroke: DV_COLORS[i % DV_COLORS.length],
      "stroke-width": sw, "stroke-dasharray": (len - 1) + " " + (C - len + 1),
      "stroke-dashoffset": String(-off), transform: "rotate(-90 " + cx + " " + cy + ")" });
    c.appendChild(dvEl("title", {}, k + ": " + v + " (" + Math.round(100 * v / total) + "%)"));
    svg.appendChild(c);
    off += len;
  });
  const mid = el("div", "dv-donut-mid");
  mid.append(el("b", "", String(total)), el("span", "small muted", opts.unit || "calls"));
  const wrap = el("div", "dv-donut-wrap"); wrap.append(svg, mid);
  const legend = el("div", "dv-legend");
  entries.forEach(([k, v], i) => {
    const row = el(opts.onPick ? "button" : "div", "dv-leg");
    const dot = el("span", "dv-dot"); dot.style.background = DV_COLORS[i % DV_COLORS.length];
    row.append(dot, el("span", "dv-leg-n", k), el("span", "dv-leg-v small muted", Math.round(100 * v / total) + "%"));
    if (opts.onPick && k !== "Other") { row.type = "button"; row.addEventListener("click", () => opts.onPick(k)); }
    legend.appendChild(row);
  });
  body.append(wrap, legend);
  return body;
}

// Horizontal top-N bars
function dvBars(entries, opts) {
  opts = opts || {};
  entries = dvCap(entries, opts.n || 8);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  const box = el("div", "dv-bars");
  entries.forEach(([k, v], i) => {
    const row = el(opts.onPick ? "button" : "div", "dv-bar-row");
    if (opts.onPick && k !== "Other") { row.type = "button"; row.addEventListener("click", () => opts.onPick(k)); }
    const lab = el("span", "dv-bar-l", k);
    const track = el("span", "dv-bar-t");
    const fill = el("span", "dv-bar-f");
    fill.style.width = (100 * v / max) + "%";
    fill.style.background = DV_COLORS[i % DV_COLORS.length];
    track.appendChild(fill);
    row.append(lab, track, el("span", "dv-bar-v small", String(v)));
    box.appendChild(row);
  });
  return box;
}

// Calls over time: an area+line. points = [{t, n}] oldest first
function dvTrend(points, opts) {
  opts = opts || {};
  const W = 520, H = 150, padL = 4, padR = 4, padT = 10, padB = 18;
  const svg = dvEl("svg", { viewBox: "0 0 " + W + " " + H, class: "dv-trend", preserveAspectRatio: "none" });
  if (!points.length) { const b = el("div", "muted small"); b.textContent = "No activity in this period."; return b; }
  const max = Math.max(1, ...points.map((p) => p.n));
  const x = (i) => padL + (W - padL - padR) * (points.length === 1 ? 0.5 : i / (points.length - 1));
  const y = (n) => padT + (H - padT - padB) * (1 - n / max);
  let line = "", area = "M" + x(0) + "," + (H - padB);
  points.forEach((p, i) => { const px = x(i), py = y(p.n); line += (i ? "L" : "M") + px + "," + py; area += "L" + px + "," + py; });
  area += "L" + x(points.length - 1) + "," + (H - padB) + "Z";
  svg.appendChild(dvEl("path", { d: area, class: "dv-trend-area" }));
  svg.appendChild(dvEl("path", { d: line, class: "dv-trend-line" }));
  // Labels are HTML, not SVG text: the SVG is stretched to fill the panel width
  // (preserveAspectRatio none), which would squash SVG text sideways. HTML stays crisp.
  const wrap = el("div", "dv-trend-wrap");
  wrap.appendChild(svg);
  wrap.appendChild(el("div", "dv-trend-max", "peak " + max));
  const xrow = el("div", "dv-trend-xrow");
  const first = points[0].label || "", mid = points[Math.floor(points.length / 2)].label || "", last = points[points.length - 1].label || "";
  xrow.append(el("span", null, first), el("span", "dv-trend-xmid", mid), el("span", null, last));
  wrap.appendChild(xrow);
  return wrap;
}

// Sankey: paths = array of [colA, colB, colC?] names. Shows how AI use flows across up to 3 stages.
function dvSankey(paths, labels) {
  const cols = [{}, {}, {}], L01 = {}, L12 = {};
  const SEP = "\u0001";
  for (const p of paths) {
    const a = p[0] || "?", b = p[1] || "?", c = p[2];
    cols[0][a] = (cols[0][a] || 0) + 1; cols[1][b] = (cols[1][b] || 0) + 1;
    L01[a + SEP + b] = (L01[a + SEP + b] || 0) + 1;
    if (c) { cols[2][c] = (cols[2][c] || 0) + 1; L12[b + SEP + c] = (L12[b + SEP + c] || 0) + 1; }
  }
  const nodeList = cols.map((m) => dvCap(Object.entries(m).sort((a, b) => b[1] - a[1]), 8));
  const keep = nodeList.map((l) => new Set(l.map(([k]) => k)));
  const W = 720, H = 300, colW = 118, nodeW = 11;
  const gap = 8;
  const totals = nodeList.map((l) => l.reduce((t, [, v]) => t + v, 0));
  const maxTotal = Math.max(1, ...totals);
  const scale = (H - gap * 7) / maxTotal;   // pixels per call, shared so ribbons match both ends
  const colX = [10, 10 + (W - 10 - nodeW - 10) / 2, W - nodeW - 10];
  const svg = dvEl("svg", { viewBox: "0 0 " + W + " " + H, class: "dv-sankey" });
  const pos = {};   // "col:name" -> {y, h, x, inOff, outOff, color}
  const colorOf = {};
  nodeList.forEach((list, ci) => {
    const colH = list.reduce((t, [, v]) => t + v * scale, 0) + gap * (list.length - 1);
    let y = Math.max(6, (H - colH) / 2);
    list.forEach(([k, v], i) => {
      const h = Math.max(2, v * scale);
      const color = ci === 1 ? DV_COLORS[i % DV_COLORS.length] : "var(--muted)";
      if (ci === 1) colorOf[k] = DV_COLORS[i % DV_COLORS.length];
      pos[ci + SEP + k] = { y, h, x: colX[ci], inOff: 0, outOff: 0 };
      const rect = dvEl("rect", { x: colX[ci], y: y.toFixed(1), width: nodeW, height: h.toFixed(1), rx: 2,
        fill: ci === 1 ? DV_COLORS[i % DV_COLORS.length] : "var(--border-strong)" });
      rect.appendChild(dvEl("title", {}, k + ": " + v));
      svg.appendChild(rect);
      const anchor = ci === 2 ? "end" : "start";
      const tx = ci === 2 ? colX[ci] - 4 : colX[ci] + nodeW + 4;
      const label = (k.length > 16 ? k.slice(0, 15) + "\u2026" : k);
      svg.appendChild(dvEl("text", { x: tx, y: (y + h / 2 + 3).toFixed(1), class: "dv-sk-label", "text-anchor": anchor }, label));
      y += h + gap;
    });
  });
  const ribbon = (a, b, v, color) => {
    const A = pos[a], B = pos[b];
    if (!A || !B) return;
    const t = v * scale;
    const x1 = A.x + nodeW, x2 = B.x;
    const y1 = A.y + A.outOff, y2 = B.y + B.inOff;
    A.outOff += t; B.inOff += t;
    const mx = (x1 + x2) / 2;
    const d = "M" + x1 + "," + (y1 + t / 2) + " C" + mx + "," + (y1 + t / 2) + " " + mx + "," + (y2 + t / 2) + " " + x2 + "," + (y2 + t / 2);
    const p = dvEl("path", { d, fill: "none", stroke: color, "stroke-width": Math.max(1, t).toFixed(1), "stroke-opacity": "0.35", class: "dv-ribbon" });
    svg.appendChild(p);
  };
  // draw col1->col2 first (under), then col0->col1
  for (const [k, v] of Object.entries(L12).sort((a, b) => b[1] - a[1])) {
    const [b, c] = k.split(SEP);
    if (keep[1].has(b) && keep[2].has(c)) ribbon(1 + SEP + b, 2 + SEP + c, v, colorOf[b] || "var(--muted)");
  }
  for (const [k, v] of Object.entries(L01).sort((a, b) => b[1] - a[1])) {
    const [a, b] = k.split(SEP);
    if (keep[0].has(a) && keep[1].has(b)) ribbon(0 + SEP + a, 1 + SEP + b, v, colorOf[b] || "var(--muted)");
  }
  // column headers
  (labels || ["Program", "AI service", "Country"]).forEach((t, i) => {
    svg.appendChild(dvEl("text", { x: i === 2 ? colX[i] + nodeW : colX[i], y: 10, class: "dv-sk-head", "text-anchor": i === 2 ? "end" : "start" }, t));
  });
  return svg;
}
