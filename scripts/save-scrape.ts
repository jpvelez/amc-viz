// Saves what the page readers printed (see .claude/skills/update-showtimes) from the session transcript into data/.
// Run: bun scripts/save-scrape.ts --since 2026-12-28T18:30:00Z [--transcript file.jsonl] [--seat-days 4] [--out dir]
// Safe to repeat: run it after the schedule pages, then again with the same --since after the later days and the seat pages.
import { Glob } from 'bun'
import { mkdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { addDays } from '../src/model.ts'
import { DAYS_READ, THEATERS } from './theaters.ts'

const { values: args } = parseArgs({
  options: { since: { type: 'string' }, transcript: { type: 'string' }, 'seat-days': { type: 'string', default: '4' }, out: { type: 'string' } },
})
const since = Date.parse(args.since ?? '')
if (Number.isNaN(since)) throw new Error('Give the time this refresh started: --since 2026-12-28T18:30:00Z')
const data = join(import.meta.dir, '../data')
const out = args.out ?? data

const readOld = async (name: string, fallback: string) => {
  const file = Bun.file(join(data, name))
  return (await file.exists()) ? file.text() : fallback
}

// Every array of strings a tool returned since the refresh began, joined back into one text.
type Result = { at: string; parts: string[] }

function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  return value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : []
}

async function readResults(path: string): Promise<Result[]> {
  const results: Result[] = []
  for (const line of (await Bun.file(path).text()).split('\n')) {
    if (!line.includes('"tool_result"')) continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue // the line still being written
    }
    if (!(Date.parse(entry.timestamp) >= since) || !Array.isArray(entry.message?.content)) continue
    for (const block of entry.message.content) {
      if (block.type !== 'tool_result') continue
      for (const text of textsIn(block.content)) {
        for (const [array] of text.matchAll(/\[\n(?:\s*"(?:[^"\\]|\\.)*",?\n)+\]/g)) results.push({ at: entry.timestamp, parts: JSON.parse(array) })
      }
    }
  }
  return results
}

const DAY = /^# (amc-[a-z0-9-]+) (\d{4}-\d\d-\d\d) n(\d+)(?:\n|$)/
const MOVIES = /^# movies n(\d+)\n/
const ON_SALE = /^# on-sale ([a-z-]+) n(\d+)(?:\n|$)/

async function findResults() {
  if (args.transcript) return readResults(args.transcript)
  const projects = join(homedir(), '.claude/projects')
  const found: { path: string; results: Result[] }[] = []
  for await (const name of new Glob('*/*.jsonl').scan(projects)) {
    const path = join(projects, name)
    if ((await stat(path)).mtimeMs < since) continue
    const results = await readResults(path)
    if (results.some((r) => DAY.test(r.parts.join('')) || MOVIES.test(r.parts.join('')))) found.push({ path, results })
  }
  if (found.length !== 1) throw new Error(`Found ${found.length} transcripts with AMC pages since then. Pass --transcript.\n${found.map((f) => f.path).join('\n')}`)
  return found[0].results
}

const days = new Map<string, { at: string; rows: string[] }>() // "slug date"; a repeated page replaces the earlier read
const seats = new Map<string, string>()
const images: Record<string, string> = JSON.parse(await readOld('images.json', '{}'))
const movies = new Map<string, string>() // what each movie is about, with the day it was read
const onSale = new Map<string, string[][]>() // AMC's list -> movies in it with tickets on sale: [id, day it opens, title]
const problems: string[] = []

for (const { at, parts } of await findResults()) {
  const text = parts.join('')
  const day = text.match(DAY)
  if (day) {
    const [header, slug, date, count] = day
    const body = text.slice(header.length)
    const got = body.match(/@\d/g)?.length ?? 0
    days.delete(`${slug} ${date}`)
    if (got !== Number(count) || /\[(BLOCKED|TRUNCATED)|none@/.test(body)) problems.push(`${slug} ${date}: page had ${count} showings, read ${got}. Read that page again.`)
    else days.set(`${slug} ${date}`, { at, rows: body.split('\n').filter(Boolean) })
    continue
  }
  const sale = text.match(ON_SALE)
  if (sale) {
    const rows = text.split('\n').slice(1).map((r) => r.split('|'))
    if (rows.length !== Number(sale[2]) || rows.some((r) => r.length !== 3 || !/^\d{4}-\d\d-\d\d$/.test(r[1]))) throw new Error(`The ${sale[1]} list is damaged. Read it again.`)
    onSale.set(sale[1], rows)
    continue
  }
  const list = text.match(MOVIES)
  if (list) {
    const rows = text.split('\n').slice(1)
    if (rows.length !== Number(list[1]) || rows.some((r) => r.split('|').length !== 8)) throw new Error('The movie list is damaged. Run printMovies again.')
    for (const row of rows) movies.set(row.split('|')[0], row.replace('|', `|${at.slice(0, 10)}|`))
    continue
  }
  for (const [, id, taken, total] of text.matchAll(/(\d{6,}):(\d+)\/(\d+)/g)) if (Number(total) > 0) seats.set(id, `${taken}/${total}`)
  for (const part of parts) {
    const image = part.match(/^([a-z0-9-]+-\d+) (v\d+\/amc-cdn\S+)$/)
    if (image) images[image[1]] = image[2]
  }
}
// A page that failed once and was then read properly is fine.
const unresolved = problems.filter((p) => !days.has(p.split(':')[0]))
if (unresolved.length) throw new Error(unresolved.join('\n'))

// Readers print a movie's title, length and rating once per refresh. Put them on every row, so each file stands alone.
const isGroup = (field: string) => /^[a-z0-9]+-\d+\(/.test(field)
// Always title|length|rating: a movie can lack a rating, and one whose showings today have all started has no groups.
const detailsIn = (fields: string[]) => {
  const own = fields.filter((field) => !isGroup(field))
  return [own[0], own[1] ?? '', own[2] ?? ''].join('|')
}
const details = new Map<string, string>()
const learn = (rows: string[]) => {
  for (const row of rows) {
    const [id, ...fields] = row.split('|')
    if (fields.length && !isGroup(fields[0])) details.set(id, detailsIn(fields))
  }
}
const oldFiles = new Map<string, string>()
for (const { id } of THEATERS) {
  oldFiles.set(id, await readOld(`${id}.txt`, ''))
  learn(oldFiles.get(id)!.split('\n').filter((l) => !l.startsWith('# ')))
}
for (const { rows } of days.values()) learn(rows)
function complete(row: string) {
  const [id, ...fields] = row.split('|')
  if (!details.has(id)) throw new Error(`No title or length for ${id}`)
  return [id, details.get(id), ...fields.filter(isGroup)].join('|')
}

const captured: Record<string, string> = JSON.parse(await readOld('captured.json', '{}'))
const files = new Map(oldFiles)
const refreshed = new Set<string>()
const seatPages: string[] = []

const today = new Date(since).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const through = addDays(today, DAYS_READ - 1)
const weekAgo = addDays(today, -7)

// Days after that with something on sale somewhere, from AMC's lists: day|when we last looked|what opens.
// They're looked at again after a week, or when something new opens that day.
const later = new Map((await readOld('later.txt', '')).split('\n').filter(Boolean).map((row) => row.split('|')).map(([date, checked, titles]) => [date, { checked, titles }]))
const listsRead = ['coming-soon', 'events'].every((name) => onSale.has(name))
if (listsRead) {
  const opening = Map.groupBy([...onSale.values()].flat().filter(([, date]) => date > through), ([, date]) => date)
  for (const date of later.keys()) if (!opening.has(date)) later.delete(date)
  for (const [date, rows] of opening) {
    const titles = [...new Set(rows.map(([, , title]) => title))].sort().join('; ')
    const old = later.get(date)
    later.set(date, { checked: old && titles.split('; ').every((t) => old.titles.split('; ').includes(t)) ? old.checked : '', titles })
  }
}
for (const [date, day] of later) if (THEATERS.every(({ slug }) => days.has(`${slug} ${date}`))) day.checked = today

for (const { id, slug, name } of THEATERS) {
  const mine = [...days].filter(([key]) => key.startsWith(`${slug} `)).map(([key, day]) => ({ date: key.split(' ')[1], ...day })).sort((a, b) => a.date.localeCompare(b.date))
  if (mine.length === 0) {
    console.log(`${name}: not read this time, left as it was`)
    continue
  }
  const missing = Array.from({ length: DAYS_READ }, (_, i) => addDays(today, i)).filter((date) => !days.has(`${slug} ${date}`))
  if (missing.length) throw new Error(`${name}: every day from ${today} to ${through} has to be read. Missing: ${missing.join(' ')}`)

  refreshed.add(id)
  // Movies listed with no times left that day are skipped.
  const listed = mine.map((d) => ({ date: d.date, rows: d.rows.filter((row) => row.split('|').some(isGroup)).map(complete) }))
  // Later days that didn't need another look this time stay as they were.
  for (const block of oldFiles.get(id)!.split(/^# /m).filter(Boolean)) {
    const [date, ...rows] = block.trim().split('\n')
    if (date > through && later.has(date) && !days.has(`${slug} ${date}`)) listed.push({ date, rows })
  }
  listed.sort((a, b) => a.date.localeCompare(b.date))
  files.set(id, `${listed.filter((d) => d.rows.length).map((d) => [`# ${d.date}`, ...d.rows].join('\n')).join('\n')}\n`)
  captured[id] = `${mine[0].at.slice(0, 16)}:00Z` // today's page, since that's the one that goes out of date first
  const count = (text: string) => text.match(/@\d/g)?.length ?? 0
  console.log(`${name}: ${mine[0].date} to ${mine.at(-1)!.date}, ${count(files.get(id)!)} showings (was ${count(oldFiles.get(id)!)})`)

  for (const { rows } of mine.slice(0, Number(args['seat-days']))) {
    for (const row of rows) {
      for (const group of row.split('|').filter((f) => /^(dolby|imax)/.test(f) || (isGroup(f) && f.includes('IMAX at AMC')))) {
        seatPages.push(...group.slice(group.lastIndexOf(')') + 1).split(' ').filter((s) => !s.endsWith('!')).map((s) => s.split('@')[0]))
      }
    }
  }
}
if (refreshed.size === 0 && movies.size === 0) throw new Error('No schedule or movie pages found since then')

// Seat counts are shown "as of" the theater's capture time, so a refreshed theater drops its old ones.
const idsIn = (id: string) => new Set([...files.get(id)!.matchAll(/(\d+)@/g)].map((m) => m[1]))
const kept = new Map<string, string>()
for (const line of (await readOld('seats.txt', '')).split('\n').filter(Boolean)) kept.set(line.split(' ')[0], line.split(' ')[1])
const lines: string[] = []
for (const { id } of THEATERS) {
  for (const showing of idsIn(id)) {
    const count = seats.get(showing) ?? (refreshed.has(id) ? undefined : kept.get(showing))
    if (count) lines.push(`${showing} ${count}`)
  }
}

await mkdir(out, { recursive: true })
for (const id of refreshed) await Bun.write(join(out, `${id}.txt`), files.get(id)!)
await Bun.write(join(out, 'seats.txt'), `${lines.join('\n')}\n`)
await Bun.write(join(out, 'images.json'), `${JSON.stringify(images, null, 1)}\n`)
await Bun.write(join(out, 'captured.json'), `${JSON.stringify(captured, null, 1)}\n`)
await Bun.write(join(out, 'later.txt'), [...later].sort().map(([date, { checked, titles }]) => `${date}|${checked}|${titles}\n`).join(''))

// Movies that have left are dropped. Ones read over a week ago are read again, since scores settle after opening.
const playing = new Set([...files.values()].flatMap((text) => [...text.matchAll(/^([a-z0-9-]+-\d+)\|/gm)].map((m) => m[1])))
playing.delete('private-theatre-rental-65421')
const about = new Map((await readOld('movies.txt', '')).split('\n').filter(Boolean).map((row) => [row.split('|')[0], row]))
for (const [id, row] of movies) about.set(id, row)
await Bun.write(join(out, 'movies.txt'), `${[...about.values()].filter((row) => playing.has(row.split('|')[0])).join('\n')}\n`)
const unread = [...playing].filter((id) => (about.get(id)?.split('|')[1] ?? '') < weekAgo)
console.log(unread.length ? `${unread.length} movie pages to open:\n${unread.join(' ')}` : 'No movie pages left to open')

if (refreshed.size && !listsRead) console.log("AMC's Coming Soon and Events lists weren't both read, so later days are as they were")
const unchecked = [...later].filter(([, day]) => day.checked < weekAgo).sort()
console.log(unchecked.length ? `${unchecked.length} later days to open, at every theater:\n${unchecked.map(([date, day]) => `${date} (${day.titles})`).join('\n')}` : 'No later days left to open')

console.log(`${lines.length} seat counts saved`)
const left = seatPages.filter((id) => !seats.has(id))
console.log(left.length ? `${left.length} seat pages to open (Dolby and IMAX, first ${args['seat-days']} days):\n${left.join(' ')}` : 'No seat pages left to open')
