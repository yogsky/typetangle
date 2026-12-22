<p align="center">
  <img src="media/banner.png" alt="TypeTangle: Untangle your type errors." width="100%">
</p>

**TypeScript names one broken property and buries it. TypeTangle lists what's wrong, path by path, right in your hover.**

![Illustration: TypeScript's nested error next to TypeTangle's list of differences](media/typetangle-demo.gif)

<sub>Illustration built from real TypeScript and TypeTangle output, not a screen recording.</sub>

## Try it

1. Search **TypeTangle** in the Extensions view, or [get it from the Marketplace](https://marketplace.visualstudio.com/items?itemName=EdenViz.typetangle)
2. Open the Command Palette and run **TypeTangle: Try an example**

One red squiggle, five differences. Fix a line and watch the list shrink.

## What you get

- 🧭 **Full paths** like `customer.address.geo.lng`, with actual and expected types
- 🔍 **Missing, mismatched and possible typos** in one list, including unions and array items
- 🎯 **Click a path** to jump to the source, or **copy a report** for a PR or a teammate
- 🪟 **A side-by-side panel** for the big ones, keyboard friendly

### Side by side

![Preview of the TypeTangle panel with Actual and Expected columns](media/ui-panel.png)

### Even through generics

A `react-hook-form` control mismatch, down to the fields that differ:

![Preview of a react-hook-form error explained in the hover](media/ui-form.png)

<sub>Previews rendered from real TypeTangle output, not VS Code screenshots.</sub>

## Private by design

Everything runs on your machine. No telemetry, no uploads. **Report a problem** only copies a report to your clipboard and opens a blank GitHub issue, so you choose what to share.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `typetangle.minDifferences` | `2` | Fewest differences worth explaining. `1` explains everything |
| `typetangle.inline` | `false` | Summary at the end of the error line |
| `typetangle.codeLens` | `false` | CodeLens above each explained error |

Long or truncated TypeScript errors are explained even below the minimum. When a plain error is left alone, the status bar says **TS message covers it**.

<details>
<summary><b>Limits</b></summary>

- Explains type mismatches. Other errors are left to TypeScript.
- Uses the bundled TypeScript 5.9, and tells you if your project's minor version differs.
- Overloads are compared against one signature. An attribute that a later JSX spread may override is skipped.
- Very deep types can show "analysis incomplete", and very large projects may pause while re-checking.

</details>

## Feedback

A confusing explanation is a bug. Use **Report a problem** in the hover, or [open an issue](https://github.com/yogsky/typetangle/issues). Want to hack on it? See [DEVELOPING.md](DEVELOPING.md).

[MIT](LICENSE)
