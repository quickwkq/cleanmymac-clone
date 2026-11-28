"""Bounded native smoke observation on an ephemeral macOS runner.

No account creation, trial activation, purchases, permission-database changes,
or original-application binary redistribution. Screenshots are research evidence.
"""
import pathlib
import plistlib
import subprocess
import sys
import time

mode = sys.argv[1]
out = pathlib.Path("observation")
out.mkdir(exist_ok=True)
log = out / f"{mode}.txt"

def command(args, timeout=30, required=False):
    try:
        result = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
        with log.open("a") as handle:
            handle.write(f"COMMAND {args!r}\nEXIT {result.returncode}\n{result.stdout}\n{result.stderr}\n")
        if required and result.returncode:
            raise RuntimeError(f"Failed: {args[0]}")
        return result
    except subprocess.TimeoutExpired:
        with log.open("a") as handle:
            handle.write(f"TIMED OUT {args!r}\n")
        if required:
            raise
        return None

if mode == "own":
    app = pathlib.Path("target/release/bundle/macos/CleanMac.app").resolve()
elif mode == "reference":
    import os
    temporary = pathlib.Path(os.environ["RUNNER_TEMP"])
    dmg = temporary / "CleanMyMac-reference.dmg"
    mount = temporary / "CleanMyMac-reference-volume"
    mount.mkdir(exist_ok=True)
    command(["curl", "--fail", "--location", "--max-time", "120", "https://download.macpaw.com/BasicPlus/CleanMyMac.dmg", "-o", str(dmg)], timeout=130, required=True)
    command(["hdiutil", "attach", str(dmg), "-readonly", "-nobrowse", "-mountpoint", str(mount)], timeout=60, required=True)
    apps = list(mount.glob("*.app"))
    if len(apps) != 1:
        raise RuntimeError("Expected one application in official image")
    app = temporary / "CleanMyMac.app"
    command(["ditto", str(apps[0]), str(app)], timeout=60, required=True)
    command(["codesign", "--verify", "--deep", "--strict", str(app)], timeout=30, required=True)
    command(["codesign", "-dv", "--verbose=2", str(app)])
    command(["hdiutil", "detach", str(mount)], timeout=30)
else:
    raise ValueError(mode)

with (app / "Contents/Info.plist").open("rb") as handle:
    info = plistlib.load(handle)
with log.open("a") as handle:
    handle.write(f"BUNDLE {info.get('CFBundleIdentifier')} VERSION {info.get('CFBundleShortVersionString')}\n")
command(["open", "-a", str(app)], timeout=10 if mode == "reference" else 60)
time.sleep(10)
process = command(["pgrep", "-x", info["CFBundleExecutable"]])
command(["screencapture", "-x", str(out / f"{mode}-launch.png")], timeout=10)
if mode == "reference":
    # Observed on the signed official download: the standard macOS first-open
    # confirmation. Use its visible Open control, never change quarantine/TCC.
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CoreServicesUIAgent"
  if exists window 1 then
   set promptText to value of every static text of window 1
   if (promptText as text) contains "CleanMyMac" then
    if exists button "Open" of window 1 then click button "Open" of window 1
   end if
  end if
 end tell
end tell
end timeout'''], timeout=8)
    time.sleep(10)
    command(["screencapture", "-x", str(out / "reference-after-open.png")], timeout=10)
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
    # This exact relocation prompt was observed in the preceding run. Continue
    # using the temporary copy through its documented Don't Install option.
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  if exists window 1 then
   if exists static text "Move to Applications folder?" of window 1 then
    click button "Don't Install" of window 1
   end if
  end if
 end tell
end tell
end timeout'''], timeout=8)
    time.sleep(10)
    command(["screencapture", "-x", str(out / "reference-main.png")], timeout=10)
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
    # Ordinary software first-run terms in this disposable, account-free test
    # session. Do not activate a trial, subscribe, or enter any account data.
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  if exists window "CleanMyMac" then
   tell window "CleanMyMac"
    if exists static text "Let’s Talk Privacy" then
     if value of checkbox 1 is 0 then click checkbox 1
     if exists static text "Next" of group 1 of button 2 then click button 2
    end if
   end tell
  end if
 end tell
end tell
end timeout'''], timeout=8)
    time.sleep(10)
    command(["screencapture", "-x", str(out / "reference-next.png")], timeout=10)
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  if exists window "CleanMyMac" then
   tell window "CleanMyMac"
    if exists static text "Full Disk Access Granted!" of group 1 then
     if exists static text "Begin" of group 1 of button 1 of group 1 then click button 1 of group 1
    end if
   end tell
  end if
 end tell
end tell
end timeout'''], timeout=8)
    time.sleep(10)
    command(["screencapture", "-x", str(out / "reference-dashboard.png")], timeout=10)
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
    # Sidebar rows and labels were read from the actual 5.7.4 AX tree.
    # Navigation only; never press Clean/Run/Remove or connect accounts.
    for row, label, slug in [
        (3, "Cleanup", "cleanup"), (4, "Protection", "protection"),
        (5, "Performance", "performance"), (6, "Applications", "applications"),
        (7, "My Clutter", "clutter"), (8, "Space Lens", "space"),
        (9, "Cloud Cleanup", "cloud"), (11, "My Tools", "tools"),
        (12, "My Activity", "activity"), (2, "Smart Care", "smart"),
    ]:
        command(["osascript", "-e", f'''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  tell window "CleanMyMac"
   if exists static text "{label}" of UI element 1 of row {row} of table 1 then
    set selected of row {row} of table 1 to true
   end if
  end tell
 end tell
end tell
end timeout'''], timeout=8)
        time.sleep(3)
        command(["screencapture", "-x", str(out / f"reference-{slug}.png")], timeout=10)
        command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  tell window "CleanMyMac"
   if exists static text "Smart Care" then
    if exists button "Scan" then click button "Scan"
   end if
  end tell
 end tell
end tell
end timeout'''], timeout=8)
    time.sleep(20)
    command(["screencapture", "-x", str(out / "reference-scan.png")], timeout=10)
    command(["osascript", "-e", '''with timeout of 5 seconds
tell application "System Events"
 tell process "CleanMyMac_5"
  return entire contents of every window
 end tell
end tell
end timeout'''], timeout=8)
command(["osascript", "-e", 'with timeout of 5 seconds\n tell application "System Events"\n set frontProcess to first application process whose frontmost is true\n return {name of frontProcess, name of every window of frontProcess}\n end tell\nend timeout'], timeout=8)
if not process or process.returncode:
    raise RuntimeError("Application process was not observed; inspect launch screenshot and logs")
if process and mode == "own":
    # Terminate only the application started by this smoke test, not system processes.
    for pid in process.stdout.split():
        command(["kill", "-TERM", pid])
