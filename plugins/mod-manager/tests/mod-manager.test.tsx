import { expect, mock, test } from 'claude-code/testing'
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

function host(on: On) {
  const runs: string[][] = []
  let isEnabled = true
  on('process.run', (_, e) => {
    runs.push([...e.argv])
    if (e.argv[2] === 'list') {
      const list = LIST.map(one => (one.id.startsWith('auto-effort') ? { ...one, enabled: isEnabled } : one))
      return { value: done(JSON.stringify(list)) }
    }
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

for (const surface of ['terminal', 'desktop'] as const) {
  test(`lists only the mods, and toggles one (${surface})`, async ($, on) => {
    const runs = host(on)
    const clock = mock.clock(on)
    await $.command.run({
      command: 'mods', args: '',
      origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 },
    })
    const ui = await $.ui.mount({ ...PANE, surface, props: {} as never })
    expect(await ui.find({ type: 'Text', text: 'Auto Effort' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'core' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: '● Abilitata' })).toBeDefined()

    const press = ui.press({ key: 'toggle:auto-effort@claude-kit' })
    await clock.advance(1000)
    await press
    expect(runs).toContainEqual(['claude', 'plugin', 'disable', 'auto-effort@claude-kit', '--scope', 'user'])
    expect(await ui.find({ type: 'Text', text: '○ Disabilitata' })).toBeDefined()
    const toggle = await ui.find({ key: 'toggle:auto-effort@claude-kit' })
    expect(toggle?.props.label).toBe('Accendi')
    expect(toggle?.text).toBe('○────')
    await ui.unmount()
  })
}

test('the switch knob slides across while the mod turns off', async ($, on) => {
  host(on)
  const clock = mock.clock(on)
  await $.command.run({
    command: 'mods', args: '',
    origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 },
  })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: {} as never })
  const key = 'toggle:auto-effort@claude-kit'
  expect((await ui.find({ key }))?.text).toBe('━━━━●')

  const press = ui.press({ key })
  await clock.settle()
  const frames: string[] = []
  for (let i = 0; i < 4; i++) {
    await clock.advance(45)
    frames.push((await ui.find({ key }))?.text ?? '')
  }
  await press
  expect(frames).toEqual(['━━━●─', '━━●──', '━○───', '○────'])
  expect(await ui.find({ type: 'Text', text: '○ Disabilitata' })).toBeDefined()
  await ui.unmount()
})

test('mods loaded only for this session are listed without a button', async ($, on) => {
  host(on)
  on('state.get', { plugin: 'engine', key: 'plugins' }, () => ({
    value: { value: [{ name: 'auto-effort', scope: 'session', state: 'enabled' }, { name: 'dev-thing', scope: 'session', state: 'enabled' }], version: 1 },
  }))
  await $.command.run({
    command: 'mods', args: '',
    origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 },
  })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: {} as never })
  expect(await ui.find({ type: 'Text', text: 'dev-thing' })).toBeDefined()
  expect((await ui.find({ key: 'toggle:auto-effort@claude-kit' }))?.props.label).toBe('Spegni')
  expect(await ui.find({ key: 'toggle:dev-thing' })).toBeUndefined()
  await ui.unmount()
})
