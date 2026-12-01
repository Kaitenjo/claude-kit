# JSDoc

Every `.ts` file except `*.spec.ts`:

- Every top-level declaration (function, class, const, type, interface, enum), exported or not, has a JSDoc; so does each member of a `type`/`interface`/`enum`.
- Functions and methods: `@param` for each parameter, `@returns` if it returns a value, `@throws` if it can throw.
- Always multi-line, never `/** Text. */`:

  ```ts
  /**
   * Text.
   */
  ```
