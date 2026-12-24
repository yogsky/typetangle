# Turns the page from scripts/demo-gif.ts into the README's animation, out/typetangle-demo.gif. Uses the Chrome and ffmpeg already on the machine.
import json, os, subprocess, urllib.parse

CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
FRAMES = [  # the state of the page, and how long it takes to read
    (dict(mode="without"), 2.0),
    (dict(mode="without", spot=True), 4.0),
    (dict(mode="with"), 6.5),
    (dict(mode="without", list=True), 4.5),
    (dict(mode="with", list=True), 8.0),
]
os.makedirs("out/gifframes", exist_ok=True)
page = "file://" + urllib.parse.quote(os.path.abspath("out/gif.html"))
listing = []
for i, (state, seconds) in enumerate(FRAMES):
    png = os.path.abspath(f"out/gifframes/frame{i}.png")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1000,710", "--virtual-time-budget=1500",
                    f"--screenshot={png}", f"{page}#{urllib.parse.quote(json.dumps(state))}"], check=True, stderr=subprocess.DEVNULL)
    listing += [f"file '{png}'", f"duration {seconds}"]
with open("out/gifframes/frames.txt", "w") as f:
    f.write("\n".join(listing + [listing[-2]]) + "\n")  # ffmpeg ignores the last duration unless the frame is named again
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", "out/gifframes/frames.txt", "-filter_complex",
                "[0:v]crop=1000:710:0:0,split[a][b];[a]palettegen=max_colors=200:stats_mode=full[p];[b][p]paletteuse=dither=none", "-fps_mode", "vfr",
                "out/typetangle-demo.gif"], check=True)
print(len(FRAMES), "frames", os.path.getsize("out/typetangle-demo.gif") // 1024, "KB")
