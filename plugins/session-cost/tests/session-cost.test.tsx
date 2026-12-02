import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const USAGE = (input: number, output: number, cacheRead: number, cacheWrite: number) => ({
  input_tokens: input,
  output_tokens: output,
  cache_read_input_tokens: cacheRead,
  cache_creation_input_tokens: cacheWrite,
  model: 'claude-test',
})

/** Stands for the host: a session whose cost the test moves, a rate of 0,5 € per $. */
function host(on: On) {
  const session = { usd: 0 }
  const store = new Map<string, unknown>()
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
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: 'la risposta' }))
  // The footer's labels, joined as the terminal joins them.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const modes = e.component === 'SessionMode' ? e.props.modes : []
    return <Text>{modes.join(' & ')}</Text>
  })
  return session
}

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

test('beneath the answer, what the turn cost and its tokens, its subagents included', async ($, on) => {
  const session = host(on)
  await start($)
  session.usd = 1
  await $.turn.start({ turnId: 't1', text: 'domanda' })
  session.usd = 1.2
  const agent = await $.turn.complete({ turnId: 'a1', agentId: 'sub-1', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: USAGE(100, 50, 0, 0) })
  expect(agent.text).toBe('la risposta')
  const main = await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: USAGE(10, 40, 1000, 200) })
  expect(main.text).toBe('€ 0,100 · 1.400 token')
})

for (const surface of ['desktop', 'terminal'] as const) {
  test(`beneath the prompt, the session's tokens (${surface})`, async ($, on) => {
    host(on)
    await start($)
    expect(await footer($, surface)).toBe('focus')
    await $.turn.start({ turnId: 't1', text: 'domanda' })
    await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: USAGE(10, 40, 1000, 200) })
    await $.turn.start({ turnId: 't2', text: 'altra' })
    await $.turn.complete({ turnId: 't2', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: USAGE(5, 5, 1200, 0) })
    expect(await footer($, surface)).toBe('focus & 2.460 token')
  })
}

test('/session-cost tells the tokens and the cost; rate sets the exchange, auto takes the day\'s', async ($, on) => {
  const session = host(on)
  await start($)
  await $.turn.start({ turnId: 't1', text: 'domanda' })
  session.usd = 2
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false, usage: USAGE(10, 40, 1000, 200) })
  const run = (args: string) =>
    $.command.run({
      command: 'session-cost', args,
      origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
    })
  expect((await run('')).text).toBe(
    'Token della sessione: 1.250\n(input 10, output 40, cache letta 1.000, cache scritta 200)\nCosto stimato: € 1,00, a prezzi API, non un addebito.',
  )
  expect((await run('rate 0,92')).text).toBe('Cambio: 1 $ = 0.92 € (manuale).')
  expect((await run('rate auto')).text).toBe('Cambio: 1 $ = 0.5 € (bce).')
  expect((await run('rate zero')).text).toContain('Uso: /session-cost rate')
})
