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

Download `typetangle.vsix` from the [latest release](https://github.com/yogsky/typetangle/releases/latest), then:

```
code --install-extension typetangle.vsix
```

Or open the Extensions view, choose **… → Install from VSIX…** and pick the file. Marketplace and Open VSX listings are not published yet.

## What TypeTangle adds

- **Every problem, not the first.** Wrong types, missing properties, `T | undefined` into `T`, extra properties and likely renames, in one list.
- **Full paths from the root.** `customer.address.geo.lng`, with the shared prefix muted and the property in bold. No decoding a nested chain by hand.
- **What you actually wrote.** If `port: "8080"` was rejected you see `"8080"` against `number`, not just `string`. A value widened by an object literal (`"dark"` became `string`) gets a hint to use `as const`.
- **Which element of a list.** Arrays written as literals are compared element by element, so you see `items[2].price` instead of a vague `items[].price`. The same problem in dozens of rows is one finding: "in 200 of 200 elements".
- **The right member of a union.** Instead of "not assignable to any of 12 members", it compares against the closest one and names it.
- **Plain words for the odd cases.** Tuples are compared per element, `null` is called null, callback parameters show the side you wrote, and a near-miss like `pass` vs `password` is offered as a rename.
- **A report you can paste anywhere.** **Copy report** turns the whole diff into plain text for a PR comment or an AI assistant, instead of TypeScript's 3,000-character error dump.
- **One click to the cause.** Every name jumps to the property, and ⤴ jumps to the expected type.
- **Quiet when TypeScript is already clear.** A one-line error stays untouched; TypeTangle speaks up when there is more to say than TypeScript did.

## See it on real errors

### A response that does not match the type

TypeScript names one problem. TypeTangle lists all of them as a flat list of full paths from the root (`customer.address.zip`), keeps problems under the same top-level property together, and each name jumps to the source. Long paths keep the top-level key and the tail, and the full path is in the tooltip.

![API response versus the expected type](media/ui-hover.png)

### A zod schema versus what your backend returns

![zod schema versus an API shape](media/ui-zod.png)

### A big union: it picks the member you meant

Instead of "not assignable to any of 12 members", TypeTangle compares against the closest one and says which.

![Action union](media/ui-union.png)

### React props: hover one, see the rest

TypeScript reports each bad prop as its own error. Hover one and TypeTangle says how many differences the element has, lists the other wrong props, and links to the panel for the full table.

![React props](media/ui-react.png)

### react-hook-form and other generic-heavy types

![react-hook-form control](media/ui-form.png)

## What you get

- **Hover** on the red squiggle: every difference, below TypeScript's own message.
- **End-of-line summary**, for example `3 differences: 1 mismatched, 2 missing`.
- **TypeTangle tab in the bottom panel**: each explained error as a card with Actual and Expected columns. Click a name to jump to it.

![The TypeTangle tab in the bottom panel](media/ui-panel.png)

- **Copy report** and **Report a problem**: a plain-text report for a PR or an AI assistant, or a pre-filled issue. Nothing is sent until you submit.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `typetangle.minDifferences` | 2 | Stay quiet on simple errors: explain only when there are at least this many differences, or TypeScript cut its own message short. `1` explains everything |
| `typetangle.inline` | off | Short summary at the end of an explained error line |
| `typetangle.codeLens` | off | A CodeLens above each explained error |

## Good to know

- TypeTangle explains assignability errors: wrong or missing properties, `T | undefined` into `T`, union members, arrays, function parameters, JSX attributes and call arguments. Other errors are left to TypeScript.
- It analyses with its own bundled TypeScript (5.9). If your project uses a different minor version, the hover says so.
- Overloaded calls are compared against one overload, and TypeTangle says that.
- Very deep or very large types are cut off with a visible "analysis incomplete" note instead of a guess.
- **Privacy:** everything runs locally. There is no telemetry and no network access.

## Feedback

Spotted a wrong or confusing explanation? Use **Report a problem** in the hover, or run **TypeTangle: Report a bad explanation** from the command palette.
