import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, UiPressArgument } from 'claude-code'

import type { ModRow, Turning } from '../types'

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

// Presses waiting to be acted on. A press only adds to it and returns: the
// work runs from a timer the session started, never from within the press,
// so the surface does not hold the switch pressed, spinning over it, until
// the mod has turned.
type Pending = { mod: ModRow; isStepped: boolean; isClick: boolean }
let pending: Pending[] = []
const QUEUE_MS = 50

// The terminal's knob: cells it moves across, and how fast.
const SWITCH_STEPS = 3
const FRAME_MS = 45
// The terminal's spinner in place of the knob while the mod turns.
const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
const SPIN_MS = 80

const TRACK_ON = '#14a39a'
const TRACK_OFF = '#cfd2d6'
// The same tracks a shade darker, while the switch holds the keyboard focus.
const TRACK_ON_FOCUSED = '#0c766e'
const TRACK_OFF_FOCUSED = '#a3a8ae'
// A darker grey on the terminal, where the background is usually dark.
const TERMINAL_TRACK_OFF = '#5a5f66'
const SLIDE_MS = 220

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

/**
 * A plugin is a mod when its hooks file lists a hooks module: code that hooks
 * Claude's interface or behaviour. A plugin of skills, commands or agents
 * alone, or of shell hooks alone, is not one.
 */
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

type SwitchLook = {
  isOn: boolean
  /** `spin`: a teal arc turns inside the knob; `slide`: the knob slides to `isOn`. */
  motion?: 'spin' | 'slide'
  isFocused: boolean
  /** Drawn faded: a mod this pane cannot turn on or off. */
  isLocked: boolean
}

/** The switch as a picture: a rounded track and a white knob. */
function switchSvg({ isOn, motion, isFocused, isLocked }: SwitchLook): string {
  const left = 10
  const right = 26
  const on = isFocused ? TRACK_ON_FOCUSED : TRACK_ON
  const off = isFocused ? TRACK_OFF_FOCUSED : TRACK_OFF
  const x = isOn ? right : left
  const style = motion === 'slide'
    ? `<style>
  @keyframes knob { from { transform: translateX(${isOn ? left - right : right - left}px) } to { transform: translateX(0) } }
  @keyframes track { from { fill: ${isOn ? off : on} } to { fill: ${isOn ? on : off} } }
  .knob { animation: knob ${SLIDE_MS}ms cubic-bezier(.4,0,.2,1) both }
  .track { animation: track ${SLIDE_MS}ms ease both }
</style>`
    : motion === 'spin'
      ? `<style>
  @keyframes spin { to { transform: rotate(360deg) } }
  .arc { transform-origin: ${x}px 10px; animation: spin 700ms linear infinite }
</style>`
      : ''
  const spinner = motion === 'spin'
    ? `<circle class="arc" cx="${x}" cy="10" r="4.5" fill="none" stroke="${TRACK_ON}" stroke-width="2" stroke-linecap="round" stroke-dasharray="19 9.3"/>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="20" viewBox="0 0 36 20">${style}
  <g opacity="${isLocked ? 0.45 : 1}">
  <rect class="track" x="0" y="0" width="36" height="20" rx="10" fill="${isOn ? on : off}"/>
  <g class="knob">
    <circle cx="${x}" cy="10.6" r="8" fill="#000" opacity=".18"/>
    <circle cx="${x}" cy="10" r="8" fill="#fff"/>
    ${spinner}
  </g>
  </g>
</svg>`
}

let isServing = false

/** Starts, once per load, the timer that acts on the presses waiting. */
function serve($: EngineInterface): void {
  if (isServing) return
  isServing = true
  $.clock.every(QUEUE_MS, () => {
    const presses = pending
    if (presses.length === 0) return
    pending = []
    for (const press of presses) {
      // A click focuses the switch and presses it at once: it is the
      // keyboard's focus alone that darkens the track.
      if (press.isClick) void update($, focused, () => null)
      void toggle($, press.mod, press.isStepped)
    }
  })
}

async function turn($: EngineInterface, next: Turning): Promise<void> {
  await update($, busy, () => next)
}

/**
 * Turns a mod on or off: the switch spins in place while the command runs,
 * then its knob slides across, then it stands at its new end and takes the
 * next press at once, the list read again behind it.
 */
async function toggle($: EngineInterface, mod: ModRow, isStepped: boolean): Promise<void> {
  if (mod.scope === null || (await read($, busy)) !== null) return
  const from = mod.isEnabled ? SWITCH_STEPS : 0
  const to = SWITCH_STEPS - from
  const base = { id: mod.id, isTurningOn: !mod.isEnabled }
  try {
    await turn($, { ...base, phase: 'spin', at: from, frame: 0 })
    const verb = mod.isEnabled ? 'disable' : 'enable'
    let isRunning = true
    const running = $.process.run(['claude', 'plugin', verb, mod.id, '--scope', mod.scope])
    const stop = () => {
      isRunning = false
    }
    running.then(stop, stop)
    // The terminal's spinner is drawn frame by frame; a picture spins itself.
    for (let frame = 1; isStepped && isRunning; frame++) {
      await $.clock.sleep(SPIN_MS)
      if (isRunning) await turn($, { ...base, phase: 'spin', at: from, frame })
    }
    const { exitCode, stderr, stdout } = await running
    if (exitCode !== 0) {
      await update($, error, () => (stderr || stdout).trim() || `claude plugin ${verb}: exit ${exitCode}`)
      return
    }
    if (isStepped) {
      const step = Math.sign(to - from)
      for (let at = from + step; at !== to + step; at += step) {
        await $.clock.sleep(FRAME_MS)
        await turn($, { ...base, phase: 'slide', at, frame: 0 })
      }
    } else {
      await turn($, { ...base, phase: 'slide', at: to, frame: 0 })
      await $.clock.sleep(SLIDE_MS)
    }
    // Stands still at its new end before the list changes under it: a redraw
    // of the sliding picture would play the slide again from its first frame.
    await turn($, { ...base, phase: 'settled', at: to, frame: 0 })
    await update($, rows, all => (all ?? []).map(one => (one.id === mod.id ? { ...one, isEnabled: !mod.isEnabled } : one)))
    $.ui.toast(`${mod.title} ${mod.isEnabled ? 'spenta' : 'accesa'}`)
  } finally {
    await update($, busy, () => null)
    // Read again behind the switch; a pane gone by then has nothing to show.
    refresh($).catch(() => undefined)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'mods', description: 'Mostra le mod installate in un pannello laterale' })
    void refresh($)
    serve($)
    return next(e)
  })

  on('command.run', { command: 'mods' }, async $ => {
    serve($)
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
    const installed = await read($, rows)
    const working = await read($, busy)
    const focus = await read($, focused)
    const problem = await read($, error)

    /**
     * A mod's switch. Where the surface draws pictures it is a rounded track
     * with a white knob; the terminal draws the same pill in colored cells. A
     * mod this pane cannot turn (itself, or one installed where `claude
     * plugin` cannot change it) has its switch drawn faded, with no press.
     */
    const toggleSwitch = (mod: ModRow) => {
      const isLocked = mod.scope === null || mod.id.split('@')[0] === $.plugin.name
      const turning = working?.id === mod.id ? working : undefined
      // Where it stands: its end until the command is done, then the other.
      const isOn = turning === undefined || turning.phase === 'spin' ? mod.isEnabled : turning.isTurningOn
      const motion = turning?.phase === 'spin' ? 'spin' : turning?.phase === 'slide' ? 'slide' : undefined
      const label = mod.isEnabled ? 'Spegni' : 'Accendi'
      const onPress = (press: UiPressArgument) => {
        pending.push({ mod, isStepped: press.surface === 'terminal', isClick: Date.now() - focusedAt < CLICK_FOCUS_MS })
      }
      if (e.surface !== 'terminal') {
        const { Svg } = $.ui.resolve(e)
        const picture = (
          <Svg
            source={switchSvg({ isOn, motion, isFocused: focus === `toggle:${mod.id}`, isLocked })}
            alt={isOn ? 'Accesa' : 'Spenta'}
            width={36}
            height={20}
          />
        )
        if (isLocked) return picture
        return (
          <Box key={`switch:${mod.id}`} position="relative">
            {picture}
            <Box position="absolute" top={0} left={0} right={0} bottom={0}>
              <Button key={`toggle:${mod.id}`} label={label} plain onPress={onPress}>
                {'      '}
              </Button>
            </Box>
          </Box>
        )
      }
      // The terminal's pill: half blocks for its ends, the track filled
      // between them, and a large white knob, or a spinner in its place.
      const at = turning?.at ?? (mod.isEnabled ? SWITCH_STEPS : 0)
      const track = at * 2 >= SWITCH_STEPS ? TRACK_ON : TERMINAL_TRACK_OFF
      const knob = turning?.phase === 'spin' ? SPINNER[turning.frame % SPINNER.length] : '⬤'
      const pill = [
        <Text key="l" color={track} dimColor={isLocked}>▐</Text>,
        <Text key="a" backgroundColor={track}>{' '.repeat(at + 1)}</Text>,
        <Text key="k" color="#ffffff" backgroundColor={track} bold dimColor={isLocked}>{knob}</Text>,
        <Text key="b" backgroundColor={track}>{' '.repeat(SWITCH_STEPS - at + 1)}</Text>,
        <Text key="r" color={track} dimColor={isLocked}>▌</Text>,
      ]
      if (isLocked) return <Text>{pill}</Text>
      return (
        <Button key={`toggle:${mod.id}`} label={label} plain onPress={onPress}>
          {pill}
        </Button>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="flex-start">
          <Button key="refresh" label="↻" plain onPress={() => refresh($)} />
        </Box>
        {problem !== null && <Text color="error">{problem}</Text>}
        {installed === null && problem === null && <Text dimColor>Caricamento…</Text>}
        {installed !== null && installed.length === 0 && <Text dimColor>Nessuna mod installata.</Text>}
        {(installed ?? []).map(mod => (
          <Box key={mod.id} flexDirection="row" justifyContent="space-between" alignItems="center" gap={2}>
            <Box flexDirection="column" flexShrink={1}>
              <Text bold>{mod.title}</Text>
              {mod.description !== '' && <Text dimColor>{mod.description}</Text>}
            </Box>
            <Box flexShrink={0}>{toggleSwitch(mod)}</Box>
          </Box>
        ))}
      </Box>
    )
  })
}
