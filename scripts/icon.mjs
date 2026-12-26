// Renders scripts/icon.svg to resources/icon.png. Run with: npm run icon
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const colors = ['#ffcf33', '#ff6a3d', '#14c4b2', '#ff8ac0', '#3f7bff', '#b8e04a']
const at = (degrees) => {
  const a = ((degrees - 90) * Math.PI) / 180
  return `${(332 * Math.cos(a)).toFixed(1)} ${(332 * Math.sin(a)).toFixed(1)}`
}
const slices = Array.from({ length: 12 }, (_, i) => {
  const fill = colors[i % colors.length]
  return `<path d="M0 0L${at(i * 30 - 15)}A332 332 0 0 1 ${at(i * 30 + 15)}Z" fill="${fill}" stroke="#fff6fb" stroke-width="5"/>`
}).join('')
const svg = readFileSync(new URL('icon.svg', import.meta.url), 'utf8').replace('<!--SLICES-->', slices)

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`)
writeFileSync(new URL('../resources/icon.png', import.meta.url), await page.screenshot({ omitBackground: true }))
await browser.close()
