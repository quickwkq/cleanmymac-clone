"""Verify the distributable, not just the pre-packaging executable.

Development ad-hoc signatures seal the bundle but do NOT confer Apple trust.
This script never disables Gatekeeper or removes a quarantine attribute.
"""
import hashlib
import json
import pathlib
import plistlib
import subprocess
import tempfile
import time

app = pathlib.Path("target/release/bundle/macos/CleanMac.app").resolve()
archive = pathlib.Path("CleanMac-macOS.zip").resolve()
out = pathlib.Path("package-verification")
out.mkdir(exist_ok=True)
results = []

def run(args, required=True, timeout=45):
    result = subprocess.run([str(a) for a in args], capture_output=True,
                            text=True, timeout=timeout)
    results.append(dict(command=[str(a) for a in args], exit_code=result.returncode,
                        stdout=result.stdout, stderr=result.stderr))
    (out / "report.json").write_text(json.dumps(results, indent=2))
    print(args[0], args[1:3], "exit:", result.returncode, flush=True)
    if required and result.returncode:
        raise RuntimeError(f"{args[0]} failed: {result.stderr}")
    return result

def verify(bundle):
    run(["codesign", "--verify", "--deep", "--strict", "--verbose=4", bundle])
    metadata = run(["codesign", "-dv", "--verbose=4", bundle]).stderr
    if "Info.plist=not bound" in metadata or "Sealed Resources=none" in metadata:
        raise RuntimeError("The executable signature does not seal the app bundle")

verify(app)
with (app / "Contents/Info.plist").open("rb") as handle:
    info = plistlib.load(handle)
assert info["CFBundleIdentifier"] == "dev.quickwkq.cleanmac"
assert info["CFBundleShortVersionString"] == json.loads(pathlib.Path("src-tauri/tauri.conf.json").read_text())["version"]
run(["ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", app, archive])
pathlib.Path("SHA256SUMS").write_text(
    f"{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n"
)
with tempfile.TemporaryDirectory(prefix="cleanmac-package-") as directory:
    root = pathlib.Path(directory)
    run(["ditto", "-x", "-k", archive, root])
    extracted = root / "CleanMac.app"
    verify(extracted)
    # Finder's duplicate-download name must not invalidate the signature.
    renamed = root / "CleanMac 2.app"
    extracted.rename(renamed)
    verify(renamed)
    before = set(run(["pgrep", "-x", info["CFBundleExecutable"]], required=False).stdout.split())
    try:
        run(["open", "-a", renamed])
        time.sleep(5)
        after = set(run(["pgrep", "-x", info["CFBundleExecutable"]]).stdout.split())
        if not after - before:
            raise RuntimeError("Extracted app did not start a new process")
        run(["screencapture", "-x", out / "extracted-launch.png"], required=False)
    finally:
        current = set(run(["pgrep", "-x", info["CFBundleExecutable"]], required=False).stdout.split())
        for pid in current - before:
            run(["kill", "-TERM", pid], required=False)
    # A downloaded development build remains unnotarized. Record the actual
    # assessment; do not present a passing signature as Gatekeeper approval.
    run(["xattr", "-w", "com.apple.quarantine", f"0083;{int(time.time()):x};Chrome;", renamed])
    verify(renamed)
    run(["spctl", "--assess", "--type", "execute", "--verbose=4", renamed], required=False)
    # A regression check that proves the resource seal is enforced.
    plist = renamed / "Contents/Info.plist"
    with plist.open("rb") as handle:
        altered = plistlib.load(handle)
    altered["CFBundleName"] = "Deliberately modified verification fixture"
    with plist.open("wb") as handle:
        plistlib.dump(altered, handle)
    rejection = run(["codesign", "--verify", "--deep", "--strict", renamed], required=False)
    if rejection.returncode == 0:
        raise RuntimeError("Tampered bundle unexpectedly passed signature verification")
print("Archive, duplicate-name extraction, launch and tamper rejection verified.")
