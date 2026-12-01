import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

function harness(on: On) {
  const sent: (string | number | undefined)[] = []
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('ui.status', () => ({ value: undefined }))
  on('turn.step', async function* (_, e) {
    sent.push(e.effort)
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  return sent
}

function submit($: Engine, text: string) {
  return $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } })
}

function command($: Engine, args: string) {
  return $.command.run({
    command: 'auto-effort',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
}

async function step($: Engine, agentId?: string) {
  const stream = $.turn.step({ turnId: 't', index: 0, model: 'opus', effort: 'medium', messageCount: 1, agentId })
  for await (const _ of stream) {
    // drain
  }
}

test('the classifier picks the effort of the main loop only', async ($, on) => {
  const sent = harness(on)
  on('model.classify', () => ({ value: 'complex-design-or-hard-debugging' }))
  await submit($, 'Spiegami come strutturare il servizio di notifiche tra più microservizi con code e retry')
  await step($)
  await step($, 'sub-1')
  expect(sent).toEqual(['xhigh', 'medium'])
})

test('explicit words win, lock overrides, off restores the default', async ($, on) => {
  const sent = harness(on)
  on('model.classify', () => ({ value: 'trivial-chat-or-lookup' }))
  await submit($, 'ultrathink: come miglioro questo?')
  await step($)
  await command($, 'lock low')
  await submit($, 'ultrathink ancora')
  await step($)
  await command($, 'off')
  await step($)
  expect(sent).toEqual(['max', 'low', 'medium'])
})

test('a trivial prompt skips the model and goes low', async ($, on) => {
  const sent = harness(on)
  let asked = 0
  on('model.classify', () => (asked++, { value: 'complex-design-or-hard-debugging' }))
  await submit($, 'grazie!')
  await step($)
  expect(sent).toEqual(['low'])
  expect(asked).toBe(0)
})

test('the cell beside the prompt shows the level', async ($, on) => {
  harness(on)
  on('model.classify', () => ({ value: 'multi-step-coding-task' }))
  for (const surface of ['terminal', 'desktop'] as const) {
    const before = await $.ui.mount({
      plugin: 'auto-effort', surface, component: 'BesidePrompt',
      props: { maxColumns: 40, floatRows: 0, floatColumns: 40, isWorking: false, view: {} },
    })
    expect(await before.find({ text: 'effort' })).toBeUndefined()
    await before.unmount()
  }
  await submit($, 'Implementa il login con OAuth e aggiungi i test di integrazione per il flusso completo')
  const ui = await $.ui.mount({
    plugin: 'auto-effort', surface: 'desktop', component: 'BesidePrompt',
    props: { maxColumns: 40, floatRows: 0, floatColumns: 40, isWorking: false, view: {} },
  })
  expect((await ui.find({ type: 'Box' }))?.text).toBe('effort high')
  const level = await ui.find({ type: 'Text', text: 'high' })
  expect(level?.props.color).toBe('#ffffff')
  await ui.unmount()
})
