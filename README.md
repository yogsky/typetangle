<p align="center">
  <img src="media/banner.png" alt="TypeTangle: Untangle your type errors." width="100%">
</p>

When TypeScript rejects a big object, the reason is often buried in a nested chain that names one property and cuts off the rest. TypeTangle turns that into readable paths: what's missing, what's mismatched, and what was expected, right where you hover the error.

![Illustration: TypeScript's nested error next to TypeTangle's list of differences](media/typetangle-demo.gif)

*Illustration built from real TypeScript 5.9 and TypeTangle output. It is not a screen recording of VS Code.*

## Install

Get [TypeTangle from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=EdenViz.typetangle), search for **TypeTangle** in the Extensions view, or run:

```
code --install-extension EdenViz.typetangle
```

## Try it in 10 seconds

Run **TypeTangle: Try an example** from the Command Palette. Or do it by hand:

Paste this into a `.ts` file, then hover `user` on the last line:

```ts
type User = {
  id: number;
  name: string;
  address: { city: string; zip: string };
  tags: string[];
};

const response = {
  id: "42",
  name: "Ada",
  address: { city: "London" },
  tags: ["math", 2],
};

export const user: User = response;
```

You should see three differences: `id`, `address.zip` and `tags[1]`.

By default TypeTangle stays quiet on a simple error with a single difference, where TypeScript's own message is enough. The status bar says **TS message covers it** when that happens, and **not explained** for errors that aren't a comparison of two types. Set `typetangle.minDifferences` to `1` to explain single differences too.

## The panel: actual next to expected

![Preview of the TypeTangle panel with Actual and Expected columns](media/ui-panel.png)

## Generic-heavy types

![Preview of a react-hook-form error explained in the hover](media/ui-form.png)

*Both images are previews rendered from real TypeTangle output, not VS Code screenshots.*

## Features

- **Readable paths** such as `customer.address.geo.lng`, with what you wrote and what was expected.
- **Missing properties, mismatched types and likely typos** in one list.
- **Unions** are compared against the closest union member. **Array literals** name the element, like `items[2].price`.
- **Jump to source** from a path, or **share** a plain-text report.
- **Bottom panel** (the TypeTangle tab), usable with the keyboard.
- Optional end-of-line summary and CodeLens, both off by default.

## Limits, privacy and testing

- It explains type mismatches: properties, unions, arrays, function parameters, JSX and call arguments. Other errors are left to TypeScript.
- Analysis uses the bundled TypeScript (5.9). The hover says so if your project uses another minor version.
- Overloaded calls are compared against one overload, and TypeTangle says so.
- Very deep or large types can be marked "analysis incomplete".
- When a later JSX spread may override an attribute, TypeTangle does not judge that attribute.
- Analysis runs on your machine, on the extension host. Very large projects may feel a pause while it re-checks.
- **Privacy:** no telemetry, and your code is not uploaded. **Report a problem** copies a report to your clipboard and opens a blank GitHub issue; you decide what to paste.
- Tested with unit, fuzz, stress and extension smoke tests.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `typetangle.minDifferences` | 2 | Explain an error only when it has at least this many differences, or TypeScript cut its own message short or buried it in a long one |
| `typetangle.inline` | off | Short summary at the end of an explained error line |
| `typetangle.codeLens` | off | A CodeLens above each explained error |

## Feedback

Spotted a wrong or confusing explanation? Use **Report a problem** in the hover, or run **TypeTangle: Report a bad explanation** from the command palette.
