// Saves what the page readers printed (see .claude/skills/update-showtimes) from the session transcript into data/.
// Run: bun scripts/save-scrape.ts --since 2026-12-28T18:30:00Z [--transcript file.jsonl] [--seat-days 4] [--out dir]
// Safe to repeat: run it after the schedule pages, then again with the same --since after the seat pages.
import { Glob } from 'bun'
import { mkdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { THEATERS } from './theaters.ts'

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

for (const { id, slug, name } of THEATERS) {
  const mine = [...days].filter(([key]) => key.startsWith(`${slug} `)).map(([key, day]) => ({ date: key.split(' ')[1], ...day })).sort((a, b) => a.date.localeCompare(b.date))
  if (mine.length === 0) {
    console.log(`${name}: not read this time, left as it was`)
    continue
  }
  const span = Math.round((Date.parse(mine.at(-1)!.date) - Date.parse(mine[0].date)) / 86_400_000) + 1
  if (span !== mine.length) throw new Error(`${name}: missing days between ${mine[0].date} and ${mine.at(-1)!.date}. Read: ${mine.map((d) => d.date).join(' ')}`)

  refreshed.add(id)
  // Movies listed with no times left that day are skipped.
  const listed = mine.map((d) => ({ date: d.date, rows: d.rows.filter((row) => row.split('|').some(isGroup)).map(complete) }))
  files.set(id, `${listed.filter((d) => d.rows.length).map((d) => [`# ${d.date}`, ...d.rows].join('\n')).join('\n')}\n`)
  captured[id] = `${mine.map((d) => d.at).sort().at(-1)!.slice(0, 16)}:00Z`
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

// Movies that have left are dropped. Ones read over a week ago are read again, since scores settle after opening.
const playing = new Set([...files.values()].flatMap((text) => [...text.matchAll(/^([a-z0-9-]+-\d+)\|/gm)].map((m) => m[1])))
playing.delete('private-theatre-rental-65421')
const about = new Map((await readOld('movies.txt', '')).split('\n').filter(Boolean).map((row) => [row.split('|')[0], row]))
for (const [id, row] of movies) about.set(id, row)
await Bun.write(join(out, 'movies.txt'), `${[...about.values()].filter((row) => playing.has(row.split('|')[0])).join('\n')}\n`)
const weekAgo = new Date(since - 7 * 86_400_000).toISOString().slice(0, 10)
const unread = [...playing].filter((id) => (about.get(id)?.split('|')[1] ?? '') < weekAgo)
console.log(unread.length ? `${unread.length} movie pages to open:\n${unread.join(' ')}` : 'No movie pages left to open')

console.log(`${lines.length} seat counts saved`)
const left = seatPages.filter((id) => !seats.has(id))
console.log(left.length ? `${left.length} seat pages to open (Dolby and IMAX, first ${args['seat-days']} days):\n${left.join(' ')}` : 'No seat pages left to open')
