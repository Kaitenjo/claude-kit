export type Level = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export type Choice = { level: Level; reason: string }

declare module 'claude-code' {
  interface PluginState {
    'auto-effort': {
      isEnabled: boolean
      lock: Level | null
      current: Choice | null
    }
  }
}
