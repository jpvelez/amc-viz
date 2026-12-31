import { SCREENS } from '../images.ts'
import type { Screen } from '../model.ts'

// Where the emblem sits inside each of AMC's logo files, in the file's own pixels, and the size to draw it.
// IMAX and PRIME are very wide words, so they are squeezed to stay readable in a narrow space.
const EMBLEMS = {
  dolby: { file: [256, 103], x: 0, w: 71, h: 53, width: 20, height: 15 },
  imax: { file: [256, 89], x: 0, w: 249, h: 50, width: 25, height: 9 },
  prime: { file: [140, 50], x: 3, w: 137, h: 32, width: 25, height: 8 },
  xl: { file: [256, 108], x: 41, w: 173, h: 74, width: 22, height: 9.4 },
}

export function Emblem({ screen, room, natural = false }: { screen: Screen; room: number; natural?: boolean }) {
  if (screen === 'film') return <FilmIcon width={Math.min(room, 26)} />
  if (screen === 'digital') return <DigitalIcon width={Math.min(room, 14)} />
  if (screen === 'laser') return <LaserIcon width={Math.min(room, 18)} />
  const { file, x, w, h, ...draw } = EMBLEMS[screen]
  // `natural` fills the room at the logo's own proportions.
  const width = natural ? room : Math.min(room, draw.width)
  const height = natural ? (room * h) / w : (draw.height * width) / draw.width
  return (
    <span
      className="emblem"
      role="img"
      aria-label={SCREENS[screen].name}
      style={{
        width,
        height,
        backgroundImage: `url(${SCREENS[screen].logo})`,
        backgroundSize: `${(file[0] * width) / w}px ${(file[1] * height) / h}px`,
        backgroundPositionX: (-x * width) / w,
      }}
    />
  )
}

// IMAX on 70mm film. AMC's logo for it is too detailed for this size, so it's just the number.
function FilmIcon({ width }: { width: number }) {
  return (
    <svg className="emblem" width={width} height={width * 0.45} viewBox="0 0 40 18" role="img" aria-label="IMAX 70mm">
      <text x="0" y="16" textLength="40" lengthAdjust="spacingAndGlyphs" fill="#fff" fontSize="20" fontWeight="800">70mm</text>
    </svg>
  )
}

// AMC has no logo for its plain digital screens.
function DigitalIcon({ width }: { width: number }) {
  return (
    <svg className="emblem" width={width} height={width * 0.65} viewBox="0 0 20 13" aria-hidden="true">
      <rect x="1" y="1" width="18" height="11" rx="1.5" fill="none" stroke="#a3a8b5" strokeWidth="2" />
    </svg>
  )
}

// The A from AMC's LASER logo, whose legs are beams of light. Traced, with the beams thickened to survive
// this size and the colors softened, since this is the ordinary screen.
function LaserIcon({ width }: { width: number }) {
  return (
    <svg className="emblem" width={width} height={(width * 540) / 720} viewBox="90 0 720 540" aria-hidden="true">
      <polygon points="400,70 92,520 180,520" fill="#6aa85c" />
      <polygon points="434,30 215,520 285,520 400,230" fill="#4a86bd" />
      <polygon points="454,0 735,520 680,520 590,345 375,345 392,265 548,265 454,105 415,190" fill="#ced2da" />
      <polygon points="505,70 808,520 742,520" fill="#c04a52" />
    </svg>
  )
}
