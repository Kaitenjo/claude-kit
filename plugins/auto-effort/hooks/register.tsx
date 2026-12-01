import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Choice, Level, Tagged } from '../types'

const isEnabled = atom({ plugin: 'auto-effort', key: 'isEnabled' } as const, true)
const lock = atom({ plugin: 'auto-effort', key: 'lock' } as const, null)
const current = atom({ plugin: 'auto-effort', key: 'current' } as const, null)
// The level each prompt got, by its text, so its row in the chat can show it.
const history = atom({ plugin: 'auto-effort', key: 'history' } as const, [])

const LEVELS: readonly Level[] = ['low', 'medium', 'high', 'xhigh', 'max']

// Labels the small model picks from, each mapped to an effort level.
const LABELS: Record<string, Level> = {
  'trivial-chat-or-lookup': 'low',
  'simple-single-step-task': 'medium',
  'multi-step-coding-task': 'high',
  'complex-design-or-hard-debugging': 'xhigh',
}

// Explicit requests from the person win over any classification.
const EXPLICIT: readonly [RegExp, Level][] = [
  [/\b(ultrathink|pensa (molto )?a fondo|ragiona a fondo|think (really )?hard|massimo sforzo|max effort)\b/i, 'max'],
  [/\b(veloce|rapido|al volo|quick(ly)?|fast|brevemente|in breve)\b/i, 'low'],
]

const HARD = /\b(architettur\w*|architecture|refactor\w*|migra\w*|race condition|deadlock|memory leak|concorrenz\w*|concurrency|security|sicurezza|audit|ottimizz\w*|optimi[sz]\w*|performance|algoritm\w*|algorithm|debug\w*|perch[eé] non funziona|doesn'?t work|design|progetta\w*)\b/i
const BUILD = /\b(crea\w*|create|implementa\w*|implement\w*|costruisci|build|aggiungi|add|scrivi|write|modifica|change|fix|correggi|sistema|test\w*|mod|plugin|feature|funzionalit\w*)\b/i
const TRIVIAL = /^(ciao|grazie|ok|hi|hello|thanks|s[iì]|no|perfetto|great)\b|^(cos'?[eè]|what is|che ore|quanto fa)\b/i

function heuristic(text: string): Choice {
  const t = text.trim()
  const lines = t.split('\n').length
  if (TRIVIAL.test(t) && t.length < 80) return { level: 'low', reason: 'richiesta banale' }
  if (HARD.test(t) && (t.length > 200 || lines > 4)) return { level: 'xhigh', reason: 'compito complesso e dettagliato' }
  if (HARD.test(t)) return { level: 'high', reason: 'debug/architettura' }
  if (BUILD.test(t)) return { level: t.length > 400 ? 'high' : 'medium', reason: 'compito di implementazione' }
  if (t.length < 60) return { level: 'low', reason: 'domanda breve' }
  return { level: 'medium', reason: 'predefinito' }
}

async function choose($: EngineInterface, text: string): Promise<Choice> {
  for (const [re, level] of EXPLICIT) {
    if (re.test(text)) return { level, reason: 'richiesto esplicitamente' }
  }
  const guess = heuristic(text)
  // Clear-cut cases skip the model call.
  if (guess.reason === 'richiesta banale' || guess.level === 'xhigh') return guess
  try {
    const label = await $.model.classify(text.slice(0, 4000), Object.keys(LABELS))
    if (label !== undefined && LABELS[label] !== undefined) {
      return { level: LABELS[label], reason: `classificato: ${label}` }
    }
  } catch {
    // fall back to the heuristic
  }
  return guess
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
    const tagged: Tagged = { text: e.text, level: choice.level, isLocked: locked !== null }
    await update($, history, list => [...list.filter(one => one.text !== e.text), tagged].slice(-200))
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // Main loop only, and only on models that take an effort.
    const choice = await read($, current)
    const isActive =
      e.agentId === undefined && e.effort !== undefined && choice !== null && (await read($, isEnabled))
    return yield* next(isActive && choice ? { ...e, effort: choice.level } : e)
  })
  // Under each prompt in the chat: "effort" dim, the level it got in white.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.props.origin.kind !== 'composer') return next(e)
    const tagged = (await read($, history)).find(one => one.text === e.props.text)
    if (tagged === undefined) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {await next(e)}
        <Box flexDirection="row">
          <Text dimColor>effort </Text>
          <Text color="#ffffff" bold>
            {tagged.level}
          </Text>
          {tagged.isLocked ? <Text dimColor> 🔒</Text> : null}
        </Box>
      </Box>
    )
  })
}
