# Changelog

What changed in each version of Frogmouth, newest first. Frogmouth was called Porchlight up to v0.5.0.

## 0.28.2 (28 Dec 2026)

### Fixed
- **Chart labels no longer look stretched.** The "AI calls over time" chart is scaled to fill the panel width, which was squashing its text labels sideways. The labels are now drawn as normal text, so they stay crisp at any width.
- **No more sideways shift when scrolling.** Expanding or collapsing a panel changed the page height and made a scrollbar appear/disappear, nudging everything sideways. The scrollbar space is now always reserved, and wide tables scroll inside their own panel.

## 0.28.1 (28 Dec 2026)

### Changed
- **Theme menu is now just Auto / Light / Dark.** The separate "Console" theme is gone — **Dark now *is* the flat, data-dense console look**, so there's no confusing fourth option (especially now that the whole app is one dashboard). Anyone who had "Console" selected is switched to Dark and sees the same look.

## 0.28.0 (28 Dec 2026)

### Changed
- **One dashboard instead of a page per view.** The dashboard is now the single place you look: the overview up top, then **AI activity, Apps and tools, Connectors and Computers folded in as collapsible panels** you expand in place. Click a service, person, country or computer on the dashboard and the right panel opens, filtered to it. The separate AI activity / Apps / Connectors / Computers / Conversations pages are gone — same features, one consistent view. **Settings, Policies & blocks, Reports and Your data** stay as their own pages, so the sidebar is now a short, flat list. On a single computer the Computers panel is hidden; the Conversations panel appears only when Full inspection is on.

## 0.27.1 (25 Dec 2026)

### Fixed
- **"Where AI data went" map no longer has its own inner scrollbar.** The map panel was capped at a short height, so the map, the per-country breakdown and the footnote were crammed into a little scrolling box. The panel now sizes to its contents and shows as one pane.

## 0.27.0 (24 Dec 2026)

### Changed
- **Tidier taskbar / menu-bar menu.** It had grown into one long wall of items. It's now a short top level — a glance at status, then the everyday actions (Open Frogmouth, Household, Scan now, Pause) — with everything else grouped into three submenus: **Updates**, **Manage** (start-at-login, tier, restart, troubleshooting) and **Help** (help & feedback, view log, fix). Nothing was removed; it's just far easier to read.

## 0.26.0 (24 Dec 2026)

### New
- **Read-only "basic usage" link — e.g. for a child.** Share a link that opens a simple, separate page showing only which AI services were used on this computer and roughly how much. It cannot see messages, commands, addresses, the admin dashboard, other computers or any settings, and cannot change anything or turn off protection. This is enforced on the server (the link can only reach one usage endpoint), so it isn't just hidden in the page. Create, replace or turn it off under Settings → Read-only link, or run `frogmouth url --viewer`.
- **Clickable drill-downs on the admin dashboard.** "Top people" jumps to activity by person, and each computer in the fleet table opens that computer's own dashboard. (Services, programs and countries were already clickable.)
- **Quick-nav at the top of Settings** to jump straight to Name, Updates, What it can see, Sign-in codes, Feedback, Preferences, Ports or the Read-only link.

### Changed
- **Settings → Ports is now always visible** (it was a collapsible row that was easy to miss).

## 0.25.0 (24 Dec 2026)

### New
- **Change the ports from Settings.** Frogmouth uses three ports — the dashboard (8765, this computer only), the household hub (8766, on your network) and the Full-inspection proxy (8767). If one clashes with another app, or your firewall only opens certain ports, you can now change each of them under Settings → Ports. Frogmouth checks a new port is free before saving and suggests a spare one if it's taken, and won't let two services share a port. The hub and inspection ports move within a few seconds; the dashboard port moves on the next restart; and when the hub port changes, already-joined computers need a fresh join code (the old one points at the previous port).

## 0.24.3## 0.24.3 (24 Dec 2026)

### Fixed
- **Python 3.8-3.11 compatibility.** One line in the uninstall-command builder used f-string syntax that only parses on Python 3.12+ (a backslash and nested quotes inside the braces). On older Pythons that was a syntax error that broke importing core modules (blocking, verify, report). Rewritten to parse on Python 3.8 and up. The test workflow now actually runs on 3.8 (on a runner that still ships it) and runs each OS's own platform tests, so this can't slip through again.

## 0.24.2## 0.24.2 (24 Dec 2026)

### Changed
- **Theme menu tidied.** Removed the "Random" theme, and renamed "Enterprise (dark console)" to just **Console** so it doesn't look like a different tier — it's appearance only, no change to features. The menu is now Auto / Light / Dark / Console. (Any saved "Random" falls back to Auto.)

## 0.24.1## 0.24.1 (24 Dec 2026)

### Fixed
- The hub Home page was showing **two world maps** (the admin dashboard's own "Where AI data went" map plus the older standalone one). The duplicate standalone map is now hidden on a hub, so Home shows a single map.

## 0.24.0## 0.24.0 (24 Dec 2026)

### New
- **Sidebar redesign.** A workspace card at the top (the logo and the computer/hub name), an icon beside every item, the See / Control / Manage groups with their counts, and **Settings and Help & feedback pinned at the bottom** — the usual shape of an enterprise console.
- **Tidier top bar.** One clean row instead of a wrapped, cluttered block: the page name on the left, and compact controls on the right (the brand moved into the sidebar on wider screens, and the scan line is shorter with the detail on hover).

## 0.23.0 (24 Dec 2026)## 0.23.0 (24 Dec 2026)

### New
- **Admin overview, rebuilt as a security dashboard.** Instead of a table and a long country list with dead space, the hub overview is now a tiled set of panels: an **AI data flow** diagram (program → AI service → country), **AI calls over time**, **by AI company** and **by kind** donuts, **top programs** and **top people** bars, the fleet status table and a compact world map. It's rich even on a single computer, because the charts come from AI activity, not fleet size.
- **Enterprise theme is now a dark security console** (a bit edgy, still clean): deep dark background, cyan-teal accent with a restrained glow, monospace figures, accent-barred alert tiles. Pick "Enterprise (dark console)" under Theme. The scenic and light themes are unchanged.
- **New logo.** A cleaner, geometric frogmouth mark (a night watcher: brow, two eyes, beak) that uses the theme's accent, so it sits right in both the corporate dark console and the consumer themes. Placeholder for now; easy to swap.

## 0.22.0 (24 Dec 2026)## 0.22.0 (24 Dec 2026)

### New
- **Move or back up a hub.** `frogmouth hub-backup` saves the hub's identity, its TLS certificate and the member list, to an encrypted file (AES-256 via openssl, with a passphrase you choose). On a new computer, `frogmouth hub-restore <file>` rebuilds the hub with the SAME certificate fingerprint, so every member reconnects on its own with no re-joining. The backup holds the hub's private key and member tokens, so it's always encrypted; it does not include your AI history or conversations. There's a "Move or back up this hub" foldout on the Computers page with the steps. And if a hub is ever lost with no backup, members still aren't stuck: each can leave and join a fresh hub with a new code.

## 0.21.0 (24 Dec 2026)## 0.21.0 (24 Dec 2026)

### New
- **More connectors.** Added **OpenRouter** (reads credits bought and used, shown as cost in US dollars; needs an OpenRouter management key). For services whose usage isn't a simple key-based API, Connectors now has an honest **"Other services"** section: Azure OpenAI, AWS Bedrock and Google Vertex AI (cloud billing), Microsoft 365 Copilot, GitHub Copilot and Cursor (admin consoles), and Hugging Face, each with a plain note on why it's not one-click and a link straight to the right console. Where any of them exposes a usage URL through a gateway, the existing "Other service or middleman" connector still works. No made-up endpoints: if Frogmouth can't verify an API, it points you to the console instead of guessing.

## 0.20.0 (24 Dec 2026)## 0.20.0 (24 Dec 2026)

### New
- **Admin overview (hub).** On a hub, Home now opens as an enterprise dashboard: alert tiles across the whole fleet (computers, how many need attention, new AI to review, AI services active today, how many are behind on updates), a compact computers status table, and the world map of where your AI data went. The personal "you're in charge" controls fold into a "Personal controls for this computer" section below, so Home reads as an admin console, not a single-PC page.
- **Enterprise theme.** A new flat, neutral look in the Theme menu: no decorative scene, flatter cards, tighter chrome. Keeps the brand accent. Good for a corporate rollout or a shoulder-surf-proof console; the scenic themes are still there for home users.

## 0.19.0 (24 Dec 2026)

### New
- **Add your own AI.** On Policies, under Approved AI only, you can now register a self-hosted model or a third-party service Frogmouth doesn't know, by name and domain (e.g. "Our internal LLM" → llm.mycompany.com, *.myai.io). From then on Frogmouth detects and names it in activity, and you can approve or block it like any built-in service. Add a country and the "Keep AI in these countries" filter covers it too. Your own entries are listed with a Remove, and they're kept on each computer (set them on others from the hub with "Set on other computers").
- **MFA: moving phones and lost codes.** From the dashboard you can now set up a new phone (the old one stops working), and generate a fresh set of recovery codes. Turning sign-in codes off now accepts a recovery code as well as a live app code, so a lost phone no longer means a terminal reset. (The terminal `frogmouth mfa reset` is still there as the last-resort break-glass.)

### Changed
- The browser add-on card now says plainly it's per-computer: install it in each browser on each machine you run Frogmouth on; it pairs with that machine only and nothing syncs between them.

## 0.18.2 (23 Dec 2026)

### Fixed
- **"What's recorded on this PC" no longer contradicts itself when Full is on.** It used to say "never what's typed, said or uploaded" and then, right after, that Full records prompts and answers. Now, with Full on, it says plainly that this account's prompts and answers to AI sites are recorded on this computer (masked), and that other typing and non-AI sites are not. With Full off it still says nothing you type is recorded. The Home footer, the level descriptions and the browser add-on wording were corrected to match.

## 0.18.1 (23 Dec 2026)

### Changed
- **Left menu now nests and collapses.** The pages sit indented under their heading (See / Control / Manage), and you can click a heading to fold that group away. Your choice is remembered. On phones the menu stays the same top strip.

## 0.18.0 (23 Dec 2026)

### New
- **By person, and per-account drill-down.** AI activity has a new **By person** view that groups calls by login account (so Jake's profile and Jane's are told apart, fully once the Medium sensor is on). Click a person to see the AI services and programs they used, which countries their data went to, a flag for new or middleman services, and what was said. Click a service or a country to see **which people** sent data there.
- **Name your accounts.** Give a login account a friendly name (e.g. "jake" → "Jake") so views and reports read in plain names. Set it from the person panel.
- **Connector usage wheel.** The Connectors page leads with a donut you can flip between **cost, tokens or requests**, broken down by **service, model or person**, as value or %. Click a slice (or a legend row) to drill the tables below down to just that. Replaces the wall of rows.
- **Name this computer (and the hub).** Settings now lets you give this computer a friendly name instead of its system one (e.g. DESKTOP-7KQ9F2 → "Study PC"). On the hub, it's the name the other computers see. Shows everywhere and in reports.
- **Clearer left menu.** Grouped into **See** (what AI is doing), **Control** (allow, block, lock down, update) and **Manage** (your data and setup), each with a one-line hint. Connectors moved under See; Computers moved under Control.

## 0.17.0 (23 Dec 2026)

### New
- **Costs in dollars.** Connectors fetch what each company bills, per day and model: Claude (Anthropic's Cost report, which gives cents, shown in dollars), OpenAI (Costs) and Grok (xAI usage measured in USD). Shown in US dollars as billed, and in your own currency too if you pick one (AUD, NZD, GBP, EUR and more). The rate is fetched once a day from frankfurter.dev (central-bank rates) and is a guide only. Connections you already had start fetching cost too.
- **Clean tables on every list page.** AI activity, the browser tabs list, Conversations, Apps and tools (AI services, MCP tools, local models, extensions, apps), Computers, Connectors, Reports and What's in effect are now tables. Pick your columns with **Columns ▾** (remembered per table), click a heading to sort, click a row for its details, and actions stay pinned to the right edge.
- **Connectors, redone.** One row per connected service with its 7-day totals (requests, tokens, cost, people), then one Usage and cost table and one Activity table across all of them, with a filter by service.
- AI activity opens on the new **Table** view; Timeline, By provider, By source, Map and World are still there.

### Fixed
- In Connectors, the numbers sat one column off from their headings, and the Requests column looked empty for Claude (Anthropic doesn't report requests). Numbers now line up and get thousands separators.

## 0.16.1 (23 Dec 2026)

### Fixed
- **"Update not installed: HTTP Error 404".** Each release removed the previous package from GitHub, but GitHub caches the version list for a few minutes, so a computer could be told about a version whose file had just gone. Now the last few versions stay available, Frogmouth reads the version list fresh (skipping GitHub's cache), and if a download ever comes back missing it looks again and installs the newest signed version instead of failing. The same goes for every way of updating: the dashboard, the taskbar on Linux, Mac and Windows, `frogmouth update`, the hub, the one-line installer and the sensor's self-update.

## 0.16.0 (23 Dec 2026)

### New
- **What's new and Events are buttons at the top**, each with a count of what you haven't seen. What's new is about the app: a short summary of what changed since the version you had, the headline features each with Take me there, and a link to every change in detail. Events is about your computers: new AI waiting for your OK, blocked attempts, big uploads, AI seen for the first time, jobs from the hub, and setting changes (grouped into one line), each with where to act.
- **Home is uncluttered**: the big What's new card and change list are gone from it.

## 0.15.3 (23 Dec 2026)

### New
- **What's changed, between any two versions.** After an update, Home lists every change since the version you had (New, Fixed or Changed, one line each). Under Updates, pick any From and To version to see the summary (how many new, fixed and changed) and click any line for the detail. Same in the online demo.

## 0.15.2 (23 Dec 2026)

### Changed
- **The online demo always matches the real dashboard.** Every release rebuilds the demo from the same code (same screens, sample data) and checks afterwards that the demo on GitHub is exactly this version and commit; if not, the release isn't finished. A test also fails the release if a screen has no sample data in the demo. The demo's banner shows which version it is.

## 0.15.1 (23 Dec 2026)

### Fixed
- **The taskbar said "up to date" when it wasn't.** Frogmouth only looked for new versions once a day and showed the old result without saying when it last looked. It now checks every 3 hours, always says when it last checked ("up to date (checked 20 min ago)"), and if it hasn't checked lately says so instead of claiming it's current.
- **A new version now pops up on your desktop** the moment Frogmouth finds it (once per version): "Frogmouth v0.15.1 is out", with how to install it, or that it's installing if updates are automatic.

## 0.15.0 (23 Dec 2026)

### New
- **25 languages** (language dropdown at the top, next to the theme): Arabic, Chinese (Simplified and Traditional), Czech, Dutch, Filipino, French, German, Greek, Hebrew, Hindi, Indonesian, Italian, Japanese, Korean, Malay, Polish, Portuguese, Russian, Spanish, Swedish, Thai, Turkish, Ukrainian and Vietnamese, plus English (Australian). It starts in your computer's language if Frogmouth has it. This first pass covers the menu, headings, buttons, labels and statuses (270 phrases); longer explanations stay in English for now and follow in batches. Translations are by machine: use Feedback if anything reads oddly.

## 0.14.0 (23 Dec 2026)

### New
- **What's in effect** (top of Policies and blocks): one table of the rules running on this computer, or on a hub every computer in the household: each policy, lockdowns, your Allow/Warn/Block choices, Full, sign-in codes and updates. Changes waiting to reach a computer are shown on its row.
- **Set policies on other computers from the hub.** Every policy card has Set on other computers: tick the computers, then Turn on or Turn off for these. You see the list and what will happen before anything is sent; each computer applies it on its next sync (if it accepts hub changes) and logs it in its Change history. Each computer can still be tuned on its own.
- **Connectors** (new page under Manage): link the hub to AI companies' admin APIs, read-only, to see their side: Claude (usage by model and key; Claude Code per person: sessions, commits, pull requests, lines), OpenAI (usage by model; audit log of who did what), Grok/xAI (billing and usage), DeepSeek (balance only: that's all it offers), or any other service or middleman with a JSON usage address. Choose Usage, Activity or both for each. Chats need enterprise compliance APIs and are shown as not available yet, rather than pretending. Gemini has no simple usage API (it's Google Cloud billing), so it says so. Admin keys stay on the hub in a file only your account can read, are never shown again, and are only used to read; removing a connector deletes its key. Fetches every 6 hours, or Fetch now.
- **Adding a computer is 3 numbered steps**: install (with the command for Mac/Linux and Windows), join (short code on the same network, or paste the join line), and check it appears. The other-networks address moved under Advanced.
- **Every action looks like a button and says what it does**, including Stop being the hub, Remove from household, Leave household and Delete all receipts (red outline when it removes or stops something), each with a plain line about what will happen.
- Reports moved under See.

## 0.13.0 (23 Dec 2026)

### New
- **Reports** (new page under Manage): who used AI, when and where, by app, browser, website tab, AI company, country, account, computer, day or hour; for today, 7 or 30 days, or dates you pick; on this computer or, on a hub, the computers you tick; everything, blocked only or not reviewed only; one AI company or all. See it on screen (click any name to see its story and act on it), or download it as CSV (opens in Excel), PDF, or a standalone web page to email or print. Names, counts and sizes only, never prompts or answers.
- **The red, amber and green chips on Home are buttons.** Each shows how many, filters the list to just those, says what it means and takes you where to act: Policies and blocks, or Review them. Click again to show everything.

## 0.12.1 (23 Dec 2026)

### Fixed
- **Automatic and taskbar updates on Linux stopped half way.** The installer ran inside Frogmouth's own service, so restarting the service stopped the installer too: the app's files were new, but the taskbar icon kept running the old version and the final self-check never ran. That's why an old sensor never got its update prompt. The installer now moves out of the service first, and updates unpack in your own folder. This fixes the update you're installing now as well.
- **Every part comes along with an update**: the taskbar icon restarts on the new version; an old network sensor is updated when you run the installer at the keyboard, or the taskbar icon asks for your password once; after that the sensor updates itself; the browser add-on reloads itself with the new version.
- Computers said "Update this hub first, then it passes the update on" for a computer that's behind. Each computer fetches signed updates itself now, so it says what will actually happen: it updates itself within a day if set to automatic, or use Actions › Update Frogmouth now.
- More room for each computer's name and parts on the Computers page.

## 0.12.0 (23 Dec 2026)

### New
- **Updates say exactly what's happening.** A table of each part on this computer (Frogmouth, network sensor, browser add-on): the version here, whether it's current, and how it updates. The update choice spells out what it will do ("Tell me", "Install it", "Don't check"), and Check now says whether it will install.
- **On a hub, Updates names the other computers**: which are out of date (from what version to what), which sensors need a password there, which are off, with one button to update the ones behind.
- **Computers tab shows every part per computer**: Frogmouth, the sensor (running, installed, self-updating), the browser add-on, and whether it accepts hub jobs.
- **Actions per computer**: Update, Restart, Update the sensor, Scan, Uninstall (you type the computer's name to confirm). Tick several for Update, Restart or Update sensors at once. Before anything is sent, you see the list of computers and exactly what will happen on each.
- **Updating from the taskbar finishes the sensor too.** After Frogmouth updates, or when the hub asks, the taskbar icon shows your computer's own password box once to bring an old sensor up to date. After that the sensor updates itself.

### Fixed
- A new command broke `frogmouth version` (caught by the tests before release).

## 0.11.2 (23 Dec 2026)

### New
- **The sensor updates itself on Windows too.** Its scheduled task now runs a small loop that starts the new version after a signed self-update. (Reinstall the sensor once to switch it on.)
- **The sensor's own update status** shows under What Frogmouth can see: up to date and self-updating, or why its last check didn't work.
- Releases are only published when every test passes (tools/release.sh).

## 0.11.1 (23 Dec 2026)

### New
- **The network sensor updates itself (Linux and macOS).** It runs as admin, so your own Frogmouth can't change it (on purpose). Now it checks for signed releases itself every 6 hours: Antlia's signature and the checksum must match, only its own code is unpacked (no links, nothing outside its folder), the old copy is kept once, and it restarts into the new version. No password.
- One catch: a sensor from before this version doesn't know how, so reinstall it once (Update the sensor, or `sudo ~/.local/share/frogmouth-app/install-sensor.sh`). From then on it keeps up by itself. Windows sensors still update with Update the sensor for now.

## 0.11.0 (23 Dec 2026)

### New
- **Update the computers you pick (hub).** Tick computers, or use Select: All / Out of date, then **Update selected**. Each installs the signed update on its next sync (about a minute), even if automatic hub updates are off there, as long as it lets the hub run jobs. Each row shows the job: sent, done or refused.
- **Sensor version, explained.** Shows the version that's running and the version installed on disk, and says why it's out of date (for example: newer files installed but the old sensor never restarted). A sensor that isn't running now counts too. Update the sensor fixes each case.
- **Theme dropdown** (Auto, Light, Dark, Random) instead of clicking through.
- **Online demo** (tools/build_demo.py): the real dashboard with made-up sample data, labelled DEMO, nothing installed.

### Fixed
- **Links that did nothing.** A link to the place you were already on (several What's new cards, some buttons) didn't respond. All in-page links now always go where they say.
- **Hub showed "Full is on" and old sensors for every computer.** Computers' true/false settings were stored as text, so "False" read as yes. Fixed, including values already stored.
- The hub's own row uses the name you gave this computer.
- **Update the sensor did nothing on Linux** ("no new privileges" in the terminal). Frogmouth's background service is locked down so it can never gain admin rights, and the password prompt it started inherited that. The prompt now opens from your desktop session instead; the service stays locked down.

## 0.10.0 (23 Dec 2026)

### New
- **Make a rule from anything you click.** Open any AI company and pick Block, Allow or Warn me, then where: everywhere on this computer, one browser, one app, or one website's tabs (with the browser add-on). Blocks stop only that AI; the browser and other websites keep working.
- **Policies** (Policies and blocks page): Ask before any new AI (desktop warning plus Allow/Block on Home), Approved AI only, No middlemen, Keep AI in these countries, No AI in a browser. One switch each, all undoable.
- **Change history**: who changed a rule, policy or sign-in setting, on which computer, when, and how (dashboard or terminal). A household hub sees its computers' changes too.
- **Sign-in codes (MFA)** for the dashboard with any authenticator app: scan a QR code, keep 8 one-use recovery codes. Required on a household hub, optional elsewhere. Sessions last 12 hours; wrong codes lock sign-in for a while. Lost your phone? `frogmouth mfa reset` on that computer.
- **Feedback box** in Settings, sent on GitHub; each note is also kept on your computer.

## 0.9.1 (23 Dec 2026)

### Fixed
- **Version mismatch with the Medium sensor.** When the sensor is older than Frogmouth, Home and What Frogmouth can see show **Update the sensor**: one click, your password once (the sensor is admin-owned, so it can't update itself). You also get a notice after an update, and `frogmouth update-sensor` does it from a terminal.
- **The menu disappeared on mid-size windows** when the header wrapped onto two lines. It now always sits below the header, and wraps instead of scrolling sideways.

## 0.9.0 (23 Dec 2026)

### New
- **Click anything, see its story.** Click a program, browser, browser tab, AI company or country, on Home, AI activity, Conversations or the world map, and a panel opens: who, what it talked to (each one clickable, with Back), when today hour by hour, how much was sent, why, and what was said if Full is on.
- **Blast radius.** Each panel starts with what's exposed: data sent, files uploaded, passwords or keys flagged, the addresses, IP addresses and countries reached, and AI tools that can read files or run commands. Rated High, Medium or Low, with the reasons.
- **AI lockdown.** From any panel: lock down an AI company everywhere, all AI in one app, all AI sites in one browser, one AI company in one app, AI started from one website's tabs (with the browser add-on), or AI companies based in one country. Only AI is blocked; the browser and every other site keep working. No admin rights (a Mac asks for its password once). Each lockdown shows how many attempts it refused, and Undo is one click. All lockdowns are listed under Blocks and lockdowns; `frogmouth lockdown clear` turns them all off, and uninstalling does too.
- **Menu down the side** on wider screens, grouped into See, Control and Manage with counts. Phones keep a compact menu at the top.

## 0.8.1 (23 Dec 2026)

### Changed
- A Frogmouth page left open in your browser reloads itself after an update, so you see the new version (and What's new) without clicking anything.

## 0.8.0 (23 Dec 2026)

### New
- **What's new, as features.** After an update, the home page shows what you can now do (not a list of every change), each with a button straight to it. Settings › Updates keeps the highlights, with every change one click away.
- **AI exposure report.** A one-page PDF from the home page: what used AI this week, which companies and countries, what's flagged and what's blocked. No prompts, no names, no keys.
- **Computers at a glance.** On a household hub, each computer shows red, amber or green with the reason ("not heard from lately", "out of date", "Full is on"). The Household tab is now called Computers, and Overview is now Home.

### Fixed
- **"bad token" after a reinstall.** An older copy could keep running with the old link. Installs now stop stray copies, the repair never starts a second one, and an out-of-date link explains itself (or the old copy steps aside) instead of showing an error.
- Full answers apps straight away; working out which program made a call no longer holds it up.

## 0.7.6 (23 Dec 2026)

### Fixed
- **Mac: "Info.plist: Permission denied"** when an earlier sudo install left the menu bar app or its startup files owned by the admin account. Those are now moved aside or recreated too, with no password needed.

## 0.7.5 (23 Dec 2026)

### New
- **Fresh install in one command:** add `--fresh` to the one-line installer. It switches Full off, removes Frogmouth with its settings and history, and installs the latest version.

### Changed
- **No sudo, ever, for installing or updating.** If an earlier install run with sudo left admin-owned files, Frogmouth now moves them out of the way (which needs no password) and carries on, instead of stopping. Only Medium asks for an admin password, once, because it watches every account on the computer.

## 0.7.4 (23 Dec 2026)

### Fixed
- **"Permission denied" during install or update.** If an earlier install was run with sudo, some files belong to the admin account and can't be replaced. The installer now spots that before changing anything and gives you the one command that fixes it, instead of a wall of errors. It also refuses to run under sudo.

## 0.7.3 (23 Dec 2026)

### Fixed
- **Macs with Python from python.org** couldn't install or check for updates ("CERTIFICATE_VERIFY_FAILED"), because that Python has no certificates until you run its "Install Certificates" step. Frogmouth now uses the Mac's own built-in certificates instead, with the same full checks. Full uses them too.

## 0.7.2 (23 Dec 2026)

### Fixed
- **Frogmouth looks after itself.** If the background watcher stops, the icon restarts it on its own, on Linux, Mac and Windows. Only if that fails twice does it tell you, with the reason.
- **On a Mac, an update could leave the watcher stuck** ("Not running", launchd exit 78). Frogmouth now reloads it from scratch, and if macOS still won't start it, starts it directly and tells you which setting to check.
- Opening Frogmouth when it's stopped starts it first, instead of doing nothing.
- When an update check couldn't reach GitHub, it said "No new version yet". It now says "Couldn't check. Are you online?".

### New
- **Fix Frogmouth…** in the icon's menu, and `frogmouth doctor`: checks the watcher, start-at-login, the icon and updates, fixes what's wrong, and shows what it found.
- **Start / Restart and Check for updates do the lot**: restart anything that's stopped, then check for a newer signed version. Every install and update ends with the same check, so it confirms it's running.
- **Check for updates installs straight away** when the update is signed by Antlia (no extra question), then restarts everything. An unsigned file in Downloads still asks first.
- Every start also checks for updates straight away, not only once a day.

## 0.7.1 (23 Dec 2026)

### Fixed
- Full's inspector used the same port as a household hub (8766), so switching Full on at a hub would have broken AI sites. It now uses 8767.

## 0.7.0 (23 Dec 2026)

### New
- **Three levels you can actually use: Basic, Medium and Full** (Standard and Enhanced are now Basic and Medium).
- **Full: read what's said to AI.** Switch it on in Conversations, after a plain explanation and a tick-box. It records your prompts, the answers, the model, which program sent it, and the names and sizes of uploaded files. Only AI sites go through it; every other site goes straight out as before. The certificate it uses is made on your computer and can't be used for any other site, even if someone stole its key. Passwords, keys, card numbers and private keys are masked before saving, and you get a warning if one was sent. Kept on this computer only, never sent to a household hub, deleted after 7 days (your choice, 1 to 90). Apps that refuse inspection are spotted and let through untouched. One click turns it all off and puts your old settings back; uninstalling does too.
- **Browser add-on.** Which tab and site is talking to AI, and how much was pasted or uploaded (sizes and file names, never what you type). Chrome, Brave, Edge and Firefox. Pair it with the code in Settings.
- **Big upload warnings.** A desktop warning when something sends more than 5 MB (your choice) to an AI service.
- `frogmouth full [status|off|delete]`.

### Changed
- Anyone who logs on is told if Full is on. The home page goes red if a password, key or card number was sent to AI today.

## 0.6.10 (23 Dec 2026)

### New
- **Red, amber, green.** The home page colour-codes every program and AI service from your own choices. Red: something reached a service you blocked. Amber: you haven't reviewed it yet, or it's set to Warn. Green: you've allowed it. The headline line goes red, amber or green to match, worst first.
- **Install with one command, straight from GitHub.** `curl -fsSL https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python3 -` (Linux and Mac), or `irm …/get-frogmouth.py | python -` on Windows. It checks Antlia's signature and the file's fingerprint before installing anything. Run it again to update.

### Changed
- Updates now come from the files on the releases repo's main branch. Older copies' address is still tried as a fallback.

## 0.6.9 (23 Dec 2026)

### New
- **1, 2, 3 when someone logs on.** Whenever someone logs on to a computer running Frogmouth, a pop-up says in three steps what's being recorded, where it goes (only this PC, or a household hub) and how to see, change or delete it. The same three steps sit at the top of the home page, and `frogmouth onthispc` prints them.
- **"What this means for you" on every switch.** Updates, Sharing and the level each say what they do, what they mean for your data, and how to back out.
- **You're in charge.** A panel on the home page with a button for each thing you can change at any time: level up or down, sharing, automatic updates, see, export or delete your data, and uninstall.
- **`frogmouth uninstall`.** Works from anywhere, asks first, and keeps your history unless you add `--delete-data`. The uninstaller now installs with the app, so you don't need the original download folder.

## 0.6.8 (23 Dec 2026)

### Changed
- **Check for updates is quieter.** When there's nothing new, you get a quick pop-up in the corner ("Frogmouth v0.6.8 · You're up to date.") instead of a box you have to click away. The wording is one short line.

## 0.6.7 (23 Dec 2026)

### Changed
- **Easier to find things.** The dashboard is now split into tabs (Overview, AI activity, Apps and tools, Blocks, Your data, Household, Settings) instead of one long scroll. Each tab shows a count.
- **New home page.** One line tells you if anything needs a look. Below it: Updates, Sharing and what Frogmouth can see, each with its switch or Change button right there. Then today in three numbers and a plain list of what used AI ("VS Code talked to DeepSeek, GitHub Copilot · 26 calls"). Tap any of it to see the detail.

### New
- **Update automatically, from the right-click menu.** A tick-box in the tray (Linux and Windows) and the menu bar (Mac). Ticked: signed updates install by themselves. Unticked: Frogmouth tells you and you choose. Also a switch on the home page, and `frogmouth updates auto|notify|off`.

## 0.6.6 (23 Dec 2026)

### Fixed
- **"Up to date" when it couldn't check.** If the releases page couldn't be reached, or had no releases yet, Check for updates said you were up to date. It now says what actually happened ("Couldn't find any releases on Frogmouth's releases page yet", or "Couldn't reach…"), in the tray, the menu bar, the dashboard and `frogmouth update`.

## 0.6.5 (23 Dec 2026)

### New
- **World view.** A map of where your AI data goes: lines from you to the countries the AI companies are based in, thicker for more use, with a one-line summary ("Most went to companies based in USA 63%, China 17%, France 11%") and a bar by country. Click a country to see just its calls in the timeline. The map is drawn inside Frogmouth: no map service, nothing loaded from the internet.

## 0.6.4 (23 Dec 2026)

### New
- **Scenes.** A moonlit bush night in Dark mode and a gum-tree dawn in Light mode, across the top of the dashboard, drawn so they stay sharp at any size.
- **Random mode.** The theme button now goes Auto › Light › Dark › Random. Random picks a scene (night, dawn, dusk or summer storm), light or dark, and an accent colour each time you open it.
- **Check for updates from the tray.** Right-click the frogmouth (menu bar on a Mac) › **Check for updates…** looks at Frogmouth's releases page, shows what's new and installs a signed release when you say yes. `frogmouth update` does the same in a terminal. A downloaded file still works too.

## 0.6.3 (23 Dec 2026)

### New
- **Feedback and help.** A Feedback button in the dashboard and the tray menu opens a form on Frogmouth's public GitHub page (something's wrong, an idea, or help), with your version and system already filled in. You see everything before sending, and nothing private is added.
- **What's shared** now says plainly that GitHub counts downloads of the update note, and that Antlia only ever sees that total.

## 0.6.2 (23 Dec 2026)

### Fixed
- **No more mystery lookups.** Frogmouth checks AI services' addresses every 10 minutes so it can recognise them, and the network sensor was reporting those checks as "unknown program looked up mistral.ai, kimi.moonshot.cn…". They're now ignored, and the ones already recorded are cleaned up once on start.
- **Readable names when apps hide their connections:** "Brave or Discord (can't tell which)" instead of a long list including system helpers.

### New
- **Who is this?** Every AI service now says who runs it and where the company is based (for example Mistral: Mistral AI, France; Kimi: Moonshot AI, China), next to the call and in Why did this happen.
- **Versions everywhere.** The dashboard shows this computer's version and whether an update is waiting; the tray menu says "up to date" or "vX available". A hub lists every computer's version, level and sensor version, flags any that are behind, and says how each will catch up.

## 0.6.1 (23 Dec 2026)

### New
- **Timeline by day.** AI activity is grouped into days (Today, Yesterday, then dates), each with an hour-by-hour strip coloured by where the data went. Tap a day to open it.
- **Pick your time zone.** Show times in this computer's time, UTC, or any UTC offset (half-hour zones included). Remembered in your browser.
- **Map view.** A picture of what touches what: which program, VM or container used which AI service, and where the data ends up (this PC, your network, your organisation's cloud, an AI company, a middleman, or a tracing service). Click any name to see just that in the timeline. On a phone it shows as stacked bars.
- **Why did this happen?** Every call now explains itself in plain English: which program, VM or browser made it, what started that program, likely reasons if you never went to the site (a page loading it in the background, a browser extension, link preloading), whether it's in your browser history, and when Frogmouth first saw that service. Services seen for the first time get a **new** badge.

## 0.6.0 (23 Dec 2026)

**One-time manual install:** Porchlight's tray "Install update" can't install this version because the name changed. Install it once with `./install.sh` (or `install.ps1` on Windows); it moves your Porchlight history, choices and household across, and offers to replace an Enhanced sensor.

### New
- **New name: Frogmouth.** After the tawny frogmouth, which sits still and watches all night. New icon to match. Household join codes now start with `FM1.`; old `PL1.` codes still work.
- **Signed updates from GitHub.** Frogmouth checks Antlia's public releases page once a day and shows what's new. It installs a release only if its signature checks out against Antlia's key, and the download matches the signed checksum and size. Settings › Updates: show me (default), install by itself, or off. A check sends nothing about you or your computer.
- **Your data.** See what Frogmouth keeps and where, export it all, rename this computer, and delete history, choices or everything. Each deletion gives you a signed PDF receipt of what was deleted, with no name or email on it.
- **What's shared.** A PDF report of exactly what has left this computer: nothing, or what went to your household hub.
- **Household members can erase themselves** from the hub, with a receipt, and leaving a household offers it.
- **Opt-in sharing with Antlia (preview).** Choose what you'd share: nothing (default), an install ping, usage counts, or tester detail. See exactly what would be sent. Nothing is sent yet; this turns on when Antlia's collector is ready.
- **Changelog** in the app (Settings › Updates › What's new).

## 0.5.0 (23 Dec 2026)
- Three levels of what it can see: **Standard** (no admin), **Enhanced** (the network sensor, admin once) and **Full inspection** (listed, switched off, no way to turn it on).
- Installers explain the levels and ask which one, only when run at the keyboard.
- Move up to Enhanced or back from the dashboard, the tray or `upgrade` / `downgrade`; your system asks for the password, never the app.
- `rights` command prints what each level sees.

## 0.4.0 (14 Dec 2026)
- Network sensor on **macOS** (tcpdump on pktap, names the program per packet) and **Windows 11** (raw sockets, SYSTEM task).
- **Windows 11 version**: tray icon, Start menu, start at sign-in, PowerShell installers.
- Hub across networks: one-line join codes with the hub's fingerprint, public address setting, Tailscale detection, HTTP proxy / ZTNA support, lockout after wrong codes, hub-only mode and a Docker image.

## 0.3.0 (13 Dec 2026)
- AI activity across 78 providers with categories, purposes and evidence; QUIC calls; self-hosted AI found by fingerprint on private networks.
- Linux network sensor: exact names, VMs and containers, plain-HTTP model and endpoint, never prompts.
- Timeline / by provider / by source views; OCSF export for SIEMs.

## 0.2.0
- Live calls with what, where and the command used; local model calls; start-at-login switches.

## 0.1.0 to 0.1.9
- First build for Linux Mint; middleman AI sites; tray icon and self-update; household hub with pairing, sync and updates; detail panels with masking; troubleshooting resets; useful Block; MCP tools and what they connect to; hub jobs; macOS; light and dark themes; quit and start.
