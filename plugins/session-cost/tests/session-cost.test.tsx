import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

/** Stands for the host: a session whose cost the test moves, a rate of 0,5 € per $. */
function host(on: On) {
  const session = { usd: 0 }
  const store = new Map<string, unknown>()
  const logged: string[] = []
  on('command.register', () => ({ value: { command: 'session-cost' } }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000 }, rateLimits: [], cost: { usd: session.usd } },
  }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: { isSet: true, version: 1 } }))
  on('store.delete', (_, e) => (store.delete(e.key), { value: undefined }))
  on('clock.now', () => ({ value: 0 }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: '{"rates":{"EUR":0.5}}' },
  }))
  on('ui.log', (_, e) => (logged.push(e.text), { value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'la risposta' }))
  // The footer's labels, joined as the terminal joins them.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const modes = e.component === 'SessionMode' ? e.props.modes : []
    return <Text>{modes.join(' & ')}</Text>
  })
  return { session, logged }
}

const END = { reason: 'answer', answer: '', durationMs: 1, isAborted: false } as const

async function start($: Engine) {
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
}

async function footer($: Engine, surface: 'desktop' | 'terminal') {
  const ui = await $.ui.mount({
    plugin: 'session-cost',
    component: 'SessionMode',
    requestId: 'mode',
    props: { modes: ['focus'] },
    surface,
  })
  const text = (await ui.find({ type: 'Text' }))?.text
  await ui.unmount()
  return text
}

test('beneath each answer, a line with what its turn cost, its subagents included', async ($, on) => {
  const { session, logged } = host(on)
  await start($)
  session.usd = 1
  await $.turn.start({ turnId: 't1', text: 'domanda' })
  session.usd = 1.2
  await $.turn.complete({ ...END, turnId: 'a1', agentId: 'sub-1' })
  expect(logged).toEqual([])
  const main = await $.turn.complete({ ...END, turnId: 't1' })
  expect(main.text).toBe('la risposta')
  expect(logged).toEqual(['€ 0,100'])
})

for (const surface of ['desktop', 'terminal'] as const) {
  test(`beneath the prompt, what the session has cost (${surface})`, async ($, on) => {
    const { session } = host(on)
    session.usd = 0.5
    await start($)
    expect(await footer($, surface)).toBe('focus & € 0,25')
    await $.turn.start({ turnId: 't1', text: 'domanda' })
    session.usd = 3
    await $.turn.complete({ ...END, turnId: 't1' })
    expect(await footer($, surface)).toBe('focus & € 1,50')
  })
}

test('/session-cost tells the cost; rate sets the exchange, auto takes the day\'s', async ($, on) => {
  const { session } = host(on)
  session.usd = 2
  await start($)
  const run = (args: string) =>
    $.command.run({
      command: 'session-cost', args,
      origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
    })
  expect((await run('')).text).toBe('Costo stimato della sessione: € 1,00, a prezzi API, non un addebito.')
  expect((await run('rate 0,92')).text).toBe('Cambio: 1 $ = 0.92 € (manuale).')
  expect((await run('rate auto')).text).toBe('Cambio: 1 $ = 0.5 € (bce).')
  expect((await run('rate zero')).text).toContain('Uso: /session-cost rate')
})
