"""Observe first-open prompts on a fresh runner; never weaken system policy."""
import hashlib
import json
import pathlib
import subprocess
import time

out = pathlib.Path("package-verification")
out.mkdir(exist_ok=True)
results = []

def run(args, timeout=20, required=False):
    try:
        result = subprocess.run([str(a) for a in args], capture_output=True,
                                text=True, timeout=timeout)
        results.append(dict(command=[str(a) for a in args], exit_code=result.returncode,
                            stdout=result.stdout, stderr=result.stderr))
        if required and result.returncode:
            raise RuntimeError(result.stderr)
        return result
    except subprocess.TimeoutExpired:
        results.append(dict(command=[str(a) for a in args], timed_out=True))
        if required:
            raise
    finally:
        (out / "report.json").write_text(json.dumps(results, indent=2))

archive = pathlib.Path("downloaded/CleanMac-macOS.zip")
expected = pathlib.Path("downloaded/SHA256SUMS").read_text().split()[0]
assert hashlib.sha256(archive.read_bytes()).hexdigest() == expected
destination = pathlib.Path.home() / "Downloads/CleanMac-download-check"
destination.mkdir(parents=True)
run(["ditto", "-x", "-k", archive, destination], required=True)
app = destination / "CleanMac.app"
run(["codesign", "--verify", "--deep", "--strict", "--verbose=4", app], required=True)
run(["xattr", "-w", "com.apple.quarantine", f"0083;{int(time.time()):x};Chrome;", app], required=True)
run(["open", "-a", app], timeout=8)
time.sleep(5)
run(["screencapture", "-x", out / "download-first-open.png"])
run(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CoreServicesUIAgent"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
# The first run showed the normal unnotarized warning with a Done button.
run(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CoreServicesUIAgent"
  if exists window 1 then
   set promptText to value of every static text of window 1
   if (promptText as text) contains "CleanMac" then
    if exists button "Done" of window 1 then click button "Done" of window 1
   end if
  end if
 end tell
end tell
end timeout'''], timeout=8)
run(["open", "x-apple.systempreferences:com.apple.preference.security"])
time.sleep(8)
run(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "System Settings"
  tell window "Privacy & Security"
   set value of scroll bar 1 of scroll area 1 of group 1 of group 3 of splitter group 1 of group 1 to 1
  end tell
 end tell
end tell
end timeout'''], timeout=8)
time.sleep(3)
run(["screencapture", "-x", out / "privacy-security.png"])
run(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "System Settings"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
