import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Rate, Tokens, TurnMark } from '../types'

const RATE_URL = 'https://api.frankfurter.app/latest?from=USD&to=EUR'
const FALLBACK: Rate = { eur: 0.86, source: 'predefinito', day: '' }
const NONE: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }

// Every token of the session's turns, the main loop's and its subagents'.
const tokens = atom({ plugin: 'session-cost', key: 'tokens' } as const, NONE)
const rate = atom({ plugin: 'session-cost', key: 'rate' } as const, FALLBACK)
// Where the session stood as the running main turn began.
const turnStart = atom({ plugin: 'session-cost', key: 'turnStart' } as const, null)

const sum = (t: Tokens): number => t.input + t.output + t.cacheRead + t.cacheWrite

const count = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

const euro = (usd: number, r: Rate): string => {
  const value = usd * r.eur
  const digits = value > 0 && value < 0.1 ? 3 : 2
  return `€ ${value.toFixed(digits).replace('.', ',')}`
}

function dayOf(ms: number): string {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

async function refreshRate($: EngineInterface): Promise<void> {
  const manual = await $.store.get('manualRate')
  const today = dayOf(await $.clock.now())
  if (typeof manual === 'number') {
    await update($, rate, (): Rate => ({ eur: manual, source: 'manuale', day: today }))
    return
  }
  const saved = (await $.store.get('rate')) as Rate | undefined
  if (saved) await update($, rate, () => saved)
  if (saved?.day === today) return
  try {
    const response = await $.http.fetch(RATE_URL)
    const eur: unknown = response.ok ? JSON.parse(response.text)?.rates?.EUR : undefined
    if (typeof eur !== 'number' || !(eur > 0)) return
    const fresh: Rate = { eur, source: 'bce', day: today }
    await $.store.set('rate', fresh)
    await update($, rate, () => fresh)
  } catch {
    // Offline or refused: the saved or built-in rate stays.
    if (!saved) await update($, rate, () => FALLBACK)
  }
}

async function sessionUsd($: EngineInterface): Promise<number | null> {
  return (await $.session.usage()).cost?.usd ?? null
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'session-cost',
      description: 'Token e costo stimato della sessione | rate <euro per 1 dollaro> | rate auto',
    })
    void refreshRate($)
    return next(e)
  })

  // Every turn's tokens, a subagent's too, add to the session's.
  on('turn.complete', async ($, e, next) => {
    const used = e.usage
    if (used) {
      await update($, tokens, (t: Tokens) => ({
        input: t.input + used.input_tokens,
        output: t.output + used.output_tokens,
        cacheRead: t.cacheRead + used.cache_read_input_tokens,
        cacheWrite: t.cacheWrite + used.cache_creation_input_tokens,
      }))
    }
    const answer = await next(e)
    if (e.agentId !== undefined || e.reason !== 'answer') return answer
    // Beneath the main loop's answer: what the turn cost, its subagents' work
    // included.
    const start = await read($, turnStart)
    const usd = await sessionUsd($)
    if (start === null || usd === null || start.usd === null) return answer
    const spent = sum(await read($, tokens)) - start.tokens
    return { ...answer, text: `${euro(Math.max(0, usd - start.usd), await read($, rate))} · ${count(spent)} token` }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      const mark: TurnMark = { usd: await sessionUsd($), tokens: sum(await read($, tokens)) }
      await update($, turnStart, () => mark)
      void refreshRate($)
    }
    return next(e)
  })

  on('command.run', { command: 'session-cost' }, async ($, e) => {
    const [verb, arg] = e.args.trim().toLowerCase().split(/\s+/)
    // `cambio` is the name it had before.
    if (verb === 'rate' || verb === 'cambio') {
      if (arg === 'auto') {
        await $.store.delete('manualRate')
        await $.store.delete('rate')
      } else {
        const value = Number((arg ?? '').replace(',', '.'))
        if (!(value > 0)) return { text: 'Uso: /session-cost rate <euro per 1 dollaro> | /session-cost rate auto' }
        await $.store.set('manualRate', value)
      }
      await refreshRate($)
      const r = await read($, rate)
      return { text: `Cambio: 1 $ = ${r.eur} € (${r.source}).` }
    }
    const t = await read($, tokens)
    const usd = await sessionUsd($)
    return {
      text: [
        `Token della sessione: ${count(sum(t))}`,
        `(input ${count(t.input)}, output ${count(t.output)}, cache letta ${count(t.cacheRead)}, cache scritta ${count(t.cacheWrite)})`,
        `Costo stimato: ${usd === null ? 'non disponibile' : euro(usd, await read($, rate))}, a prezzi API, non un addebito.`,
      ].join('\n'),
    }
  })

  // Beneath the prompt: the session's tokens so far.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const total = sum(await read($, tokens))
    if (total === 0) return next(e)
    const modes = [...e.props.modes, `${count(total)} token`]
    // The desktop app draws no label added to the list: it is drawn here,
    // with the other labels, as the terminal joins them.
    if (e.surface === 'desktop' || e.surface === 'vscode') {
      const { Text } = $.ui.resolve(e)
      return <Text dimColor>{modes.join(' & ')}</Text>
    }
    return next({ ...e, props: { ...e.props, modes } })
  })
}
