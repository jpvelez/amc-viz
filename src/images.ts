import type { Movie, Screen } from './model.ts'

const BASE = 'https://amc-theatres-res.cloudinary.com/image/upload'
const LOGOS = `${BASE}/c_limit,w_256/f_auto/q_auto/v1/amc-cdn/production/2/attributes`

export const still = (m: Movie, w: number, h: number) => (m.image ? `${BASE}/c_fill,w_${w},h_${h},g_face/f_auto/q_auto/${m.image}` : null)
export const poster = (m: Movie, w: number) => (m.image ? `${BASE}/c_limit,w_${w}/f_auto/q_auto/${m.image}` : null)

export const SCREENS: Record<Screen, { name: string; logo: string | null }> = {
  dolby: { name: 'Dolby Cinema', logo: `${LOGOS}/Dolby_SM.png` },
  imax: { name: 'IMAX', logo: `${LOGOS}/IMAX_with_Laser_at_AMC_logo_2019_wt_red.png` },
  film: { name: 'IMAX 70mm', logo: `${LOGOS}/IMAX70MM_LOGOS.png` },
  prime: { name: 'PRIME', logo: `${LOGOS}/PRIMELogo.png` },
  xl: { name: 'XL', logo: `${LOGOS}/xl-at-amc.png` },
  laser: { name: 'Laser', logo: `${LOGOS}/laser-at-amc.png` },
  digital: { name: 'Digital', logo: null },
}
export const REAL_D_LOGO = `${LOGOS}/RealD_SM.png`
export const CERTIFIED_FRESH = 'https://amc-theatres-res.cloudinary.com/amc-cdn/production/2/rotten-tomatoes/certified-fresh.png'
