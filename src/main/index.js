import { app, BrowserWindow, ipcMain, Notification } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url'
import * as capture from './capture.js'
import * as stats from './stats.js'
import { exportCSV, exportJSON } from './export.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

let mainWindow = null
let statsInterval = null
let refreshInterval = null
let isCapturing = false
let alertNotificationId = 0

function stopAllIntervals() {
  if (statsInterval) {
    clearInterval(statsInterval)
    statsInterval = null
  }
  if (refreshInterval) {
    clearInterval(refreshInterval)
    refreshInterval = null
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes.toFixed(0) + ' B/s'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB/s'
  if (bytes < 1073741824) return (bytes / 1048576).toFixed(2) + ' MB/s'
  return (bytes / 1073741824).toFixed(2) + ' GB/s'
}

function showAlertNotification(alert) {
  const typeText = {
    upload: '上传速率',
    download: '下载速率',
    total: '总速率'
  }
  const title = `流量告警 - ${alert.processName}`
  const body = `${typeText[alert.alertType]} (${formatBytes(alert.currentRate)}) 超过阈值 (${formatBytes(alert.threshold)})`

  if (Notification.isSupported()) {
    const notification = new Notification({
      title,
      body,
      silent: false
    })
    notification.show()
    alertNotificationId++
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    if (isCapturing) {
      capture.stopCapture()
      stopAllIntervals()
      isCapturing = false
    }
    mainWindow = null
  })
}

ipcMain.handle('start-capture', async (event, deviceIndex) => {
  try {
    if (isCapturing) {
      capture.stopCapture()
      stopAllIntervals()
    }

    stats.reset()
    stats.refreshProcessMap()

    stats.setAlertCallback((alert) => {
      showAlertNotification(alert)
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('traffic-alert', alert)
      }
    })

    capture.startCapture(deviceIndex, (packet) => {
      stats.updatePacket(packet)
    })

    isCapturing = true

    statsInterval = setInterval(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        const currentStats = stats.getStats()
        const currentHistory = stats.getHistory()
        mainWindow.webContents.send('traffic-update', { stats: currentStats, history: currentHistory })
      }
    }, 1000)

    refreshInterval = setInterval(() => {
      stats.refreshProcessMap()
    }, 10000)

    return { success: true }
  } catch (e) {
    isCapturing = false
    stopAllIntervals()
    return { success: false, error: e.message }
  }
})

ipcMain.handle('stop-capture', async () => {
  try {
    capture.stopCapture()
    stopAllIntervals()
    isCapturing = false
    return { success: true }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('get-devices', async () => {
  try {
    const devices = capture.listDevices()
    return { success: true, devices }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('get-traffic-data', async () => {
  try {
    return { success: true, stats: stats.getStats(), history: stats.getHistory() }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('export-report', async (event, format, filePath) => {
  try {
    const currentStats = stats.getStats()
    if (format === 'csv') {
      return exportCSV(currentStats, filePath)
    } else if (format === 'json') {
      return exportJSON(currentStats, filePath)
    }
    return { success: false, error: 'Unsupported format' }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('set-global-alert-config', async (event, config) => {
  try {
    stats.setGlobalAlertConfig(config)
    return { success: true }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('get-global-alert-config', async () => {
  try {
    const config = stats.getGlobalAlertConfig()
    return { success: true, config }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('set-process-alert-config', async (event, pid, config) => {
  try {
    stats.setProcessAlertConfig(pid, config)
    return { success: true }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('remove-process-alert-config', async (event, pid) => {
  try {
    stats.removeProcessAlertConfig(pid)
    return { success: true }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('get-process-alert-configs', async () => {
  try {
    const configs = stats.getProcessAlertConfigs()
    return { success: true, configs }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('set-bandwidth-limit', async (event, pid, config) => {
  try {
    stats.setBandwidthLimit(pid, config)
    return { success: true }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('remove-bandwidth-limit', async (event, pid) => {
  try {
    stats.removeBandwidthLimit(pid)
    return { success: true }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

ipcMain.handle('get-bandwidth-limits', async () => {
  try {
    const limits = stats.getBandwidthLimits()
    return { success: true, limits }
  } catch (e) {
    return { success: false, error: e.message }
  }
})

app.on('before-quit', () => {
  if (isCapturing) {
    capture.stopCapture()
    stopAllIntervals()
    isCapturing = false
  }
})

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (isCapturing) {
    capture.stopCapture()
    stopAllIntervals()
    isCapturing = false
  }
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
