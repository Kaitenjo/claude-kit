# Templates

Every Xaendar template.

## Opening tag order

1. element ref `#name`
2. conditional structural directives `@if (…) { *name(…) }`
3. structural directives `*name(…)`
4. conditional directives `@if (…) { @@name(…) }`
5. directives `@@name(…)`
6. conditional attributes and inputs `@if (…) { name="…" }`
7. attributes and inputs: `name="…"`, `[(name)]="signal"`, `class`, `style`, `part` and their `class.x`, `style.x`, `part.x` bindings
8. conditional events `@if (…) { (name)="…" }`
9. events `(name)="…"`

- "Conditional" means any block in the tag (`@if`/`@else if`/`@else`, `@switch`). A block keeps the position of its first group and is not reordered by name. Keep each block to one group when you can; when the branches of one condition need different groups, keep a single `@if`/`@else` (never `@if (x)` … `@if (!x)`).
- Inside each group, and inside a block, sort alphabetically by the full name as written, prefixes included: `attr.aria-hidden` before `attr.data-p`, `@@pBind` before `@@pRipple`, `(blur)` before `(click)`.
- `class`, `style`, `part` sort among the attributes (`aria-label`, `class`, `data-p`); their `class.x`/`style.x`/`part.x` bindings follow right after them, or take their alphabetical place when they are absent.
- Groups 6–9 keep this order, alphabetical inside, between a directive's parentheses.

```html
<button
  *exVisibleWhen(condition="{shown()}")
  @if (highlighted()) {
    @@exTint(color="#fde68a")
  }
  @@exTooltip(text="{hint()}" (opened)="track($event)")
  @if (locked()) {
    disabled
  }
  class="{`btn ${kind()}`}"
  type="button"
  @if (editable()) {
    (click)="edit()"
  }
  (focus)="select()"
>
  Edit
</button>
```

## Conditions and `@let`

- A condition and its negation are one `@if (x) { … } @else { … }`, never two blocks.
- One expression compared with several values is one `@switch` with a `@case` per value (stacked `@case`s share a branch) and `@default` when needed, never separate blocks or an `@else if` chain (which also share generated names).
- `@let` names a part of a signal read several times (`@let address = user().address;`), instead of a getter only shortening the access. Computations stay in the class (`computed`, getters, methods): never `@let total = price() * quantity();`.

## Format

The language server formats templates (Format Document, width `xaendar.format.printWidth`) with these rules:

- Interpolations: none inside property bindings (`title="{title()}"`, in directive parentheses too), one space each side in text (`{ title() }`).
- Blocks: a space after the keyword (`@if (x)`); braces as in JavaScript, `{` at the end of the keyword's line, `}` on its own line except before `@else`, `@empty`, `@placeholder`, `@catch`, `@loading`, `@error` (`} @else {`, `} @catch (error) {`, `} @error (error) {`). Blocks are never inline: one per line, content indented, in a tag too.
- No one-letter names: `@for (row of rows(); track row.id; index = $index)`.
- Self-close every element without content, native ones included (`<div class="spacer" />`); void elements require it (`<input />`).
- Never reformat inside `<pre>`.
- An element containing an element puts each child on its own indented line and its closing tag on its own line. Every element and block starts on its own line after another node (the formatter breaks `</button> <button>` and drops the space: write `{ ' ' }` when it matters). A text is never split from the element following it (`Use <code>x</code>.` stays on one line), and nothing moves next to a comment or into `<pre>`.
- An element holding only text and interpolations stays on one line (`<span class="count">{ total } items</span>`) while its opening tag is short and the line within ~120 characters; otherwise the text goes on its own indented line, unless it touches both tags (`<x-card>Text</x-card>`): on its own line it would gain visible spaces at both ends.
- An opening tag over the width wraps like the default HTML formatter (items fill each line, next lines indented, `>`/`/>` ending the last); one containing a block has one item per line and `>`/`/>` on its own line.

Whitespace: Xaendar keeps line breaks inside a text (rendered as a space) and drops whitespace-only text holding a line break; a space between two nodes on the same line stays. So two elements separated only by a line break render joined (write `{ ' ' }` when the space matters), and punctuation after an element stays on its line (`<code>a</code>,`).
