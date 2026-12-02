import { expect, test } from 'claude-code/testing'

test('l\'etichetta e il pannello mostrano gli euro', async ($, on) => {
  on('command.register', () => ({ value: { command: 'costo' } }))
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
