import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Rate } from '../types'

const RATE_URL = 'https://api.frankfurter.app/latest?from=USD&to=EUR'
const FALLBACK: Rate = { eur: 0.86, source: 'predefinito', day: '' }

// What the session has cost so far, in dollars as the engine counts it.
const spent = atom({ plugin: 'session-cost', key: 'spent' } as const, null)
const rate = atom({ plugin: 'session-cost', key: 'rate' } as const, FALLBACK)
// What the session had cost as the running main turn began.
const turnStart = atom({ plugin: 'session-cost', key: 'turnStart' } as const, null)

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

/** Reads the session's cost and keeps it for the label; null where unknown. */
async function measure($: EngineInterface): Promise<number | null> {
  const usd = (await $.session.usage()).cost?.usd ?? null
  if (usd !== null) await update($, spent, () => usd)
  return usd
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'session-cost',
      description: 'Costo stimato della sessione in euro | rate <euro per 1 dollaro> | rate auto',
    })
    await measure($)
    refreshRate($).catch(() => undefined)
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.cost) await update($, spent, () => e.cost!.usd)
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      const usd = await measure($)
      await update($, turnStart, () => usd)
      refreshRate($).catch(() => undefined)
    }
    return next(e)
  })

  // Beneath the main loop's answer, a line of its own: what the turn cost,
  // its subagents' work included.
  on('turn.complete', async ($, e, next) => {
    const answer = await next(e)
    if (e.agentId !== undefined || e.reason !== 'answer') return answer
    const before = await read($, turnStart)
    const usd = await measure($)
    if (before !== null && usd !== null) $.ui.log(euro(Math.max(0, usd - before), await read($, rate)))
    return answer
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
    const usd = await measure($)
    await refreshRate($)
    return {
      text: usd === null
        ? 'Costo della sessione non disponibile.'
        : `Costo stimato della sessione: ${euro(usd, await read($, rate))}, a prezzi API, non un addebito.`,
    }
  })

  // Beneath the prompt: what the session has cost so far.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const usd = await read($, spent)
    if (usd === null) return next(e)
    const modes = [...e.props.modes, euro(usd, await read($, rate))]
    // The desktop app draws no label added to the list: it is drawn here,
    // with the other labels, as the terminal joins them.
    if (e.surface === 'desktop' || e.surface === 'vscode') {
      const { Text } = $.ui.resolve(e)
      return <Text dimColor>{modes.join(' & ')}</Text>
    }
    return next({ ...e, props: { ...e.props, modes } })
  })
}
