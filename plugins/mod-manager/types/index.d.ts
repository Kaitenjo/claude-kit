/** One installed mod as the pane lists it. */
export type ModRow = {
  /** The id `claude plugin` takes: `name@marketplace`. */
  id: string
  title: string
  description: string
  isEnabled: boolean
  /** The scope to toggle it in; null where it cannot be toggled from here. */
  scope: 'user' | 'project' | 'local' | null
}

declare module 'claude-code' {
  interface PluginState {
    'mod-manager': {
      rows: ModRow[] | null
      busy: string | null
      error: string | null
    }
  }
}
