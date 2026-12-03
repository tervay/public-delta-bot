import { byGroup, type Entry, type State } from './diff.js'
import { fetchEventIds } from './first.js'

type Embed = { title: string; description: string; color: number }

export type Message = { content?: string; embeds: Embed[] }

type Events = State['events']

type Ids = Map<string, string>

const COLOR = 0x0066b3
const DESCRIPTION_MAX = 4096
const EMBEDS_MAX = 10
const MESSAGE_MAX = 6000

const escape = (s: string) => s.replace(/[\\[\]*_~`|]/g, '\\$&')

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const teams = (icon: string, keys: string[]) => (keys.length ? [`${icon} ${keys.map((k) => k.slice(3)).join(' · ')}`] : [])

const heading = (key: string, name: string, events: Events, ids: Ids) => {
  const week = events[key]?.week
  const id = ids.get(key.slice(4))
  const url = id
    ? `https://www.firstinspires.org/event-detail?eventId=${id}`
    : `https://frc-events.firstinspires.org/2027/${key.slice(4).toUpperCase()}`
  return `**[${escape(name)}](${url})**${week == null ? '' : ` · Wk${week + 1}`}`
}

const tally = (added: number, removed: number, after: number | undefined) =>
  after === undefined ? '' : ` · ${after - added + removed} → ${after}`

const pack = <T>(items: T[], fits: (bucket: T[]) => boolean) =>
  items.reduce<T[][]>((out, item) => {
    const last = out.at(-1)
    if (last && fits([...last, item])) last.push(item)
    else out.push([item])
    return out
  }, [])

const size = (embeds: Embed[]) => embeds.reduce((n, e) => n + e.title.length + e.description.length, 0)

export function messages(entry: Entry, events: Events, ids: Ids): Message[] {
  const rows = [
    ...entry.eventsAdded.map((x) => ({
      ...x,
      block: [`${heading(x.key, x.name, events, ids)} · 🆕 ${plural(x.teams.length, 'team')}`, ...teams('🟢', x.teams)],
    })),
    ...entry.changed.map((x) => ({
      ...x,
      block: [
        `${heading(x.key, x.name, events, ids)}${tally(x.added.length, x.removed.length, events[x.key]?.teams.length)}`,
        ...teams('🟢', x.added),
        ...teams('🔴', x.removed),
      ],
    })),
    ...entry.eventsRemoved.map((x) => ({ ...x, block: [`~~**${escape(x.name)}**~~ · event removed`] })),
  ]

  const embeds = [...Map.groupBy(rows, (r) => r.group)]
    .sort(([a], [b]) => byGroup(a, b))
    .flatMap(([group, rs]) => {
      const blocks = rs
        .sort((a, b) => (events[a.key]?.week ?? Infinity) - (events[b.key]?.week ?? Infinity) || a.name.localeCompare(b.name))
        .map((r) => r.block.join('\n'))
      return pack(blocks, (b) => b.join('\n\n').length <= DESCRIPTION_MAX).map((b, i) => ({
        title: i ? `${group} (cont.)` : group,
        description: b.join('\n\n'),
        color: COLOR,
      }))
    })

  const added = entry.eventsAdded.reduce((n, x) => n + x.teams.length, 0) + entry.changed.reduce((n, x) => n + x.added.length, 0)
  const removed = entry.changed.reduce((n, x) => n + x.removed.length, 0)
  const day = new Date(entry.at).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' })
  const content = `**FRC signup changes · ${day}**\n${plural(rows.length, 'event')} · +${added} / −${removed} teams`

  return pack(embeds, (b) => b.length <= EMBEDS_MAX && size(b) <= MESSAGE_MAX).map((embeds, i) => (i ? { embeds } : { content, embeds }))
}

async function send(url: string, message: Message): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...message, allowed_mentions: { parse: [] } }),
  })
  if (res.status === 429) {
    const { retry_after } = (await res.json()) as { retry_after: number }
    await new Promise((resolve) => setTimeout(resolve, retry_after * 1000))
    return send(url, message)
  }
  if (!res.ok) throw new Error(`Discord webhook returned ${res.status}: ${await res.text()}`)
}

export async function post(entry: Entry, events: Events, year: number) {
  const url = process.env.DISCORD_WEBHOOK_URL
  if (!url) throw new Error('DISCORD_WEBHOOK_URL is not set')
  const ids = await fetchEventIds(year).catch((e) => (console.error(e), new Map<string, string>()))
  for (const message of messages(entry, events, ids)) await send(url, message)
}
