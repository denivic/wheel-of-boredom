import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** A JSON file held in memory and written atomically on every change. */
export class JsonStore<T extends object> {
  data: T

  constructor(
    private readonly file: string,
    defaults: T
  ) {
    this.data = defaults
    mkdirSync(dirname(file), { recursive: true })
    if (!existsSync(file)) return
    try {
      this.data = { ...defaults, ...JSON.parse(readFileSync(file, 'utf8')) }
    } catch {
      // Keep the damaged file for inspection and start clean.
      renameSync(file, `${file}.damaged`)
    }
  }

  update(patch: Partial<T>): void {
    this.data = { ...this.data, ...patch }
    const temporary = `${this.file}.tmp`
    writeFileSync(temporary, JSON.stringify(this.data))
    renameSync(temporary, this.file)
  }
}
