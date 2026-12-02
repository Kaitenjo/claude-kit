import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const LIST = [
  { id: 'auto-effort@claude-kit', scope: 'user', enabled: true, installPath: '/p/auto-effort' },
  { id: 'core@claude-kit', scope: 'user', enabled: true, installPath: '/p/core' },
  { id: 'mod-manager@claude-kit', scope: 'user', enabled: true, installPath: '/p/mod-manager' },
  { id: 'something@builtin', scope: 'user', enabled: true },
]

const FILES: Record<string, string> = {
  '/p/auto-effort/.claude-plugin/plugin.json': JSON.stringify({
    name: 'auto-effort', displayName: 'Auto Effort', description: 'Sceglie l\'effort',
  }),
  '/p/auto-effort/hooks/hooks.json': JSON.stringify({ modules: ['./register.tsx'] }),
  '/p/core/.claude-plugin/plugin.json': JSON.stringify({ name: 'core', description: 'Skill' }),
  '/p/mod-manager/.claude-plugin/plugin.json': JSON.stringify({
    name: 'mod-manager', displayName: 'Mod Manager', description: 'Il pannello',
  }),
  '/p/mod-manager/hooks/hooks.json': JSON.stringify({ modules: ['./register.tsx'] }),
}

function done(stdout: string) {
  return { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false }
}

/**
 * Answers as the host would. Enabling or disabling takes 300 ms on the clock,
 * and so does each listing after one.
 */
function host(on: On, clock: { sleep: (ms: number) => Promise<void> }) {
  const runs: string[][] = []
  let isEnabled = true
  on('process.run', async (_, e) => {
    runs.push([...e.argv])
    if (e.argv[2] === 'list') {
      if (runs.some(argv => argv[2] !== 'list')) await clock.sleep(300)
      const list = LIST.map(one => (one.id.startsWith('auto-effort') ? { ...one, enabled: isEnabled } : one))
      return { value: done(JSON.stringify(list)) }
    }
    await clock.sleep(300)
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

/** Opens the pane and mounts it once the mods have been read. */
async function open($: Engine, on: On, surface: 'terminal' | 'desktop') {
  const clock = mock.clock(on)
  const runs = host(on, clock)
  await $.command.run(RUN)
  const ui = await $.ui.mount({ ...PANE, surface, props: {} as never })
  await clock.settle()
  await ui.redraw()
  return { ui, clock, runs }
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`lists the mods alone, and toggles one with its switch (${surface})`, async ($, on) => {
    const { ui, clock, runs } = await open($, on, surface)
    expect(await ui.find({ type: 'Text', text: 'Auto Effort' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'core' })).toBeUndefined()
    expect((await ui.find({ key: KEY }))?.props.label).toBe('Spegni')

    const press = ui.press({ key: KEY })
    await clock.advance(2000)
    await press
    expect(runs).toContainEqual(['claude', 'plugin', 'disable', 'auto-effort@claude-kit', '--scope', 'user'])
    expect((await ui.find({ key: KEY }))?.props.label).toBe('Accendi')
    await ui.unmount()
  })

  test(`the pane's own mod has a switch that cannot be pressed (${surface})`, async ($, on) => {
    const { ui } = await open($, on, surface)
    expect(await ui.find({ type: 'Text', text: 'Mod Manager' })).toBeDefined()
    expect(await ui.find({ key: 'toggle:mod-manager@claude-kit' })).toBeUndefined()
    if (surface === 'desktop') expect((await ui.findAll({ type: 'Svg' })).length).toBe(2)
    await ui.unmount()
  })
}

test('on desktop the knob spins in place while the mod turns, then slides, then takes a press at once', async ($, on) => {
  const { ui, clock, runs } = await open($, on, 'desktop')
  const picture = async () => (await ui.findAll({ type: 'Svg' }))[0]?.props as { source: string; alt: string }
  expect((await picture()).alt).toBe('Accesa')
  expect((await picture()).source).toContain('fill="#14a39a"')
  expect((await picture()).source).not.toContain('@keyframes')

  let isPressDone = false
  const press = ui.press({ key: KEY }).then(() => {
    isPressDone = true
  })
  await clock.settle()
  // The press is over at once: no spinner of the surface's own over the switch.
  expect(isPressDone).toBe(true)
  await press
  // The session's timer takes the press up within 50 ms.
  await clock.advance(50)

  // While the command runs: the spinner, the knob still where it was.
  expect((await picture()).alt).toBe('Accesa')
  expect((await picture()).source).toContain('class="arc"')
  expect((await picture()).source).toContain('cx="26"')
  expect((await picture()).source).not.toContain('@keyframes knob')

  // The command done: the knob slides across, the spinner gone.
  await clock.advance(300)
  expect((await picture()).alt).toBe('Spenta')
  expect((await picture()).source).toContain('@keyframes knob')
  expect((await picture()).source).not.toContain('class="arc"')

  // Slid: it stands still, off, and takes the next press while the list is
  // still being read again.
  await clock.advance(220)
  expect((await picture()).source).not.toContain('@keyframes')
  expect((await picture()).source).toContain('fill="#cfd2d6"')
  expect((await ui.find({ key: KEY }))?.props.label).toBe('Accendi')
  const again = ui.press({ key: KEY })
  await clock.advance(2000)
  await again
  expect(runs).toContainEqual(['claude', 'plugin', 'enable', 'auto-effort@claude-kit', '--scope', 'user'])
  expect((await picture()).alt).toBe('Accesa')
  await ui.unmount()
})

test('on the terminal a spinner stands in for the knob while the mod turns, then the knob slides a cell a frame', async ($, on) => {
  const { ui, clock } = await open($, on, 'terminal')
  const drawn = async () => (await ui.find({ key: KEY }))?.text ?? ''
  expect(await drawn()).toBe('▐    ⬤ ▌')

  const press = ui.press({ key: KEY })
  await clock.settle()
  await press
  await clock.advance(50)
  expect(await drawn()).toBe('▐    ⠋ ▌')
  await clock.advance(80)
  expect(await drawn()).toBe('▐    ⠙ ▌')

  // The command ends at 350 ms; the spinner's next frame, at 370, sees it.
  await clock.advance(240)
  const frames: string[] = []
  for (let i = 0; i < 3; i++) {
    await clock.advance(45)
    frames.push(await drawn())
  }
  expect(frames).toEqual(['▐   ⬤  ▌', '▐  ⬤   ▌', '▐ ⬤    ▌'])
  await ui.unmount()
})

test('the switch that holds the keyboard focus draws its track a shade darker', async ($, on) => {
  // Stands for the surface: the ring lands where it was asked.
  on('ui.focus', { plugin: '*' }, () => ({}))
  const { ui } = await open($, on, 'desktop')
  const picture = async () => (await ui.findAll({ type: 'Svg' }))[0]?.props as { source: string }
  expect((await picture()).source).toContain('fill="#14a39a"')
  expect(await $.ui.focus({ component: 'Pane', requestId: PANE.requestId, plugin: 'mod-manager', element: KEY, origin: { kind: 'person' } })).toEqual({})
  await ui.redraw()
  expect((await picture()).source).toContain('fill="#0c766e"')
  await ui.unmount()
})

test('plugins loaded only for this session are not listed: nothing says they are mods', async ($, on) => {
  on('state.get', { plugin: 'engine', key: 'plugins' }, () => ({
    value: { value: [{ name: 'anthropic-skills', scope: 'session', state: 'enabled' }], version: 1 },
  }))
  const { ui } = await open($, on, 'desktop')
  expect(await ui.find({ type: 'Text', text: 'Auto Effort' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'anthropic-skills' })).toBeUndefined()
  await ui.unmount()
})
