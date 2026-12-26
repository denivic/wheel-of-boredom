import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../shared/types'

const methods: (keyof Api)[] = [
  'getState',
  'getWheel',
  'spin',
  'dismissRoundNotice',
  'getDetails',
  'saveSettings',
  'chooseFolder',
  'rescan',
  'checkKey',
  'open',
  'play',
  'locate',
  'removePick',
  'clearHistory'
]

contextBridge.exposeInMainWorld('wheel', {
  ...Object.fromEntries(methods.map((name) => [name, (...args: unknown[]) => ipcRenderer.invoke(name, ...args)])),
  onScanned: (callback: () => void) => void ipcRenderer.once('scanned', () => callback())
})
