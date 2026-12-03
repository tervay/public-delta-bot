import { describe, expect, it } from 'vitest'
import type { Entry, State } from './diff.js'
import { messages } from './discord.js'

const at = '2026-12-03T00:00:00.000Z'

const entry = (e: Partial<Entry>): Entry => ({ at, eventsAdded: [], eventsRemoved: [], changed: [], ...e })

const range = (n: number) => Array.from({ length: n }, (_, i) => `frc${i + 1000}`)

describe('messages', () => {
  it('formats a changed event with week, counts and team lines', () => {
    const events: State['events'] = { '2027txhou': { name: 'Houston', group: 'FIT', week: 1, teams: range(40) } }
    const ids = new Map([['txhou', '80118']])
    const [m] = messages(entry({ changed: [{ key: '2027txhou', name: 'Houston', group: 'FIT', added: ['frc8', 'frc254'], removed: ['frc971'] }] }), events, ids)
    expect(m.content).toBe('**FRC signup changes · Wed, Dec 2**\n1 event · +2 / −1 teams')
    expect(m.embeds[0].title).toBe('FIT')
    expect(m.embeds[0].description).toBe(
      '**[Houston](https://www.firstinspires.org/event-detail?eventId=80118)** · Wk2 · 39 → 40\n🟢 8 · 254\n🔴 971',
    )
  })

  it('formats new and removed events, falling back to FRC Events without a FIRST id', () => {
    const events: State['events'] = { '2027new': { name: 'New', group: 'NE', teams: ['frc1', 'frc2'] } }
    const [m] = messages(
      entry({
        eventsAdded: [{ key: '2027new', name: 'New', group: 'NE', teams: ['frc1', 'frc2'] }],
        eventsRemoved: [{ key: '2027old', name: 'Old_Event', group: 'NE' }],
      }),
      events,
      new Map(),
    )
    expect(m.embeds[0].description).toBe(
      '**[New](https://frc-events.firstinspires.org/2027/NEW)** · 🆕 2 teams\n🟢 1 · 2\n\n~~**Old\\_Event**~~ · event removed',
    )
  })

  it('orders districts alphabetically before Regionals and Championship, events by week then name', () => {
    const events: State['events'] = {
      a: { name: 'B', group: 'NE', week: 0, teams: [] },
      b: { name: 'A', group: 'NE', week: 3, teams: [] },
      c: { name: 'R', group: 'Regionals', teams: [] },
      d: { name: 'C', group: 'Championship', teams: [] },
      e: { name: 'F', group: 'FIM', teams: [] },
    }
    const changed = Object.entries(events).map(([key, x]) => ({ key, name: x.name, group: x.group, added: ['frc1'], removed: [] }))
    const [m] = messages(entry({ changed: changed.reverse() }), events, new Map())
    expect(m.embeds.map((e) => e.title)).toEqual(['FIM', 'NE', 'Regionals', 'Championship'])
    expect(m.embeds[1].description.indexOf('[B]')).toBeLessThan(m.embeds[1].description.indexOf('[A]'))
  })

  it('splits within Discord limits', () => {
    const groups = Array.from({ length: 14 }, (_, i) => `G${i}`)
    const eventsAdded = groups.flatMap((group) =>
      Array.from({ length: 12 }, (_, i) => ({ key: `2027${group}${i}`, name: `${group} Event ${i}`, group, teams: range(60) })),
    )
    const ms = messages(entry({ eventsAdded }), {}, new Map())
    const embeds = ms.flatMap((m) => m.embeds)
    expect(ms.length).toBeGreaterThan(1)
    expect(ms.slice(1).every((m) => m.content === undefined)).toBe(true)
    expect(embeds.some((e) => e.title.endsWith('(cont.)'))).toBe(true)
    expect(embeds.every((e) => e.description.length <= 4096)).toBe(true)
    expect(ms.every((m) => m.embeds.length <= 10)).toBe(true)
    expect(ms.every((m) => m.embeds.reduce((n, e) => n + e.title.length + e.description.length, 0) <= 6000)).toBe(true)
    expect(embeds.flatMap((e) => e.description.split('\n\n')).length).toBe(eventsAdded.length)
  })
})
