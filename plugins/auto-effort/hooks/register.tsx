import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Choice, Level } from '../types'

const isEnabled = atom({ plugin: 'auto-effort', key: 'isEnabled' } as const, true)
const lock = atom({ plugin: 'auto-effort', key: 'lock' } as const, null)
const current = atom({ plugin: 'auto-effort', key: 'current' } as const, null)


const LEVELS: readonly Level[] = ['low', 'medium', 'high', 'xhigh', 'max']

// A fixed-width meter, one more filled mark per level: low ▮▯▯▯▯, max ▮▮▮▮▮.
function meter(level: Level): string {
  const filled = LEVELS.indexOf(level) + 1
  return '▮'.repeat(filled) + '▯'.repeat(LEVELS.length - filled)
}

// Explicit requests from the person win over any judgement.
const EXPLICIT: readonly [RegExp, Level][] = [
  [/\b(ultrathink|pensa (molto )?a fondo|ragiona a fondo|think (really )?hard|massimo sforzo|max effort)\b/i, 'max'],
  [/\b(veloce|rapido|al volo|quick(ly)?|fast|brevemente|in breve)\b/i, 'low'],
]

// "Extra high", "x-high" and "xhigh" all read as xhigh.
function asLevel(v: unknown): Level | undefined {
  if (typeof v !== 'string') return undefined
  const t = v.toLowerCase().replace(/[^a-z]/g, '')
  const level = t === 'extrahigh' ? 'xhigh' : t
  return (LEVELS as readonly string[]).includes(level) ? (level as Level) : undefined
}

// One short plain line: no dashes, no quotes around it.
function cleanReason(raw: string): string {
  return raw
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'`\s]+|["'`\s.]+$/g, '')
    .slice(0, 90)
}

/**
 * The judge's brief: four questions asked in order, stopping at the first
 * yes. Effort is how much time, reading and checking a turn gets, not how
 * smart Claude is.
 */
function judgePrompt(text: string, lastReply: string): string {
  return `You pick the effort level an AI assistant (Claude) should use for one prompt. Effort sets how much time, reading and checking Claude spends, and how many decisions it makes alone. It is not how smart Claude is.

Ask these four questions in this order and stop at the first yes:

1. Will the person go back and forth with Claude on this, or is it a simple task? Then low.
   Examples: brainstorming options, quick rewrites (friendlier, shorter), sorting or tagging items, short summaries, rough first drafts or outlines, small tweaks to something already made, simple questions.
2. Would a hidden mistake cost money, a client, trust or a wrong decision? Then high.
   Examples: checking numbers across sources, open-ended analysis with no set path (why did churn go up), reviewing a contract for risk, fact-checking, going through long documents, verifying and testing work made at a lower level, building or fixing a skill.
3. Is the person handing off a long, hard and critical job and walking away, with no time to answer questions? All three must be true. Then xhigh.
   Examples: a full research report from a year of calls and tickets, reviewing a 50 page agreement before signing, an investor pitch deck as the best one shot. Answer max only when the prompt asks for the deepest possible work and says it is critical; otherwise xhigh.
4. Everything else is medium: everyday writing, repurposing content, meeting summaries with decisions and next steps, standard reports in a set format, quick research before a call. If you are not sure, medium.

A task being long does not make it high. Rule-following work stays low or medium.
A prompt that has Claude change code, files, data or a database, or run a job of many steps, is never low.
If the prompt only approves, answers a question, or says to go on with earlier work (yes, go, ok, do it, option 2), judge the work it starts: read Claude's last reply to see what that work is.

Claude's last reply (first 1200 characters, for context):
<reply>
${lastReply || '(none, this is the first prompt)'}
</reply>

The new prompt:
<prompt>
${text}
</prompt>

Write the "why" in Italian, in plain everyday words, addressing nobody, with no dashes. Keep the "level" value exactly one of the English keys below.

Reply with JSON only: {"level": "low|medium|high|xhigh|max", "why": "il motivo in italiano, sotto le 12 parole"}`
}

function parseJudgement(text: string): Choice | undefined {
  const found = /\{[\s\S]*\}/.exec(text)
  if (!found) return undefined
  try {
    const json = JSON.parse(found[0]) as { level?: unknown; why?: unknown }
    const level = asLevel(json.level)
    if (level === undefined) return undefined
    const why = typeof json.why === 'string' ? cleanReason(json.why) : ''
    return { level, reason: why || 'valutato' }
  } catch {
    return undefined
  }
}

async function lastReply($: EngineInterface): Promise<string> {
  const messages = await $.session.messages()
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const one = messages[i]!
    if (one.role === 'assistant' && one.text.trim() !== '') return one.text.slice(0, 1200)
  }
  return ''
}

async function choose($: EngineInterface, text: string): Promise<Choice> {
  for (const [re, level] of EXPLICIT) {
    if (re.test(text)) return { level, reason: 'richiesto esplicitamente' }
  }
  try {
    const reply = await lastReply($).catch(() => '')
    const answer = await $.model.complete({
      model: 'claude-sonnet-5-5',
      prompt: judgePrompt(text.slice(0, 4000), reply),
      maxTokens: 120,
      effort: 'low',
    })
    if (answer.isAnswered) {
      const judged = parseJudgement(answer.text)
      if (judged !== undefined) return judged
    }
  } catch {
    // Falls back to the default below.
  }
  // No judgement: medium, the brief's own answer when unsure.
  return { level: 'medium', reason: 'predefinito' }
}


export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'auto-effort',
      description: 'Effort automatico: on | off | status | lock <low|medium|high|xhigh|max> | unlock',
    })
    // Older versions pinned a status line; take it back.
    $.ui.status(undefined)
    return next(e)
  })

  on('command.run', { command: 'auto-effort' }, async ($, e) => {
    const [verb = 'status', arg] = e.args.trim().toLowerCase().split(/\s+/)
    if (verb === 'on' || verb === 'off') {
      await update($, isEnabled, () => verb === 'on')
    } else if (verb === 'lock') {
      if (!LEVELS.includes(arg as Level)) return { text: `Livello non valido. Usa: ${LEVELS.join(', ')}` }
      await update($, lock, () => arg as Level)
      await update($, current, () => ({ level: arg as Level, reason: 'bloccato manualmente' }))
    } else if (verb === 'unlock') {
      await update($, lock, () => null)
    } else if (verb !== 'status') {
      return { text: 'Uso: /auto-effort on | off | status | lock <livello> | unlock' }
    }
    const on_ = await read($, isEnabled)
    const locked = await read($, lock)
    const cur = await read($, current)
    return {
      text: `Auto-effort: ${on_ ? 'attivo' : 'disattivo'}${locked ? `, bloccato su ${locked}` : ''}. ` +
        `Ultimo: ${cur ? `${cur.level} (${cur.reason})` : 'nessuno'}.`,
    }
  })

  on('prompt.submit', async ($, e, next) => {
    // Only real prompts that start a turn; not slash commands or hidden ones.
    if (e.command || e.isMeta || e.turnId !== undefined) return next(e)
    if (!(await read($, isEnabled))) return next(e)
    const locked = await read($, lock)
    const choice: Choice = locked ? { level: locked, reason: 'bloccato manualmente' } : await choose($, e.text)
    await update($, current, () => choice)
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // Main loop only, and only on models that take an effort.
    const choice = await read($, current)
    const isActive =
      e.agentId === undefined && e.effort !== undefined && choice !== null && (await read($, isEnabled))
    return yield* next(isActive && choice ? { ...e, effort: choice.level } : e)
  })
  // As the reply starts, a line above it in the chat with the level it gets.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && (await read($, isEnabled))) {
      const choice = await read($, current)
      if (choice !== null) {
        const isLocked = (await read($, lock)) !== null
        $.ui.log(`${choice.level} ${meter(choice.level)}${isLocked ? ' (bloccato)' : ''}`)
      }
    }
    return next(e)
  })
}
