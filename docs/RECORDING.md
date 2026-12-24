# Record the 15-second demo

**Nothing has been recorded yet.** `media/typetangle-demo.gif` is still an illustration.

## Set up (once)
1. `cd ~/Dev/typetangle && npm run package && code --install-extension typetangle.vsix --force`
2. `cd examples && npm install`, then `code .` (open the `examples` folder itself).
3. Disable other error formatters (Pretty TypeScript Errors, Error Lens) for this window.
4. Default dark theme, default TypeTangle settings, font size 16, window about 1200×750, sidebar and minimap hidden.
5. Open `08-product-page.tsx`, wait for the red squiggle under `ProductCard` (bottom), and check the status bar reads **TypeTangle: 1 error explained**. Dismiss any notification.

## Rehearse
Hover `ProductCard`. You should see TypeScript's message (it explains `image` only) and, in the same hover, a TypeTangle table with three rows: `image`, `variants[].price` and `variants[].stock`. If TypeTangle is below the fold, scroll inside the hover. If it does not match this, stop and report it instead of recording.

## Record
macOS: `Cmd+Shift+5` → Record Selected Portion → drag over the editor.

| Time | Action |
|---|---|
| 0–3 s | Hover `ProductCard`. Hold on TypeScript's message. |
| 3–7 s | Scroll to TypeTangle's three rows. Hold. |
| 7–9 s | Click `variants[].price` to jump to the schema line, then go to `ProductCardProps`. |
| 9–13 s | In `ProductCardProps`, change `image` to `{ url: string; alt: string }`, `price` to `string`, and `stock` to `number \| null`. |
| 13–15 s | The squiggle under `ProductCard` is gone. TypeScript now points at the lines of the card that still use the old shape. |

Type the fixes, don't cut them out. Undo (`Cmd+Z`) before closing so the file stays as it was.

## After
Trim to 15 seconds, save the video for LinkedIn. For the README, convert to `media/typetangle-demo.gif` (for example `ffmpeg -i demo.mov -vf "fps=12,scale=1000:-1" demo.gif`) and replace the "illustration" caption.

The current GIF is generated (see [DEVELOPING.md](../DEVELOPING.md)); a recording is an alternative, not a requirement.
