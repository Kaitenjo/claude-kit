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

const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

/** Answers the judge with a level and a reason, and records what it was asked. */
function judge(on: On, level: string, why = 'motivo') {
  const asked: string[] = []
  on('model.complete', (_, e) => {
    asked.push(typeof e.prompt === 'string' ? e.prompt : '')
    return { value: { isAnswered: true, text: JSON.stringify({ level, why }), usage: USAGE } }
  })
  return asked
}

test('the judge picks the effort of the main loop only', async ($, on) => {
  const sent = harness(on)
  judge(on, 'xhigh')
  await submit($, 'Scrivi un report completo da un anno di ticket, è critico e non posso rispondere a domande')
  await step($)
  await step($, 'sub-1')
  expect(sent).toEqual(['xhigh', 'medium'])
})

test('the judge is asked the four questions, with the last reply for context', async ($, on) => {
  harness(on)
  on('session.messages', () => ({ value: [{ role: 'assistant', text: 'Vuoi che migri il database a Postgres?', toolUses: [] }] }))
  const asked = judge(on, 'high')
  await submit($, 'sì, vai')
  expect(asked.length).toBe(1)
  expect(asked[0]).toContain('stop at the first yes')
  expect(asked[0]).toContain('is never low')
  expect(asked[0]).toContain('Vuoi che migri il database a Postgres?')
  expect(asked[0]).toContain('sì, vai')
})

test('explicit words win, lock overrides, off restores the default', async ($, on) => {
  const sent = harness(on)
  const asked = judge(on, 'low')
  await submit($, 'ultrathink: come miglioro questo?')
  await step($)
  await command($, 'lock low')
  await submit($, 'ultrathink ancora')
  await step($)
  await command($, 'off')
  await step($)
  expect(sent).toEqual(['max', 'low', 'medium'])
  expect(asked.length).toBe(0)
})

test('with no answer from the judge, medium', async ($, on) => {
  const sent = harness(on)
  on('model.complete', () => ({ value: { isAnswered: true, text: 'non so', usage: USAGE } }))
  await submit($, 'Riassumi la riunione di oggi')
  await step($)
  expect(sent).toEqual(['medium'])
})

test('a line above the reply names the level', async ($, on) => {
  harness(on)
  const logged: string[] = []
  on('ui.log', (_, e) => (logged.push(e.text), { value: undefined }))
  on('turn.start', () => ({ turnId: 't' }))
  judge(on, 'high')
  await submit($, 'Controlla i numeri del bilancio confrontandoli con le fatture')
  await $.turn.start({ turnId: 't', text: '' })
  await $.turn.start({ turnId: 't2', text: '', agentId: 'sub-1' })
  expect(logged).toEqual(['high ▮▮▮▯▯'])
})
