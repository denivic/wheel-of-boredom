import { useEffect, useId, useState, type ReactNode } from 'react'
import type { AppState, Outcome, Settings } from '../../../shared/types'
import { api } from '../api'
import { Icon } from './Icon'

interface Props {
  state: AppState
  onState(state: AppState): void
  onOpenKeyPage(): void
}

const PRESETS = ['{title} ({year})', '{title} [{year}]', '{title}.{year}', '{year} - {title}']
const example = (pattern: string): string =>
  `${pattern.replace(/\{title\}/gi, 'Shark Exorcist').replace(/\{year\}/gi, '2015')}.mkv`

/** A text field that saves when you leave it or press Enter. */
function Field(props: {
  label: string
  hint?: ReactNode
  value: string
  placeholder?: string
  secret?: boolean
  onSave(value: string): void
  children?: ReactNode
}) {
  const id = useId()
  const [draft, setDraft] = useState(props.value)
  useEffect(() => setDraft(props.value), [props.value])
  const save = (): void => {
    if (draft !== props.value) props.onSave(draft)
  }
  return (
    <div className="field">
      <label htmlFor={id}>{props.label}</label>
      <div className="field-row">
        <input
          id={id}
          type={props.secret ? 'password' : 'text'}
          value={draft}
          placeholder={props.placeholder}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        {props.children}
      </div>
      {props.hint && <p className="hint">{props.hint}</p>}
    </div>
  )
}

function ScanStatus({ state, busy }: { state: AppState; busy: boolean }) {
  const { scan, progress } = state
  if (busy) return <p className="status">Looking through your folder…</p>
  switch (scan.status) {
    case 'no-folder':
      return <p className="status">No folder chosen. You can still spin, you just can&apos;t play from here.</p>
    case 'unreachable':
      return (
        <p className="status bad">
          Can&apos;t open that folder. If it&apos;s on a network drive, connect to the drive first and then rescan.
        </p>
      )
    case 'bad-pattern':
      return <p className="status bad">The file name pattern needs {'{title}'} in it exactly once.</p>
    case 'ok':
      return (
        <p className={scan.matched ? 'status good' : 'status'}>
          Found {scan.matched} of the {progress.total} movies in {scan.videos} video files.
          {scan.skippedCount > 0 &&
            ` ${scan.skippedCount} did not fit the file name pattern, such as “${scan.skipped[0]}”.`}
        </p>
      )
  }
}

export function SettingsPage({ state, onState, onOpenKeyPage }: Props) {
  const { settings } = state
  const [busy, setBusy] = useState(false)
  const [key, setKey] = useState<Outcome | 'checking' | null>(null)

  const run = async (work: Promise<AppState>): Promise<void> => {
    setBusy(true)
    try {
      onState(await work)
    } finally {
      setBusy(false)
    }
  }
  const save = (patch: Partial<Settings>): void => void run(api.saveSettings(patch))
  const saveKey = async (omdbKey: string): Promise<void> => {
    save({ omdbKey })
    if (!omdbKey.trim()) return setKey(null)
    setKey('checking')
    setKey(await api.checkKey(omdbKey))
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Settings</h1>
      </header>
      <div className="panel settings">
        <section>
          <div>
            <h2>Movie folder</h2>
            <p>A folder on this computer or on a network drive such as a NAS. Subfolders are included.</p>
          </div>
          <div>
            <Field
              label="Folder"
              value={settings.folder}
              placeholder={state.platform === 'win32' ? '\\\\NAS\\Movies or D:\\Movies' : 'smb://nas/movies or /path/to/movies'}
              onSave={(folder) => save({ folder })}
            >
              <button className="button custard" onClick={() => void run(api.chooseFolder())}>
                <Icon name="folder" /> Choose folder
              </button>
              <button
                className="round-button"
                onClick={() => void run(api.rescan())}
                disabled={!settings.folder || busy}
                aria-label="Rescan folder"
                title="Rescan folder"
              >
                <Icon name="refresh" />
              </button>
            </Field>
            <Field
              label="File names look like"
              value={settings.naming}
              onSave={(naming) => save({ naming })}
              hint={`Matches “${example(settings.naming)}”. Extra text after the name, such as 1080p, is fine.`}
            />
            <div className="chips">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  className="chip"
                  aria-pressed={preset === settings.naming}
                  onClick={() => save({ naming: preset })}
                >
                  {preset}
                </button>
              ))}
            </div>
            <ScanStatus state={state} busy={busy} />
          </div>
        </section>

        <section>
          <div>
            <h2>Movie details</h2>
            <p>Posters, plots and Rotten Tomatoes scores come from OMDb. A key is free and allows 1,000 lookups a day.</p>
          </div>
          <div>
            <Field label="OMDb key" value={settings.omdbKey} secret onSave={(k) => void saveKey(k)}>
              <button className="button custard" onClick={onOpenKeyPage}>
                <Icon name="link" /> Get a free key
              </button>
            </Field>
            {key === 'checking' && <p className="status">Checking the key…</p>}
            {key && key !== 'checking' && (
              <p className={key.ok ? 'status good' : 'status bad'}>{key.ok ? 'The key works.' : key.error}</p>
            )}
          </div>
        </section>

        <section>
          <div>
            <h2>Your shortcut</h2>
            <p>A button on every pick that opens any address you like, such as qBittorrent on your NAS.</p>
          </div>
          <div>
            <Field
              label="Button text"
              value={settings.shortcutLabel}
              onSave={(shortcutLabel) => save({ shortcutLabel })}
            />
            <Field
              label="Address"
              value={settings.shortcutUrl}
              placeholder="http://192.168.1.10:8080"
              onSave={(shortcutUrl) => save({ shortcutUrl })}
              hint="Optional: {title}, {year} and {imdb} are replaced with the picked movie."
            />
          </div>
        </section>

        <section>
          <div>
            <h2>Sound</h2>
            <p>The click of the pegs and the trombone.</p>
          </div>
          <div>
            <label className="switch">
              <input type="checkbox" checked={settings.sound} onChange={(e) => save({ sound: e.target.checked })} />
              <span className="track" />
              Play sounds
            </label>
          </div>
        </section>
      </div>
      <p className="fine-print">
        Movie lists by louferrigno and ur_mom_lol on Letterboxd. Movie data from OMDb, licensed CC BY-NC 4.0. Information
        courtesy of IMDb (https://www.imdb.com). Used with permission. This app is not affiliated with Letterboxd, IMDb or
        Rotten Tomatoes.
      </p>
    </div>
  )
}
