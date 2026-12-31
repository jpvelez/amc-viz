// Is this refresh whole enough to publish without anyone looking? Compares the schedule just built with the last
// committed one, and fails if a theater wasn't read or lost far more showings than AMC ever removes.
// Run: bun scripts/check-refresh.ts [--before <commit>] [--after <commit>]
import { $ } from 'bun'
import { parseArgs } from 'node:util'
import { refreshProblems } from './refresh.ts'
import type { Schedule } from '../src/model.ts'

const FILE = 'src/data/showtimes.json'
$.cwd(new URL('..', import.meta.url).pathname)

const { values: args } = parseArgs({ options: { before: { type: 'string', default: 'HEAD' }, after: { type: 'string' } } })
const at = (commit: string): Promise<Schedule> => $`git show ${commit}:${FILE}`.json()

const problems = refreshProblems(await at(args.before), args.after ? await at(args.after) : await Bun.file(new URL(`../${FILE}`, import.meta.url)).json())
if (problems.length) {
  console.error(`Don't publish this refresh:\n${problems.map((p) => `  ${p}`).join('\n')}`)
  process.exit(1)
}
console.log('This refresh looks whole')
