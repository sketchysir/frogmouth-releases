// Frogmouth DEMO. Answers the dashboard's questions from recorded sample data (demo-data.js),
// so the real screens work in any browser with nothing installed and no port open.
// Clicks that would change something are kept in this tab only and forgotten on reload.
(function () {
  const REC = window.FM_DEMO || {};
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const now = () => Date.now() / 1000;
  document.documentElement.classList.add("fm-demo");

  // The sample data is baked with build-time timestamps. Shift every timestamp forward by
  // (now - build time) so the demo always looks live "today", however long ago it was built.
  // Only numbers that look like a Unix time in seconds (2017-2033) are touched; counts, bytes
  // and ports fall outside that range. Applied to a fresh clone, so REC is never mutated.
  const BUILT = window.FM_DEMO_BUILT || 0;
  function rebase(o) {
    const off = Math.floor(Date.now() / 1000) - BUILT;
    if (!BUILT || off <= 0) return o;
    const walk = (v) => {
      if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = walk(v[i]); return v; }
      if (v && typeof v === "object") { for (const k in v) v[k] = walk(v[k]); return v; }
      if (typeof v === "number" && v > 1500000000 && v < 2000000000) return v + off;
      return v;
    };
    return walk(o);
  }

  function find(url) {
    const u = new URL(url, location.href);
    const path = u.pathname.replace(/^.*?(\/api\/)/, "/api/");
    const q = u.searchParams;
    if (q.get("device") === "this") q.delete("device");
    const full = path + (q.toString() ? "?" + q.toString() : "");
    if (full in REC) return REC[full];
    if (q.get("device")) {                     // another computer: its own answer, else the hub's
      const k = path + "?device=" + q.get("device");
      if (k in REC) return REC[k];
      q.delete("device");
    }
    const noDev = path + (q.toString() ? "?" + q.toString() : "");
    if (noDev in REC) return REC[noDev];
    if (path === "/api/live") return REC["/api/live?hours=24"];
    if (path === "/api/reports") {       // the demo has each grouping for the last week, every computer
      const r = clone(REC["/api/reports?group=" + (q.get("group") || "program") + "&devices=all"] || {});
      const want = (q.get("devices") || "all").split(",");
      if (r.rows && !want.includes("all")) {
        const names = (r.all_computers || []).filter((c) => want.includes(c.id)).map((c) => c.name);
        r.rows = r.rows.filter((x) => x.computers.some((n) => names.includes(n)));
      }
      if (r.rows && q.get("service")) r.rows = r.rows.filter((x) => x.services.includes(q.get("service")));
      return r;
    }
    if (path === "/api/conversations") return REC["/api/conversations?days=7"] || { conversations: [] };
    const any = Object.keys(REC).find((k) => k.split("?")[0] === path);
    return any ? REC[any] : {};
  }

  function toast(text) {
    let t = document.getElementById("fm-demo-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "fm-demo-toast";
      t.setAttribute("role", "status");
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove("show"), 4200);
  }
  window.fmDemoToast = toast;

  // A few changes are played out here so the demo responds like the real thing
  const LABEL = (r) => ({
    service: (t) => t + " everywhere", program: (t) => "all AI in " + t, browser: (t) => "all AI in " + t,
    tab: (t) => "AI started from " + t + " tabs", country: (t) => "AI companies based in " + t,
    program_service: (t) => r.service + " in " + t, tab_service: (t) => r.service + " from " + t + " tabs",
    middlemen: () => "middlemen that pass your prompts to other AI companies (policy: No middlemen)",
    allowlist: () => "every AI company you haven't approved (policy: Approved AI only)",
    countries: (t) => "AI companies based outside " + t + " (policy: Keep AI in these countries)",
  }[r.scope] || ((t) => t))(r.target);
  function change(what) {
    const c = REC["/api/changes"] || (REC["/api/changes"] = { changes: [] });
    c.changes.unshift({ ts: now(), user: "you (demo)", computer: "office-hub", action: "demo", what, via: "dashboard" });
  }
  function lockRules() { return (REC["/api/lockdown"] || (REC["/api/lockdown"] = { rules: [] })).rules; }
  function syncPolicy() {
    const p = REC["/api/policy"];
    if (!p) return;
    const rs = lockRules();
    for (const k of ["allowlist", "middlemen", "countries"]) p[k] = rs.find((r) => r.scope === k) || null;
    p.browsers = rs.filter((r) => r.scope === "browser");
  }

  function post(path, body) {
    if (path === "/api/lockdown") {
      const rs = lockRules();
      const same = (r) => r.scope === body.scope && r.target === body.target && (r.service || null) === (body.service || null);
      if (body.action === "add" && !rs.some(same)) {
        const r = { scope: body.scope, target: body.target, service: body.service || null, since: now(), refused: 0 };
        r.label = LABEL(r);
        rs.push(r);
        change("Blocked " + r.label);
        toast("DEMO: blocked " + r.label + ". On a real install it takes effect straight away.");
      } else if (body.action === "remove") {
        const r = rs.find(same);
        if (r) { rs.splice(rs.indexOf(r), 1); change("Removed the block on " + r.label); }
      }
      syncPolicy();
      return { ...REC["/api/lockdown"], ok: true };
    }
    if (path === "/api/policy" && body.action === "push") {
      const eff = REC["/api/in-effect"];
      const names = [];
      for (const c of (eff && eff.computers) || []) {
        if (!body.devices.includes(c.id)) continue;
        names.push(c.name);
        if (c.in_effect) {
          const s = body.spec;
          if (s.browser) c.in_effect.no_ai_browsers = s.on ? [...new Set([...c.in_effect.no_ai_browsers, s.browser])] : c.in_effect.no_ai_browsers.filter((b) => b !== s.browser);
          else if (s.name === "countries") c.in_effect.countries = s.on ? (s.value || []).join(", ") : "";
          else c.in_effect[s.name] = !!s.on;
        }
      }
      toast("DEMO: sent to " + names.join(", ") + ". On a real hub each one applies it on its next sync and logs it.");
      return { ok: true, sent: body.devices };
    }
    if (path === "/api/policy") {
      const p = REC["/api/policy"];
      if (body.action === "decide") {
        p.pending = p.pending.filter((x) => x.service !== body.service);
        if (body.choice === "block") post("/api/lockdown", { action: "add", scope: "service", target: body.service });
        change((body.choice === "allow" ? "Allowed" : "Blocked") + " new AI " + body.service);
      } else if (body.action === "approve") {
        for (const s of body.services || []) if (!p.approved.includes(s)) p.approved.push(s);
        p.approved = p.approved.filter((s) => !(body.unapprove || []).includes(s));
      } else if (body.action === "add_custom") {
        p.custom = (p.custom || []).filter((c) => c.name !== body.name);
        p.custom.push({ name: body.name, patterns: body.patterns || [], country: body.country || "" });
        if (!p.seen.includes(body.name)) p.seen.push(body.name);
        if (body.approve && !p.approved.includes(body.name)) p.approved.push(body.name);
        change("Added your own AI service " + body.name);
      } else if (body.action === "remove_custom") {
        p.custom = (p.custom || []).filter((c) => c.name !== body.name);
        p.approved = p.approved.filter((s) => s !== body.name);
      } else if (body.name === "ask_new") {
        p.ask_new = !!body.on;
        change("Ask before any new AI: " + (body.on ? "on" : "off"));
      } else {
        const rs = lockRules();
        for (const r of rs.filter((r) => r.scope === body.name)) rs.splice(rs.indexOf(r), 1);
        if (body.on) post("/api/lockdown", { action: "add", scope: body.name,
          target: body.name === "countries" ? (body.value || []).join(", ") : body.name === "allowlist" ? "approved" : "middlemen" });
        else change(body.name + ": off");
      }
      syncPolicy();
      return { ...p, ok: true };
    }
    if (path === "/api/choice") {
      for (const f of REC["/api/findings"] || []) if (f.kind === body.kind && f.key === body.key) f.choice = body.choice;
      change("Set " + body.key + " to " + body.choice);
      return { ok: true };
    }
    if (path === "/api/household" && body.action === "remote") {
      const h = REC["/api/household"];
      const c = h && h.computers.find((x) => x.id === body.id);
      if (c) (c.commands = c.commands || []).push({ id: String(Math.random()).slice(2, 10), action: body.command,
        label: body.command, created: now(), status: "sent" });
      toast("DEMO: on a real hub, " + (c ? c.name : "that computer") + " would " + (body.command === "update" ? "install the signed update on its next sync." : "run that on its next sync."));
      return { ok: true };
    }
    if (path === "/api/settings") return { ok: true };
    if (path === "/api/identity") {
      const live = REC["/api/live"];
      const labels = (live && live.context && live.context.labels) || {};
      if (body.remove) delete labels[body.remove];
      else if (body.key) { if ((body.name || "").trim()) labels[body.key] = body.name.trim(); else delete labels[body.key]; }
      if (live && live.context) live.context.labels = labels;
      toast("DEMO: a real hub saves this name on the hub so reports and alerts use it.");
      return { ok: true, labels };
    }
    if (path === "/api/events") { const e = REC["/api/events"]; if (e) { e.unseen = 0; e.events.forEach((x) => { x.new = false; }); } return { ok: true }; }
    if (path === "/api/connectors") {
      if (body.action === "remove") { const s = REC["/api/connectors"]; s.connectors = s.connectors.filter((c) => c.id !== body.id); return s; }
      if (body.action === "currency") {
        const s = REC["/api/connectors"];
        const SAMPLE = { USD: 1, AUD: 1.55, NZD: 1.7, GBP: 0.79, EUR: 0.92, CAD: 1.38, SGD: 1.34, JPY: 150, INR: 84, CHF: 0.88 };
        s.currency = { code: body.code, rate: SAMPLE[body.code] || 1, date: s.currency && s.currency.date, source: "a sample rate (DEMO)" };
        toast("DEMO: a real hub gets today's rate from frankfurter.dev (central-bank rates), once a day.");
        return s;
      }
      toast("DEMO: on a real hub this " + (body.action === "add" ? "connects with your admin key (kept only on the hub) and fetches usage straight away." : "fetches the latest from the company's admin API.") + " No keys are used in the demo.");
      return REC["/api/connectors"];
    }
    if (path === "/api/feedback") return { ok: true, note: body };
    if (path === "/api/whatsnew") { if (REC["/api/whatsnew"]) REC["/api/whatsnew"].new = []; return { ok: true }; }
    toast("DEMO: nothing here is real, so that didn't change anything. Install Frogmouth to try it for real.");
    return { ok: true, demo: true, message: "Demo: nothing was changed." };
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, opts) => {
    const url = typeof input === "string" ? input : input.url;
    if (!/\/api\//.test(url)) return realFetch(input, opts);
    const method = (opts && opts.method) || "GET";
    let body = {};
    try { body = opts && opts.body ? JSON.parse(opts.body) : {}; } catch (e) { /* fine */ }
    const path = new URL(url, location.href).pathname.replace(/^.*?(\/api\/)/, "/api/");
    if (path === "/api/viewer-link") {
      let r = { on: false, url: "" };
      if (method !== "GET") {
        if (body.action === "off") { toast("DEMO: the read-only link would be turned off."); }
        else { r = { ok: true, on: true, url: location.origin + "/demo-read-only-link" }; toast("DEMO: a read-only, usage-only link would be created for a child or basic user."); }
      }
      await new Promise((rr) => setTimeout(rr, 60));
      return new Response(JSON.stringify(r), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    const data = method === "GET" ? rebase(clone(find(url))) : post(path, body);
    await new Promise((r) => setTimeout(r, 60));
    return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  // Downloads and links to the real program don't exist here: say so instead of a broken page
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="/api/"]');
    if (!a) return;
    e.preventDefault();
    toast("DEMO: on a real install this downloads " + (a.textContent.trim() || "the file") + ".");
  }, true);

  const style = document.createElement("style");
  style.textContent = `
    .fm-demo-bar{position:sticky;top:0;z-index:200;background:#b45309;color:#fff;font:600 14px/1.4 system-ui,sans-serif;
      padding:8px 16px;text-align:center}
    .fm-demo-bar a{color:#fff;text-decoration:underline}
    .fm-demo .brand h1::after,.fm-demo .card>h2::before{content:"DEMO";display:inline-block;margin:0 8px;padding:1px 7px;
      border-radius:6px;background:#b45309;color:#fff;font-size:11px;font-weight:700;letter-spacing:.06em;vertical-align:middle}
    .fm-demo .card>h2::before{margin:0 8px 0 0}
    #fm-demo-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);opacity:0;z-index:300;
      background:#1f2937;color:#fff;padding:12px 16px;border-radius:12px;max-width:min(560px,92vw);
      font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3);transition:all .2s;pointer-events:none}
    #fm-demo-toast.show{opacity:1;transform:translateX(-50%)}`;
  document.head.appendChild(style);
  document.addEventListener("DOMContentLoaded", () => {
    const bar = document.createElement("div");
    bar.className = "fm-demo-bar";
    bar.setAttribute("role", "note");
    bar.innerHTML = 'DEMO ONLY of Frogmouth v' + (window.FM_DEMO_VERSION || "?") + ' (the same dashboard as the real one): made-up sample data for a pretend office with 5 computers. Nothing is installed, recorded or sent. ' +
      '<a href="https://github.com/sketchysir/frogmouth-releases" rel="noopener">Get Frogmouth</a> to see your own.';
    document.body.prepend(bar);
    const h1 = document.querySelector(".brand h1, .brand .name, .brand b");
    if (h1 && !h1.textContent.includes("DEMO")) h1.dataset.demo = "1";
    const t = document.querySelector(".brand");
    if (t && !document.querySelector(".brand h1")) {
      const chip = document.createElement("span");
      chip.textContent = "DEMO";
      chip.style.cssText = "margin-left:8px;padding:1px 7px;border-radius:6px;background:#b45309;color:#fff;font-size:11px;font-weight:700;letter-spacing:.06em";
      (t.querySelector("div div, strong, b") || t).appendChild(chip);
    }
  });
})();
