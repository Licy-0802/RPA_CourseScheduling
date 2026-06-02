import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { readFile } from 'fs/promises'
import { launchBrowser, closeBrowser, getBrowserStatus, runAutomation } from './automation/runner'

let mainWindow: BrowserWindow | null = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: '实用工具箱',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
    // mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../dist/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  // 退出前关闭浏览器
  closeBrowser().catch(() => {})
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  closeBrowser().catch(() => {})
})

// ========== IPC 事件处理 ==========

// 启动浏览器
ipcMain.handle('browser:launch', async (_event, url?: string) => {
  try {
    const msg = await launchBrowser(url, (msg, screenshot) => {
      mainWindow?.webContents.send('browser:progress', JSON.parse(JSON.stringify({
        message: msg,
        screenshot,
      })))
    })
    return { success: true, message: msg }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

// 关闭浏览器
ipcMain.handle('browser:close', async () => {
  try {
    await closeBrowser()
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

// 获取浏览器状态
ipcMain.handle('browser:status', () => {
  return JSON.parse(JSON.stringify(getBrowserStatus()))
})

// 执行自动化任务
ipcMain.handle('automation:run', async (_event, rawConfig: any) => {
  try {
    const config = JSON.parse(JSON.stringify(rawConfig))

    const result = await runAutomation(config, (progress) => {
      const safeProgress = JSON.parse(JSON.stringify(progress))
      mainWindow?.webContents.send('automation:progress', safeProgress)
    })
    return { success: true, data: result }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

// 停止自动化任务
ipcMain.handle('automation:stop', async () => {
  return { success: false, error: '暂不支持中途停止，请等待执行完成' }
})

// 读取字体文件（主进程直接从磁盘读取，绕过 Electron 网络层）
ipcMain.handle('font:load', async (_event, fontName: string) => {
  try {
    let filePath: string
    if (fontName === 'masonhandwriting') {
      filePath = join(app.getAppPath(), 'public', 'fonts', 'masonhandwriting.ttf')
    } else if (fontName === 'FuLuLingGanHeChaTi') {
      filePath = join(app.getAppPath(), 'public', 'fonts', 'FuLuLingGanHeChaTi-2.ttf')
    } else {
      return { success: false, error: '未知字体: ' + fontName }
    }
    const buffer = await readFile(filePath)
    // 转 ArrayBuffer 传给渲染进程
    return { success: true, data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

// ========== 类型定义 ==========
interface AutomationConfig {
  fieldMappings: any[]
  dataRows: any[]
  options?: {
    delay?: number
    openDialogSelector?: string
    submitSelector?: string
  }
}
