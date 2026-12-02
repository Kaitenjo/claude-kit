import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'
import { SCENE } from './scene'

const SCENE_NAME = 'crimson-sigil'

// Black surfaces with a red cast, light text, crimson as the accent.
const { theme, problems } = makeColors({
  label: 'Crimson Sigil',
  only: 'dark',
  roles: { accent: '#e3121d', danger: '#ff5a5f', success: '#3fbf7f', warning: '#e0a030', pro: '#c04ad0' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0b0505',
        'surface-1': '#140809',
        'surface-2': '#1a0a0c',
        'surface-3': '#1f0c0e',
        'text-primary': '#f5e6e7',
        'text-secondary': '#d6babc',
        'text-muted': '#ad8f91',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  // No frosted glass: the desktop app puts it over the chat column, not the
  // side bars, and the messages keep their own dark boxes to be read on.
  backdrop: { scene: SCENE_NAME, glass: false },
  style: {
    UserMessage: { backgroundColor: '#5a0a10', color: '#fff1f1', borderColor: '#ff2a35', borderWidth: 1, radius: [14, 14, 2, 14], padding: 12 },
    AssistantMessage: { backgroundColor: '#0d0506', borderColor: '#5c1016', borderWidth: 1, radius: [2, 14, 14, 14], padding: 14 },
    ToolUse: { color: '#d6babc', backgroundColor: '#140809', radius: 6, paddingX: 8 },
  },
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // While building: the line that would stop Desktop painting this look.
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.toast(unpainted)
    try {
      const set = await $.theme.set(LOOK)
      if (!set.isDrawn) $.ui.log(`Crimson Sigil: ${set.reason}`, { to: 'debug' })
    } catch (error) {
      $.ui.log(`Crimson Sigil: ${String(error)}`)
    }
    return next(e)
  })

  // The scene: a web of thorned vines with stars and two ornaments, pulsing.
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    if (e.props.scene !== SCENE_NAME) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={SCENE} alt="Una rete di rami spinosi rossi, con stelle e ornamenti, su fondo nero" isInteractive />
  })
}
