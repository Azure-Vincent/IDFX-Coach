import { contextBridge, ipcRenderer } from 'electron'
import type { Api } from '../core/types'

const api: Api = {
  bootstrap: () => ipcRenderer.invoke('bootstrap'),
  saveSession: (mode, s) => ipcRenderer.invoke('saveSession', mode, s),
  submit: s => ipcRenderer.invoke('submit', s),
  saveSettings: s => ipcRenderer.invoke('saveSettings', s),
  saveMock: e => ipcRenderer.invoke('saveMock', e),
  finishMock: e => ipcRenderer.invoke('finishMock', e),
  saveDrill: d => ipcRenderer.invoke('saveDrill', d),
  setCause: (id, cause) => ipcRenderer.invoke('setCause', id, cause),
  reportQuestion: (id, r) => ipcRenderer.invoke('reportQuestion', id, r),
  editQuestion: (id, e) => ipcRenderer.invoke('editQuestion', id, e),
  reviewCard: (c, r) => ipcRenderer.invoke('reviewCard', c, r),
  markLessonRead: (id, rev, read) => ipcRenderer.invoke('markLessonRead', id, rev, read),
  flagLesson: (id, on) => ipcRenderer.invoke('flagLesson', id, on),
  saveBackup: () => ipcRenderer.invoke('saveBackup'),
  ownBackups: () => ipcRenderer.invoke('ownBackups'),
  readBackup: name => ipcRenderer.invoke('readBackup', name),
  restoreBackup: () => ipcRenderer.invoke('restoreBackup'),
  choosePdf: () => ipcRenderer.invoke('choosePdf'),
  openGuidebook: p => ipcRenderer.invoke('openGuidebook', p),
  openSource: url => ipcRenderer.invoke('openSource', url)
}
contextBridge.exposeInMainWorld('idfx', api)
