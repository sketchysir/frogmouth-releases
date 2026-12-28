<img src="frogmouth.png" width="110" align="right" alt="Frogmouth">

# Frogmouth releases

**See what AI is doing on your computer.** Frogmouth shows which AI apps, tools, browser extensions,
MCP servers and local models you have, and every AI service your computer talks to: where, when and
which program. Free, from Antlia Technologies.

**Why it's free:** everyone deserves to see what AI is doing on their own computer and with their own
data. Frogmouth keeps everything on your computer, asks for no name or email, shows exactly what (if
anything) leaves it, and lets you delete it all with a signed receipt.

## ▶ Try the live demo — no install

See the full dashboard working, with sample data, right in your browser:
**[sketchysir.github.io/frogmouth-releases](https://sketchysir.github.io/frogmouth-releases/)**

It's a safe demo with made-up data, so you can look around before installing anything.

## Download

Newest build, straight from this repo: **[frogmouth-0.28.2.tar.gz](frogmouth-0.28.2.tar.gz)** and its checksum **[frogmouth-0.28.2.tar.gz.sha256](frogmouth-0.28.2.tar.gz.sha256)** — or just use the one-command install below.

Check the download (optional): `sha256sum frogmouth-0.28.2.tar.gz` (Linux), `shasum -a 256 …` (Mac),
`Get-FileHash … -Algorithm SHA256` (Windows) should match the `.sha256` file.

## Install with one command

**Linux and Mac** (Terminal):
```bash
curl -fsSL https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python3 -
```
**Windows** (PowerShell, with Python installed from python.org):
```powershell
irm https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python -
```
It checks Antlia's signature and the download's fingerprint before installing anything, and sends nothing about you. Prefer to read it first? Open `get-frogmouth.py` in this repo, save it, open it in any text editor, then run `python3 get-frogmouth.py`. Run the same command again any time to update.

Start completely fresh (removes Frogmouth, its settings and history, then installs the latest): add `--fresh` at the end, e.g. `curl -fsSL https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python3 - --fresh`. No sudo needed.

To remove it: `frogmouth uninstall` (keeps your history) or `frogmouth uninstall --delete-data`.

## Install by hand

| | Install | Uninstall |
|---|---|---|
| **Linux Mint / Ubuntu** | Download `frogmouth-0.28.2.tar.gz` from this repo, then `tar xzf frogmouth-*.tar.gz && cd frogmouth && ./install.sh` | `./uninstall.sh` (add `--purge` to delete your data) |
| **macOS** | Same as Linux, in Terminal. Needs Python 3.8+ (`xcode-select --install`). | `./uninstall.sh` |
| **Windows 10/11** | Install Python from python.org (tick "Add to PATH"), extract, then `powershell -ExecutionPolicy Bypass -File .\install.ps1` | `uninstall.ps1` (add `-KeepData` to keep it) |

The installer explains the three levels and asks which you want:

- **Standard** (default, no admin): your own programs' AI use, apps, tools, MCP settings, local models.
- **Enhanced** (admin once): adds exact names, every account, and AI calls from VMs and containers.
- **Full inspection**: listed but switched off. Frogmouth never reads prompts or answers.

Move up or back any time from the dashboard or the tray icon. Before uninstalling from Enhanced, go
back to Standard first (tray icon › Back to Standard).

## Your data

Everything stays on your computer. In the dashboard: **Your data** (export, delete, signed PDF
receipts), **What's shared** (where anything goes, with a PDF report), and a **Sharing** indicator.
Sharing with Antlia is optional and off by default.

## Updates

Frogmouth checks this page once a day and installs only releases **signed by Antlia**. In Settings ›
Updates choose **Tell me** (default), **Install** (automatic) or **Off**.

Antlia release key `antlia-2026-12` (Ed25519, public):
`903b36f58a36ff6abd748c8844c4f5be251b84cf46010789572804f9522f7170`

## Feedback and help

Use **Feedback or help** in Frogmouth's tray menu or dashboard: it opens a form here with your version
filled in. Or go straight to [Issues › New](../../issues/new/choose). This page is public, so leave out
your name, email and anything private. No GitHub account? Tell whoever invited you to test.
