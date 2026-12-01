---
name: claude-kit
description: Add, move or change something in the user's personal Claude plugin (the Kaitenjo/claude-kit marketplace) so it applies to every project and every PC — a convention, an instruction, a skill, an agent, a hook, a slash command, an MCP server or a mod. Use when the user asks to put something "in the kit", to make a project's rule or skill global, to share it across projects or PCs, or to update the kit.
---

# Claude kit

The kit is the `Kaitenjo/claude-kit` repo: a plugin marketplace whose `.claude-plugin/marketplace.json` lists the plugins under `plugins/`. Work in the user's clone of it (the folder whose `git remote` is `Kaitenjo/claude-kit`; ask the user where it is when you cannot find it), never in the copy under `~/.claude/plugins/`, which the next update overwrites.

## Where each thing goes

- **Convention or instruction** → a skill. A plugin cannot ship `CLAUDE.md` or `.claude/rules/`: Claude does not load them from a plugin. Conventions for some file types go in `plugins/core/skills/code-conventions/references/<topic>.md`, listed in the table of its `SKILL.md` with the files they apply to. Another topic gets its own skill, with a description saying when to load it.
- **Mod with a hooks module** (`hooks/hooks.json` with `modules`) → its own plugin `plugins/<mod>/`, listed in `.claude-plugin/marketplace.json`: the engine refuses hooks modules in a plugin named `core`. Example: `plugins/auto-effort/`.
- **Skill, agent, hook, command, MCP server, theme** → `plugins/core/` (`skills/<name>/SKILL.md`, `agents/<name>.md`, `hooks/hooks.json`, `commands/`, `.mcp.json`, `themes/`). Reference plugin files from hooks with `${CLAUDE_PLUGIN_ROOT}`.
- **Only for some projects** (one framework, one client) → a new plugin under `plugins/`, listed in `.claude-plugin/marketplace.json`, so it can be enabled per project instead of everywhere.
- **Belongs to one project only** → leave it in that project's `.claude/`.
- **Secrets** → never in the repo: use `${ENV_VAR}` references.

When moving something out of a project, ask the user whether to remove the project copy.

## Publish the change

1. `claude plugin validate <clone> --strict` and `claude plugin validate <clone>/plugins/<name> --strict` for each changed plugin.
2. Bump `version` in the changed plugin's `.claude-plugin/plugin.json` (patch for fixes, minor for new content): without a bump, installed copies do not update.
3. Commit and push only when the user asks.

Other PCs then get it with `claude plugin marketplace update claude-kit`.
