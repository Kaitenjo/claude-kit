export type Level = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type Choice = { level: Level; reason: string }

/** The level a prompt was sent with, by its text. */
export type Tagged = { text: string; level: Level; isLocked: boolean }

declare module 'claude-code' {
  interface PluginState {
    'auto-effort': {
      isEnabled: boolean
      lock: Level | null
      current: Choice | null
      history: Tagged[]
    }
  }
}
