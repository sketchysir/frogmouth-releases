// One table for every list page: pick your columns (remembered per table), click a header to sort,
// numbers aligned and formatted, compact rows, paging, and click a row for its details.
const fmT = { sort: {}, open: {}, show: {} };

function fmStoreGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
function fmStoreSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: not remembered */ } }

function fmNum(v) { return typeof v === "number" && isFinite(v) ? v.toLocaleString() : v; }

function fmCellValue(col, r) { return col.get ? col.get(r) : r[col.key]; }

// The columns this person picked for this table, else each column's default
function fmVisible(o) {
  const saved = fmStoreGet("fm-cols:" + o.id);
  return o.columns.filter((c) => {
    if (c.fixed) return true;
    if (saved && c.key in saved) return saved[c.key];
    if (c.auto) return o.rows.some((r) => { const v = fmCellValue(c, r); return v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length); });
    return c.def !== false;
  });
}

function fmColumnPicker(o, redraw) {
  const wrap = el("div", "fmt-pick");
  const b = el("button", "btn small-btn", "Columns ▾");
  b.type = "button";
  b.setAttribute("aria-haspopup", "true");
  b.setAttribute("aria-expanded", "false");
  const menu = el("div", "fmt-menu");
  menu.hidden = true;
  const vis = new Set(fmVisible(o).map((c) => c.key));
  for (const c of o.columns) {
    if (c.fixed) continue;
    const lab = el("label", "");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = vis.has(c.key);
    cb.addEventListener("change", () => {
      const saved = fmStoreGet("fm-cols:" + o.id) || {};
      saved[c.key] = cb.checked;
      fmStoreSet("fm-cols:" + o.id, saved);
      redraw(true);
    });
    lab.append(cb, document.createTextNode(" " + c.label));
    menu.appendChild(lab);
  }
  const reset = el("button", "linkish", "Back to the usual columns");
  reset.type = "button";
  reset.addEventListener("click", () => { try { localStorage.removeItem("fm-cols:" + o.id); } catch (e) { /* ignore */ } redraw(true); });
  menu.appendChild(reset);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    b.setAttribute("aria-expanded", String(!menu.hidden));
  });
  menu.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", () => { menu.hidden = true; b.setAttribute("aria-expanded", "false"); });
  wrap.append(b, menu);
  return { wrap, menu };
}

// o: { id, columns: [{key, label, num, def, auto, fixed, get(r), render(r), sort(r), cls}], rows,
//      rowKey(r), expand(r, box), rowClass(r), empty, page, tools: [nodes], title }
function fmTable(o) {
  const outer = el("div", "fmt");
  outer.dataset.table = o.id;
  const draw = (keepMenu) => {
    const cols = fmVisible(o);
    const st = fmT.sort[o.id];
    let rows = o.rows.slice();
    if (st) {
      const col = o.columns.find((c) => c.key === st.key);
      if (col) {
        const val = (r) => { const v = col.sort ? col.sort(r) : fmCellValue(col, r); return Array.isArray(v) ? v.join(", ") : v; };
        rows.sort((a, b) => {
          const x = val(a), y = val(b);
          if (x === y) return 0;
          if (x === null || x === undefined || x === "") return 1;
          if (y === null || y === undefined || y === "") return -1;
          return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * st.dir;
        });
      }
    }
    const page = o.page || 25;
    const showN = fmT.show[o.id] || page;
    const open = fmT.open[o.id] || (fmT.open[o.id] = new Set());
    const bar = el("div", "fmt-bar");
    const left = el("div", "fmt-tools");
    if (o.title) left.appendChild(el("b", "fmt-title", o.title));
    left.appendChild(el("span", "small muted", o.rows.length.toLocaleString() + (o.rows.length === 1 ? " row" : " rows")));
    for (const t of o.tools || []) left.appendChild(t);
    const picker = fmColumnPicker(o, (again) => draw(again));
    bar.append(left, picker.wrap);
    if (!o.rows.length) {
      outer.replaceChildren(bar, el("div", "empty", o.empty || "Nothing here."));
      return;
    }
    const scroll = el("div", "fmt-scroll");
    const t = el("table", "fmt-table");
    const thead = el("thead"), htr = el("tr");
    if (o.expand) htr.appendChild(el("th", "fmt-x", ""));
    for (const c of cols) {
      const th = el("th", (c.num ? "n " : "") + (c.cls || ""));
      const sb = el("button", "fmt-sort", c.label + (st && st.key === c.key ? (st.dir > 0 ? " ▲" : " ▼") : ""));
      sb.type = "button";
      sb.title = "Sort by " + c.label;
      th.setAttribute("aria-sort", st && st.key === c.key ? (st.dir > 0 ? "ascending" : "descending") : "none");
      sb.addEventListener("click", () => {
        const cur = fmT.sort[o.id];
        fmT.sort[o.id] = cur && cur.key === c.key ? (cur.dir > 0 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: c.num ? -1 : 1 };
        draw();
      });
      th.appendChild(sb);
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    const tbody = el("tbody");
    const span = cols.length + (o.expand ? 1 : 0);
    for (const r of rows.slice(0, showN)) {
      const key = o.rowKey ? o.rowKey(r) : JSON.stringify(r).slice(0, 200);
      const tr = el("tr", (o.rowClass ? o.rowClass(r) || "" : "") + (open.has(key) ? " open" : ""));
      let detail = null;
      const toggle = () => {
        if (open.has(key)) { open.delete(key); detail && detail.remove(); detail = null; tr.classList.remove("open"); xb.textContent = "▸"; xb.setAttribute("aria-expanded", "false"); }
        else {
          open.add(key); tr.classList.add("open"); xb.textContent = "▾"; xb.setAttribute("aria-expanded", "true");
          detail = el("tr", "fmt-detail");
          const td = el("td"); td.colSpan = span;
          detail.appendChild(td);
          tr.after(detail);
          o.expand(r, td);
        }
      };
      let xb = null;
      if (o.expand) {
        xb = el("button", "fmt-xb", "▸");
        xb.type = "button";
        xb.setAttribute("aria-label", "Details");
        xb.setAttribute("aria-expanded", "false");
        xb.addEventListener("click", (e) => { e.stopPropagation(); toggle(); });
        const td = el("td", "fmt-x"); td.appendChild(xb); tr.appendChild(td);
        tr.addEventListener("click", (e) => { if (!e.target.closest("button, a, input, select, label, .seg")) toggle(); });
        tr.classList.add("fmt-click");
      }
      for (const c of cols) {
        const td = el("td", (c.num ? "n " : "") + (c.cls || ""));
        const v = c.render ? c.render(r) : fmCellValue(c, r);
        if (v instanceof Node) td.appendChild(v);
        else if (Array.isArray(v)) td.textContent = v.join(", ");
        else td.textContent = v === null || v === undefined ? "" : String(fmNum(v));
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
      if (o.expand && open.has(key)) { open.delete(key); toggle(); }
    }
    t.append(thead, tbody);
    scroll.appendChild(t);
    const nodes = [bar, scroll];
    if (rows.length > showN) {
      const foot = el("div", "fmt-foot small");
      foot.append(document.createTextNode("Showing " + showN.toLocaleString() + " of " + rows.length.toLocaleString() + " "));
      foot.appendChild(btn("Show " + Math.min(page, rows.length - showN) + " more", "small-btn", () => { fmT.show[o.id] = showN + page; draw(); }));
      foot.appendChild(btn("Show all", "small-btn", () => { fmT.show[o.id] = rows.length; draw(); }));
      nodes.push(foot);
    }
    outer.replaceChildren(...nodes);
    if (keepMenu) { picker.menu.hidden = false; }
  };
  draw();
  return outer;
}

// Tables other pages build themselves (reports, what's in effect, changes, blocks): same column picker,
// numbers formatted and lined up under their headings. Runs again whenever their rows change.
function fmHead(t) { return [...t.rows].find((r) => r.querySelector("th")); }

function fmFormat(t, id) {
  const head = fmHead(t);
  if (!head) return;
  const ths = [...head.cells];
  const body = [...t.rows].filter((r) => r !== head && r.cells.length === ths.length);
  const saved = fmStoreGet("fm-cols:" + id) || {};
  ths.forEach((th, i) => {
    const cells = body.map((r) => r.cells[i]).filter((c) => c.textContent.trim() !== "");
    if (cells.length && cells.every((c) => /^-?[\d,.]+%?$/.test(c.textContent.trim()))) {
      th.classList.add("n");
      for (const c of cells) {
        c.classList.add("n");
        const raw = c.textContent.trim();
        if (/^-?\d{4,}$/.test(raw) && !c.children.length) c.textContent = Number(raw).toLocaleString();
      }
    }
    const name = th.textContent.trim();
    const hide = !!name && saved[name] === false;
    th.hidden = hide;
    for (const r of body) r.cells[i].hidden = hide;
  });
}

function fmEnhance(t, id) {
  if (!t.dataset.fmDone) {
    t.dataset.fmDone = id;
    t.classList.add("fmt-plain");
    const head = fmHead(t);
    const names = head ? [...head.cells].map((th) => th.textContent.trim()) : [];
    if (names.filter(Boolean).length >= 3) {
      const o = { id, rows: [], columns: names.map((n, i) => ({ key: n || "#" + i, label: n, fixed: !n })) };
      const host = el("div", "fmt-bar fmt-bar-plain");
      const mount = (openMenu) => {
        const p = fmColumnPicker(o, (again) => { fmFormat(t, id); mount(again); });
        host.replaceChildren(p.wrap);
        if (openMenu) p.menu.hidden = false;
      };
      mount(false);
      (t.closest(".scroll") || t).before(host);
    }
  }
  fmFormat(t, t.dataset.fmDone);
}

// Any of those tables, whenever it's drawn or refilled
document.addEventListener("DOMContentLoaded", () => {
  const scan = () => {
    for (const t of document.querySelectorAll("section table:not(.fmt-table)")) {
      if (t.id === "upd-parts") continue;
      const sec = t.closest("section");
      fmEnhance(t, (sec && sec.id || "t") + ":" + (t.id || t.className.split(" ")[0] || "table"));
    }
  };
  scan();
  let pending = false;
  new MutationObserver(() => { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; scan(); }); } })
    .observe(document.body, { childList: true, subtree: true });
});
