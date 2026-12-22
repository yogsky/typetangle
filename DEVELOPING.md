# Developing TypeTangle

Develop it: open this folder in VS Code and press F5 (Run Extension), after `npm run build`. `npm run smoke` drives the real bundle against a fake `vscode`.
`node --experimental-transform-types --no-warnings scripts/preview.ts` regenerates the preview pages from real output.

## The engine

Explains **what is missing or wrong** when a big TypeScript type is rejected, instead of showing
TypeScript's single nested "Types of property 'x' are incompatible" chain.

TypeScript follows one path down and stops at the first problem. This walks source vs. target with the
real checker (`isTypeAssignableTo`, property/signature/type-argument access) and lists every leaf problem:

    ✖ 8 problems · 10 other parts match
      wrong type       id                        string  →  expected number
      wrong type       status                    "refunded"  →  expected "open" | "paid" | "shipped"
      maybe undefined  customer.email            string | undefined  →  expected string
      missing          customer.address.zip      expected string
      missing          customer.address.geo.lng  expected number
      maybe undefined  items[].price             number | undefined  →  expected number
      missing          items[].tags              expected string[]
      wrong type       meta[*]                   number  →  expected string

## Run

    npm install --legacy-peer-deps
    npm test                      # 16 tests: known answers, real @types/react cases, 400-case fuzz, 300-case complex-type fuzz
    npm run demo                  # the order example above
    node --experimental-transform-types --no-warnings src/real.ts   # React/CSS/useState examples
    node --experimental-transform-types --no-warnings src/libs.ts   # zod / react-hook-form / react-query / redux-toolkit / enterprise-generics scenarios (scenarios/*)

## What is covered

Missing props, wrong types, `T | undefined` into `T`, union members (picks the closest member, not the
first), arrays, same-generic references (`Promise<A>` vs `Promise<B>`, tuples), function params/returns,
index signatures, recursive types (cycle guard), excess properties with "did you mean", JSX attributes
(whole element at once, including missing required props), call arguments, variable declarations.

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

* Handles assignability-style errors only (2322 / 2345 / JSX attributes). Other diagnostics are untouched.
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
    npm run playground:check   # browser playground, see playground/README.md
