# Changelog

## Unreleased

- TypeTangle introduces itself at the first error in your code where it has several mismatches to show, instead of when VS Code starts. Once, and not if you have already opened a comparison or the example.
- In the hover, the property, Actual and Expected stay on one line when a note such as "When `type === "validation"`" stands under one of them.

## 0.3.1

- Props that arrive through a spread, as in `<ProductCard {...product} />`, are compared like the ones written out, and required props that nothing provides are listed. Before, there was no explanation for them.
- A prop the component does not take (`isLoading` after it became `loading`) is now listed next to the element's other mismatches. TypeScript mentions it only once everything else fits.
- Array methods are no longer suggested for a missing property, as in "Did you mean flat?" for `lat` on a `[lng, lat]` pair.
- The line next to a missing nested property is that of the object it is missing from, not of the outermost one.
- What you pass to a reducer's `dispatch` is called "argument 1", not `args[0]`.
- A similar name is a question everywhere ("Did you mean …?"), no longer a "likely typo".
- New [examples](https://github.com/yogsky/typetangle/tree/main/examples) from everyday work: an API, a schema or a component changed, and the code around it did not. "Try an example" and the images follow.

## 0.3.0

The comparison is rebuilt around one question: what does my code have, and what is expected?

**Correctness**

- For function parameters (callback props, event handlers, render functions) the two sides were often shown backwards. **Actual** is now always what you wrote and **Expected** what is required: "accepts `number`, must accept `string`".
- Against a union, the variant named by the value's own tag (`type: "custom"`) is the one compared, as TypeScript does. A guess says "Closest variant".
- Extra properties are judged as TypeScript judges them. One that arrives through a spread is no longer "not expected".
- A property missing from an object written inside another type is reported on that object, not on the outer type.
- Projects whose `tsconfig.json` only points to others (as Vite creates) now use the right compiler options. Some errors were missed before.
- Deeply nested unions could freeze the editor for seconds. They now stop at a shared limit and say "analysis incomplete".
- A CodeLens opens its own error, not the one under the cursor.

**Hover**

- Property, Actual and Expected for up to three mismatches, then **Open comparison**. One sentence when that says it.
- No hover when TypeScript's message is already a plain sentence, or one line when the comparison has more.
- Members of a union that don't fit are marked inside the whole type.
- Conditions for union variants: `When status === "legacy"`.

**Panel**

- Aligned Property, Actual and Expected columns, stacked when narrow. Nested properties are grouped, long unions fold, and types use your theme's colors.
- Properties, groups, headings and named types lead to the code they name. Line numbers always mean your own code.
- Identical errors share one card that lists the lines. A large union that fails as a whole is one row.
- **Details** has TypeScript's message, full types, **Copy report** and **Report a problem**.
- It keeps your scroll position and open lists while you edit. Screen readers hear each row in full.

**New**

- "Property does not exist" errors are explained: where the property is instead ("Exists at `size.width`"), when it exists, or a similar name as a question.
- Wrong `return` values are explained.
- **Open comparison (TypeTangle)** in the Quick Fix menu.

**Changed**

- **TypeTangle: Show differences** is now **TypeTangle: Open comparison**.
- The status bar shows TypeTangle only when there is something to open or a check failed. The `{}` beside TypeScript says whether it is on.
- "Not iterable" errors are left to TypeScript.

## 0.2.3

- Icon: transparent outer background, higher resolution.
- Tighter README.

## 0.2.2

- Plain hyphen in the extension name.

## 0.2.1

- "Try an example" now shows a realistic API-to-form mismatch with five nested differences.

## 0.2.0

- New: **TypeTangle: Try an example** opens a scratch file with three differences behind one error. Offered once after install, and from the empty panel.
- Changed: the status bar and panel now tell apart a clean file, errors TypeScript's own message already covers, and errors TypeTangle doesn't explain.
- Fixed: overlapping text in a narrow panel.

## 0.1.2

- Fixed: a JSX attribute that a later spread may override is no longer reported.
- Fixed: unsaved text from a discarded or closed file no longer affects other files.
- Fixed: hover, panel and commands never use results from before your latest edit.
- Changed: **Report a problem** copies the report to the clipboard and opens a blank issue, with nothing from your code in the URL.
- Panel navigation works with the keyboard.
- The panel view and command now say "Differences".
- New name and description on the Marketplace.

## 0.1.1

- Sharper icon.

## 0.1.0

First public version.

- Hover that lists every missing or mismatched property as flat full paths from the root (muted prefix, bold leaf), clustered by top-level property, with long paths elided in the middle.
- Arrays written as literals report the element index (`items[2].price`); a problem repeated in more than three elements is shown once with a count.
- Bottom panel with Actual and Expected columns, colored types and a stacked layout for narrow panels.
- Optional end-of-line summary (off by default), optional CodeLens, copy report, report a problem.
- Union members are matched by their discriminant, with the closest member named.
- Handles deeply nested and recursive types, with a work budget so the editor never stalls.
- Notes when a project uses a different TypeScript version than the bundled one.
