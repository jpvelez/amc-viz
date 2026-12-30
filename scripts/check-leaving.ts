// Was the app right about which movies were leaving? Goes through every schedule in git, plus the one just built,
// and compares each "Til Dec 31" with what later schedules said.
// Run: bun scripts/check-leaving.ts
import { $ } from 'bun'
import { filmOf, theaterNow, whereAndWhen, type Schedule } from '../src/model.ts'

const FILE = 'src/data/showtimes.json'
$.cwd(new URL('..', import.meta.url).pathname)

const commits = (await $`git log --reverse --format=%h -- ${FILE}`.text()).trim().split('\n')
const versions: Schedule[] = await Promise.all(commits.map((c) => $`git show ${c}:${FILE}`.json()))
versions.push(await Bun.file(new URL(`../${FILE}`, import.meta.url)).json())

type Claim = { theater: string; film: string; last: string; said: string; readOn: string; result: 'right' | 'wrong' | 'too soon'; now?: string }
const claims = new Map<string, Claim>()

versions.forEach((schedule, i) => {
  const films = new Map(schedule.movies.map((m) => [m.id, filmOf(m.title)]))
  for (const t of schedule.theaters) {
    const read = theaterNow(new Date(t.scrapedAt))
    for (const film of new Set(films.values())) {
      const { leaving } = whereAndWhen([t], (id) => films.get(id) === film, read)
      if (!leaving) continue
      const lastDate = (s: Schedule) => {
        const ids = new Set(s.movies.filter((m) => filmOf(m.title) === film).map((m) => m.id))
        return s.theaters.find((x) => x.id === t.id)?.showings.filter((x) => ids.has(x.movieId)).map((x) => x.date).sort().at(-1) ?? ''
      }
      const last = lastDate(schedule)
      const later = versions.slice(i + 1)
      const extended = later.map(lastDate).find((d) => d > last)
      const over = later.some((s) => theaterNow(new Date(s.theaters.find((x) => x.id === t.id)?.scrapedAt ?? 0)).date > last)
      claims.set([t.id, film, last].join(), { theater: t.name, film, last, said: leaving, readOn: read.date, result: extended ? 'wrong' : over ? 'right' : 'too soon', now: extended })
    }
  }
})

const all = [...claims.values()]
const count = (r: Claim['result']) => all.filter((c) => c.result === r).length
console.log(`Leaving banners so far: ${count('right')} right, ${count('wrong')} wrong, ${count('too soon')} too soon to tell`)
for (const c of all.filter((c) => c.result !== 'right')) console.log(`  ${c.result}: ${c.film} at ${c.theater}, last showing ${c.last} when read on ${c.readOn}${c.now ? `, but later ${c.now}` : ''}`)
