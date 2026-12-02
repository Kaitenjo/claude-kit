export type Rate = { eur: number; source: 'bce' | 'manuale' | 'predefinito'; day: string }

export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number }

/** Where the session stood as a main turn began: its cost, null where unknown, and its tokens. */
export type TurnMark = { usd: number | null; tokens: number }

declare module 'claude-code' {
  interface PluginState {
    'session-cost': {
      tokens: Tokens
      rate: Rate
      turnStart: TurnMark | null
    }
  }
}
