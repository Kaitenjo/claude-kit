# Code style

- Single quotes. Unused vars/params get a `_` prefix (`_event`).
- No `+`/`+=` on strings: template literals (`` `target <${element.localName}>` ``, `` out = `${out}${token('punc', '{')}` ``); `+=` stays for numbers.
- A comment over one line is a block, its text on indented lines of its own; never stacked `//` lines:

  ```ts
  /*
    the first line of the comment,
    the second line
  */
  ```
- No one-letter identifiers (variables, parameters, arrow callbacks, catch bindings, type parameters): `item`, `index`, `error`, `TValue`. Only a `for` counter is `i` (then `j`, `k`).
- Never `void` a call (`void this._load(id)`): a plain statement, or `await` / `.then`/`.catch` when the promise must be handled.
- Don't put function parameters one per line.
- No function declared inside another one (`const add = () => …`, `function`): write it at module level or as a private method, passing what it reads as parameters; state several of them share goes in an object passed to each (`DeferRun` of `_defer`). Allowed: inline callbacks passed as arguments (`items.map(item => …)`); a one-line type predicate (`const isDirective = (directive: CustomDirective): directive is Directive => directive instanceof Directive;`); a function that is itself the value returned or registered, capturing the call's state (a signal getter, a listener removed later, the `disarm` of `armTriggers`); a function written into the page with `toString()` (`eventContract`).

  ```ts
  // ✗ visit declared inside collectReads
  // ✓
  function collectReads(expression: Expression): Identifier[] {
    const reads = new Array<Identifier>();
    collectReadsOf(expression, reads);
    return reads;
  }

  function collectReadsOf(node: Node, reads: Identifier[]): void {
    …
    forEachChild(node, child => collectReadsOf(child, reads));
  }
  ```
- Conditions:
  - a condition and its negation are one `if … else`, never two `if`s;
  - `if`/`else` holding one line each is a ternary (`return x ? a : b;`, `value = x ? a : b;`, `x ? open() : close();`), unless a branch needs several statements, `throw`, `break`, `continue` or a lone `return`;
  - one value compared with several constants is a `switch` (one `case` per value, `default` when needed), never separate `if`s or an `else if` chain; `@switch` in templates.
- `@WebComponent`/`@Directive` options: `selector` first, the rest alphabetical (`selector`, `hostDirectives`, `styleUrl`, `templateUrl`).
- Empty collections: never create an empty array, `Map`, `Set` or object only to loop over or spread it, and never spread one that may be empty (a spread is several times slower than an `if`). A function whose collection may be missing returns `undefined`; the caller keeps it in a `const`, checks `?.length`/`?.size`, then loops or pushes. Never `?? []`, `|| []`, `?? new Map()`, `|| new Set()`, `...(x ?? [])`, `...(condition ? [item] : [])`, `...(x ?? {})`, `...(condition ? { key: value } : {})`, `...condition && { key: value }`. Create an object with all its members, an optional one by a ternary (`undefined` when absent), never added after creation; merge objects with `Object.assign({}, first, second)` (skips `undefined`). Test a collection by `length`/`size` (`if (items?.length)`, never `if (items)`). A value the caller expects as a collection (`return []` of an LSP handler) is fine.

  ```ts
  // ✗
  const metadatas = new Map([...(await extractComponents(file) ?? []), ...(await extractDirectives(file) ?? [])]);
  return { label, kind, ...replacementSpan && { textEdit: toEdit(replacementSpan) } };

  // ✓
  const metadatas = new Map(await extractComponents(file));
  const directives = await extractDirectives(file);
  if (directives?.size) {
    for (const [name, directive] of directives) {
      metadatas.set(name, directive);
    }
  }

  return { label, kind, textEdit: replacementSpan ? toEdit(replacementSpan) : undefined };
  ```
- Loops: never `.forEach`. An **array** is looped with an indexed `for` (`for (let i = 0; i < items.length; i++)`, `const item = items[i]`), never `for…of`, on the array where it lives (`i < this._hooks.length`), not a local alias; a variable only holds the result of a call that must not run per iteration (`const templates = documents.filter(isTemplate)`). A `Map`/`Set` (or its `.values()`, `.keys()`, `.entries()`) is looped with `for…of` directly, never copied into an array. `map`, `filter`, `some`, `reduce` are fine.
