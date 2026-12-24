# TypeTangle examples

Deliberate type errors, one behaviour per file. Everything TypeTangle is validated against is here; no other project is needed.

**In VS Code:** run `npm install` in this folder (zod, react-hook-form, react types), open it with the extension installed,
and hover a squiggle. **Open comparison** shows every explained error of the file in the TypeTangle panel. Where TypeScript's
message says it all there is no TypeTangle hover, or only a line that counts the other issues; the lightbulb and the status bar still open the comparison.

**From the repository root**, without VS Code:

    npm run show -- examples/12-function-arguments.ts    # what the hover, the panel and the report say
    npm test -- examples                                 # checks every file here

`test/examples.test.ts` pins TypeScript's errors and TypeTangle's cards for each file. After a deliberate change, review the
difference and run `npm test -- examples -u`.

| File | What it shows |
|---|---|
| `01-order-api.ts` | Missing, wrong and possibly undefined properties at several depths, in arrays and records |
| `02-zod-vs-api.ts` | An inferred zod type against a hand-written interface |
| `03-react-props.tsx` | Several wrong props on one JSX element |
| `04-action-union.ts` | An object against a discriminated union |
| `05-form-control.tsx` | react-hook-form's `Control<A>` against `Control<B>` |
| `06-big-config.ts` | A large object literal, with one likely typo |
| `07-long-text.ts` | Very long string literals and types |
| `08-react-zod.tsx` | React props fed from a zod schema |
| `09-union-mismatch.ts` | A union that fails as a whole, member by member differently, or in part |
| `10-missing-property.ts` | "Property does not exist": moved, similarly named, or only on some members of a union |
| `11-repeats-and-returns.ts` | One mistake on several lines, a wrong `return`, a lookalike that is not a rename |
| `12-function-arguments.ts` | Named and unnamed parameters, repeated calls, one plain difference |
| `13-callbacks.ts` | Callback parameters, which are checked the other way round; generics; a callback inside a callback |
| `14-deep-and-long.ts` | Deep nesting, long names, long types |
| `15-moved-properties.ts` | A reshaped type: moved, renamed and excess properties, objects with no name of their own, branded types |
| `16-tuples-and-objects.ts` | Tuples and objects in each other's place |
| `17-closest-variant.ts` | Which variant of a union the value was meant to be; one wrong value among several |
| `18-jsx-content.tsx` | Attributes, handlers and children with React's own types |
| `19-not-explained.ts` | Errors TypeTangle leaves to TypeScript, and overloads, which it explains in part |
| `20-large-union.ts` | A 51-member union as one row, an unnamed subset of it, and single names |
| `21-moved-result.ts` | One reshaped function result, breaking every way it is used |

## Where the original cases went

The first validation used ten breaking changes in a large React codebase. Each has a stand-in that keeps what made it hard,
checked under "the original validation cases are covered" in `test/examples.test.ts`.

| Original | What broke | Now |
|---|---|---|
| fontdesc | a string became an object; used in JSX, in a union and by string methods | `18-jsx-content.tsx` |
| shortcutName | a 51-member union passed to a destructured object parameter, on many lines | `20-large-union.ts` |
| draginput | input of a generic callback reshaped; its object type has no name | `15-moved-properties.ts` (`SliderChange`) |
| dragOrigin | `x`, `y` renamed with nothing alike left; branded source | `15-moved-properties.ts` (`origin`) |
| resizeOffset | `{ x, y }` became a labelled tuple | `16-tuples-and-objects.ts` (`offset`) |
| lastCoords | coordinates moved into `current`, read and written on many lines | `15-moved-properties.ts` (`last`) |
| measure | an unnamed result moved into `size`, then read, returned, spread and passed on | `21-moved-result.ts` |
| appstateTool | one variant of an intersected union reshaped | `17-closest-variant.ts` |
| sceneBounds | a tuple became an object: returned, passed nested, destructured | `16-tuples-and-objects.ts` (`Bounds`) |
| heading | a tuple became a string; mostly arithmetic errors | `19-not-explained.ts` |
