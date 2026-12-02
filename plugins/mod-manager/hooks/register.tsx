import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { ModRow } from '../types'

const PANE = 'mod-manager'
const TITLE = 'Mods installate'

const rows = atom({ plugin: 'mod-manager', key: 'rows' } as const, null)
const busy = atom({ plugin: 'mod-manager', key: 'busy' } as const, null)
const error = atom({ plugin: 'mod-manager', key: 'error' } as const, null)
const SWITCH_STEPS = 4
const FRAME_MS = 45
// The plugins as the session loaded them: the source of the mods loaded only
// for this session (`session` scope), which `claude plugin list` does not know.
const loaded = atom({ plugin: 'engine', key: 'plugins' } as const, undefined)

async function sessionMods($: EngineInterface, known: readonly ModRow[]): Promise<ModRow[]> {
  const names = new Set(known.map(mod => mod.id.split('@')[0]))
  return ((await read($, loaded)) ?? [])
    .filter(one => one.scope === 'session' && !names.has(one.name))
    .map(one => ({
      id: one.name,
      title: one.name,
      description: one.state === 'failed' ? 'Caricata solo in questa sessione, con un errore' : 'Caricata solo in questa sessione',
      isEnabled: one.state !== 'disabled',
      scope: null,
    }))
}

type Listed = {
  id: string
  scope: string
  enabled: boolean
  installPath?: string
}

const TOGGLABLE = new Set(['user', 'project', 'local'])

async function readJson($: EngineInterface, path: string): Promise<Record<string, unknown> | null> {
  try {
    return JSON.parse(await $.fs.read(path)) as Record<string, unknown>
  } catch {
    return null
  }
}

/** A plugin is a mod when its hooks file lists a hooks module. */
async function describe($: EngineInterface, one: Listed): Promise<ModRow | null> {
  if (one.installPath === undefined) return null
  const manifest = await readJson($, `${one.installPath}/.claude-plugin/plugin.json`)
  if (manifest === null) return null
  const hooksPath = typeof manifest.hooks === 'string' ? manifest.hooks : './hooks/hooks.json'
  const hooks = await readJson($, `${one.installPath}/${hooksPath.replace(/^\.\//, '')}`)
  if (hooks === null || !Array.isArray(hooks.modules) || hooks.modules.length === 0) return null
  const name = one.id.split('@')[0] ?? one.id
  return {
    id: one.id,
    title: typeof manifest.displayName === 'string' ? manifest.displayName : name,
    description: typeof manifest.description === 'string' ? manifest.description : '',
    isEnabled: one.enabled,
    scope: TOGGLABLE.has(one.scope) ? (one.scope as ModRow['scope']) : null,
  }
}

async function refresh($: EngineInterface): Promise<void> {
  try {
    const { exitCode, stdout, stderr } = await $.process.run(['claude', 'plugin', 'list', '--json'])
    if (exitCode !== 0) throw new Error(stderr.trim() || `claude plugin list: exit ${exitCode}`)
    const listed = JSON.parse(stdout) as Listed[]
    const found = await Promise.all(listed.map(one => describe($, one)))
    const mods = found.filter((one): one is ModRow => one !== null)
    mods.sort((a, b) => a.title.localeCompare(b.title))
    await update($, rows, () => mods)
    await update($, error, () => null)
  } catch (cause) {
    await update($, error, () => `Impossibile leggere le mod: ${String(cause)}`)
  }
}

async function placeKnob($: EngineInterface, id: string, at: number): Promise<void> {
  await update($, busy, () => ({ id, at }))
}

/** Slides the switch's knob one cell a frame, from one end to the other. */
async function slide($: EngineInterface, id: string, from: number, to: number): Promise<void> {
  const step = Math.sign(to - from)
  for (let at = from + step; step !== 0 && at !== to + step; at += step) {
    await $.clock.sleep(FRAME_MS)
    await placeKnob($, id, at)
  }
}

async function toggle($: EngineInterface, mod: ModRow): Promise<void> {
  if (mod.scope === null || (await read($, busy)) !== null) return
  const from = mod.isEnabled ? SWITCH_STEPS : 0
  const to = SWITCH_STEPS - from
  await placeKnob($, mod.id, from)
  try {
    const verb = mod.isEnabled ? 'disable' : 'enable'
    // The knob slides while the command runs, so the press answers at once.
    const motion = slide($, mod.id, from, to)
    const { exitCode, stderr, stdout } = await $.process.run([
      'claude', 'plugin', verb, mod.id, '--scope', mod.scope,
    ])
    await motion
    if (exitCode !== 0) {
      await update($, error, () => (stderr || stdout).trim() || `claude plugin ${verb}: exit ${exitCode}`)
      await slide($, mod.id, to, from)
    } else {
      $.ui.toast(`${mod.title} ${mod.isEnabled ? 'spenta' : 'accesa'}`)
    }
  } finally {
    await refresh($)
    await update($, busy, () => null)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'mods', description: 'Mostra le mod installate in un pannello laterale' })
    void refresh($)
    return next(e)
  })

  on('command.run', { command: 'mods' }, async $ => {
    void refresh($)
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Pannello delle mod aperto.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)

    /**
     * A switch: a track with a knob that slides to the right when it turns on.
     * Drawn as a plain Button so every surface can press it.
     */
    const toggleSwitch = (id: string, at: number, label: string, isBusy: boolean) => {
      const isOn = at === SWITCH_STEPS
      const isLit = at * 2 >= SWITCH_STEPS
      return (
        <Button key={`toggle:${id}`} label={label} plain dimColor={isBusy} onPress={() => toggle($, mods.get(id)!)}>
          {at > 0 && <Text color={isLit ? 'success' : undefined} dimColor={!isLit}>{'━'.repeat(at)}</Text>}
          <Text color={isOn ? 'success' : undefined} bold>{isLit ? '●' : '○'}</Text>
          {at < SWITCH_STEPS && <Text dimColor>{'─'.repeat(SWITCH_STEPS - at)}</Text>}
        </Button>
      )
    }
    const installed = await read($, rows)
    const list = installed === null ? null : [...installed, ...(await sessionMods($, installed))]
    const mods = new Map((list ?? []).map(mod => [mod.id, mod]))
    const working = await read($, busy)
    const problem = await read($, error)

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="flex-start">
          <Button key="refresh" label="↻" plain onPress={() => refresh($)} />
        </Box>
        {problem !== null && <Text color="error">{problem}</Text>}
        {list === null && problem === null && <Text dimColor>Caricamento…</Text>}
        {list !== null && list.length === 0 && <Text dimColor>Nessuna mod installata.</Text>}
        {(list ?? []).map(mod => (
          <Box key={mod.id} flexDirection="row" justifyContent="space-between" gap={2}>
            <Box flexDirection="column" flexShrink={1}>
              <Text bold>{mod.title}</Text>
              {mod.description !== '' && <Text dimColor>{mod.description}</Text>}
            </Box>
            <Box flexDirection="column" alignItems="flex-end" flexShrink={0}>
              <Text color={mod.isEnabled ? 'success' : undefined} dimColor={!mod.isEnabled}>
                {mod.isEnabled ? '● Abilitata' : '○ Disabilitata'}
              </Text>
              {mod.scope !== null && mod.id.split('@')[0] !== $.plugin.name && (
                toggleSwitch(
                  mod.id,
                  working?.id === mod.id ? working.at : mod.isEnabled ? SWITCH_STEPS : 0,
                  mod.isEnabled ? 'Spegni' : 'Accendi',
                  working !== null,
                )
              )}
            </Box>
          </Box>
        ))}
      </Box>
    )
  })
}
