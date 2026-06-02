import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('rpaAPI', {
  // 浏览器管理
  launchBrowser: (url?: string) =>
    ipcRenderer.invoke('browser:launch', url),
  closeBrowser: () => ipcRenderer.invoke('browser:close'),
  getBrowserStatus: () => ipcRenderer.invoke('browser:status'),
  onBrowserProgress: (callback: (data: any) => void) => {
    const listener = (_event: any, data: any) => callback(data)
    ipcRenderer.on('browser:progress', listener)
    return () => ipcRenderer.removeListener('browser:progress', listener)
  },

  // 自动化执行
  runAutomation: (config: any) =>
    ipcRenderer.invoke('automation:run', JSON.parse(JSON.stringify(config))),
  stopAutomation: () => ipcRenderer.invoke('automation:stop'),
  onProgress: (callback: (progress: any) => void) => {
    const listener = (_event: any, data: any) => callback(data)
    ipcRenderer.on('automation:progress', listener)
    return () => ipcRenderer.removeListener('automation:progress', listener)
  },

  // 字体加载（主进程读文件，绕过 Electron 网络层）
  loadFont: (fontName: string) =>
    ipcRenderer.invoke('font:load', fontName),
})
