// Sign-in codes (MFA). Used on the sign-in page and in Settings.
function mEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
async function mApi(body) {
  const r = await fetch("/api/mfa", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.error) j.error = "Something went wrong (" + r.status + ")";
  return j;
}

// The setup steps: scan, type a code, keep the recovery codes. done() runs at the end.
async function mfaSetup(box, required, done) {
  const s = await mApi({ action: "begin" });
  if (s.error) { box.replaceChildren(mEl("p", "warn-text", s.error)); return; }
  const img = mEl("img", "mfa-qr"); img.src = s.qr; img.alt = "QR code to scan with your authenticator app";
  const code = mEl("input", "mfa-input"); code.inputMode = "numeric"; code.maxLength = 7; code.autocomplete = "one-time-code";
  code.setAttribute("aria-label", "6-digit code from your app");
  const err = mEl("p", "small warn-text"); err.setAttribute("role", "alert");
  const go = mEl("button", "btn primary", "Turn on sign-in codes"); go.type = "button";
  const link = mEl("a", "small", "On this phone? Tap here to add it to your app"); link.href = s.uri;
  box.replaceChildren(
    mEl("h2", "", required ? "Protect this hub with sign-in codes" : "Turn on sign-in codes"),
    mEl("p", "muted", required
      ? "This computer is the household hub, so it can see every linked computer. Before the dashboard opens, set up a code from an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, 1Password, Authy and others all work)."
      : "After this, the dashboard asks for a 6-digit code from your phone every 12 hours."),
    mEl("p", "", "1. In your authenticator app, add an account and scan this:"), img, link,
    mEl("p", "small muted", "Can't scan? Type this key instead: " + s.secret),
    mEl("p", "", "2. Type the 6-digit code your app shows:"), code, go, err);
  const submit = async () => {
    go.disabled = true;
    const r = await mApi({ action: "confirm", code: code.value });
    go.disabled = false;
    if (r.error) { err.textContent = r.error; return; }
    const list = mEl("ol", "mfa-recovery");
    for (const c of r.recovery) list.appendChild(mEl("li", "", c));
    const copy = mEl("button", "btn", "Copy them"); copy.type = "button";
    copy.addEventListener("click", () => { navigator.clipboard.writeText(r.recovery.join("\n")); copy.textContent = "Copied"; });
    const next = mEl("button", "btn primary", "I've saved them, continue"); next.type = "button";
    next.addEventListener("click", done);
    box.replaceChildren(mEl("h2", "", "Sign-in codes are on ✓"),
      mEl("p", "", "3. Keep these recovery codes somewhere safe (a password manager is ideal). Each works once if you lose your phone. They won't be shown again."),
      list, copy, next);
  };
  go.addEventListener("click", submit);
  code.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  code.focus();
}

// The sign-in page
if (document.body.classList.contains("mfa-page")) {
  (async () => {
    const s = await mApi();
    if (s.signed_in) { location.replace("/"); return; }
    if (!s.on) { const box = document.getElementById("mfa-setup"); box.hidden = false; mfaSetup(box, s.required, () => location.replace("/")); return; }
    document.getElementById("mfa-signin").hidden = false;
    const code = document.getElementById("mfa-code"), err = document.getElementById("mfa-err"), go = document.getElementById("mfa-go");
    const submit = async () => {
      go.disabled = true;
      const r = await mApi({ action: "verify", code: code.value.trim() });
      go.disabled = false;
      if (r.ok) location.replace("/");
      else { err.textContent = r.error; code.select(); }
    };
    go.addEventListener("click", submit);
    code.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  })();
}

// Settings card on the dashboard
async function loadMfaCard() {
  const box = document.getElementById("mfa-card");
  if (!box) return;
  const s = await mApi();
  if (s.error) return;
  const parts = [];
  if (s.on) {
    parts.push(mEl("p", "", "✓ On. The dashboard asks for a code from your authenticator app every 12 hours. " + s.recovery_left + " recovery codes left."));
    const row = mEl("div", "data-actions");
    const out = mEl("button", "btn", "Sign out now"); out.type = "button";
    out.addEventListener("click", async () => { await mApi({ action: "signout" }); location.reload(); });
    row.appendChild(out);
    if (!s.required) {
      const off = mEl("button", "btn danger", "Turn off…"); off.type = "button";
      off.addEventListener("click", async () => {
        const c = prompt("To turn sign-in codes off, type a current code from your app:");
        if (!c) return;
        const r = await mApi({ action: "off", code: c });
        if (r.error) alert(r.error); else loadMfaCard();
      });
      row.appendChild(off);
    } else parts.push(mEl("p", "small muted", "This computer is a household hub, so sign-in codes stay on."));
    parts.push(row);
  } else {
    parts.push(mEl("p", "muted", "Off. Anyone using this computer while you're signed in to it can open the dashboard."));
    const on = mEl("button", "btn primary", "Set up sign-in codes"); on.type = "button";
    on.addEventListener("click", () => mfaSetup(box, false, loadMfaCard));
    parts.push(on);
  }
  box.replaceChildren(...parts);
}
// The dashboard: if a session runs out, any API call says so; go to sign-in
if (!document.body.classList.contains("mfa-page")) {
  document.addEventListener("DOMContentLoaded", () => setTimeout(loadMfaCard, 500));
  const of = window.fetch;
  window.fetch = async (...a) => {
    const r = await of(...a);
    if (r.status === 401 && String(a[0]).startsWith("/api/")) {
      const j = await r.clone().json().catch(() => ({}));
      if (j.mfa) location.replace("/mfa.html");
    }
    return r;
  };
}
