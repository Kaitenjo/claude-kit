---
name: code-conventions
description: The user's code conventions for TypeScript and JavaScript (code style, types, imports, class members, JSDoc) and for Xaendar classes and templates (member order, signals, inputs, attribute order) and Angular classes (member order). Use before writing, editing or reviewing any `.ts`, `.js` or `.mjs` file or any `*.xd.component.html` template, in every project.
---

# Code conventions

Before writing, editing or reviewing a file, read every reference that matches it and apply it to the code you write:

| File | References |
|---|---|
| `*.ts` | [code-style.md](references/code-style.md), [typescript.md](references/typescript.md), [jsdoc.md](references/jsdoc.md) (not for `*.spec.ts`) |
| `*.ts` of a Xaendar project (one depending on `@xaendar/*`) | the ones above, plus [xaendar-conventions.md](references/xaendar-conventions.md) |
| `*.ts` of an Angular project (one depending on `@angular/core`) | the ones above, plus [angular-conventions.md](references/angular-conventions.md) |
| `*.js`, `*.mjs` | [code-style.md](references/code-style.md) |
| `*.xd.component.html` | [templates.md](references/templates.md) |

A rule in the project's own `CLAUDE.md` or `.claude/rules/` wins over these when the two disagree.
