import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Cost, Rate, Tokens } from '../types'

const PANE = 'session-cost'
const RATE_URL = 'https://api.frankfurter.app/latest?from=USD&to=EUR'
const FALLBACK: Rate = { eur: 0.86, source: 'predefinito', day: '' }

const cost = atom({ plugin: 'session-cost', key: 'cost' } as const, null)
const rate = atom({ plugin: 'session-cost', key: 'rate' } as const, FALLBACK)
const tokens = atom({ plugin: 'session-cost', key: 'tokens' } as const, {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
})
const turnStartUsd = atom({ plugin: 'session-cost', key: 'turnStartUsd' } as const, null)
const lastTurnUsd = atom({ plugin: 'session-cost', key: 'lastTurnUsd' } as const, null)
const history = atom({ plugin: 'session-cost', key: 'history' } as const, {})

const euro = (usd: number, r: Rate): string => {
  const value = usd * r.eur
  const digits = value > 0 && value < 0.1 ? 3 : 2
  return `€ ${value.toFixed(digits).replace('.', ',')}`
}

const count = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

function dayOf(ms: number): string {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

// History is kept in dollars, so a new exchange rate applies to all of it.
async function addToHistory($: EngineInterface, usd: number): Promise<void> {
  const key = `day:${dayOf(await $.clock.now())}`
  // Other open sessions write the same key: retry until the write lands.
  for (let attempt = 0; attempt < 5; attempt++) {
    const held = await $.store.get(key, { isVersioned: true })
    const total = (typeof held.value === 'number' ? held.value : 0) + usd
    const written = await $.store.set(key, total, { ifVersion: held.version })
    if (written.isSet) return
  }
}

async function loadHistory($: EngineInterface): Promise<void> {
  const keys = (await $.store.keys()).filter(k => k.startsWith('day:')).sort().slice(-14)
  const days: Record<string, number> = {}
  for (const key of keys) {
    const value = await $.store.get(key)
    if (typeof value === 'number') days[key.slice(4)] = value
  }
  await update($, history, () => days)
}

async function record($: EngineInterface, next: Cost): Promise<void> {
  const previous = await read($, cost)
  await update($, cost, () => next)
  // The first figure is only a baseline: what came before is not counted.
  if (previous === null) return
  // A total that went down is a new ledger (/clear): all of it is new.
  const spent = next.usd >= previous.usd ? next.usd - previous.usd : next.usd
  if (spent > 0) {
    await addToHistory($, spent)
    await loadHistory($)
  }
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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'session-cost',
      description: 'Costo stimato in euro: pannello di dettaglio | rate <valore> | rate auto',
    })
    const usage = await $.session.usage()
    if (usage.cost && (await read($, cost)) === null) {
      const { usd, hasUnknownPrice } = usage.cost
      await update($, cost, () => ({ usd, hasUnknownPrice: hasUnknownPrice === true }))
    }
    await loadHistory($)
    void refreshRate($)

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.cost) {
      await record($, { usd: e.cost.usd, hasUnknownPrice: e.cost.hasUnknownPrice === true })
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      const usage = await $.session.usage()
      await update($, turnStartUsd, () => usage.cost?.usd ?? null)
      void refreshRate($)
    }
    return next(e)
  })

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
    if (e.agentId === undefined) {
      const now = (await $.session.usage()).cost?.usd
      const before = await read($, turnStartUsd)
      if (now !== undefined && before !== null) {
        await update($, lastTurnUsd, () => Math.max(0, now - before))
      }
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
    await loadHistory($)
    await $.ui.open({ id: PANE, title: 'Costo' })
    const total = await read($, cost)
    return {
      text: total ? `Costo stimato della sessione: ${euro(total.usd, await read($, rate))}` : 'Nessun costo disponibile.',
    }
  })

  // The footer's dim labels: the closest a mod gets to the model's name.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const total = await read($, cost)
    if (total === null) return next(e)
    const label = euro(total.usd, await read($, rate))
    const modes = [...e.props.modes, label]
    // The desktop app draws no label added to the list: it is drawn here,
    // with the other labels, as the terminal joins them.
    if (e.surface === 'desktop' || e.surface === 'vscode') {
      const { Text } = $.ui.resolve(e)
      return <Text dimColor>{modes.join(' & ')}</Text>
    }
    return next({ ...e, props: { ...e.props, modes } })
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const total = await read($, cost)
    const r = await read($, rate)
    const t = await read($, tokens)
    const last = await read($, lastTurnUsd)
    const days = Object.entries(await read($, history)).sort(([a], [b]) => b.localeCompare(a))
    const source = r.source === 'bce' ? `BCE, ${r.day}` : r.source

    return (
      <Box flexDirection="column">
        <Text bold>Sessione: {total ? euro(total.usd, r) : 'non disponibile'}</Text>
        <Text>Ultimo turno: {last === null ? '-' : euro(last, r)}</Text>
        <Text> </Text>
        <Text bold>Token dei turni</Text>
        <Text>Input: {count(t.input)}</Text>
        <Text>Output: {count(t.output)}</Text>
        <Text>Cache letta: {count(t.cacheRead)}</Text>
        <Text>Cache scritta: {count(t.cacheWrite)}</Text>
        <Text> </Text>
        <Text bold>Ultimi giorni</Text>
        {days.length === 0 && <Text dimColor>Ancora nessun dato.</Text>}
        {days.map(([day, usd]) => (
          <Text>
            {day}: {euro(usd, r)}
          </Text>
        ))}
        <Text> </Text>
        <Text dimColor>Stima a prezzi API, non un addebito.</Text>
        <Text dimColor>
          Cambio: 1 $ = {String(r.eur)} € ({source})
        </Text>
        {total?.hasUnknownPrice === true && (
          <Text dimColor>Un modello senza prezzo noto è stimato con le tariffe di un altro.</Text>
        )}
      </Box>
    )
  })
}
