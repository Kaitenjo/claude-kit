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
      /**
       * The mod whose switch is turning: where its knob stands (0 off … 3 on)
       * and which end it is heading for; `isSettled` once it got there and the
       * list is being read again.
       */
      busy: { id: string; at: number; isTurningOn: boolean; isSettled: boolean } | null
      error: string | null
      /** The key of the pane's element that holds the keyboard focus. */
      focused: string | null
    }
  }
}
