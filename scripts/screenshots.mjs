// Takes the README's pictures in the real VS Code, with the packaged extension and a throwaway profile: nobody's own settings
// or extensions are touched. Run `npm run package` first, then `node scripts/screenshots.mjs`. Writes out/ui-*.png.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const APP = process.env.VSCODE ?? "/Applications/Visual Studio Code.app/Contents/MacOS/Code";
const PORT = 9378;
const root = path.resolve(import.meta.dirname, "..");
const examples = path.join(root, "examples");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "tt-shots-"));
const flags = ["--user-data-dir", path.join(profile, "user"), "--extensions-dir", path.join(profile, "ext")];
fs.mkdirSync(path.join(profile, "user/User"), { recursive: true });
fs.writeFileSync(path.join(profile, "user/User/settings.json"), JSON.stringify({
  "workbench.colorTheme": "Dark Modern", "workbench.startupEditor": "none", "workbench.activityBar.location": "hidden", "workbench.layoutControl.enabled": false,
  "workbench.secondarySideBar.defaultVisibility": "hidden", "window.commandCenter": false, "window.restoreWindows": "none", "telemetry.telemetryLevel": "off",
  "update.mode": "none", "extensions.autoUpdate": false, "extensions.ignoreRecommendations": true, "security.workspace.trust.enabled": false, "chat.disableAIFeatures": true,
  "breadcrumbs.enabled": false, "git.enabled": false, "editor.minimap.enabled": false, "editor.stickyScroll.enabled": false, "editor.lightbulb.enabled": "off",
  "editor.occurrencesHighlight": "off", "editor.matchBrackets": "never", "editor.renderLineHighlight": "none", "editor.hover.above": false, "editor.hover.delay": 200, "editor.scrollbar.vertical": "hidden", "editor.scrollbar.horizontal": "hidden", "editor.overviewRulerBorder": false,
}));
execFileSync("code", [...flags, "--install-extension", path.join(root, "typetangle.vsix")], { stdio: "ignore" });
const app = spawn(APP, [...flags, `--remote-debugging-port=${PORT}`, "--skip-welcome", "--skip-release-notes", examples], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let page;
  for (let k = 0; k < 40 && !page; k++) {
    await sleep(500);
    page = await fetch(`http://localhost:${PORT}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === "page" && x.title.includes("examples")), () => undefined);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  const waiting = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m.result);
  };
  let id = 0;
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
  const key = async (key, code, windowsVirtualKeyCode) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode }); };
  const mouse = (type, x, y, button = "none") => send("Input.dispatchMouseEvent", { type, x, y, button, ...(button === "none" ? {} : { clickCount: 1, buttons: 1 }) });
  const drag = async (x, y, dx, dy) => {
    await mouse("mouseMoved", x, y);
    await mouse("mousePressed", x, y, "left");
    for (let k = 1; k <= 8; k++) await mouse("mouseMoved", x + (dx * k) / 8, y + (dy * k) / 8, "left");
    await mouse("mouseReleased", x + dx, y + dy, "left");
    await sleep(500);
  };
  const command = async (text) => {
    await key("F1", "F1", 112);
    await sleep(400);
    await send("Input.insertText", { text });
    await sleep(600);
    await key("Enter", "Enter", 13);
    await sleep(700);
  };
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false }).then(() => sleep(500));
  const open = async (file, line) => {
    execFileSync("code", [...flags, "-r", "-g", `${path.join(examples, file)}:${line}:1`], { stdio: "ignore" });
    await sleep(3500);
  };
  const box = (selector) => js(`(({x,y,width,height})=>({x,y,width,height}))(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`);
  /** The end of a text on its line, in screen coordinates. */
  const find = (text) => js(`(() => {
    const plain = (s) => s.replace(/\\u00a0/g, " ");
    for (const line of document.querySelectorAll(".monaco-editor .view-line")) {
      const at = plain(line.textContent).indexOf(${JSON.stringify(text)});
      if (at < 0) continue;
      const w = document.createTreeWalker(line, 4);
      let n = 0;
      while (w.nextNode()) {
        const len = w.currentNode.length;
        if (at < n + len) { const r = document.createRange(); r.setStart(w.currentNode, at - n); r.setEnd(w.currentNode, at - n + 1); const b = r.getBoundingClientRect(); return [b.x + 4, b.y + b.height / 2]; }
        n += len;
      }
    }
  })()`);
  const HOVER = ".monaco-resizable-hover, .monaco-hover:not(.hidden)";
  const hover = async (text, height, width = 0) => {
    const [x, y] = await find(text);
    await mouse("mouseMoved", x - 1, y);
    await mouse("mouseMoved", x + 1, y);
    await sleep(2500);
    const b = await box(HOVER);
    // The hover is as tall as VS Code allows until it is dragged taller, as here.
    await mouse("mouseMoved", b.x + 40, b.y + 40);
    await drag(b.x + b.width / 2, b.y + b.height, 0, height - b.height);
    if (width) await drag(b.x + b.width, b.y + height / 2, width - b.width, 0);
    await mouse("mouseMoved", b.x + b.width - 30, b.y + 12);
    await sleep(900);
  };
  const shot = async (name, clip) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    fs.mkdirSync(path.join(root, "out"), { recursive: true });
    fs.writeFileSync(path.join(root, "out", `${name}.png`), Buffer.from(data, "base64"));
    console.log(name);
  };

  await size(860, 1160);
  await command("View: Toggle Primary Side Bar Visibility");
  await command("Notifications: Clear All Notifications");
  /** From this line of code to the bottom of the hover. */
  const around = async (text) => {
    const [, top] = await find(text);
    const b = await box(HOVER);
    return { x: 6, y: top - 9, width: 848, height: b.y + b.height - top + 24 };
  };

  await open("08-product-page.tsx", 29);
  await hover("ProductCard {...product}", 360);
  await shot("ui-hover", await around("const ProductSchema"));
  await key("Escape", "Escape", 27);

  await open("09-api-errors.tsx", 23);
  await hover("error={error}", 375);
  await shot("ui-union", await around("type ApiError"));
  await key("Escape", "Escape", 27);

  await size(860, 585);
  await command("View: Close All Editors");
  await open("06-app-config.ts", 17);
  await command("TypeTangle: Open comparison");
  const panel = await box(".part.panel");
  await drag(panel.x + panel.width / 2, panel.y - 2, 0, 252 - panel.y);
  await mouse("mouseMoved", 430, 12);
  await sleep(600);
  await open("06-app-config.ts", 17);
  await shot("ui-panel", { x: 0, y: 30, width: 860, height: 555 });
  ws.close();
} finally {
  app.kill();
  await sleep(1500);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
