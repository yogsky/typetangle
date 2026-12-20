# Real-world error hunt

Goal: take real public TypeScript error reports, reproduce each one against the library versions in the report, and
compare what TypeScript says with what TypeTangle says. Run any case with:

    cd hunt/r3-bootstrap && npm install --ignore-scripts --legacy-peer-deps
    node --experimental-transform-types --no-warnings ../../scripts/run-project.ts tsconfig.json

## Scoreboard (round 2: 15 reports tried)

**12 reproduced, 3 did not.** 10 of the 12 use the report's own code; the other two (b1, b2) are rebuilt from a description.
"Win" = TypeTangle gives the user something TypeScript did not. "Tie" = same culprit, similar effort. Nothing here is hand-picked
for TypeTangle: every report I could reproduce is listed, including the ones where TypeTangle adds nothing.

| # | report | what TypeScript says | what TypeTangle says | verdict |
|---|---|---|---|---|
| r1 | react-hook-form/resolvers#648 (yup, `yup.boolean()` optional) | 4 lines, ends at `boolean \| undefined` not assignable to `boolean` | `haveACoupon` may be `undefined` | tie (TypeTangle shorter) |
| r3 | react-bootstrap#6941 (`<Button as="a" onClick>`) | handler param is `MouseEvent<HTMLButtonElement>`; "missing charset, coords, download, hreflang, and 19 more" | `onClick(event)<T>`: `HTMLButtonElement` → expected `HTMLAnchorElement` (23 properties missing) | win (names the real mismatch, after a fix, see below) |
| r4 | elysia-openapi#362 (partial Scalar config) | missing "showSidebar, showDeveloperTools, operationTitleSource, theme, and 21 more" | all 25 fields, each with its expected type | **win** |
| r6 | vercel/satori#765 (plain object as `ReactNode`) | "missing children, key from `ReactPortal`" (the wrong union member) | `key` is missing, closest match (1 of 3) `ReactElement` | win |
| r9 | together-typescript#264 (streaming delta) | one property per round (`name`, then `id, type`) | all three at once: `id`, `function.name`, `type` | **win** |
| r10 | rdflib.js#451 (`NamedNode` vs `NamedNode`) | "'NamedNode' is missing ... from type 'NamedNode'" | same, plus "two different declarations with the same name" | tie (slight) |
| r11 | TanStack/query#12837 (vue-query `QueryClient`, exactOptionalPropertyTypes) | 7-line chain ending in the `isMutating` parameter | `isMutating` takes `filters: undefined \| {…} \| Ref \| ComputedRef` but is called with `NoInfer<Omit<TMutationFilters, "status">>` | tie (TypeTangle shorter) |
| r12a | microsoft/TypeScript#49347 | blames the pagination branch (`paginate, currentPage, totalPages, onChangePage`) | `columns` is missing | **win** |
| r12b | microsoft/TypeScript#49528 (mutually exclusive props) | `toCompany` not assignable to `undefined` | same, plus the union member it compared against | tie (slight) |
| r5 | goober#472 (`styled(Component)`) | overload error naming `Element \| ElementClass` | nothing (declined to guess which overload) | no explanation, on purpose |
| b1, b2 | TanStack/form#1957 and an AnswerOverflow thread (zod `.default()`) | names 1 field | names all 5 fields | **win** (rebuilt from the description) |
| c1, c2 | Drizzle insert; `ZodType<Interface>` | 1 field / `_type.email` | 6 / 7 problems | win (typical patterns, not one report) |

Tally of the 12 reproduced report cases: **7 wins, 4 ties, 1 deliberate no-answer**, 0 cases where TypeTangle was worse after the fixes below. (c1, c2 are typical patterns, not reports, so they are not counted.) Not a "30 errors" story yet.

**Not reproduced** (installed the pinned versions, got no error): sanity-io/ui#1021, fastify-zod-openapi#331 (different
error from the one reported), react-autosize-textarea#146. Earlier: two TanStack public repro repos and an rhf resolver pattern.

**Reports without a runnable repro** (nothing to run): shadcn/ui#4514, TypeScript#58271 (depends on `@tanstack/react-router`
types, the maintainer could not reduce it either), deno-slack-sdk#279, resolvers#675 (sandbox not in the text).

## Bugs the hunt found in TypeTangle (all fixed, with tests)

* **False rename.** `formTarget` was offered as a typo for `target` while comparing `HTMLButtonElement` with
  `HTMLAnchorElement`. Renames are now only guessed for object-literal types, never between two named interfaces/classes.
* **Wall of "missing".** Two named interfaces with more than 8 missing properties now become one `wrong type` line
  with a sample of what is missing (`23 properties missing: charset, coords, ...`), instead of 23 lines.
* **Fake `#private` property.** `["#private"]  expected any` appeared for TanStack's `QueryClient` (an ES private field).
  `#` members are now skipped.
* **Explained the wrong overload.** For goober, TypeTangle compared against the first overload while TypeScript reported the last.
  For an overloaded call (TS2769) TypeTangle now only explains when TypeScript's own message names the type it compared against.

## What is still not proven

* Zero errors from a real work codebase. Everything is from public reports.
* 12 report-backed cases is not 30. Most public issues have no self-contained repro, which is the main bottleneck.
* TypeTangle always runs on TypeScript 5.9.3 here; a few reports used 4.x/6.x (errors reproduced anyway).

---

# Round 1 (earlier)

Each folder pins the library versions from the report it came from. Run one with:

    cd hunt/case-tsform && npm install --ignore-scripts --legacy-peer-deps
    node --experimental-transform-types --no-warnings ../../scripts/run-project.ts tsconfig.json

| case | where it comes from | how faithful |
|---|---|---|
| `case-tsform/b1` | TanStack/form#1957 (zod v4 `.default()` → StandardSchemaV1), react-form 1.27.6 | reproduced from the issue's description |
| `case-tsform/b2` | AnswerOverflow thread "enum default … `input.beverage` incompatible" | reproduced from its description, schema widened to a realistic size |
| `case-rhf/a2,a3,a4` | react-hook-form#8689 / #4965 family, shadcn/ui#4514 (`UseFormReturn` / `Control` generic mismatch), rhf 7.52.2 | my reconstruction of the pattern, not verbatim |
| `case-orm/c1` | the everyday Drizzle `insert().values()` mismatch | typical pattern, not from one issue |
| `case-orm/c2` | colinhacks/zod#372 / #2807 (`ZodType<Interface>`) | typical pattern |

Not reproduced: two public repro repos (snigdha920/tanstack-zod, thobas-dnvgl/tanstack-demo) type-check cleanly with
current dependency versions, and an rhf `zodResolver` pattern that compiled fine at rhf 7.52.2 + resolvers 3.9.0.

## What TypeTangle did

| case | TypeScript names | TypeTangle names |
|---|---|---|
| b2 (zod defaults into TanStack Form) | `input.beverage` (one field) | all 5 fields with `.default()`: the cause is obvious |
| c2 (`ZodType<Customer>`) | `_type.email` (one field) | 7 problems (`email`, `age`, `address.zip`, `address.geo.lng`, `tags[]`, `plan`, `createdAt`) |
| c1 (Drizzle insert) | 1st unknown property, against one overload | 6 problems: missing `name`, wrong `age`, `plan`, `settings.theme`, missing `settings.locale`, wrong `bio` |
| a2/a3/a4 (rhf) | 3-9 line chains, usually enough | same culprit, listed cleanly; no big win here |

## Bugs this found in TypeTangle (fixed)

* zod: `ZodObject<…>` vs `ZodType<Customer>` produced 60+ lines, the same 7 problems repeated under `_type`, `_output`,
  `_input`, `_parse`, `_parseSync`, `_parseAsync`. Now: compare what the subclass passes up as `Output`/`Input`
  (walks base types, substitutes type parameters), skip `_`-prefixed internal methods, show each problem once.
* Bundled extension had no TypeScript lib files (arrays and `Record` silently degraded). Now shipped under `dist/lib`.
* `did you mean` now prefers names missing from the object (`password` → `pass`).
