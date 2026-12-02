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

/** A switch turning a mod on or off. */
export type Turning = {
  id: string
  /** The end it heads for. */
  isTurningOn: boolean
  /** `spin` while the command runs, `slide` once it is done, then `settled`. */
  phase: 'spin' | 'slide' | 'settled'
  /** Where the terminal's knob stands: 0 off … 3 on. */
  at: number
  /** The terminal spinner's frame. */
  frame: number
}

declare module 'claude-code' {
  interface PluginState {
    'mod-manager': {
      rows: ModRow[] | null
      /** The mod whose switch is turning, and how far it got. */
      busy: Turning | null
      error: string | null
      /** The key of the pane's element that holds the keyboard focus. */
      focused: string | null
    }
  }
}
