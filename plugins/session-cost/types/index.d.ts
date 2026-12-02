export type Rate = { eur: number; source: 'bce' | 'manuale' | 'predefinito'; day: string }

declare module 'claude-code' {
  interface PluginState {
    'session-cost': {
      /** What the session has cost so far, in dollars; null until known. */
      spent: number | null
      rate: Rate
      /** What the session had cost as the running main turn began; null where unknown. */
      turnStart: number | null
    }
  }
}
