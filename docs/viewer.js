// The read-only (basic / child) view. It can reach exactly one endpoint, /api/usage,
// which returns service-level usage only. No commands, addresses, messages, people or settings.
"use strict";
const $ = (id) => document.getElementById(id);

function ago(ts) {
  if (!ts) return "";
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return "just now";
  if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago";
  return Math.round(s / 86400) + " days ago";
}

function row(service, meta) {
  const r = document.createElement("div");
  r.className = "viewer-row";
  const n = document.createElement("b");
  n.textContent = service;
  const m = document.createElement("span");
  m.className = "muted small";
  m.textContent = meta;
  r.append(n, m);
  return r;
}

async function load() {
  let d;
  try {
    const res = await fetch("/api/usage");
    if (!res.ok) throw new Error("status " + res.status);
    d = await res.json();
  } catch (e) {
    $("viewer-list").innerHTML = "";
    $("viewer-list").append(row("Couldn't load usage", "Open this page again from the link you were given."));
    return;
  }
  const sub = $("viewer-sub");
  if (sub && d.display_name) sub.textContent = "on " + d.display_name;
  const list = $("viewer-list");
  list.innerHTML = "";
  const services = (d.services || []).slice().sort((a, b) => (b.last_seen || 0) - (a.last_seen || 0));
  if (!services.length) {
    list.append(row("No AI used yet", "Nothing has talked to an AI service on this computer in the last week."));
    return;
  }
  const head = document.createElement("p");
  head.className = "muted small";
  head.textContent = d.today_count
    ? d.today_count + (d.today_count === 1 ? " AI service used today." : " AI services used today.")
    : "No AI used today. Here's the last week:";
  list.append(head);
  for (const s of services) {
    const bits = [];
    if (s.minutes_active) bits.push("~" + s.minutes_active + " min");
    else if (s.visits) bits.push(s.visits + (s.visits === 1 ? " visit" : " visits"));
    if (s.last_seen) bits.push("last " + ago(s.last_seen));
    list.append(row(s.service, bits.join(" · ")));
  }
}

document.addEventListener("DOMContentLoaded", () => { load(); setInterval(load, 30000); });
