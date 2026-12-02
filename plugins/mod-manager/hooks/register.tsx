import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, UiPressArgument } from 'claude-code'

import type { ModRow } from '../types'

const PANE = 'mod-manager'
const TITLE = 'Mods installate'

const rows = atom({ plugin: 'mod-manager', key: 'rows' } as const, null)
const busy = atom({ plugin: 'mod-manager', key: 'busy' } as const, null)
const error = atom({ plugin: 'mod-manager', key: 'error' } as const, null)
// The key of the element in the pane that holds the keyboard focus.
const focused = atom({ plugin: 'mod-manager', key: 'focused' } as const, null)
// When the focus last moved: a press right after it came with a click.
let focusedAt = 0
const CLICK_FOCUS_MS = 400
const SWITCH_STEPS = 3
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

async function placeKnob($: EngineInterface, id: string, at: number, to: number): Promise<void> {
  await update($, busy, () => ({ id, at, isTurningOn: to === SWITCH_STEPS, isSettled: false }))
}

/**
 * Draws the switch still at the end it came to, before the list is read
 * again: a redraw would otherwise play the slide over from its first frame.
 */
async function settle($: EngineInterface, id: string, isOn: boolean): Promise<void> {
  const at = isOn ? SWITCH_STEPS : 0
  await update($, busy, () => ({ id, at, isTurningOn: isOn, isSettled: true }))
}

/**
 * Moves the switch's knob from one end to the other. On the terminal it steps
 * a cell a frame; a surface that draws the switch as a picture animates the
 * slide itself, so it is redrawn once, at the end, and never mid-animation.
 */
async function slide($: EngineInterface, id: string, from: number, to: number, isStepped: boolean): Promise<void> {
  const step = Math.sign(to - from)
  if (!isStepped) return placeKnob($, id, to, to)
  await placeKnob($, id, from, to)
  for (let at = from + step; step !== 0 && at !== to + step; at += step) {
    await $.clock.sleep(FRAME_MS)
    await placeKnob($, id, at, to)
  }
}

const TRACK_ON = '#14a39a'
const TRACK_OFF = '#cfd2d6'
// The same tracks a shade darker, while the switch holds the keyboard focus.
const TRACK_ON_FOCUSED = '#0c766e'
const TRACK_OFF_FOCUSED = '#a3a8ae'
// A darker grey on the terminal, where the background is usually dark.
const TERMINAL_TRACK_OFF = '#5a5f66'
const SWITCH_MS = 220

type SwitchLook = {
  isOn: boolean
  /** Set while it turns: plays the slide towards that end, then spins. */
  isTurningOn?: boolean
  isFocused: boolean
}

/**
 * The switch as a picture: a rounded track and a white knob. While it turns,
 * the knob slides across once and then a teal arc spins inside it until the
 * mod has changed.
 */
function switchSvg({ isOn, isTurningOn, isFocused }: SwitchLook): string {
  const left = 10
  const right = 26
  const moving = isTurningOn !== undefined
  const end = moving ? isTurningOn : isOn
  const on = isFocused ? TRACK_ON_FOCUSED : TRACK_ON
  const off = isFocused ? TRACK_OFF_FOCUSED : TRACK_OFF
  const x = end ? right : left
  const style = moving
    ? `<style>
  @keyframes knob { from { transform: translateX(${end ? left - right : right - left}px) } to { transform: translateX(0) } }
  @keyframes track { from { fill: ${end ? off : on} } to { fill: ${end ? on : off} } }
  @keyframes appear { from { opacity: 0 } to { opacity: 1 } }
  @keyframes spin { to { transform: rotate(360deg) } }
  .knob { animation: knob ${SWITCH_MS}ms cubic-bezier(.4,0,.2,1) both }
  .track { animation: track ${SWITCH_MS}ms ease both }
  .spinner { opacity: 0; animation: appear 150ms ease ${SWITCH_MS}ms forwards }
  .arc { transform-origin: ${x}px 10px; animation: spin 700ms linear infinite }
</style>`
    : ''
  const spinner = moving
    ? `<g class="spinner"><circle class="arc" cx="${x}" cy="10" r="4.5" fill="none" stroke="${on}" stroke-width="2" stroke-linecap="round" stroke-dasharray="19 9.3"/></g>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="20" viewBox="0 0 36 20">${style}
  <rect class="track" x="0" y="0" width="36" height="20" rx="10" fill="${end ? on : off}"/>
  <g class="knob">
    <circle cx="${x}" cy="10.6" r="8" fill="#000" opacity=".18"/>
    <circle cx="${x}" cy="10" r="8" fill="#fff"/>
    ${spinner}
  </g>
</svg>`
}

async function toggle($: EngineInterface, mod: ModRow, isStepped: boolean): Promise<void> {
  if (mod.scope === null || (await read($, busy)) !== null) return
  const from = mod.isEnabled ? SWITCH_STEPS : 0
  const to = SWITCH_STEPS - from
  try {
    const verb = mod.isEnabled ? 'disable' : 'enable'
    // The knob slides while the command runs, so the press answers at once.
    const motion = slide($, mod.id, from, to, isStepped)
    const { exitCode, stderr, stdout } = await $.process.run([
      'claude', 'plugin', verb, mod.id, '--scope', mod.scope,
    ])
    await motion
    if (exitCode !== 0) {
      await update($, error, () => (stderr || stdout).trim() || `claude plugin ${verb}: exit ${exitCode}`)
      await slide($, mod.id, to, from, isStepped)
      await settle($, mod.id, mod.isEnabled)
    } else {
      await settle($, mod.id, !mod.isEnabled)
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

  on('ui.focus', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    const moved = await next(e)
    if (moved.deny === undefined) {
      focusedAt = Date.now()
      await update($, focused, () => e.element ?? null)
    }
    return moved
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)

    /**
     * A switch, pressed anywhere on it. Where the surface draws pictures it is
     * a rounded track with a white knob that slides across; the terminal draws
     * the same pill in colored cells, the knob moving a cell a frame.
     */
    const toggleSwitch = (mod: ModRow, turning: { at: number; isTurningOn: boolean; isSettled: boolean } | undefined) => {
      const moving = turning?.isSettled === true ? undefined : turning
      const isOn = turning?.isSettled === true ? turning.isTurningOn : mod.isEnabled
      const label = mod.isEnabled ? 'Spegni' : 'Accendi'
      // The press only starts a timer and returns: the work runs outside it,
      // so the surface draws no spinner of its own over the switch, which
      // shows the work itself.
      const onPress = (press: UiPressArgument) => {
        // A click focuses the switch and presses it at once: it is the
        // keyboard's focus alone that darkens the track.
        if (Date.now() - focusedAt < CLICK_FOCUS_MS) void update($, focused, () => null)
        $.clock.after(0, () => {
          void toggle($, mod, press.surface === 'terminal')
        })
      }
      if (e.surface !== 'terminal') {
        const { Svg } = $.ui.resolve(e)
        return (
          <Box key={`switch:${mod.id}`} position="relative">
            <Svg
              source={switchSvg({ isOn, isTurningOn: moving?.isTurningOn, isFocused: focus === `toggle:${mod.id}` })}
              alt={isOn ? 'Accesa' : 'Spenta'}
              width={36}
              height={20}
            />
            <Box position="absolute" top={0} left={0} right={0} bottom={0}>
              <Button key={`toggle:${mod.id}`} label={label} plain onPress={onPress}>
                {'      '}
              </Button>
            </Box>
          </Box>
        )
      }
      // The terminal's pill: half blocks for its ends, the track filled
      // between them, and a large white knob that moves a cell a frame.
      const at = turning?.at ?? (mod.isEnabled ? SWITCH_STEPS : 0)
      const track = at * 2 >= SWITCH_STEPS ? TRACK_ON : TERMINAL_TRACK_OFF
      return (
        <Button key={`toggle:${mod.id}`} label={label} plain onPress={onPress}>
          <Text color={track}>▐</Text>
          <Text backgroundColor={track}>{' '.repeat(at + 1)}</Text>
          <Text color="#ffffff" backgroundColor={track}>⬤</Text>
          <Text backgroundColor={track}>{' '.repeat(SWITCH_STEPS - at + 1)}</Text>
          <Text color={track}>▌</Text>
        </Button>
      )
    }
    const installed = await read($, rows)
    const list = installed === null ? null : [...installed, ...(await sessionMods($, installed))]
    const working = await read($, busy)
    const focus = await read($, focused)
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
          <Box key={mod.id} flexDirection="row" justifyContent="space-between" alignItems="center" gap={2}>
            <Box flexDirection="column" flexShrink={1}>
              <Text bold>{mod.title}</Text>
              {mod.description !== '' && <Text dimColor>{mod.description}</Text>}
            </Box>
            <Box flexShrink={0}>
              {mod.scope !== null && mod.id.split('@')[0] !== $.plugin.name
                ? toggleSwitch(mod, working?.id === mod.id ? working : undefined)
                : <Text color={mod.isEnabled ? 'success' : undefined} dimColor={!mod.isEnabled}>
                    {mod.isEnabled ? 'Accesa' : 'Spenta'}
                  </Text>}
            </Box>
          </Box>
        ))}
      </Box>
    )
  })
}
