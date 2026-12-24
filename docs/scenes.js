// Frogmouth header scenes: a moonlit bush night (dark), a gum-tree dawn (light), plus dusk and
// storm for Random mode, which also picks the colour theme and accent each time the page opens.
// Drawn as SVG here, so there are no image files to download and it stays sharp at any size.

const SCENES = {
  night: { dark: true, sky: ["#0b1a33", "#1d3a5c"], moon: "#fff3c8", hills: ["#14263b", "#0c1828"], tree: "#060d16", stars: 40 },
  dawn: { dark: false, sky: ["#ffd9a8", "#f6f1e6"], moon: "#fff7e0", hills: ["#c9b796", "#a8946f"], tree: "#5b4a36", stars: 0, sun: "#ffb347" },
  dusk: { dark: true, sky: ["#3b1f4a", "#e07a5f"], moon: "#ffe1b0", hills: ["#4a2b45", "#2c1a2e"], tree: "#1a0f1c", stars: 12 },
  storm: { dark: true, sky: ["#1c2329", "#3d4a52"], moon: null, hills: ["#232c33", "#161c21"], tree: "#0b0f12", stars: 0, rain: true },
};
const ACCENTS = [
  { a: "#0F766E", d: "#2BB3A3" }, { a: "#B45309", d: "#F0A020" }, { a: "#1D4ED8", d: "#5B9BF0" },
  { a: "#7C3AED", d: "#A78BFA" }, { a: "#B4372B", d: "#F07B6E" },
];

function sceneSVG(name, seed) {
  const s = SCENES[name];
  let r = seed || 7;
  const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  let stars = "";
  for (let i = 0; i < s.stars; i++) stars += `<circle cx="${(rnd() * 1200).toFixed(0)}" cy="${(rnd() * 70).toFixed(0)}" r="${(0.6 + rnd() * 1.2).toFixed(1)}" fill="#fff" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`;
  const glow = s.sun || s.moon;
  const orb = s.sun
    ? `<circle cx="980" cy="120" r="70" fill="${s.sun}" opacity=".35"/><circle cx="980" cy="120" r="42" fill="${s.sun}"/>`
    : s.moon ? `<circle cx="1010" cy="42" r="40" fill="${glow}" opacity=".18"/><circle cx="1010" cy="42" r="24" fill="${glow}"/>` : "";
  const rain = s.rain ? Array.from({ length: 70 }, () => { const x = rnd() * 1250, y = rnd() * 140; return `<line x1="${x.toFixed(0)}" y1="${y.toFixed(0)}" x2="${(x - 6).toFixed(0)}" y2="${(y + 14).toFixed(0)}" stroke="#9fb3c0" stroke-width="1" opacity=".35"/>`; }).join("") : "";
  // A gum tree with a frogmouth on the branch, at the left
  const tree = `<g fill="${s.tree}">
    <path d="M118 160 C122 120 116 90 126 60 C132 44 128 30 136 18 L142 20 C136 34 140 48 134 64 C126 92 134 122 130 160 Z"/>
    <path d="M130 84 C160 78 196 70 236 74 L236 79 C196 76 162 84 132 92 Z"/>
    <path d="M128 60 C108 48 92 46 70 50 L70 46 C94 40 112 44 130 54 Z"/>
    <ellipse cx="78" cy="40" rx="40" ry="14" opacity=".9"/><ellipse cx="150" cy="16" rx="46" ry="14" opacity=".9"/><ellipse cx="224" cy="66" rx="30" ry="10" opacity=".9"/>
    <path d="M206 74 C206 58 214 50 222 50 C230 50 238 58 238 74 C236 86 230 94 222 96 C214 94 208 86 206 74 Z"/>
    <circle cx="216" cy="62" r="3.4" fill="#ffb627"/><circle cx="228" cy="62" r="3.4" fill="#ffb627"/>
  </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="sky-${name}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.sky[0]}"/><stop offset="1" stop-color="${s.sky[1]}"/></linearGradient></defs>
  <rect width="1200" height="160" fill="url(#sky-${name})"/>${stars}${orb}${rain}
  <path d="M0 120 C200 96 380 112 600 100 C820 88 1000 108 1200 96 L1200 160 L0 160 Z" fill="${s.hills[0]}"/>
  <path d="M0 140 C240 124 460 138 700 128 C900 120 1060 134 1200 126 L1200 160 L0 160 Z" fill="${s.hills[1]}"/>
  ${tree}</svg>`;
}

function pickScene(pref, dark) {
  if (pref === "random") {
    const names = Object.keys(SCENES);
    return names[Math.floor(Math.random() * names.length)];
  }
  return dark ? "night" : "dawn";
}

// Called by applyTheme in app.js
function paintScene(pref, dark) {
  const box = document.getElementById("scene");
  if (!box) return;
  if (pref === "none") { box.innerHTML = ""; box.dataset.scene = "none"; document.documentElement.style.removeProperty("--accent"); return; }
  const name = pickScene(pref, dark);
  box.innerHTML = sceneSVG(name, Math.floor(Math.random() * 1000) + 1);
  box.dataset.scene = name;
  box.title = { night: "Moonlit bush", dawn: "Gum-tree dawn", dusk: "Dusk", storm: "Summer storm" }[name];
  const root = document.documentElement;
  if (pref === "random") {
    const acc = ACCENTS[Math.floor(Math.random() * ACCENTS.length)];
    root.style.setProperty("--accent", root.dataset.theme === "dark" ? acc.d : acc.a);
  } else {
    root.style.removeProperty("--accent");
  }
}
