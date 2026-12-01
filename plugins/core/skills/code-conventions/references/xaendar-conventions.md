# Xaendar conventions

Every class of a Xaendar project (components, directives, plain classes). These rules add to the Class members of [typescript.md](typescript.md) and replace its order.

## Order

public fields (decorated `accessor`s included: `@Property.required`, `@Model.required`, `@Property`, `@Model`, `@Event`, `@Query`, `@Query.required`, `@Query.all`, `@Query.ref`, `@Query.refRequired`, `@Query.refAll`, `@Query.content`, `@Query.contentRequired`, `@Query.contentAll`, `@Query.contentTemplate`, `@Query.contentTemplateRequired`, `@Query.contentTemplateAll`, `@Inject`) → protected fields → private fields → getters and setters (public, protected, private) → `constructor` → `onInit` → `afterRender` → public methods → protected methods → private methods → `onDestroy`.

Inside each field group (public, protected, private), the decorated `accessor`s come first, in the order listed above. The `@Query` accessors (every variant) and the `@Inject` ones always stay together, in that order, whatever their visibility:

```ts
@Query('.panel')
private accessor _panel!: QuerySignal<HTMLElement | null>;

@Inject(CART)
private accessor _cart!: Cart;

private _openedAt = 0;
```

`computed` callbacks are lazy like arrow functions: a public `computed` reading a private field needs no constructor assignment.

## Template access

Members a template reads are `public`: the template compiler rejects private and protected ones. A module-level constant a template reads becomes a public member instead of a private one.

## Computed signals and effects

A `computed` field's callback lives in a private method `_compute<FieldName>`, one-liners included; the field only calls it. The method has an explicit return type using the type names in scope (`Array<ApiEntry & { href: string }>`, not an expanded literal). Options (`{ equals }`) stay in the `computed` call. Module-level computeds (stores) keep their callback inline.

An effect of a class (`this.effect(fn)`, `effect(fn)`) holds no code either: its whole body lives in a private method named after what it does (`_syncTitle`), returning `void`, one-liners included; the callback only calls it. Options (`onBeforeRun`, `onAfterRun`, `onCleanup`) stay in the effect call.

```ts
/**
 * The text of the rating to draw.
 */
public readonly label = computed(() => this._computeLabel());

public onInit(): void {
  this.effect(() => this._syncTitle());
}

/**
 * Computes the value of `label`.
 *
 * @returns The text of the rating to draw.
 */
private _computeLabel(): string {
  return this._labels[this.shown() - 1];
}

/**
 * Writes the label in the title of the page.
 */
private _syncTitle(): void {
  document.title = this.label();
}
```

## Inputs

- An input narrower than its default infers (literal union, nullable, `unknown`) passes its signal type to `@Property` as a generic, with the same type on the accessor; never a wider accessor cast on read:

  ```ts
  // ✗ InputSignal<string> read as `this.language() as CodeLang`
  // ✓
  @Property<Aliased<InputSignal<CodeLang>, 'lang'>>('ts', { alias: 'lang' })
  public accessor language!: Aliased<InputSignal<CodeLang>, 'lang'>;
  ```
- An input with an `alias` declares it in its type, `Aliased<InputSignal<T>, 'alias'>` (`@xaendar/core/signals`): templates, `createComponent` and `renderToString` bind it by the alias only.
- A `transform` taking another type declares it as the signal's second type argument, or `@Property` does not compile: `@Property(0, { transform: (value: string) => Number(value) }) public accessor size!: InputSignal<number, string>;`.
- An input the class also writes, bound two-way by the parent (`[(value)]="count"`), is a model: `@Model(default)` on `public accessor value!: ModelSignal<T>` (same generic and `Aliased` rules, no `transform`). Never a `@Property` `x` plus an `@Event` `xChange` plus a local signal copying the input: the model is the state, at the memory cost of one input.
- Any type works, imported aliases included (the parent's type-check reads it through the accessor). Statically bound inputs (`kind="tip"`) are type-checked as `string`, so a literal union rejects static values.

## Module signals

- A module-level signal a template reads is imported by the template (`@import { count } from './cart.store.ts'`); the class reads it directly (`count()`), never copies it into a member (`public readonly count = count;`) or forwards it by a method.
- Bindings follow any signal they read at runtime, but the type-check recognizes a signal only by its declared type: annotate a member initialized by an application function or from another object (`level = readLevel()`, `this.log = target.log`) with a type of `@xaendar/core/signals`, so `@if` conditions narrow it.

