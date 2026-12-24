# Developing TypeTangle

Develop it: open this folder in VS Code and press F5 (Run Extension), after `npm run build`. `npm run smoke` drives the real bundle against a fake `vscode`.

The README's pictures are written to `out/`; look at them, then copy them to `media/`:

    npm run package && node scripts/screenshots.mjs      # ui-*.png: the packaged extension in your VS Code, with a throwaway profile (macOS)
    node --experimental-transform-types --no-warnings scripts/demo-gif.ts && python3 scripts/make-gif.py     # the GIF, needs Chrome and ffmpeg

`scripts/preview.ts` renders hover and panel as HTML pages for a quick look without VS Code.

## The engine

Explains **what is missing or wrong** when a big TypeScript type is rejected, instead of showing
TypeScript's single nested "Types of property 'x' are incompatible" chain.

TypeScript follows one path down and stops at the first problem. This walks source vs. target with the
real checker (`isTypeAssignableTo`, property/signature/type-argument access) and lists every leaf problem:

    ✖ 8 mismatches · 10 other values match
      Wrong type        id                        actual: string, expected: number
      Wrong type        status                    actual: "open" | "paid" | "refunded" ("refunded" is incompatible), expected: "open" | "paid" | "shipped"
          "refunded"
      May be undefined  customer.email            actual: string | undefined, expected: string
      Missing           customer.address.zip      actual: missing, expected: string
      Missing           customer.address.geo.lng  actual: missing, expected: number
      May be undefined  items[].price             actual: number | undefined, expected: number
      Missing           items[].tags              actual: missing, expected: string[]
      Wrong type        meta[key]                 actual: number, expected: string

## Run

    npm install --legacy-peer-deps
    npm test                      # known answers, every file in examples/ and test/fixtures/, presentation rules, two fuzzes
    npm run show -- examples/01-order-api.ts   # hover, panel and report as plain text
    node --experimental-transform-types --no-warnings src/real.ts   # React/CSS/useState examples
    node --experimental-transform-types --no-warnings src/libs.ts   # zod / react-hook-form / react-query / redux-toolkit / enterprise-generics scenarios (scenarios/*)

## What is covered

Missing props, wrong types, `T | undefined` into `T`, union members (picks the closest member, not the
first), arrays, same-generic references (`Promise<A>` vs `Promise<B>`, tuples), function params/returns,
index signatures, recursive types (cycle guard), excess properties with "did you mean", JSX attributes
(whole element at once, including missing required props), call arguments, variable declarations, return values.

## Changing what people see

Decide against the rules below first, then change it, then read `npm run show` for a few examples. Pin the decision in a test:
`test/direction.test.ts` for Actual and Expected, `test/ux.test.ts` for layout and wording, `test/fixtures.test.ts` for whole
files. Open VS Code last, once, for what text cannot show: colour, wrapping, focus. A new edge case becomes a file or a few
lines in `test/fixtures/`, never a dependency on another project. `examples/` is for everyday situations: a contract that changed on
one side, in code people would write.

## The interface

The job is to say what is wrong with the least reading, in this order of priority: correct, simple, consistent,
readable, complete on demand, good-looking. Everything on screen has to answer one of four questions:
**what** is wrong, **where**, what the code **has**, what is **expected**. Anything else sits behind a disclosure or goes.

### Hover: enough on its own

The reader has to be able to skip TypeScript's message and still understand the error from ours. Where that message is a
plain sentence there is nothing to skip: no hover, or one line when the same comparison has more.

1. **A sentence** when one says it: where a missing property is (`Exists at size.width`), what a name was probably meant to be
   (`Did you mean …?`), when a property exists (`Exists when ok === true`), which property a value's type belongs to.
2. **Nothing** when TypeScript's message is a plain sentence about this very value (`isPlain`) and the comparison has nothing else.
3. **A count of the others** (`othersLine`) when it is plain but the same comparison has more: `5 other issues in settings`.
   It leaves out what this squiggle is about, and never counts another value's errors.
4. **The comparison** otherwise: the panel's Property / Actual / Expected, up to three rows, then "+N more". It is always whole:
   what TypeScript already named is in it, and it never starts with "Also". A path all rows share is said once above them.

"Plain" is read from the codes of the message (`Told.structural` in `src/native.ts`): it stops being plain when it explains
itself through the parts of a type (properties, parameters, overloads) or prints whole object shapes. An unknown code is not
plain. Length plays no part.

A hover is about one diagnostic, a card can cover many. Each range knows the path its squiggle is on (`pathWithin`), and
`inDiagnostic` takes the findings at or under it. The rest of the card is only ever counted (3), never named.
`worthShowing` decides what the panel, the status bar and the Quick Fix have, so a missing hover never hides an error.

### Panel: the whole comparison

1. Heading: one problem in words (`listen › topic accepts the wrong type`), or `order: Order` and a count. On the right, the lines TypeScript reported.
2. Context, only when the heading does not already say it: the call, or the variable and its type.
3. Property / Actual / Expected, the same columns for one problem as for many and for every card of the page
   (`columnWidths` sizes them by content, between bounds), stacked when narrow. Rows follow the order
   the required type declares. Siblings sit under one muted parent, and so do a function's result and what it is passed.
   A row gives its line only when the card or its group does not.
4. Behind a disclosure: the rest of a long union, the available properties, and **Details** (whole signatures, named unions
   written out, the shapes of variants, TypeScript's message, copy, report). What a name or a condition replaces is always here.

A property that does not exist has no Actual and Expected. Its column says what kind of lead it holds: "Exists at" when all are
verified, "Did you mean?" when all are guesses, "Where to look" when they differ (each row then says which). That is the only other layout.

A name leads to the code it names: a group's path, the variable, function or parameter in a heading, a named type wherever it
stands. These are `role="link"` spans, not buttons, so long types can wrap. In a group heading the chevron folds and the path
navigates. Type names are resolved through the checker's symbols (`src/names.ts`), never by spelling. A name that stands for two
types, or comes from a library, is colored but has no link.

### Rules for every surface

* **Actual is what the reader's code has, Expected is what is required of it.** In the engine those words mean
  assignability direction, which flips for function parameters. Such issues carry `input: true` (odd parameter depth),
  and `sides()` is the only place that turns them into words ("accepts `number`", "must accept `string`"). Never swap
  columns anywhere else.
* Actual is the whole type. When only some union members fail they are marked in place: a wavy line and a tint in the panel, bold
  and a tint in the hover, "(incompatible)" for screen readers. `Issue.members` comes from the checker. When the member is not
  in the text (a name hides it), a note says which. One member never stands in for the union.
* `L12` always means a line of the reader's code. Where something is required is a link on the Expected type.
* Paths are shown with `›` where they enter a function (`onChange › event.id`), never as a call. `displayPath` is the key
  for grouping; `pathLabel` is what people see.
* `When x === y` is said only when that test really leaves those variants and no others (`src/when.ts`); "Closest variant" is a
  guess. `whenText` is the only place that writes a condition. Tags are looked at before
  anything else, so a variant is never suggested that the tag rules out.
* In a heading a name is colored and linked as a type only when the checker resolves it to one (`rootSegsOf`).
* Say a name once. Use the name from the source (parameter, function, variable); "argument 2" when there is none.
* A guess reads as a guess: "Did you mean x?" when its type would fit, "Similar property: x · incompatible type" when not.
* "Exists at" is a fact the checker confirmed (`soleLocation`): one place, a type that fits, never optional. It goes under
  "Missing", in the note style, and never says moved, renamed or why.
* The Actual cell holds the value. Anything that explains it goes on its own line beneath.
* A row is something TypeScript would reject. `test/excess.test.ts` checks that for extra properties against the compiler.
* A union that fails as a whole is just its type, without a count: the type is what is wrong. Its members are in Details.
* Findings are data (`when`, `closest`, `members`, `hint`, `elements`, `lacking`). Only `src/render.ts` turns them into words, and
  nothing reads words back.
* One name for one action: **Open comparison**. The status bar shows only what can be opened or what broke; every quiet
  state is in the language status item, so nothing ever looks switched off.
* Icons repeat what the words say and never carry meaning alone. Links are words, because VS Code gives a markdown
  link no accessible name from its tooltip.

### What was decided about each element

| Element | Decision | Why |
|---|---|---|
| Heading, Actual, Expected | keep | they are the answer |
| Reported lines, `L12` on a row | keep, only for the reader's code | "where"; mixed meanings made it a puzzle |
| Kind icon | keep | quick scanning; the words say the same |
| Context line | simplify | dropped when the heading already says it |
| Union member list | simplify | marked in place; the rest on request |
| Hover rows | simplify | three at most, only for the error under the cursor |
| Type links | simplify | an underline on hover and focus only; the wavy line means "does not fit" |
| Copy report, Report a problem, TypeScript's message | fold into Details | they do not explain the error |
| "10 other properties match", "TypeScript reports 2 errors here" | remove from hover and panel | nothing to act on |
| Kind column, repeated path prefixes, box around each card | remove | the same fact twice, or decoration |
| Setting to hide the Quick Fix, sort options | defer | no evidence anyone needs them |

`clusters()` decides order for hover, panel and report. `combined()` joins "wrong type" and "may be undefined" on one
property into one row. `summarize()` writes the headings.

Union members that fail identically are grouped in the engine (`diffUnionSource`), so the issue cap counts
findings, not members. Missing properties (TS2339 / TS2551, `src/property.ts`) are grouped per type and file.

## How it was checked

* 400 random big types (avg 36 props), 1-8 random corruptions each: **400/400 exact**, 0 missed, 0 false alarms.
  Mutation-checked: with array-element diffing disabled it fails (397 misses); restored, it passes.
* 300 random types (avg 98 props) with the *target* hidden behind complex type machinery (mapped types, key remapping,
  conditional types, `Pick & Omit`, `Readonly`, generic aliases, split intersections, decoy union members):
  **300/300 exact**, 0 missed, 0 false alarms. The first run scored 156/300 and exposed real engine bugs, since fixed.
* TypeScript's own explanation names only ~14-15% of the injected problems in both fuzzes.
* Speed: 300 big errors explained in ~0.4s (TypeScript's own check of them: ~1.7s).
* `scenarios/`: nine realistic mistakes against zod, react-hook-form, @tanstack/react-query, @reduxjs/toolkit and
  enterprise-style generics (descriptor types, 12-member action unions, `Record<EventName, Handler>`, `satisfies`,
  constraints). No ground truth here; output was read by hand. Results: every one produced plausible output or a clean
  single leaf (branded types, template literals), none crashed, all <0.1s.

## Known limits

* Handles assignability-style errors (2322 / 2345 / 2739 / JSX attributes) and missing properties (2339 / 2551).
  Other diagnostics, such as arithmetic (2362 / 2363) or iteration (2488), are untouched.
* Assignments to an existing variable (`x = value`) are not explained.
* Missing properties on primitives and built-ins (`window.x`, `"a".foo`) are left to TypeScript.
* Generic variance: diffing type arguments pairwise can name a different culprit than the checker would.
* Functions: first call signature only (no overload reasoning).
* Excess-property reporting relies on `ObjectFlags.FreshLiteral`, present at runtime but not in the public typings.
* The fuzzes use synthetic shapes and the expected answers are the author's. Overloaded calls (TS2769) are compared
  against one overload only and say so.
* Branded types and template-literal types give a single leaf, same as TypeScript.

## Packaging

    npm run package     # builds typetangle.vsix
    npm run stress      # huge generated types with a known set of mistakes
    npm run smoke       # real bundle against a fake vscode

## Releasing

1. Set the version in `package.json` and `package-lock.json`, and add its heading to `CHANGELOG.md` (`## 0.3.0`).
2. Push `main` and wait for CI. The Marketplace page loads its pictures from there.
3. `git tag v0.3.0 && git push origin v0.3.0`

`.github/workflows/publish.yml` checks that the tag, version, changelog and `main` agree, runs every check, and publishes the package it tested
to the VS Code Marketplace and [Open VSX](https://open-vsx.org/extension/EdenViz/typetangle). If one of them fails, re-run that job alone.

One-time setup, no token involved:

* GitHub, Settings > Environments: create `marketplace`. Add yourself under "Required reviewers" to approve each release by hand, and allow only `v*` tags.
* [Marketplace](https://marketplace.visualstudio.com/manage), publisher EdenViz > Trusted Publishing > Create: owner `yogsky`, repository `typetangle`, workflow `publish.yml`, environment `marketplace`.
* [Open VSX](https://open-vsx.org/user-settings/trusted-publishers): register a trusted publisher for `EdenViz.typetangle` with the same four values.
