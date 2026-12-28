// Turns the text read off AMC's pages (data/*.txt) into src/data/showtimes.json.
// Run: bun scripts/build-data.ts
import type { Movie, Schedule, Screen, Showing, Theater } from '../src/model.ts'
import { THEATERS } from './theaters.ts'

const NOT_A_MOVIE = 'private-theatre-rental-65421'

const read = (name: string) => Bun.file(new URL(`../data/${name}`, import.meta.url)).text()

const seats = new Map<string, { taken: number; total: number }>()
for (const line of (await read('seats.txt')).trim().split('\n')) {
  const [id, count] = line.split(' ')
  const [taken, total] = count.split('/').map(Number)
  seats.set(id, { taken, total })
}

const images: Record<string, string> = JSON.parse(await read('images.json'))
const captured: Record<string, string> = JSON.parse(await read('captured.json'))
const movies = new Map<string, Movie>()
const unknown = new Set<string>()

function screenOf(kind: string, attributes: string[]): Screen {
  // 3D, captions and languages are listed as their own groups, with the screen given as an attribute.
  if (kind === 'dolbycinemaatamcprime') return 'dolby'
  if (kind.startsWith('imax') || attributes.includes('IMAX at AMC')) return 'imax'
  if (kind === 'amcprime' || kind === 'prime3d') return 'prime'
  if (kind === 'xl' || attributes.includes('XL at AMC')) return 'xl'
  if (kind === 'laseratamc' || attributes.includes('Laser at AMC')) return 'laser'
  unknown.add(`${kind}(${attributes.join(',')})`)
  return 'laser'
}

// "hindienglishsubtitle" -> "Hindi with English subtitles", "spanishdubbed" -> "Dubbed in Spanish"
function languageOf(kind: string) {
  const proper = (s: string) => s[0].toUpperCase() + s.slice(1)
  const [, spoken, subtitles] = kind.match(/^([a-z]+)(english|spanish)subtitle$/) ?? []
  if (spoken) return `${proper(spoken)} with ${proper(subtitles)} subtitles`
  const [, dubbed] = kind.match(/^([a-z]+)dubbed$/) ?? []
  return dubbed ? `Dubbed in ${proper(dubbed)}` : null
}

function minutes(time: string) {
  const t = time.match(/^(\d+):(\d+)([ap])m?$/)
  if (!t) throw new Error(`Bad time: ${time}`)
  const m = ((Number(t[1]) % 12) + (t[3] === 'p' ? 12 : 0)) * 60 + Number(t[2])
  return m < 4 * 60 ? m + 24 * 60 : m // a 2:30am show belongs to the night before, as on AMC's page
}

async function readShowings(theater: string) {
  const showings = new Map<string, Showing>()
  let date = ''
  for (const line of (await read(`${theater}.txt`)).trim().split('\n')) {
    if (line.startsWith('# ')) {
      date = line.slice(2)
      continue
    }
    const [movieId, title, length, rating, ...groups] = line.split('|')
    if (movieId === NOT_A_MOVIE) continue
    const [, h, m] = length?.match(/^(\d+) HR (\d+) MIN$/) ?? []
    if (!h) throw new Error(`Bad length: ${line}`)
    movies.set(movieId, { id: movieId, title, runtime: Number(h) * 60 + Number(m), rating, image: images[movieId] ?? null })

    for (const group of groups) {
      const match = group.match(/^([a-z0-9]+)-\d+\((.*?)\)(.*)$/)
      if (!match) throw new Error(`Bad group: ${group}`)
      const [, kind, attrText, times] = match
      const attributes = attrText ? attrText.split(',') : []
      for (const entry of times.split(' ')) {
        const [id, time] = entry.replace('!', '').split('@')
        if (!/^\d+$/.test(id) || showings.has(id)) throw new Error(`Bad or repeated ID: ${entry}`)
        showings.set(id, {
          id,
          movieId,
          date,
          listed: minutes(time),
          screen: screenOf(kind, attributes),
          is70mm: attributes.includes('70MM at AMC'),
          is3D: kind === 'reald3d' || kind === 'prime3d',
          openCaption: kind === 'opencaption',
          language: languageOf(kind),
          trailers: !attributes.includes('No Trailers'),
          soldOut: entry.endsWith('!'),
          seats: seats.get(id) ?? null,
        })
      }
    }
  }
  return [...showings.values()].sort((a, b) => a.date.localeCompare(b.date) || a.listed - b.listed)
}

const theaters: Theater[] = []
// Backwards, so the Empire comes first: it plays nearly everything, which keeps the movie order steady.
for (const { id, name, area } of THEATERS.toReversed()) theaters.unshift({ id, name, area, scrapedAt: captured[id], showings: await readShowings(id) })
if (unknown.size) throw new Error(`AMC formats this script doesn't know. Add them to screenOf or languageOf:\n${[...unknown].join('\n')}`)

const schedule: Schedule = { movies: [...movies.values()], theaters }
await Bun.write(new URL('../src/data/showtimes.json', import.meta.url), JSON.stringify(schedule, null, 1))
for (const t of theaters) {
  const n = (f: (s: Showing) => unknown) => t.showings.filter(f).length
  console.log(`${t.name}: ${t.showings.length} showings, ${n((s) => s.seats)} with seat counts, ${n((s) => s.soldOut)} sold out`)
}
console.log(`${movies.size} movies`)
