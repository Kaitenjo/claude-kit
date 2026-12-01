# Angular conventions

Every class of an Angular project (components, directives, pipes, services, plain classes). These rules add to the Class members of [typescript.md](typescript.md) and replace its order.

## Order

public fields → protected fields → private fields → getters and setters (public, protected, private) → `constructor` → lifecycle hooks in the order Angular calls them (`ngOnChanges`, `ngOnInit`, `ngDoCheck`, `ngAfterContentInit`, `ngAfterContentChecked`, `ngAfterViewInit`, `ngAfterViewChecked`) → public methods → protected methods → private methods → `ngOnDestroy`.

Inside each field group (public, protected, private), the fields declared through Angular come first, in this order: `input.required()`, `model.required()`, `input()`, `model()`, `output()`, `viewChild()`, `viewChildren()`, `contentChild()`, `contentChildren()`, `inject()`. The last five always stay together, in this order, whatever their visibility:

```ts
private readonly _panel = viewChild.required<ElementRef<HTMLElement>>('panel');
private readonly _items = contentChildren(ItemDirective);
private readonly _http = inject(HttpClient);
private readonly _router = inject(Router);
private _openedAt = 0;
```

`afterNextRender`/`afterEveryRender` and `effect` are called in the constructor (or a field initializer), not declared as methods.

## Dependencies

Never constructor injection (`constructor(private readonly http: HttpClient)`, `@Inject(TOKEN)` parameters): every dependency is a field initialized by `inject()`.

## Host

Never `@HostBinding` or `@HostListener`: host bindings and listeners go in the `host` property of `@Component`/`@Directive`.

```ts
@Component({
  selector: 'app-toggle',
  host: {
    '[class.active]': 'active()',
    '(click)': 'toggle()'
  }
})
```

## Computed and effects

The callback of a `computed` or an `effect` holds no code: its whole body lives in a private method, one-liners included, and the callback only calls it. Options (`{ equals }`, `{ injector }`) stay in the `computed`/`effect` call.

- A `computed` field's method is `_compute<FieldName>`, with an explicit return type using the type names in scope.
- An `effect`'s method is named after what it does (`_syncTitle`) and returns `void`; when it needs `onCleanup`, the callback passes it on (`effect(onCleanup => this._listen(onCleanup))`).

`computed` callbacks are lazy like arrow functions: a public `computed` reading a private field needs no constructor assignment.

```ts
/**
 * The text of the rating to draw.
 */
public readonly label = computed(() => this._computeLabel());

constructor() {
  effect(() => this._syncTitle());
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
  this._title.setTitle(this.label());
}
```
