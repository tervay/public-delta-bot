import { describe, expect, it } from 'vitest'
import type { Entry, State } from './diff.js'
import { messages } from './discord.js'

const at = '2026-12-03T00:00:00.000Z'

const entry = (e: Partial<Entry>): Entry => ({ at, eventsAdded: [], eventsRemoved: [], changed: [], ...e })

const range = (n: number) => Array.from({ length: n }, (_, i) => `frc${i + 1000}`)

describe('messages', () => {
  it('formats a changed event as a nested list', () => {
    const events: State['events'] = { '2027txhou': { name: 'Houston', group: 'FIT', week: 1, teams: range(40) } }
    const ids = new Map([['txhou', '80118']])
    const [m] = messages(entry({ changed: [{ key: '2027txhou', name: 'Houston', group: 'FIT', added: ['frc8', 'frc254'], removed: ['frc971'] }] }), events, ids)
    expect(m).toBe(
      [
        '**FRC signup changes · Wed, Dec 2**',
        '1 event · +2 / −1 teams',
        '- **FIT**',
        '  - **[Houston](https://www.firstinspires.org/event-detail?eventId=80118)** · Wk2 · 39 → 40',
        '    - 🟢 8, 254',
        '    - 🔴 971',
      ].join('\n'),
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
    expect(m.split('\n').slice(2)).toEqual([
      '- **NE**',
      '  - **[New](https://frc-events.firstinspires.org/2027/NEW)** · 🆕 2 teams',
      '    - 🟢 1, 2',
      '  - ~~**Old\\_Event**~~ · event removed',
    ])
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
    expect(m.split('\n').filter((l) => l.startsWith('- '))).toEqual(['- **FIM**', '- **NE**', '- **Regionals**', '- **Championship**'])
    expect(m.indexOf('[B]')).toBeLessThan(m.indexOf('[A]'))
  })

  it('splits within the Discord content limit, repeating the district on continuation', () => {
    const eventsAdded = Array.from({ length: 12 }, (_, i) => ({ key: `2027e${i}`, name: `Event ${i}`, group: 'NE', teams: range(60) }))
    const ms = messages(entry({ eventsAdded }), {}, new Map())
    expect(ms.length).toBeGreaterThan(1)
    expect(ms.every((m) => m.length <= 2000)).toBe(true)
    expect(ms.slice(1).every((m) => m.startsWith('- **NE**\n'))).toBe(true)
    expect(ms.join('\n').match(/^ {2}- /gm)).toHaveLength(eventsAdded.length)
  })
})
