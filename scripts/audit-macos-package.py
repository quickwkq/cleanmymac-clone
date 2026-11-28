"""Inspect the downloaded, extracted artifact on macOS, without changing policy."""
import pathlib
import subprocess
import json

out = pathlib.Path("package-audit")
out.mkdir(exist_ok=True)
results = []

def run(args):
    result = subprocess.run(args, capture_output=True, text=True, timeout=60)
    results.append(dict(command=args, exit_code=result.returncode,
                        stdout=result.stdout, stderr=result.stderr))
    (out / "report.json").write_text(json.dumps(results, indent=2))
    print(args[0], args[1:3], "exit:", result.returncode, flush=True)
    return result

archive = "downloaded/CleanMac-macOS.zip"
run(["shasum", "-a", "256", archive])
run(["ditto", "-x", "-k", archive, str(out / "extracted")])
app = out / "extracted/CleanMac.app"
binary = app / "Contents/MacOS/cleanmac"
run(["file", str(binary)])
run(["codesign", "-dv", "--verbose=4", str(app)])
run(["codesign", "--verify", "--deep", "--strict", "--verbose=4", str(app)])
run(["spctl", "--assess", "--type", "execute", "--verbose=4", str(app)])
run(["xattr", "-lr", str(app)])
# Compare a properly sealed development signature on a separate test copy.
copy = out / "test-copy/CleanMac.app"
copy.parent.mkdir()
run(["ditto", str(app), str(copy)])
run(["codesign", "--force", "--sign", "-", str(copy)])
run(["codesign", "--verify", "--deep", "--strict", "--verbose=4", str(copy)])
run(["codesign", "-dv", "--verbose=4", str(copy)])
run(["spctl", "--assess", "--type", "execute", "--verbose=4", str(copy)])
# Upload diagnostics only, not extra untracked app copies.
import shutil
shutil.rmtree(out / "extracted")
shutil.rmtree(out / "test-copy")
