// `slug` is AMC's name in URLs; `id` names the file in data/.
export const THEATERS = [
  { id: 'magic-johnson', name: 'Magic Johnson', area: 'Harlem', slug: 'amc-magic-johnson-harlem-9' },
  { id: 'lincoln-square', name: 'Lincoln Square', area: 'Upper West Side', slug: 'amc-lincoln-square-13' },
  { id: 'empire', name: 'Empire 25', area: 'Times Square', slug: 'amc-empire-25' },
]

// How many days of every theater's schedule each refresh reads, today included. Later days are read one at a time,
// when AMC says something opens on them.
export const DAYS_READ = 42
