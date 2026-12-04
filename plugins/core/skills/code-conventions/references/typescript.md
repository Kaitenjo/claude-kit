# TypeScript

## Types

- Strict `tsconfig.json`; explicit parameter and return types on public functions.
- No implicit `any`: precise types, or `unknown` + narrowing. Unavoidable casts go through `as unknown as <T>`.
- `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess` may be off: handle optionals explicitly and validate at runtime where it matters.
- Derive a type from its sources (`Pick`, `Omit`, `Exclude`, `Extract`, `Parameters`, `ReturnType`, mapped types, `Type['member']`…) instead of redefining it; a standalone type only for members that exist nowhere else.
- `readonly` on properties/arrays never reassigned, especially in shared models.
- Never `window`, `global` or `self`: the global object is always `globalThis` (`globalThis.addEventListener(…)`, `globalThis.location`), but for a symbol-keyed global (below).
- A global the standard library lacks (`trustedTypes`, a property a script sets on the page) is declared by module augmentation in a `.d.ts` of the package (`src/globals.d.ts`), its type in a `*.type.ts`: a `var` inside `declare global` adds it to `globalThis`, and an `interface Window { … }` there adds it to `Window` too when it lives on the page's window. It is then read as `globalThis.name`; never through a cast (`globalThis as unknown as { … }`, `(window as any)`).

  ```ts
  // ✗ (window as unknown as { trustedTypes?: TrustedTypePolicyFactory }).trustedTypes
  // ✗ global.trustedTypes, window.trustedTypes
  // ✓ src/globals.d.ts
  declare global {
    var trustedTypes: TrustedTypePolicyFactory | undefined;
    interface Window {
      trustedTypes: TrustedTypePolicyFactory | undefined;
    }
  }
  export { };

  // ✓ use
  const policy = globalThis.trustedTypes?.createPolicy('app', rules);
  ```
- The one exception is a global keyed by a symbol: `declare global` cannot add a symbol key to `globalThis` (a `var` needs a name), so it goes in `interface Window` with a computed key, and that global alone is read through `window[KEY]`. Every global with a name stays on `globalThis`.

  ```ts
  // ✓ src/globals.d.ts
  import type { REGISTRY } from './registry.const';
  import type { Registry } from './registry.type';

  declare global {
    interface Window {
      [REGISTRY]: Registry | undefined;
    }
  }

  // ✓ src/registry.const.ts
  export const REGISTRY: unique symbol = Symbol('registry');

  // ✓ use
  const registry = window[REGISTRY];
  ```

## Blocks

- Never an inline `if`, `else` or `for`: the body always goes in braces, on lines of its own, even when it is a single statement (`return`, `continue`, `break`, `throw`, a call). An `if`/`else` holding one line each is still a ternary ([code-style.md](code-style.md)).

  ```ts
  // ✗
  if (!items?.length) return;
  for (let i = 0; i < items.length; i++) total += items[i].size;
  if (isOpen) close(); else open();

  // ✓
  if (!items?.length) {
    return;
  }
  for (let i = 0; i < items.length; i++) {
    total += items[i].size;
  }
  isOpen ? close() : open();
  ```

## Imports

- `import type { … }` for type-only imports; no undeclared side-effect-only imports (`noUncheckedSideEffectImports`).

## File layout (`src`)

- Suffixes: `*.type.ts`, `*.model.ts`, `*.utils.ts`, `*.decorator.ts`, `*.spec.ts`.
- One file per folder: `pippo.<suffix>.ts` lives in `pippo/` (the part before the first dot), with only its `pippo.<suffix>.spec.ts`. Grouping sub-folders are fine (`plugin/plugin-utils/plugin.utils.ts`); `public-api.ts` and `index.ts` directly under `src/` are exempt. Before adding a spec for a file not isolated this way, move it into its folder.
- Every `type` and `interface` (helper types included, specs exempt) has its own `<name>.type.ts` (`ServerShadowRoot` → `server-shadow-root.type.ts`), imported with `import type`, never declared in another file. It sits directly in the nearest `types/` folder or the one fitting what it describes (`dom/types/`), or in a grouping sub-folder (`types/tokens/`): a `*.type.ts` has no spec, hence no folder of its own (`types/server-output.type.ts`).
- Every new `*.utils.ts`/`*.model.ts` with logic needs a `*.spec.ts`: coverage stays at 100%.

## Class members

### Order

public fields → protected fields → private fields → getters and setters (public, protected, private) → `constructor` → public methods → protected methods → private methods.

Static members go with their kind and visibility; inside a group keep the existing order. Field initializers run in declaration order: a public field initialized eagerly from a private one is declared without initializer and assigned in the constructor (arrow functions are lazy, unaffected).

### Private members

Private fields and methods start with `_` (`private readonly _labels`, `private _write()`), never `#private`.

### Module constants

A module-level constant used by a single class becomes its member, private (`private readonly _codeLangs = [...]`). Module level keeps only what is exported, shared by several classes or functions, or state shared by every instance (counters, caches).

## Memory

- A piece of a long string taken with `substr`, `substring` or `slice` (13 characters or more) is not a copy: V8 keeps it as a reference to the whole original (a sliced string), which stays in memory as long as the piece does. When the piece outlives its source and the source is long (kept in a field, a cache, a `Map`, an object that lives on), copy it: `JSON.parse(JSON.stringify(value.slice(start, end)))`. A piece used and dropped within the call, or taken from a short string, stays as it is: the copy costs more than it saves. The `slice` of an array is unaffected.
- Avoid adding a property to an object after creating it, or calling `delete`: each change of shape gives the object a new hidden class (V8 map), and `delete` can turn it into a slow dictionary. Create an object with every property it will hold, an optional one by a ternary (`textEdit: replacementSpan ? toEdit(replacementSpan) : undefined`). Prefer a class for objects created in several places or in quantity: its instances share one hidden class whatever members hold a value.
- When the length of an array is known, create it with that length and filled, never with holes (`new Array<Item | null>(items.length).fill(null)`), then set it by index instead of `push`.

### Small, numerous objects

Code running once per instance of something numerous (per list item, element, binding, graph node, record) is multiplied by tens of thousands: a few bytes there are megabytes. Elsewhere, write the clearest code.

- **Arrays**: V8 grows a backing store to ~1.5 × the new length + 16 slots and never shrinks it (one element pushed into `[]`: ~184 bytes in Node, against 56 for `[item]`). Exact length: literals, `new Array(n)` filled within its length, `map`, `slice`, `concat`, rest parameters. Spare slots: `push` or an index past the end, `filter`, spread with extra elements, `Array.from` of an iterable of unknown length.
  - A list usually holding 0–1 elements is `null`, then the item itself or `[item]`, then an array of the exact number replaced by `concat` while it is small: any `push` into an array of the exact length, `[first, second]` included, reserves room for sixteen more. `push` only once the list is long enough for the copies to cost more than the room. A getter returns a shared `Object.freeze([])` when empty, if callers only read it.
  - Keep a rest parameter as it is; copy-on-write lists copy with `concat`/`slice`, never spread.
- **Sets and Maps** allocate a hash table (~140 bytes) even when empty: for 1–2 items use an exact array, or create them lazily on first insertion.
- **Closures**: a function created inside another is a new object (~60 bytes plus context) per call. Where it would be per instance, declare it once at module level or on a shared prototype, passing data as parameters or through `this`. Closures of one scope share a context: one reading a large value keeps it alive for all.
- **Verify** by measuring before and after (`process.memoryUsage().heapUsed` after `gc()`, or a heap snapshot): a seemingly lighter version can allocate more (a lazy `??= []` then `push`).
- **Document** every memory-saving choice that looks odd or worse than the obvious code (fixed argument slots instead of a closure, state in an object passed to a module function, `null` instead of an empty array, a union accepting an object or a function…) with an `N.B.` paragraph in the declaration's JSDoc: what was chosen, what it saves, which obvious alternative it avoids, and `Do not ...` replace it. Without it, the code gets "fixed" and the memory comes back.
