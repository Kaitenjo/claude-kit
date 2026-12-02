import { expect, test } from 'claude-code/testing'
import type { ThemeSetArgs } from 'claude-code'

test('at the start the look is set: dark colors, the scene behind glass, the messages restyled', async ($, on) => {
  const set: ThemeSetArgs[] = []
  on('theme.set', (_, e) => (set.push(e), { value: { isDrawn: true, requestId: 'r1' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(set.length).toBe(1)
  expect(set[0]?.backdrop).toEqual({ scene: 'crimson-sigil', glass: { blur: 14, tint: '#0e0506', opacity: 0.62 } })
  expect(set[0]?.colors).toBeDefined()
  expect(set[0]?.style?.UserMessage).toBeDefined()
})

for (const surface of ['desktop', 'mobile'] as const) {
  test(`the backdrop draws the scene (${surface})`, async ($) => {
    const ui = await $.ui.mount({ plugin: 'crimson-sigil', component: 'Backdrop', requestId: 'b', surface, props: { scene: 'crimson-sigil' } as never })
    const svg = await ui.find({ type: 'Svg' })
    expect(String(svg?.props.source)).toContain('id="ink"')
    expect(String(svg?.props.source)).toContain('class="star"')
    await ui.unmount()
  })
}
