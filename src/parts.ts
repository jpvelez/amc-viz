// The week view's four columns in every day, by listed start time.
export const PARTS = [
  { id: 'morning', label: 'am', until: 12 * 60 },
  { id: 'afternoon', label: '12–5', until: 17 * 60 },
  { id: 'evening', label: '5–9', until: 21 * 60 },
  { id: 'late', label: '9+', until: Infinity },
] as const

export type Part = (typeof PARTS)[number]['id']
export const PART_IDS: Part[] = PARTS.map((p) => p.id)

export const partOf = (listed: number): Part => PARTS.find((p) => listed < p.until)!.id
