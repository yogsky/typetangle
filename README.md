<p align="center">
  <img src="media/banner.png" alt="TypeTangle: Untangle your type errors." width="100%">
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-19E3FF?style=flat-square&labelColor=03030F">
  <img alt="VS Code extension" src="https://img.shields.io/badge/VS%20Code-extension-B44CFF?style=flat-square&labelColor=03030F">
  <img alt="Works with TypeScript and React" src="https://img.shields.io/badge/works%20with-TypeScript%20%26%20React-19E3FF?style=flat-square&labelColor=03030F">
  <img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-B44CFF?style=flat-square&labelColor=03030F">
</p>

When TypeScript rejects a big object, it names **one** problem, buried in a nested chain, and cuts the rest off with "…and 7 more". TypeTangle finds **all** of them and shows each as a path from the root with what you wrote next to what was expected, right where you hover the error.

![TypeScript's single error next to TypeTangle's full list](media/typetangle-demo.gif)

*Stylized recording. The text is real output from TypeScript 5.9 and TypeTangle.*

## Install

Get [TypeTangle from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=EdenViz.typetangle), search for **TypeTangle** in the Extensions view, or run:

```
code --install-extension EdenViz.typetangle
```

## What TypeTangle adds

- **Every error at once.** Missing properties, wrong types and likely typos (`pass` vs `password`) in one list.
- **Readable paths.** `customer.address.geo.lng`, with what you wrote next to what was expected.
- **Smart union and array matching.** Compares against the closest union member and points at the exact bad element (`items[2].price`).
- **One click to fix or share.** Jump to the property or expected type, or copy a clean report for a PR or AI chat.

## See it on real errors

### A response that does not match the type

![API response versus the expected type](media/ui-hover.png)

### A zod schema versus what your backend returns

![zod schema versus an API shape](media/ui-zod.png)

### A big union: it picks the member you meant

![Action union](media/ui-union.png)

### React props: hover one, see the rest

![React props](media/ui-react.png)

### react-hook-form and other generic-heavy types

![react-hook-form control](media/ui-form.png)

## What you get

- **Hover** on the red squiggle: every difference, below TypeScript's own message.
- **TypeTangle tab in the bottom panel**: Actual and Expected side by side.

![The TypeTangle tab in the bottom panel](media/ui-panel.png)

- **Copy report**: the whole diff as plain text.
- **End-of-line summary** (optional, off by default).

## Settings

| Setting | Default | What it does |
|---|---|---|
| `typetangle.minDifferences` | 2 | Stay quiet on simple errors: explain only when there are at least this many differences, or TypeScript cut its own message short. `1` explains everything |
| `typetangle.inline` | off | Short summary at the end of an explained error line |
| `typetangle.codeLens` | off | A CodeLens above each explained error |

## Good to know

- **100% local.** No telemetry and no network calls.
- **Focused on type mismatches**: properties, unions, arrays, function parameters, JSX and call arguments. Other errors, and simple one-line ones, are left to TypeScript.

<details>
<summary>Limits</summary>

- Analysis uses the bundled TypeScript (5.9). The hover says so if your project uses another minor version.
- Overloaded calls are compared against one overload, and TypeTangle says so.
- Very deep or large types show "analysis incomplete" instead of a guess.

</details>

## Feedback

Spotted a wrong or confusing explanation? Use **Report a problem** in the hover, or run **TypeTangle: Report a bad explanation** from the command palette.
