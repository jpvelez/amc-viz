// What did AMC change between refreshes? Compares every schedule in git, plus the one just built, theater by theater,
// so we can check what we assume about their data. See .claude/skills/update-showtimes/assumptions.md.
// Run: bun scripts/check-changes.ts [--all]    (only the latest refresh in detail, unless --all)
import { $ } from 'bun'
import { addDays, theaterNow, type Schedule, type Showing } from '../src/model.ts'
import { DAYS_READ } from './theaters.ts'

const FILE = 'src/data/showtimes.json'
$.cwd(new URL('..', import.meta.url).pathname)

const commits = (await $`git log --reverse --format=%h -- ${FILE}`.text()).trim().split('\n')
const versions: Schedule[] = await Promise.all(commits.map((c) => $`git show ${c}:${FILE}`.json()))
versions.push(await Bun.file(new URL(`../${FILE}`, import.meta.url)).json())

const FORMAT = ['screen', 'is3D', 'openCaption', 'language', 'trailers'] as const
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' })
const time = (m: number) => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`
const label = (s: Showing) => `${weekday(s.date)} ${s.date.slice(5)} ${time(s.listed)} ${s.movieId} (${s.id})`
const perDay = (list: Showing[]) => [...Map.groupBy(list, (s) => s.date)].sort().map(([d, l]) => `${weekday(d)} ${d.slice(5)} ${l.length}`).join(', ') || 'none'
const some = (list: string[]) => [...list.slice(0, 12), ...(list.length > 12 ? [`and ${list.length - 12} more`] : [])].map((l) => `      ${l}`).join('\n')

const ids = [...new Set(versions.flatMap((v) => v.theaters.map((t) => t.id)))]
for (const id of ids) {
  // Each time this theater was read, once: a commit can leave a theater as it was.
  const reads = [...new Map(versions.flatMap((v) => v.theaters.filter((t) => t.id === id)).map((t) => [Date.parse(t.scrapedAt), t])).values()]
  const when = reads.map((t) => theaterNow(new Date(t.scrapedAt)))
  const stamp = (i: number) => `${weekday(when[i].date)} ${when[i].date.slice(5)} ${time(when[i].minutes)}`
  console.log(`\n${reads[0].name}: read ${reads.length} times (${reads.map((_, i) => stamp(i)).join('; ')})`)

  const everSeen = new Map<string, number>() // showing -> last read that had it
  reads.forEach((t, i) => {
    const now = new Map(t.showings.map((s) => [s.id, s]))
    const back = t.showings.filter((s) => (everSeen.get(s.id) ?? i - 1) < i - 1)
    for (const s of t.showings) everSeen.set(s.id, i)
    if (i === 0 || (i < reads.length - 1 && !process.argv.includes('--all'))) return

    const before = new Map(reads[i - 1].showings.map((s) => [s.id, s]))
    // Later days weren't read, so nothing there counts as added. Past the days read every time are a few
    // that are only looked at once a week, and those don't count either.
    const everyDay = (read: number) => addDays(when[read].date, DAYS_READ - 1)
    const lastDay = [reads[i - 1].showings.at(-1)!.date, everyDay(i - 1)].sort()[0]
    // AMC drops today's showings from the page around their listed time, which isn't a removal.
    const ahead = [...before.values()].filter((s) => s.date <= everyDay(i - 1) && (s.date > when[i].date || (s.date === when[i].date && s.listed > when[i].minutes + 15)))
    const added = t.showings.filter((s) => !before.has(s.id) && s.date <= lastDay)
    const removed = ahead.filter((s) => !now.has(s.id))
    const kept = ahead.flatMap((s) => (now.has(s.id) ? [[s, now.get(s.id)!] as const] : []))
    const moved = kept.filter(([a, b]) => a.date !== b.date || a.listed !== b.listed)
    const swapped = kept.filter(([a, b]) => a.movieId !== b.movieId)
    const reformatted = kept.filter(([a, b]) => a.movieId === b.movieId && FORMAT.some((f) => a[f] !== b[f]))
    const refunds = kept.filter(([a, b]) => a.seats && b.seats && b.seats.taken < a.seats.taken)
    const reopened = kept.filter(([a, b]) => a.soldOut && !b.soldOut)
    // How wrong would the app have been for someone using it just before this refresh?
    const soon = (s: Showing) => s.date <= addDays(when[i].date, 1)
    const stale = [...removed, ...moved.map(([a]) => a), ...swapped.map(([a]) => a)]
    const wrong = (test: (s: Showing) => boolean) => `${new Set(stale.filter(test)).size} of ${ahead.filter(test).length}`

    console.log(`  ${stamp(i - 1)} to ${stamp(i)}`)
    console.log(`    Out of date by the end (removed, moved or another movie): ${wrong(soon)} today and tomorrow, ${wrong((s) => !soon(s))} later`)
    console.log(`    Added ${added.length}: ${perDay(added)}`)
    const newMovies = [...new Set(added.map((s) => s.movieId))].filter((m) => ![...before.values()].some((s) => s.movieId === m))
    if (newMovies.length) console.log(`      new here: ${newMovies.join(', ')}`)
    console.log(`    Removed ${removed.length}: ${perDay(removed)}`)
    if (removed.length) console.log(some(removed.map((s) => `${label(s)}${s.seats ? `, had ${s.seats.taken} seats taken` : ''}${s.soldOut ? ', was sold out' : ''}`)))
    console.log(`    Moved to another time ${moved.length}`)
    if (moved.length) console.log(some(moved.map(([a, b]) => `${label(b)}, was ${a.date === b.date ? '' : `${a.date} `}${time(a.listed)}`)))
    console.log(`    Same ID, another movie ${swapped.length}`)
    if (swapped.length) console.log(some(swapped.map(([a, b]) => `${label(b)}, was ${a.movieId}`)))
    console.log(`    Format changed ${reformatted.length}`)
    if (reformatted.length) console.log(some(reformatted.map(([a, b]) => `${label(b)}: ${FORMAT.filter((f) => a[f] !== b[f]).map((f) => `${f} ${a[f]} to ${b[f]}`).join(', ')}`)))
    console.log(`    Came back after being removed ${back.length}. Fewer seats taken than before ${refunds.length}. Sold out, then on sale again ${reopened.length}`)
  })

  // When does each Friday-to-Thursday week fill up? Showings per day at every read, for days not yet begun.
  const lastRead = when.at(-1)!.date
  const today = when[0].date
  const friday = addDays(today, (5 - new Date(`${today}T12:00:00Z`).getUTCDay() + 7) % 7)
  for (let start = friday; start <= addDays(lastRead, 14); start = addDays(start, 7)) {
    const days = Array.from({ length: 7 }, (_, d) => addDays(start, d))
    console.log(`  Week of ${weekday(start)} ${start.slice(5)}, showings per day Friday to Thursday`)
    reads.forEach((t, i) => {
      if (when[i].date < start) console.log(`    ${stamp(i).padEnd(16)} ${days.map((d) => String(t.showings.filter((s) => s.date === d).length).padStart(4)).join('')}`)
    })
  }
}
