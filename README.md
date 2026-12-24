<p align="center">
  <img src="media/banner.png" alt="TypeTangle: Untangle your type errors." width="100%">
</p>

**Understand complex TypeScript errors without reading walls of text.**

When two large types don't match, the answer is somewhere in a long, nested message. TypeTangle compares the same two types and shows what your code has next to what is expected.

![Before: a long TypeScript error about a react-hook-form control. After: TypeTangle lists the three fields that don't match. Then: six errors in the Problems list, and the same six in one TypeTangle table with Actual and Expected.](media/typetangle-demo.gif)

<sub>Illustration built from real TypeScript and TypeTangle output, not a screen recording.</sub>

## Try it

1. Install **TypeTangle** from the Extensions view or the [Marketplace](https://marketplace.visualstudio.com/items?itemName=EdenViz.typetangle).
2. Run **TypeTangle: Try an example** from the Command Palette.
3. Hover the red squiggle.

There is nothing to configure. It works in `.ts` and `.tsx` files, with or without React: API responses, configuration, function calls, generics and component props.

## In the hover

TypeTangle adds a short comparison below TypeScript's message. Here a product from an API is spread into a component written for its older shape. Nested properties are listed by path, and the part of a type that doesn't fit is marked in place.

![VS Code hover on a product card that gets its props from a spread. TypeScript's message explains the image. Below it TypeTangle shows all three mismatches: the image is an object, the price of each variant is a string, and its stock may be null.](media/ui-hover.png)

When only some variants of a union don't fit, it tells you which:

![VS Code hover on an error banner: message is a list of strings when type is "validation", and an object when type is "server"; a string is expected.](media/ui-union.png)

If a property is missing but exists somewhere else in the type, it says where. If TypeScript's own sentence is already clear, TypeTangle stays out of the way.

## In the panel

**Open comparison** shows everything TypeTangle found in the file. Click a property to go to your code, or a type to go to its declaration.

![The TypeTangle panel in VS Code under a configuration file: six mismatches in Property, Actual and Expected columns, each with its line.](media/ui-panel.png)

<sub>Screenshots of VS Code with this repository's [examples](https://github.com/yogsky/typetangle/tree/main/examples). The hovers were dragged taller to fit.</sub>

A long TypeScript message can push TypeTangle below the visible part of the hover. Scroll down, drag the hover's edge, or open the comparison from **Quick Fix** (`Ctrl`/`Cmd` + `.`) or the status bar.

## Private by design

Your code is analyzed on your machine. No telemetry, no uploads, no account. **Report a problem** copies a report to your clipboard and opens a blank GitHub issue, so you decide what to share.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `typetangle.minDifferences` | `2` | Fewest mismatches worth explaining. `1` lists every supported error |
| `typetangle.inline` | `false` | Short summary at the end of the error line |
| `typetangle.codeLens` | `false` | CodeLens above each explained error |

An error below the minimum is still explained when TypeScript's message is very long or cut short, or when TypeTangle can add something, such as where a missing property is.

<details>
<summary><b>Limits</b></summary>

- It explains type mismatches and missing properties. Other errors, and assignments to an existing variable (`x = value`), are left to TypeScript.
- When a component gets `{...props}` of a union, a generic type or `any`, TypeTangle can't list what that brings, so it compares only the other props.
- It uses its own copy of TypeScript 5.9 and tells you if your project's minor version differs.
- An overloaded call is compared against one signature, and says so.
- "Did you mean …?" is a guess from similar names. "Exists at" has been checked.
- Extremely deep types can show "analysis incomplete". Very large projects may pause briefly while re-checking.

</details>

**Nothing showing?** Click the `{}` next to **TypeScript** in the status bar. It says whether TypeTangle is on and why a file has nothing to show.

## Feedback

A confusing explanation is a bug. Use **Report a problem** under **Details** in the panel, or [open an issue](https://github.com/yogsky/typetangle/issues). To work on it, see [DEVELOPING.md](https://github.com/yogsky/typetangle/blob/main/DEVELOPING.md).

[MIT](https://github.com/yogsky/typetangle/blob/main/LICENSE)
