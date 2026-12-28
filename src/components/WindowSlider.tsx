import { clock, type TimeWindow } from '../model.ts'

const THUMB = 28
const STEP = 30
const MIN_LENGTH = 60

type Props = {
  value: TimeWindow
  domain: TimeWindow
  x: (minutes: number) => number
  onChange: (value: TimeWindow) => void
}

// Two native range inputs stacked on the hour axis, so each handle sits on the time it sets.
export function WindowSlider({ value: [from, to], domain: [min, max], x, onChange }: Props) {
  // A range input keeps its thumb inside its own box, so widen the box by half a thumb on each side.
  const box = { left: x(min) - THUMB / 2, width: x(max) - x(min) + THUMB }
  const shared = { type: 'range', min, max, step: STEP, style: box }
  return (
    <div className="window-slider">
      <span className="window-range" style={{ left: x(from), width: x(to) - x(from) }} />
      <input
        {...shared}
        value={from}
        aria-label="Free from"
        aria-valuetext={clock(from)}
        onChange={(e) => onChange([Math.min(Number(e.target.value), to - MIN_LENGTH), to])}
      />
      <input
        {...shared}
        value={to}
        aria-label="Free until"
        aria-valuetext={clock(to)}
        onChange={(e) => onChange([from, Math.max(Number(e.target.value), from + MIN_LENGTH)])}
      />
    </div>
  )
}
