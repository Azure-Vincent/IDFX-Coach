import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../core/types'

const api: Api = {
  bootstrap: () => ipcRenderer.invoke('bootstrap'),
  saveSession: s => ipcRenderer.invoke('saveSession', s),
  submit: s => ipcRenderer.invoke('submit', s),
  saveSettings: s => ipcRenderer.invoke('saveSettings', s),
  openSource: url => ipcRenderer.invoke('openSource', url)
}
contextBridge.exposeInMainWorld('idfx', api)
