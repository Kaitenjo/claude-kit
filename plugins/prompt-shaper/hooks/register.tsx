import type { EngineInterface, Register } from 'claude-code';

import type { Shaped } from '../types';

const MODEL = 'claude-sonnet-5-5';
// Shorter prompts are rarely muddled, and judging them would cost a call each.
const MIN_LENGTH = 140;
const USE = 'Usa la versione riscritta';
const KEEP = "Invia l'originale";
const MISSING = 'Non indicato.';

/*
  The judge's brief: say whether the prompt is muddled and, if it is, sort what
  it already says into the four parts, inventing nothing.
*/
function judgePrompt(text: string): string {
  return `You review a prompt a person is about to send to an AI coding assistant (Claude).

Decide whether it is muddled: the request is buried or scattered, several asks are tangled together, the reasons, limits and expected result are mixed into the task in no order, or it rambles. A prompt that is short, or already clear and ordered, is not muddled, even if it leaves things out.

If it is muddled, rewrite it into four parts, using only what the prompt itself says:
- work: the work to do, as one clear instruction or a short ordered list in one string;
- why: why the work is needed;
- constraints: the limits and rules to respect (what not to touch, tools, style, scope);
- done: how to tell the work is finished (checks, tests, the expected result).

Invent nothing. A part the prompt does not give is null. Keep the person's language, names, paths and code exactly as written. Keep every detail the prompt gives; drop only repetition and filler.

The prompt:
<prompt>
${text}
</prompt>

Reply with JSON only. Not muddled: {"messy": false}. Muddled: {"messy": true, "work": "...", "why": "..." or null, "constraints": ["..."] or null, "done": ["..."] or null}`;
}

function asList(value: unknown): readonly string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const items = value.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
  return items.length ? items : null;
}

function parseJudgement(text: string): Shaped | null {
  const found = /\{[\s\S]*\}/.exec(text);
  if (!found) {
    return null;
  }
  try {
    const json = JSON.parse(found[0]) as Record<string, unknown>;
    if (json.messy !== true || typeof json.work !== 'string' || json.work.trim() === '') {
      return null;
    }
    return {
      work: json.work.trim(),
      why: typeof json.why === 'string' && json.why.trim() !== '' ? json.why.trim() : null,
      constraints: asList(json.constraints),
      done: asList(json.done),
    };
  } catch {
    return null;
  }
}

function bullets(items: readonly string[] | null): string {
  return items ? items.map(item => `- ${item}`).join('\n') : MISSING;
}

/** The prompt as it is sent: the four parts, in order, each under its heading. */
function format(shaped: Shaped): string {
  return [
    '## Il lavoro da fare',
    shaped.work,
    '',
    '## Il perché',
    shaped.why ?? MISSING,
    '',
    '## I paletti',
    bullets(shaped.constraints),
    '',
    '## Definition of done',
    bullets(shaped.done),
  ].join('\n');
}

async function shape($: EngineInterface, text: string): Promise<Shaped | null> {
  const answer = await $.model.complete({ model: MODEL, prompt: judgePrompt(text.slice(0, 12000)), maxTokens: 2000, effort: 'low' });
  return answer.isAnswered ? parseJudgement(answer.text) : null;
}

async function isEnabled($: EngineInterface): Promise<boolean> {
  return (await $.store.get('isEnabled')) !== false;
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'prompt-shaper',
      description: 'Riscrive i prompt disordinati in lavoro, perché, paletti e definition of done: on | off',
    });
    return next(e);
  });

  on('command.run', { command: 'prompt-shaper' }, async ($, e) => {
    const verb = e.args.trim().toLowerCase();
    if (verb === 'on' || verb === 'off') {
      await $.store.set('isEnabled', verb === 'on');
    }
    return {
      text: (await isEnabled($))
        ? 'Prompt Shaper è acceso: un prompt disordinato ti viene proposto riscritto prima di partire. /prompt-shaper off per spegnerlo.'
        : 'Prompt Shaper è spento. /prompt-shaper on per riaccenderlo.',
    };
  });

  on('prompt.submit', async ($, e, next) => {
    // Only a prompt a person typed: no command, nothing hidden, long enough.
    if (e.command || e.isMeta || e.text.trim().length < MIN_LENGTH || !(await isEnabled($))) {
      return next(e);
    }
    const shaped = await shape($, e.text);
    if (!shaped) {
      return next(e);
    }
    const rewritten = format(shaped);
    let choice = '';
    try {
      choice = await $.ui.ask(`Il prompt sembra disordinato. Lo invio riscritto così?\n\n${rewritten}`, {
        header: 'Prompt',
        options: [USE, KEEP],
      });
    } catch {
      // A dismissed question sends the prompt as it was written.
      return next(e);
    }
    return choice === USE ? next({ ...e, text: rewritten }) : next(e);
  }).catch(($, e, next) => next(e));
};
