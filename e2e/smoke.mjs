// Drives the built app through a full round. Works without an OMDb key.
// Set SHOTS=<folder> to save screenshots, APP=<path> to test a packaged build.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright-core'

const root = fileURLToPath(new URL('..', import.meta.url))
const movies = JSON.parse(readFileSync(join(root, 'resources/movies.json'), 'utf8'))
const packaged = process.env.APP
const sandbox = process.platform === 'linux' ? ['--no-sandbox'] : []
const work = mkdtempSync(join(tmpdir(), 'wob-e2e-'))
const profile = join(work, 'profile')
const library = join(work, 'library')
const save = join(profile, 'wheel.json')
mkdirSync(profile)
mkdirSync(library)

const fileName = (m) => `${m.title.replace(/[<>:"/\\|?*]/g, '')} (${m.year}).mkv`
for (const m of movies) writeFileSync(join(library, fileName(m)), '')

const errors = []
async function launch() {
  const app = await _electron.launch({
    executablePath: packaged ?? createRequire(import.meta.url)('electron'),
    args: packaged ? sandbox : [...sandbox, root],
    env: { ...process.env, WOB_USER_DATA: profile }
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForSelector('.logo-title')
  return { app, page }
}
const tab = (page, name) => page.getByRole('button', { name, exact: true }).click()
const shot = async (page, name) => {
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}.png`) })
}
async function spin(page) {
  await page.locator('.hub:enabled').waitFor()
  await page.keyboard.press('Space')
  await page.waitForSelector('.banner')
  const title = await page.locator('.banner h2').textContent()
  assert.equal(await page.locator('.call h1').textContent(), title, 'the pointer rests on the picked movie')
  return title
}

try {
  // Start 24 films short of a full round, so the second wheel is a round change with leftovers.
  writeFileSync(
    save,
    JSON.stringify({ deck: { round: 1, seen: movies.slice(0, movies.length - 30).map((m) => m.id), wheel: null } })
  )
  let { app, page } = await launch()
  // Short spins keep the test quick.
  await page.emulateMedia({ reducedMotion: 'reduce' })

  await tab(page, 'Settings')
  await page.getByLabel('Folder', { exact: true }).fill(library)
  await page.keyboard.press('Enter')
  await page.waitForSelector('.status.good')
  const status = await page.locator('.status.good').first().textContent()
  const matched = Number(/Found (\d+)/.exec(status)[1])
  assert.ok(matched > movies.length * 0.99, status)
  await shot(page, 'settings')

  await tab(page, 'Wheel')
  await page.waitForTimeout(1200)
  assert.equal(await page.locator('.slice').count(), 24)
  await shot(page, 'wheel-no-key')
  const first = await spin(page)
  assert.ok(movies.slice(-30).some((m) => m.title === first), 'only unseen movies are on the wheel')
  await page.getByRole('button', { name: 'Play movie' }).waitFor()
  await page.waitForTimeout(900)
  await shot(page, 'banner-no-key')
  await page.keyboard.press('Escape')

  await page.getByRole('alertdialog').waitFor()
  assert.match(await page.getByRole('alertdialog').textContent(), /You've seen all 882/)
  await shot(page, 'round-notice')
  await page.getByRole('button', { name: 'Keep spinning' }).click()
  await page.getByRole('alertdialog').waitFor({ state: 'detached' })
  const second = await spin(page)
  await page.keyboard.press('Escape')
  await page.waitForSelector('.banner', { state: 'detached' })
  const nav = await page.locator('.tabs').boundingBox()
  assert.equal(nav.x, 64, 'closing a banner does not shift the page')
  await app.close()

  const saved = JSON.parse(readFileSync(save, 'utf8'))
  assert.equal(saved.deck.round, 2)
  assert.equal(saved.deck.seen.length, 18, '6 leftovers close round 1, 18 films open round 2')

  // Everything survives a restart.
  ;({ app, page } = await launch())
  await tab(page, 'Past picks')
  await page.locator('.pick').nth(1).waitFor()
  assert.deepEqual(await page.locator('.pick-title').allTextContents(), [second, first])
  await shot(page, 'history')
  await page.getByRole('button', { name: `Remove ${second}` }).click()
  await page.locator('.pick').nth(1).waitFor({ state: 'detached' })
  await app.close()

  assert.deepEqual(errors, [])
  console.log('End-to-end test passed')
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
