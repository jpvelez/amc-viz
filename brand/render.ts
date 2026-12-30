// Redraws the PNGs from icon.svg and preview.html. Needs Google Chrome on a Mac.
// Run: bun run brand
import { $ } from 'bun'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const here = import.meta.dir
const temp = await mkdtemp(join(tmpdir(), 'brand-'))

const shoot = (page: string, width: number, height: number, to: string) =>
  $`${CHROME} --headless=new --hide-scrollbars --user-data-dir=${join(temp, 'profile')} --window-size=${width},${height} --default-background-color=00000000 --screenshot=${join(here, to)} ${`file://${page}`}`.quiet()

const svg = await Bun.file(join(here, 'icon.svg')).text()
async function icon(to: string, size: number, art: string) {
  const page = join(temp, `${to}.html`)
  await Bun.write(page, `<!doctype html><style>*{margin:0}svg{display:block;width:512px;height:512px}</style>${art}`)
  await shoot(page, 512, 512, to)
  await $`sips -z ${size} ${size} ${join(here, to)}`.quiet()
}

try {
  await shoot(join(here, 'preview.html'), 1200, 630, 'preview.png')
  await icon('icon.png', 96, svg)
  await icon('touch.png', 180, svg.replace('rx="15"', 'rx="0"')) // iOS rounds the corners itself
} finally {
  await rm(temp, { recursive: true, force: true })
}
