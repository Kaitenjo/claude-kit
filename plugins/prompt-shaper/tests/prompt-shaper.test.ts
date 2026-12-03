import { expect, test } from 'claude-code/testing';
import type { Engine } from 'claude-code/testing';
import type { On } from 'claude-code';

const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
const MESSY =
  'allora praticamente il login non va bene cioè funziona ma è lento e poi già che ci sei sistema anche i test che falliscono, ' +
  'non toccare il database perché lo usa anche un altro team, il punto è che i clienti si lamentano, deve stare sotto un secondo e i test verdi';
const SHAPED = {
  messy: true,
  work: 'Rendi più veloce il login e sistema i test che falliscono.',
  why: 'I clienti si lamentano della lentezza.',
  constraints: ['Non toccare il database: lo usa anche un altro team.'],
  done: ['Il login risponde in meno di un secondo.', 'I test sono verdi.'],
};

/** Stands for the session: records the prompt that goes in, answers the judge and the question. */
function host(on: On, judged: unknown, answer: string | null) {
  const sent: string[] = [];
  const asked: string[] = [];
  const store = new Map<string, unknown>();
  on('prompt.submit', (_, e) => (sent.push(e.text), { text: e.text }));
  on('model.complete', (_, e) => (asked.push(typeof e.prompt === 'string' ? e.prompt : ''), { value: { isAnswered: true, text: JSON.stringify(judged), usage: USAGE } }));
  // $.ui.ask is a call of the AskUserQuestion tool: answered by the label, or dismissed.
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    if (answer === null) {
      return { deny: 'dismissed' };
    }
    const question = e.questions[0]?.question ?? '';
    asked.push(question);
    return { result: { questions: e.questions, answers: { [question]: answer } } };
  });
  on('store.get', (_, e) => ({ value: store.get(e.key) }));
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: { isSet: true, version: 1 } }));
  return { sent, asked };
}

function submit($: Engine, text: string) {
  return $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } });
}

const REWRITTEN = [
  '## Il lavoro da fare',
  'Rendi più veloce il login e sistema i test che falliscono.',
  '',
  '## Il perché',
  'I clienti si lamentano della lentezza.',
  '',
  '## I paletti',
  '- Non toccare il database: lo usa anche un altro team.',
  '',
  '## Definition of done',
  '- Il login risponde in meno di un secondo.',
  '- I test sono verdi.',
].join('\n');

test('a muddled prompt is offered rewritten in the four parts, and sent so once accepted', async ($, on) => {
  const { sent, asked } = host(on, SHAPED, 'Usa la versione riscritta');
  await submit($, MESSY);
  expect(asked[1]).toContain(REWRITTEN);
  expect(sent).toEqual([REWRITTEN]);
});

test('declined, the prompt goes as it was written', async ($, on) => {
  const declined = host(on, SHAPED, "Invia l'originale");
  await submit($, MESSY);
  expect(declined.sent).toEqual([MESSY]);
});

test('dismissed, the prompt goes as it was written', async ($, on) => {
  const { sent } = host(on, SHAPED, null);
  await submit($, MESSY);
  expect(sent).toEqual([MESSY]);
});

test('a part the prompt does not give is marked, not invented', async ($, on) => {
  const { sent } = host(on, { messy: true, work: 'Rendi più veloce il login.', why: null, constraints: null, done: null }, 'Usa la versione riscritta');
  await submit($, MESSY);
  expect(sent[0]).toBe('## Il lavoro da fare\nRendi più veloce il login.\n\n## Il perché\nNon indicato.\n\n## I paletti\nNon indicato.\n\n## Definition of done\nNon indicato.');
});

test('a clear prompt goes untouched, and a short one is not even judged', async ($, on) => {
  const { sent, asked } = host(on, { messy: false }, 'Usa la versione riscritta');
  await submit($, MESSY);
  await submit($, 'Correggi il typo nel README.');
  expect(sent).toEqual([MESSY, 'Correggi il typo nel README.']);
  expect(asked.length).toBe(1);
});

test('off, nothing is judged', async ($, on) => {
  const { sent, asked } = host(on, SHAPED, 'Usa la versione riscritta');
  await $.command.run({ command: 'prompt-shaper', args: 'off', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } });
  await submit($, MESSY);
  expect(sent).toEqual([MESSY]);
  expect(asked.length).toBe(0);
});
