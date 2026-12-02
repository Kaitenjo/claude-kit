import { expect, test } from 'claude-code/testing'

test('l\'etichetta e il pannello mostrano gli euro', async ($, on) => {
  on('command.register', () => ({ value: { command: 'session-cost' } }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000 }, rateLimits: [], cost: { usd: 2 } },
  }))
  on('store.keys', () => ({ value: [] }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('clock.now', () => ({ value: 0 }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: '{"rates":{"EUR":0.5}}' },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const modes = e.component === 'SessionMode' ? e.props.modes : []
    return <Text>{modes.join(' & ')}</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const label = await $.ui.mount({
    plugin: 'session-cost',
    component: 'SessionMode',
    requestId: 'mode',
    props: { modes: ['focus'] },
    surface: 'desktop',
  })
  expect((await label.find({ type: 'Text', text: /€/ }))?.text).toBe('focus & € 1,00')
  await label.unmount()

  // On the terminal the label joins the list the engine draws.
  const line = await $.ui.mount({
    plugin: 'session-cost',
    component: 'SessionMode',
    requestId: 'mode',
    props: { modes: ['focus'] },
    surface: 'terminal',
  })
  expect((await line.find({ type: 'Text', text: /€/ }))?.text).toBe('focus & € 1,00')
  await line.unmount()

  const pane = await $.ui.mount({
    plugin: 'session-cost',
    component: 'Pane',
    requestId: 'session-cost',
    props: {
      title: 'Costo',
      isFocused: false,
      bodyColumns: 40,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
    surface: 'desktop',
  })
  expect(await pane.find({ type: 'Text', text: /Sessione: € 1,00/ })).toBeDefined()
  await pane.unmount()
})

test('/session-cost rate fissa il cambio, auto torna a quello del giorno', async ($, on) => {
  const store = new Map<string, unknown>()
  on('command.register', () => ({ value: { command: 'session-cost' } }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000 }, rateLimits: [], cost: { usd: 2 } },
  }))
  on('store.keys', () => ({ value: [...store.keys()] }))
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: { isSet: true, version: 1 } }))
  on('store.delete', (_, e) => (store.delete(e.key), { value: undefined }))
  on('clock.now', () => ({ value: 0 }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: '{"rates":{"EUR":0.5}}' },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const run = (args: string) =>
    $.command.run({
      command: 'session-cost', args,
      origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
    })
  expect((await run('rate 0,92')).text).toBe('Cambio: 1 $ = 0.92 € (manuale).')
  expect((await run('rate auto')).text).toBe('Cambio: 1 $ = 0.5 € (bce).')
  expect((await run('rate zero')).text).toContain('Uso: /session-cost rate')
})
