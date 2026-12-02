import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const LIST = [
  { id: 'auto-effort@claude-kit', scope: 'user', enabled: true, installPath: '/p/auto-effort' },
  { id: 'core@claude-kit', scope: 'user', enabled: true, installPath: '/p/core' },
  { id: 'something@builtin', scope: 'user', enabled: true },
]

const FILES: Record<string, string> = {
  '/p/auto-effort/.claude-plugin/plugin.json': JSON.stringify({
    name: 'auto-effort', displayName: 'Auto Effort', description: 'Sceglie l\'effort',
  }),
  '/p/auto-effort/hooks/hooks.json': JSON.stringify({ modules: ['./register.tsx'] }),
  '/p/core/.claude-plugin/plugin.json': JSON.stringify({ name: 'core', description: 'Skill' }),
}

function done(stdout: string) {
  return { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
}

/**
 * Answers as the host would; with `slow`, enabling or disabling takes 300 ms
 * on it, and so does each listing after one.
 */
function host(on: On, slow?: { sleep: (ms: number) => Promise<void> }) {
  const runs: string[][] = []
  let isEnabled = true
  on('process.run', async (_, e) => {
    runs.push([...e.argv])
    if (e.argv[2] === 'list') {
      if (slow !== undefined && runs.length > 2) await slow.sleep(300)
      const list = LIST.map(one => (one.id.startsWith('auto-effort') ? { ...one, enabled: isEnabled } : one))
      return { value: done(JSON.stringify(list)) }
    }
    if (slow !== undefined) await slow.sleep(300)
    isEnabled = e.argv[2] === 'enable'
    return { value: done('') }
  })
  on('fs.read', (_, e) => {
    const text = FILES[e.path]
    return text === undefined ? { deny: 'ENOENT' } : { value: text }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  return runs
}

const PANE = { plugin: 'mod-manager', component: 'Pane', requestId: 'mod-manager' } as const

const RUN = {
  command: 'mods', args: '',
  origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 },
} as const
const KEY = 'toggle:auto-effort@claude-kit'

/** Mounts the pane once the mods have been read, drawn with them. */
async function mountPane($: Engine, surface: 'terminal' | 'desktop') {
  const ui = await $.ui.mount({ ...PANE, surface, props: {} as never })
  await ui.redraw()
  return ui
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`lists only the mods, and toggles one with its switch (${surface})`, async ($, on) => {
    const runs = host(on)
    const clock = mock.clock(on)
    await $.command.run(RUN)
    const ui = await mountPane($, surface)
    expect(await ui.find({ type: 'Text', text: 'Auto Effort' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'core' })).toBeUndefined()
    expect((await ui.find({ key: KEY }))?.props.label).toBe('Spegni')

    const press = ui.press({ key: KEY })
    await clock.advance(1000)
    await press
    expect(runs).toContainEqual(['claude', 'plugin', 'disable', 'auto-effort@claude-kit', '--scope', 'user'])
    expect((await ui.find({ key: KEY }))?.props.label).toBe('Accendi')
    await ui.unmount()
  })
}

test('on desktop the switch is a picture: teal track when on, grey when off, the knob sliding', async ($, on) => {
  const clock = mock.clock(on)
  host(on, clock)
  await $.command.run(RUN)
  const ui = await mountPane($, 'desktop')
  const picture = async () => (await ui.find({ type: 'Svg' }))?.props as { source: string; alt: string }
  expect((await picture()).alt).toBe('Accesa')
  expect((await picture()).source).toContain('fill="#14a39a"')
  expect((await picture()).source).not.toContain('@keyframes')

  let isPressDone = false
  const press = ui.press({ key: KEY }).then(() => { isPressDone = true })
  await clock.settle()
  // The press is over while the mod is still turning off: no spinner of the
  // surface's own stands over the switch.
  expect(isPressDone).toBe(true)
  expect((await picture()).source).toContain('@keyframes knob')
  expect((await picture()).source).toContain('class="spinner"')
  expect((await picture()).source).toContain('stroke="#14a39a"')
  // Turned off, the list being read again: the switch stands still, off,
  // with no slide left to play again from its first frame.
  await clock.advance(300)
  expect((await picture()).alt).toBe('Spenta')
  expect((await picture()).source).not.toContain('@keyframes')
  expect((await picture()).source).toContain('fill="#cfd2d6"')
  await clock.advance(1000)
  await press
  expect((await picture()).alt).toBe('Spenta')
  expect((await picture()).source).toContain('fill="#cfd2d6"')
  expect((await picture()).source).not.toContain('@keyframes')
  await ui.unmount()
})

test('the switch that holds the keyboard focus draws its track a shade darker', async ($, on) => {
  host(on)
  // Stands for the surface: the ring lands where it was asked.
  on('ui.focus', { plugin: '*' }, () => ({}))
  await $.command.run(RUN)
  const ui = await mountPane($, 'desktop')
  const picture = async () => (await ui.find({ type: 'Svg' }))?.props as { source: string }
  expect((await picture()).source).toContain('fill="#14a39a"')
  expect(await $.ui.focus({ component: 'Pane', requestId: PANE.requestId, plugin: 'mod-manager', element: KEY, origin: { kind: 'person' } })).toEqual({})
  await ui.redraw()
  expect((await picture()).source).toContain('fill="#0c766e"')
  await ui.unmount()
})

test('on the terminal the switch is a colored pill whose knob slides a cell a frame', async ($, on) => {
  host(on)
  const clock = mock.clock(on)
  await $.command.run(RUN)
  const ui = await mountPane($, 'terminal')
  const knobAt = async () => {
    const drawn = await ui.find({ key: KEY })
    return (drawn?.text ?? '').indexOf('⬤') - 2
  }
  expect((await ui.find({ key: KEY }))?.text).toBe('▐    ⬤ ▌')
  expect(await knobAt()).toBe(3)

  const press = ui.press({ key: KEY })
  await clock.settle()
  const frames: number[] = []
  for (let i = 0; i < 3; i++) {
    await clock.advance(45)
    frames.push(await knobAt())
  }
  await press
  expect(frames).toEqual([2, 1, 0])
  expect((await ui.find({ key: KEY }))?.text).toBe('▐ ⬤    ▌')
  await ui.unmount()
})

test('mods loaded only for this session are listed without a switch', async ($, on) => {
  host(on)
  on('state.get', { plugin: 'engine', key: 'plugins' }, () => ({
    value: { value: [{ name: 'auto-effort', scope: 'session', state: 'enabled' }, { name: 'dev-thing', scope: 'session', state: 'enabled' }], version: 1 },
  }))
  await $.command.run(RUN)
  const ui = await mountPane($, 'desktop')
  expect(await ui.find({ type: 'Text', text: 'dev-thing' })).toBeDefined()
  expect((await ui.find({ key: KEY }))?.props.label).toBe('Spegni')
  expect(await ui.find({ key: 'toggle:dev-thing' })).toBeUndefined()
  await ui.unmount()
})
