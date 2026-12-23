#!/usr/bin/env python3
"""Install or update Frogmouth straight from Antlia's GitHub releases page.

    Linux and Mac:   curl -fsSL https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python3 -
    Windows:         irm https://raw.githubusercontent.com/sketchysir/frogmouth-releases/main/get-frogmouth.py | python -

What it does, in order (read it first if you like; it's short):
  1. Downloads latest.json from the releases page over HTTPS.
  2. Checks Antlia's signature on it with the public key written into this file. A bad signature stops here.
  3. Downloads the package it names and checks its size and SHA-256 fingerprint match the signed note.
  4. Unpacks it into a temporary folder and runs the normal installer (install.sh, install-mac.sh
     or install.ps1), which asks you which level you want. Nothing else is downloaded or run.
It sends nothing about you or this computer. Options: --tier standard|enhanced, --version-only, and
--fresh, which first removes Frogmouth completely (settings and history included) and then installs
the latest version:  curl -fsSL …/get-frogmouth.py | python3 - --fresh
"""
import hashlib
import json
import os
import platform
import shutil
import ssl
import subprocess
import sys
import tarfile
import time
import tempfile
import urllib.error
import urllib.request

REPO = "sketchysir/frogmouth-releases"
KEYS = {"antlia-2026-12": "903b36f58a36ff6abd748c8844c4f5be251b84cf46010789572804f9522f7170"}
MANIFEST_URL = "https://raw.githubusercontent.com/" + REPO + "/main/latest.json"
MAX_MANIFEST = 256 * 1024
MAX_PACKAGE = 64 * 1024 * 1024

# ---- Ed25519 signature check (RFC 8032), the same code Frogmouth itself uses ----
p = 2 ** 255 - 19
L = 2 ** 252 + 27742317777372353535851937790883648493
d = -121665 * pow(121666, p - 2, p) % p
_SQRT_M1 = pow(2, (p - 1) // 4, p)


def _sha512(m):
    return hashlib.sha512(m).digest()


def _add(P, Q):
    A, B = (P[1] - P[0]) * (Q[1] - Q[0]) % p, (P[1] + P[0]) * (Q[1] + Q[0]) % p
    C, D = 2 * P[3] * Q[3] * d % p, 2 * P[2] * Q[2] % p
    E, F, G, H = B - A, D - C, D + C, B + A
    return (E * F % p, G * H % p, F * G % p, E * H % p)


def _mul(s, P):
    Q = (0, 1, 1, 0)
    while s > 0:
        if s & 1:
            Q = _add(Q, P)
        P = _add(P, P)
        s >>= 1
    return Q


def _equal(P, Q):
    return (P[0] * Q[2] - Q[0] * P[2]) % p == 0 and (P[1] * Q[2] - Q[1] * P[2]) % p == 0


def _recover_x(y, sign):
    if y >= p:
        return None
    x2 = (y * y - 1) * pow(d * y * y + 1, p - 2, p)
    if x2 == 0:
        return None if sign else 0
    x = pow(x2, (p + 3) // 8, p)
    if (x * x - x2) % p != 0:
        x = x * _SQRT_M1 % p
    if (x * x - x2) % p != 0:
        return None
    if (x & 1) != sign:
        x = p - x
    return x


_gy = 4 * pow(5, p - 2, p) % p
_gx = _recover_x(_gy, 0)
G = (_gx, _gy, 1, _gx * _gy % p)


def _compress(P):
    zinv = pow(P[2], p - 2, p)
    x, y = P[0] * zinv % p, P[1] * zinv % p
    return int.to_bytes(y | ((x & 1) << 255), 32, "little")


def _decompress(s):
    if len(s) != 32:
        return None
    y = int.from_bytes(s, "little")
    sign = y >> 255
    y &= (1 << 255) - 1
    x = _recover_x(y, sign)
    return None if x is None else (x, y, 1, x * y % p)


def _expand(secret):
    if len(secret) != 32:
        raise ValueError("bad private key length")
    h = _sha512(secret)
    a = int.from_bytes(h[:32], "little")
    a &= (1 << 254) - 8
    a |= 1 << 254
    return a, h[32:]


def public_key(secret):
    a, _ = _expand(secret)
    return _compress(_mul(a, G))


def sign(secret, msg):
    a, prefix = _expand(secret)
    A = _compress(_mul(a, G))
    r = int.from_bytes(_sha512(prefix + msg), "little") % L
    Rs = _compress(_mul(r, G))
    h = int.from_bytes(_sha512(Rs + A + msg), "little") % L
    s = (r + h * a) % L
    return Rs + int.to_bytes(s, 32, "little")


def verify(public, msg, signature):
    """True only for a valid signature by this public key."""
    if len(public) != 32 or len(signature) != 64:
        return False
    A = _decompress(public)
    if not A:
        return False
    Rs = signature[:32]
    R = _decompress(Rs)
    if not R:
        return False
    s = int.from_bytes(signature[32:], "little")
    if s >= L:
        return False
    h = int.from_bytes(_sha512(Rs + public + msg), "little") % L
    return _equal(_mul(s, G), _add(R, _mul(h, A)))
# ---- end of Ed25519 ----


def canonical(manifest):
    return json.dumps(manifest, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()


def verify_signed(doc):
    """The manifest if Antlia's signature on it checks out, else None."""
    try:
        m, key_id, sig = doc["manifest"], doc["key"], bytes.fromhex(doc["sig"])
        pub = bytes.fromhex(KEYS[key_id])
    except (KeyError, TypeError, ValueError):
        return None
    if not isinstance(m, dict) or m.get("product") != "frogmouth":
        return None
    return m if verify(pub, canonical(m), sig) else None


class _HTTPSOnly(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise urllib.error.HTTPError(newurl, code, "refusing a non-HTTPS redirect", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def system_tls_context():
    """A TLS context that trusts this computer's own certificates. Python from python.org on a Mac
    ships without any until you run its "Install Certificates" step, so fall back to the Mac's
    built-in root certificates (still full verification, just a different list of who to trust)."""
    ctx = ssl.create_default_context()
    if sys.platform != "darwin":
        return ctx
    if ctx.cert_store_stats().get("x509_ca", 0) == 0:
        try:
            import certifi   # if it happens to be installed
            ctx.load_verify_locations(certifi.where())
            return ctx
        except ImportError:
            pass
        pem = ""
        for kc in ("/System/Library/Keychains/SystemRootCertificates.keychain", "/Library/Keychains/System.keychain"):
            try:
                pem += subprocess.run(["/usr/bin/security", "find-certificate", "-a", "-p", kc],
                                      capture_output=True, text=True, timeout=20).stdout
            except (OSError, subprocess.SubprocessError):
                pass
        if pem:
            ctx.load_verify_locations(cadata=pem)
    return ctx


def https_fetch(url, limit):
    if not url.startswith("https://"):
        raise ValueError("only HTTPS downloads are allowed")
    opener = urllib.request.build_opener(_HTTPSOnly, urllib.request.HTTPSHandler(context=system_tls_context()))
    req = urllib.request.Request(url, headers={"User-Agent": "get-frogmouth"})
    with opener.open(req, timeout=60) as r:
        data = r.read(limit + 1)
    if len(data) > limit:
        raise ValueError("download is bigger than expected")
    return data


def fetch_release(fetch=https_fetch, _again=True):
    """Download and check the latest release. Returns (manifest, package bytes) or raises."""
    try:
        # GitHub caches the file briefly; a unique query string gets the current one
        doc = json.loads(fetch(MANIFEST_URL + "?t=" + str(int(time.time())), MAX_MANIFEST))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise SystemExit("No Frogmouth release has been published yet. Try again later.")
        raise
    m = verify_signed(doc)
    if not m:
        raise SystemExit("STOPPED: the release note's signature didn't check out. Nothing was installed.")
    url = m.get("url") or ""
    if not url.startswith(("https://raw.githubusercontent.com/" + REPO + "/", "https://github.com/" + REPO + "/")):
        raise SystemExit("STOPPED: the release points somewhere other than Antlia's releases page.")
    try:
        data = fetch(url, MAX_PACKAGE)
    except urllib.error.HTTPError as e:
        if e.code == 404 and _again:   # a newer release replaced it a moment ago: look once more
            time.sleep(3)
            return fetch_release(fetch, _again=False)
        raise
    if len(data) != m["size"] or hashlib.sha256(data).hexdigest() != m["sha256"]:
        raise SystemExit("STOPPED: the download doesn't match Antlia's signed fingerprint. Nothing was installed.")
    return m, data


def unpack(data, work):
    pkg = os.path.join(work, "frogmouth.tar.gz")
    with open(pkg, "wb") as f:
        f.write(data)
    with tarfile.open(pkg, "r:gz") as tf:
        for mem in tf.getmembers():
            name = os.path.normpath(mem.name)
            if name.startswith(("..", "/")) or os.path.isabs(name) or not (mem.isfile() or mem.isdir()):
                raise SystemExit("STOPPED: unexpected file in the package. Nothing was installed.")
        try:
            tf.extractall(work, filter="data")
        except TypeError:   # Python older than 3.12 has no filter; members were checked above
            tf.extractall(work)
    return os.path.join(work, "frogmouth")


def installer_command(src, tier):
    system = platform.system()
    if system == "Windows":
        cmd = ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", os.path.join(src, "install.ps1")]
        return cmd + (["-Tier", tier] if tier else [])
    script = "install-mac.sh" if system == "Darwin" else "install.sh"
    return ["bash", os.path.join(src, script)] + (["--tier", tier] if tier else [])


def _quiet(cmd):
    try:
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)
    except (OSError, subprocess.SubprocessError):
        pass


def _remove(path):
    """Delete it; if something in it can't be deleted (admin-owned), move the whole thing aside instead."""
    shutil.rmtree(path, ignore_errors=True)
    if os.path.exists(path):
        try:
            os.rename(path, os.path.join(os.path.dirname(path),
                                         "." + os.path.basename(path) + "-old-" + str(int(time.time()))))
        except OSError:
            pass


def remove_everything():
    """--fresh: take the current Frogmouth off this computer, settings and history included.
    The Medium network sensor (if installed) is a system part and is left alone."""
    print("Fresh install: removing the current Frogmouth, its settings and history…")
    home = os.path.expanduser("~")
    system = platform.system()
    if system == "Windows":
        root = os.path.join(os.environ.get("LOCALAPPDATA", home), "Frogmouth")
        cli = os.path.join(root, "bin", "frogmouth.cmd")
        if os.path.exists(cli):
            _quiet([cli, "lockdown", "clear"])
            _quiet([cli, "full", "off", "--delete-data"])
        un = os.path.join(root, "app", "uninstall.ps1")
        if os.path.exists(un):
            _quiet(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", un])
        shutil.rmtree(root, ignore_errors=True)
    else:
        cli = os.path.join(home, ".local", "bin", "frogmouth")
        if os.path.exists(cli):
            _quiet([cli, "lockdown", "clear"])
            _quiet([cli, "full", "off", "--delete-data"])   # certificate and proxy setting first
        _quiet(["pkill", "-f", "-m frogmouth run"])           # any copy started outside the service manager
        un = os.path.join(home, ".local", "share", "frogmouth-app", "uninstall.sh")
        if os.path.exists(un):
            _quiet(["bash", un, "--purge"])
        if system == "Darwin":
            uid = str(os.getuid())
            for label in ("com.antlia.frogmouth", "com.antlia.frogmouth.bar"):
                _quiet(["launchctl", "bootout", f"gui/{uid}/{label}"])
                try:
                    os.remove(os.path.join(home, "Library", "LaunchAgents", label + ".plist"))
                except OSError:
                    pass
            for p in ("Applications/Frogmouth.app", "Library/Logs/Frogmouth"):
                _remove(os.path.join(home, p))
        else:
            _quiet(["systemctl", "--user", "disable", "--now", "frogmouth.service"])
            _quiet(["pkill", "-f", "frogmouth tray"])
            for p in (".config/systemd/user/frogmouth.service", ".config/autostart/frogmouth-tray.desktop",
                      ".local/share/applications/frogmouth.desktop"):
                try:
                    os.remove(os.path.join(home, p))
                except OSError:
                    pass
            _quiet(["systemctl", "--user", "daemon-reload"])
        for p in (".local/share/frogmouth-app", ".local/share/frogmouth"):
            _remove(os.path.join(home, p))
        try:
            os.remove(cli)
        except OSError:
            pass
    print("Removed. Installing the latest version…")


def main(argv=None, fetch=https_fetch):
    argv = sys.argv[1:] if argv is None else argv
    tier = ""
    if "--tier" in argv:
        i = argv.index("--tier")
        tier = argv[i + 1] if i + 1 < len(argv) else ""
        if tier not in ("standard", "enhanced"):
            raise SystemExit("--tier must be standard or enhanced")
    if os.name != "nt" and os.geteuid() == 0:
        raise SystemExit("Please run this without sudo. Frogmouth installs for your own account and asks for "
                         "your password itself only if you choose Medium.")
    if os.name != "nt":   # files left behind by an earlier install run with sudo can't be replaced
        home = os.path.expanduser("~")
        bad = []
        for d in (".local/share/frogmouth-app", ".local/share/frogmouth", ".local/bin/frogmouth", "Library/Logs/Frogmouth",
                  "Applications/Frogmouth.app", "Library/LaunchAgents/com.antlia.frogmouth.plist",
                  "Library/LaunchAgents/com.antlia.frogmouth.bar.plist"):
            p = os.path.join(home, d)
            for root, dirs, files in os.walk(p) if os.path.isdir(p) else [(os.path.dirname(p), [], [os.path.basename(p)])]:
                for n in dirs + files:
                    try:
                        if os.lstat(os.path.join(root, n)).st_uid != os.getuid():
                            bad.append(d)
                            break
                    except OSError:
                        pass
                if d in bad:
                    break
        if bad:
            # No sudo needed: you can't change admin-owned files, but you can move them out of the way
            stamp = str(int(time.time()))
            for d in sorted(set(bad)):
                p = os.path.join(home, d)
                aside = os.path.join(os.path.dirname(p), "." + os.path.basename(p) + "-admin-owned-" + stamp)
                try:
                    os.rename(p, aside)
                    print("Moved an old copy that an earlier sudo install left behind out of the way: " + aside)
                except OSError as e:
                    raise SystemExit("Couldn't move aside " + p + " (" + str(e) + "). Ask whoever set up this computer "
                                     "to remove it, then run this again.")
    print("Frogmouth: checking Antlia's releases page…")
    m, data = fetch_release(fetch)
    print(f"Found v{m['version']}. Signature and fingerprint check out.")
    if "--version-only" in argv:
        return 0
    if "--fresh" in argv:
        remove_everything()
    work = tempfile.mkdtemp(prefix="get-frogmouth-")
    try:
        src = unpack(data, work)
        # When piped from curl, the installer's questions still need your keyboard
        stdin = None
        if os.name != "nt" and not sys.stdin.isatty():
            try:
                stdin = open("/dev/tty")
            except OSError:
                stdin = subprocess.DEVNULL   # no keyboard: the installer picks Standard
        return subprocess.call(installer_command(src, tier), cwd=src, stdin=stdin)
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
