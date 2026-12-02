export type Rate = { eur: number; source: 'bce' | 'manuale' | 'predefinito'; day: string }

export type Cost = { usd: number; hasUnknownPrice: boolean }

export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number }

declare module 'claude-code' {
  interface PluginState {
    'session-cost': {
      cost: Cost | null
      rate: Rate
      tokens: Tokens
      turnStartUsd: number | null
      lastTurnUsd: number | null
      history: Record<string, number>
    }
  }
}
