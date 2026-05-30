import { execSync } from 'child_process'
import os from 'os'
import { isLocalIP } from './capture.js'

const LOOPBACK_IP = '127.0.0.1'
const MAX_PROCESSES = 200
const MAX_PORTS = 500
const MAX_HISTORY = 60
const STALE_THRESHOLD_MS = 30000
const ALERT_COOLDOWN_MS = 10000
const TOKEN_REFILL_INTERVAL_MS = 100

let processMap = {}
let processStats = {}
let portStats = {}
let currentWindowUpload = 0
let currentWindowDownload = 0
let currentWindowProcessUpload = {}
let currentWindowProcessDownload = {}
let currentWindowPortUpload = {}
let currentWindowPortDownload = {}
let lastWindowTime = Date.now()
let lastCleanupTime = Date.now()
let history = []

let cachedStatsResult = null
let statsResultDirty = true

let globalAlertConfig = {
  enabled: true,
  uploadThreshold: 1024 * 1024,
  downloadThreshold: 1024 * 1024,
  totalThreshold: 1536 * 1024
}

let processAlertConfigs = {}
let lastAlertTimes = {}
let alertCallback = null

let bandwidthLimits = {}
let tokenBuckets = {}
let tokenRefillInterval = null

function initLocalIPs() {}

function refreshProcessMap() {
  const newProcessMap = {}

  try {
    const pidNameMap = {}
    const tasklistOutput = execSync('tasklist /FO CSV /NH', { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024, timeout: 10000 })
    const taskLines = tasklistOutput.split('\r\n').filter(l => l.trim())
    for (const line of taskLines) {
      const parts = line.match(/"([^"]*)"/g)
      if (parts && parts.length >= 2) {
        const name = parts[0].replace(/"/g, '')
        const pid = parseInt(parts[1].replace(/"/g, ''), 10)
        if (!isNaN(pid)) {
          pidNameMap[pid] = name
        }
      }
    }

    const tcpOutput = execSync('netstat -ano -p TCP', { encoding: 'utf-8', timeout: 10000 })
    const tcpLines = tcpOutput.split('\n').filter(l => l.trim())
    for (const line of tcpLines) {
      const parts = line.trim().split(/\s+/)
      if (parts.length >= 5 && parts[0] === 'TCP') {
        const localAddr = parts[1]
        const pid = parseInt(parts[4], 10)
        if (isNaN(pid)) continue
        const portMatch = localAddr.match(/:(\d+)$/)
        if (portMatch) {
          const port = parseInt(portMatch[1], 10)
          newProcessMap[port + ':TCP'] = { pid, processName: pidNameMap[pid] || 'Unknown' }
        }
      }
    }

    const udpOutput = execSync('netstat -ano -p UDP', { encoding: 'utf-8', timeout: 10000 })
    const udpLines = udpOutput.split('\n').filter(l => l.trim())
    for (const line of udpLines) {
      const parts = line.trim().split(/\s+/)
      if (parts.length >= 3 && parts[0] === 'UDP') {
        const localAddr = parts[1]
        const pid = parseInt(parts[2], 10)
        if (isNaN(pid)) continue
        const portMatch = localAddr.match(/:(\d+)$/)
        if (portMatch) {
          const port = parseInt(portMatch[1], 10)
          newProcessMap[port + ':UDP'] = { pid, processName: pidNameMap[pid] || 'Unknown' }
        }
      }
    }
  } catch (e) {}

  processMap = newProcessMap
}

function ensureTokenBucket(pid) {
  if (!tokenBuckets[pid]) {
    tokenBuckets[pid] = {
      uploadTokens: 0,
      downloadTokens: 0,
      lastRefill: Date.now()
    }
  }
  return tokenBuckets[pid]
}

function refillTokens() {
  const now = Date.now()
  for (const pid in tokenBuckets) {
    const limit = bandwidthLimits[pid]
    if (!limit || !limit.enabled) continue
    const bucket = tokenBuckets[pid]
    const elapsed = (now - bucket.lastRefill) / 1000
    if (elapsed > 0) {
      if (limit.uploadLimit > 0) {
        bucket.uploadTokens = Math.min(
          bucket.uploadTokens + limit.uploadLimit * elapsed,
          limit.uploadLimit * 2
        )
      } else {
        bucket.uploadTokens = Infinity
      }
      if (limit.downloadLimit > 0) {
        bucket.downloadTokens = Math.min(
          bucket.downloadTokens + limit.downloadLimit * elapsed,
          limit.downloadLimit * 2
        )
      } else {
        bucket.downloadTokens = Infinity
      }
    }
    bucket.lastRefill = now
  }
}

function startTokenRefill() {
  if (!tokenRefillInterval) {
    tokenRefillInterval = setInterval(refillTokens, TOKEN_REFILL_INTERVAL_MS)
  }
}

function stopTokenRefill() {
  if (tokenRefillInterval) {
    clearInterval(tokenRefillInterval)
    tokenRefillInterval = null
  }
}

function checkBandwidthLimit(pid, direction, size) {
  const limit = bandwidthLimits[pid]
  if (!limit || !limit.enabled) return true
  const bucket = ensureTokenBucket(pid)
  if (direction === 'upload') {
    if (limit.uploadLimit <= 0) return true
    if (bucket.uploadTokens >= size) {
      bucket.uploadTokens -= size
      return true
    }
    return false
  } else {
    if (limit.downloadLimit <= 0) return true
    if (bucket.downloadTokens >= size) {
      bucket.downloadTokens -= size
      return true
    }
    return false
  }
}

function setAlertCallback(cb) {
  alertCallback = cb
}

function setGlobalAlertConfig(config) {
  globalAlertConfig = { ...globalAlertConfig, ...config }
}

function getGlobalAlertConfig() {
  return { ...globalAlertConfig }
}

function setProcessAlertConfig(pid, config) {
  processAlertConfigs[pid] = config
}

function removeProcessAlertConfig(pid) {
  delete processAlertConfigs[pid]
  delete lastAlertTimes[pid]
}

function getProcessAlertConfigs() {
  return { ...processAlertConfigs }
}

function triggerAlert(pid, processName, alertType, currentRate, threshold) {
  const now = Date.now()
  const lastTime = lastAlertTimes[pid] || 0
  if (now - lastTime < ALERT_COOLDOWN_MS) return

  lastAlertTimes[pid] = now
  if (alertCallback) {
    alertCallback({
      pid,
      processName,
      alertType,
      currentRate,
      threshold,
      timestamp: now
    })
  }
}

function checkAlerts(pid, processName, uploadRate, downloadRate) {
  const procConfig = processAlertConfigs[pid]
  if (procConfig && procConfig.enabled) {
    if (procConfig.uploadThreshold && uploadRate > procConfig.uploadThreshold) {
      triggerAlert(pid, processName, 'upload', uploadRate, procConfig.uploadThreshold)
    }
    if (procConfig.downloadThreshold && downloadRate > procConfig.downloadThreshold) {
      triggerAlert(pid, processName, 'download', downloadRate, procConfig.downloadThreshold)
    }
    if (procConfig.totalThreshold) {
      const total = uploadRate + downloadRate
      if (total > procConfig.totalThreshold) {
        triggerAlert(pid, processName, 'total', total, procConfig.totalThreshold)
      }
    }
  } else if (globalAlertConfig.enabled) {
    if (uploadRate > globalAlertConfig.uploadThreshold) {
      triggerAlert(pid, processName, 'upload', uploadRate, globalAlertConfig.uploadThreshold)
    }
    if (downloadRate > globalAlertConfig.downloadThreshold) {
      triggerAlert(pid, processName, 'download', downloadRate, globalAlertConfig.downloadThreshold)
    }
    const total = uploadRate + downloadRate
    if (total > globalAlertConfig.totalThreshold) {
      triggerAlert(pid, processName, 'total', total, globalAlertConfig.totalThreshold)
    }
  }
}

function setBandwidthLimit(pid, config) {
  bandwidthLimits[pid] = { ...config, pid }
  ensureTokenBucket(pid)
  startTokenRefill()
}

function removeBandwidthLimit(pid) {
  delete bandwidthLimits[pid]
  delete tokenBuckets[pid]
  if (Object.keys(bandwidthLimits).length === 0) {
    stopTokenRefill()
  }
}

function getBandwidthLimits() {
  return { ...bandwidthLimits }
}

function updatePacket(packet) {
  const now = Date.now()
  const srcIsLocal = isLocalIP(packet.srcIp)
  const dstIsLocal = isLocalIP(packet.dstIp)
  const isLoopback = packet.srcIp === LOOPBACK_IP && packet.dstIp === LOOPBACK_IP

  let direction
  if (isLoopback) {
    direction = packet.srcPort < packet.dstPort ? 'upload' : 'download'
  } else if (srcIsLocal) {
    direction = 'upload'
  } else if (dstIsLocal) {
    direction = 'download'
  } else {
    return
  }

  const localPort = direction === 'upload' ? packet.srcPort : packet.dstPort
  const mapKey = localPort + ':' + packet.protocol
  const procInfo = processMap[mapKey] || { pid: 0, processName: 'Unknown' }

  const pid = procInfo.pid
  const pName = procInfo.processName

  if (!checkBandwidthLimit(pid, direction, packet.size)) {
    return
  }

  if (!processStats[pid]) {
    if (Object.keys(processStats).length >= MAX_PROCESSES) {
      evictStaleProcess()
    }
    processStats[pid] = { pid, name: pName, uploadTotal: 0, downloadTotal: 0, uploadRate: 0, downloadRate: 0, ports: {}, lastActive: now }
  }
  if (!portStats[mapKey]) {
    if (Object.keys(portStats).length >= MAX_PORTS) {
      evictStalePort()
    }
    portStats[mapKey] = { port: localPort, protocol: packet.protocol, process: pName, pid, uploadTotal: 0, downloadTotal: 0, uploadRate: 0, downloadRate: 0, lastActive: now }
  }
  if (!processStats[pid].ports[mapKey]) {
    processStats[pid].ports[mapKey] = { port: localPort, protocol: packet.protocol, uploadTotal: 0, downloadTotal: 0 }
  }

  processStats[pid].lastActive = now
  portStats[mapKey].lastActive = now

  if (direction === 'upload') {
    processStats[pid].uploadTotal += packet.size
    portStats[mapKey].uploadTotal += packet.size
    processStats[pid].ports[mapKey].uploadTotal += packet.size
    currentWindowUpload += packet.size
    currentWindowProcessUpload[pid] = (currentWindowProcessUpload[pid] || 0) + packet.size
    currentWindowPortUpload[mapKey] = (currentWindowPortUpload[mapKey] || 0) + packet.size
  } else {
    processStats[pid].downloadTotal += packet.size
    portStats[mapKey].downloadTotal += packet.size
    processStats[pid].ports[mapKey].downloadTotal += packet.size
    currentWindowDownload += packet.size
    currentWindowProcessDownload[pid] = (currentWindowProcessDownload[pid] || 0) + packet.size
    currentWindowPortDownload[mapKey] = (currentWindowPortDownload[mapKey] || 0) + packet.size
  }

  const elapsed = (now - lastWindowTime) / 1000
  if (elapsed >= 1) {
    computeRates(elapsed, now)
  }

  if (now - lastCleanupTime >= STALE_THRESHOLD_MS) {
    cleanupStaleEntries(now)
    lastCleanupTime = now
  }
}

function computeRates(elapsed, now) {
  const activePids = new Set()
  for (const pid in currentWindowProcessUpload) activePids.add(pid)
  for (const pid in currentWindowProcessDownload) activePids.add(pid)

  for (const pid of activePids) {
    if (processStats[pid]) {
      const uploadRate = (currentWindowProcessUpload[pid] || 0) / elapsed
      const downloadRate = (currentWindowProcessDownload[pid] || 0) / elapsed
      processStats[pid].uploadRate = uploadRate
      processStats[pid].downloadRate = downloadRate
      checkAlerts(parseInt(pid), processStats[pid].name, uploadRate, downloadRate)
    }
  }
  for (const pid in processStats) {
    if (!activePids.has(pid)) {
      processStats[pid].uploadRate = 0
      processStats[pid].downloadRate = 0
    }
  }

  const activePortKeys = new Set()
  for (const key in currentWindowPortUpload) activePortKeys.add(key)
  for (const key in currentWindowPortDownload) activePortKeys.add(key)

  for (const key of activePortKeys) {
    if (portStats[key]) {
      portStats[key].uploadRate = (currentWindowPortUpload[key] || 0) / elapsed
      portStats[key].downloadRate = (currentWindowPortDownload[key] || 0) / elapsed
    }
  }
  for (const key in portStats) {
    if (!activePortKeys.has(key)) {
      portStats[key].uploadRate = 0
      portStats[key].downloadRate = 0
    }
  }

  const totalUpload = Object.values(processStats).reduce((s, p) => s + p.uploadTotal, 0)
  const totalDownload = Object.values(processStats).reduce((s, p) => s + p.downloadTotal, 0)
  const uploadRateTotal = Object.values(processStats).reduce((s, p) => s + p.uploadRate, 0)
  const downloadRateTotal = Object.values(processStats).reduce((s, p) => s + p.downloadRate, 0)

  history.push({
    timestamp: now,
    uploadRate: uploadRateTotal,
    downloadRate: downloadRateTotal,
    totalUpload,
    totalDownload
  })
  if (history.length > MAX_HISTORY) history.shift()

  currentWindowUpload = 0
  currentWindowDownload = 0
  currentWindowProcessUpload = {}
  currentWindowProcessDownload = {}
  currentWindowPortUpload = {}
  currentWindowPortDownload = {}
  lastWindowTime = now
  statsResultDirty = true
}

function evictStaleProcess() {
  let oldestTime = Infinity
  let oldestPid = null
  for (const pid in processStats) {
    if (processStats[pid].lastActive < oldestTime) {
      oldestTime = processStats[pid].lastActive
      oldestPid = pid
    }
  }
  if (oldestPid !== null) {
    const removed = processStats[oldestPid]
    if (removed && removed.ports) {
      for (const key in removed.ports) {
        delete portStats[key]
      }
    }
    delete processStats[oldestPid]
  }
}

function evictStalePort() {
  let oldestTime = Infinity
  let oldestKey = null
  for (const key in portStats) {
    if (portStats[key].lastActive < oldestTime) {
      oldestTime = portStats[key].lastActive
      oldestKey = key
    }
  }
  if (oldestKey !== null) {
    delete portStats[oldestKey]
  }
}

function cleanupStaleEntries(now) {
  const stalePids = []
  for (const pid in processStats) {
    if (now - processStats[pid].lastActive > STALE_THRESHOLD_MS &&
        processStats[pid].uploadRate === 0 &&
        processStats[pid].downloadRate === 0) {
      stalePids.push(pid)
    }
  }
  for (const pid of stalePids) {
    if (processStats[pid] && processStats[pid].ports) {
      for (const key in processStats[pid].ports) {
        delete portStats[key]
      }
    }
    delete processStats[pid]
  }

  const stalePortKeys = []
  for (const key in portStats) {
    if (now - portStats[key].lastActive > STALE_THRESHOLD_MS &&
        portStats[key].uploadRate === 0 &&
        portStats[key].downloadRate === 0) {
      stalePortKeys.push(key)
    }
  }
  for (const key of stalePortKeys) {
    delete portStats[key]
  }

  statsResultDirty = true
}

function getStats() {
  if (!statsResultDirty && cachedStatsResult) {
    return cachedStatsResult
  }

  const processes = []
  for (const p of Object.values(processStats)) {
    processes.push({
      pid: p.pid,
      name: p.name,
      uploadRate: p.uploadRate,
      downloadRate: p.downloadRate,
      uploadTotal: p.uploadTotal,
      downloadTotal: p.downloadTotal,
      ports: Object.values(p.ports),
      alertEnabled: !!processAlertConfigs[p.pid]?.enabled,
      limitEnabled: !!bandwidthLimits[p.pid]?.enabled
    })
  }

  const ports = []
  for (const p of Object.values(portStats)) {
    ports.push({
      port: p.port,
      protocol: p.protocol,
      process: p.process,
      pid: p.pid,
      uploadTotal: p.uploadTotal,
      downloadTotal: p.downloadTotal,
      uploadRate: p.uploadRate,
      downloadRate: p.downloadRate
    })
  }

  let totalUpload = 0
  let totalDownload = 0
  let uploadRate = 0
  let downloadRate = 0
  for (const p of processes) {
    totalUpload += p.uploadTotal
    totalDownload += p.downloadTotal
    uploadRate += p.uploadRate
    downloadRate += p.downloadRate
  }

  cachedStatsResult = {
    processes,
    ports,
    summary: { totalUpload, totalDownload, uploadRate, downloadRate }
  }
  statsResultDirty = false
  return cachedStatsResult
}

function getHistory() {
  return history
}

function reset() {
  processStats = {}
  portStats = {}
  currentWindowUpload = 0
  currentWindowDownload = 0
  currentWindowProcessUpload = {}
  currentWindowProcessDownload = {}
  currentWindowPortUpload = {}
  currentWindowPortDownload = {}
  lastWindowTime = Date.now()
  lastCleanupTime = Date.now()
  history = []
  cachedStatsResult = null
  statsResultDirty = true
  lastAlertTimes = {}
  tokenBuckets = {}
  bandwidthLimits = {}
  processAlertConfigs = {}
  stopTokenRefill()
}

export {
  refreshProcessMap,
  updatePacket,
  getStats,
  getHistory,
  reset,
  setAlertCallback,
  setGlobalAlertConfig,
  getGlobalAlertConfig,
  setProcessAlertConfig,
  removeProcessAlertConfig,
  getProcessAlertConfigs,
  setBandwidthLimit,
  removeBandwidthLimit,
  getBandwidthLimits
}
