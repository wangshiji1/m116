"use strict";
const electron = require("electron");
const path = require("path");
const url = require("url");
const os = require("os");
const child_process = require("child_process");
const fs = require("fs");
var _documentCurrentScript = typeof document !== "undefined" ? document.currentScript : null;
let isCapturing$1 = false;
let packetCallback = null;
let simulateInterval = null;
let pcapHandle = null;
let pcapMode = "simulation";
let localIPs = [];
const LOOPBACK_IP$1 = "127.0.0.1";
const NPCAP_LOOPBACK_NAME = "\\Device\\NPF_Loopback";
function initLocalIPs() {
  const interfaces = os.networkInterfaces();
  localIPs = [LOOPBACK_IP$1];
  for (const name in interfaces) {
    for (const addr of interfaces[name]) {
      if (addr.family === "IPv4" && !addr.internal) {
        localIPs.push(addr.address);
      }
    }
  }
}
initLocalIPs();
function isLocalIP(ip) {
  return localIPs.includes(ip);
}
function detectNpcapLoopback() {
  try {
    const output = child_process.execSync("netsh interface show interface", { encoding: "utf-8", timeout: 5e3 });
    return output.toLowerCase().includes("loopback") || output.toLowerCase().includes("npcap");
  } catch (e) {
    return false;
  }
}
function listDevices() {
  const interfaces = os.networkInterfaces();
  const devices = [];
  let index = 0;
  const hasLoopback = detectNpcapLoopback();
  if (hasLoopback) {
    devices.push({
      index: index++,
      name: NPCAP_LOOPBACK_NAME,
      description: "Npcap Loopback Adapter (127.0.0.1)",
      addresses: [{ addr: LOOPBACK_IP$1, netmask: "255.0.0.0" }],
      isLoopback: true
    });
  } else {
    devices.push({
      index: index++,
      name: "loopback",
      description: "Loopback (127.0.0.1) - Install Npcap with loopback support for real capture",
      addresses: [{ addr: LOOPBACK_IP$1, netmask: "255.0.0.0" }],
      isLoopback: true
    });
  }
  for (const name in interfaces) {
    for (const addr of interfaces[name]) {
      if (addr.family === "IPv4" && !addr.internal) {
        devices.push({
          index: index++,
          name,
          description: `${name} (${addr.address})`,
          addresses: [{ addr: addr.address, netmask: addr.netmask }],
          isLoopback: false
        });
      }
    }
  }
  return devices;
}
function tryLoadNodeWinPcap() {
  try {
    const mod = require("node-win-pcap");
    pcapMode = "node-win-pcap";
    return mod;
  } catch (e) {
  }
  return null;
}
function startCaptureWithNodeWinPcap(deviceIndex, onPacket) {
  const pcapMod = tryLoadNodeWinPcap();
  if (!pcapMod)
    return false;
  const devices = listDevices();
  const device = devices[deviceIndex];
  if (!device)
    throw new Error(`Invalid device index: ${deviceIndex}`);
  const NodeWinPcap = pcapMod.NodeWinPcap || pcapMod;
  pcapHandle = new NodeWinPcap();
  pcapHandle.on("packet", (packet) => {
    if (!packet.ipHeader)
      return;
    const ipHeader = packet.ipHeader;
    let protocol = null;
    if (ipHeader.protocol === 6)
      protocol = "TCP";
    else if (ipHeader.protocol === 17)
      protocol = "UDP";
    else
      return;
    onPacket({
      srcIp: ipHeader.sourceIP,
      dstIp: ipHeader.destIP,
      srcPort: ipHeader.sourcePort || 0,
      dstPort: ipHeader.destPort || 0,
      protocol,
      size: packet.length,
      timestamp: Date.now()
    });
  });
  pcapHandle.on("error", () => {
  });
  pcapHandle.start();
  return true;
}
const commonProcesses = [
  { name: "chrome.exe", pid: 1234, ports: [80, 443, 8080] },
  { name: "firefox.exe", pid: 2345, ports: [80, 443] },
  { name: "Code.exe", pid: 3456, ports: [3e3, 5e3, 8080] },
  { name: "node.exe", pid: 4567, ports: [3e3, 9e3] },
  { name: "Spotify.exe", pid: 5678, ports: [443, 8080] },
  { name: "Discord.exe", pid: 6789, ports: [443, 5e3] },
  { name: "svchost.exe", pid: 7890, ports: [53, 135, 445] },
  { name: "System", pid: 4, ports: [139, 445] }
];
const externalIPs = [
  "8.8.8.8",
  "1.1.1.1",
  "151.101.1.69",
  "140.82.112.3",
  "104.244.42.1",
  "157.240.1.35",
  "172.217.12.46"
];
const loopbackProcesses = [
  { name: "node.exe", pid: 9001, ports: [3e3, 8080, 5173] },
  { name: "python.exe", pid: 9002, ports: [5e3, 8e3] },
  { name: "postgres.exe", pid: 9003, ports: [5432] },
  { name: "redis-server.exe", pid: 9004, ports: [6379] },
  { name: "mongod.exe", pid: 9005, ports: [27017] }
];
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function simulatePacket(isLoopbackDevice) {
  if (!packetCallback || !isCapturing$1)
    return;
  if (isLoopbackDevice) {
    const proc = loopbackProcesses[randomInt(0, loopbackProcesses.length - 1)];
    const serverPort = proc.ports[randomInt(0, proc.ports.length - 1)];
    const clientPort = randomInt(49152, 65535);
    const isUpload = Math.random() > 0.5;
    const protocol = Math.random() > 0.3 ? "TCP" : "UDP";
    packetCallback({
      srcIp: LOOPBACK_IP$1,
      dstIp: LOOPBACK_IP$1,
      srcPort: isUpload ? clientPort : serverPort,
      dstPort: isUpload ? serverPort : clientPort,
      protocol,
      size: randomInt(64, 4096),
      timestamp: Date.now()
    });
  } else {
    const proc = commonProcesses[randomInt(0, commonProcesses.length - 1)];
    const localIP = localIPs.filter((ip) => ip !== LOOPBACK_IP$1)[0] || "192.168.1.100";
    const externalIP = externalIPs[randomInt(0, externalIPs.length - 1)];
    const localPort = proc.ports[randomInt(0, proc.ports.length - 1)];
    const remotePort = randomInt(1024, 65535);
    const isUpload = Math.random() > 0.4;
    const protocol = Math.random() > 0.3 ? "TCP" : "UDP";
    packetCallback({
      srcIp: isUpload ? localIP : externalIP,
      dstIp: isUpload ? externalIP : localIP,
      srcPort: isUpload ? localPort : remotePort,
      dstPort: isUpload ? remotePort : localPort,
      protocol,
      size: randomInt(64, 8192),
      timestamp: Date.now()
    });
  }
}
function startCapture(deviceIndex, onPacket) {
  const devices = listDevices();
  if (deviceIndex < 0 || deviceIndex >= devices.length) {
    throw new Error(`Invalid device index: ${deviceIndex}`);
  }
  const device = devices[deviceIndex];
  if (startCaptureWithNodeWinPcap(deviceIndex, onPacket)) {
    packetCallback = onPacket;
    isCapturing$1 = true;
    return;
  }
  pcapMode = "simulation";
  packetCallback = onPacket;
  isCapturing$1 = true;
  const isLoopbackDevice = device.isLoopback;
  simulateInterval = setInterval(() => {
    const count = randomInt(5, 30);
    for (let i = 0; i < count; i++) {
      simulatePacket(isLoopbackDevice);
    }
  }, 100);
}
function stopCapture() {
  isCapturing$1 = false;
  if (pcapHandle) {
    try {
      pcapHandle.stop();
    } catch (e) {
    }
    pcapHandle = null;
  }
  if (simulateInterval) {
    clearInterval(simulateInterval);
    simulateInterval = null;
  }
  packetCallback = null;
  pcapMode = "simulation";
}
const LOOPBACK_IP = "127.0.0.1";
const MAX_PROCESSES = 200;
const MAX_PORTS = 500;
const MAX_HISTORY = 60;
const STALE_THRESHOLD_MS = 3e4;
const ALERT_COOLDOWN_MS = 1e4;
const TOKEN_REFILL_INTERVAL_MS = 100;
let processMap = {};
let processStats = {};
let portStats = {};
let currentWindowUpload = 0;
let currentWindowDownload = 0;
let currentWindowProcessUpload = {};
let currentWindowProcessDownload = {};
let currentWindowPortUpload = {};
let currentWindowPortDownload = {};
let lastWindowTime = Date.now();
let lastCleanupTime = Date.now();
let history = [];
let cachedStatsResult = null;
let statsResultDirty = true;
let globalAlertConfig = {
  enabled: true,
  uploadThreshold: 1024 * 1024,
  downloadThreshold: 1024 * 1024,
  totalThreshold: 1536 * 1024
};
let processAlertConfigs = {};
let lastAlertTimes = {};
let alertCallback = null;
let bandwidthLimits = {};
let tokenBuckets = {};
let tokenRefillInterval = null;
function refreshProcessMap() {
  const newProcessMap = {};
  try {
    const pidNameMap = {};
    const tasklistOutput = child_process.execSync("tasklist /FO CSV /NH", { encoding: "utf-8", maxBuffer: 10 * 1024 * 1024, timeout: 1e4 });
    const taskLines = tasklistOutput.split("\r\n").filter((l) => l.trim());
    for (const line of taskLines) {
      const parts = line.match(/"([^"]*)"/g);
      if (parts && parts.length >= 2) {
        const name = parts[0].replace(/"/g, "");
        const pid = parseInt(parts[1].replace(/"/g, ""), 10);
        if (!isNaN(pid)) {
          pidNameMap[pid] = name;
        }
      }
    }
    const tcpOutput = child_process.execSync("netstat -ano -p TCP", { encoding: "utf-8", timeout: 1e4 });
    const tcpLines = tcpOutput.split("\n").filter((l) => l.trim());
    for (const line of tcpLines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 5 && parts[0] === "TCP") {
        const localAddr = parts[1];
        const pid = parseInt(parts[4], 10);
        if (isNaN(pid))
          continue;
        const portMatch = localAddr.match(/:(\d+)$/);
        if (portMatch) {
          const port = parseInt(portMatch[1], 10);
          newProcessMap[port + ":TCP"] = { pid, processName: pidNameMap[pid] || "Unknown" };
        }
      }
    }
    const udpOutput = child_process.execSync("netstat -ano -p UDP", { encoding: "utf-8", timeout: 1e4 });
    const udpLines = udpOutput.split("\n").filter((l) => l.trim());
    for (const line of udpLines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 3 && parts[0] === "UDP") {
        const localAddr = parts[1];
        const pid = parseInt(parts[2], 10);
        if (isNaN(pid))
          continue;
        const portMatch = localAddr.match(/:(\d+)$/);
        if (portMatch) {
          const port = parseInt(portMatch[1], 10);
          newProcessMap[port + ":UDP"] = { pid, processName: pidNameMap[pid] || "Unknown" };
        }
      }
    }
  } catch (e) {
  }
  processMap = newProcessMap;
}
function ensureTokenBucket(pid) {
  if (!tokenBuckets[pid]) {
    tokenBuckets[pid] = {
      uploadTokens: 0,
      downloadTokens: 0,
      lastRefill: Date.now()
    };
  }
  return tokenBuckets[pid];
}
function refillTokens() {
  const now = Date.now();
  for (const pid in tokenBuckets) {
    const limit = bandwidthLimits[pid];
    if (!limit || !limit.enabled)
      continue;
    const bucket = tokenBuckets[pid];
    const elapsed = (now - bucket.lastRefill) / 1e3;
    if (elapsed > 0) {
      if (limit.uploadLimit > 0) {
        bucket.uploadTokens = Math.min(
          bucket.uploadTokens + limit.uploadLimit * elapsed,
          limit.uploadLimit * 2
        );
      } else {
        bucket.uploadTokens = Infinity;
      }
      if (limit.downloadLimit > 0) {
        bucket.downloadTokens = Math.min(
          bucket.downloadTokens + limit.downloadLimit * elapsed,
          limit.downloadLimit * 2
        );
      } else {
        bucket.downloadTokens = Infinity;
      }
    }
    bucket.lastRefill = now;
  }
}
function startTokenRefill() {
  if (!tokenRefillInterval) {
    tokenRefillInterval = setInterval(refillTokens, TOKEN_REFILL_INTERVAL_MS);
  }
}
function stopTokenRefill() {
  if (tokenRefillInterval) {
    clearInterval(tokenRefillInterval);
    tokenRefillInterval = null;
  }
}
function checkBandwidthLimit(pid, direction, size) {
  const limit = bandwidthLimits[pid];
  if (!limit || !limit.enabled)
    return true;
  const bucket = ensureTokenBucket(pid);
  if (direction === "upload") {
    if (limit.uploadLimit <= 0)
      return true;
    if (bucket.uploadTokens >= size) {
      bucket.uploadTokens -= size;
      return true;
    }
    return false;
  } else {
    if (limit.downloadLimit <= 0)
      return true;
    if (bucket.downloadTokens >= size) {
      bucket.downloadTokens -= size;
      return true;
    }
    return false;
  }
}
function setAlertCallback(cb) {
  alertCallback = cb;
}
function setGlobalAlertConfig(config) {
  globalAlertConfig = { ...globalAlertConfig, ...config };
}
function getGlobalAlertConfig() {
  return { ...globalAlertConfig };
}
function setProcessAlertConfig(pid, config) {
  processAlertConfigs[pid] = config;
}
function removeProcessAlertConfig(pid) {
  delete processAlertConfigs[pid];
  delete lastAlertTimes[pid];
}
function getProcessAlertConfigs() {
  return { ...processAlertConfigs };
}
function triggerAlert(pid, processName, alertType, currentRate, threshold) {
  const now = Date.now();
  const lastTime = lastAlertTimes[pid] || 0;
  if (now - lastTime < ALERT_COOLDOWN_MS)
    return;
  lastAlertTimes[pid] = now;
  if (alertCallback) {
    alertCallback({
      pid,
      processName,
      alertType,
      currentRate,
      threshold,
      timestamp: now
    });
  }
}
function checkAlerts(pid, processName, uploadRate, downloadRate) {
  const procConfig = processAlertConfigs[pid];
  if (procConfig && procConfig.enabled) {
    if (procConfig.uploadThreshold && uploadRate > procConfig.uploadThreshold) {
      triggerAlert(pid, processName, "upload", uploadRate, procConfig.uploadThreshold);
    }
    if (procConfig.downloadThreshold && downloadRate > procConfig.downloadThreshold) {
      triggerAlert(pid, processName, "download", downloadRate, procConfig.downloadThreshold);
    }
    if (procConfig.totalThreshold) {
      const total = uploadRate + downloadRate;
      if (total > procConfig.totalThreshold) {
        triggerAlert(pid, processName, "total", total, procConfig.totalThreshold);
      }
    }
  } else if (globalAlertConfig.enabled) {
    if (uploadRate > globalAlertConfig.uploadThreshold) {
      triggerAlert(pid, processName, "upload", uploadRate, globalAlertConfig.uploadThreshold);
    }
    if (downloadRate > globalAlertConfig.downloadThreshold) {
      triggerAlert(pid, processName, "download", downloadRate, globalAlertConfig.downloadThreshold);
    }
    const total = uploadRate + downloadRate;
    if (total > globalAlertConfig.totalThreshold) {
      triggerAlert(pid, processName, "total", total, globalAlertConfig.totalThreshold);
    }
  }
}
function setBandwidthLimit(pid, config) {
  bandwidthLimits[pid] = { ...config, pid };
  ensureTokenBucket(pid);
  startTokenRefill();
}
function removeBandwidthLimit(pid) {
  delete bandwidthLimits[pid];
  delete tokenBuckets[pid];
  if (Object.keys(bandwidthLimits).length === 0) {
    stopTokenRefill();
  }
}
function getBandwidthLimits() {
  return { ...bandwidthLimits };
}
function updatePacket(packet) {
  const now = Date.now();
  const srcIsLocal = isLocalIP(packet.srcIp);
  const dstIsLocal = isLocalIP(packet.dstIp);
  const isLoopback = packet.srcIp === LOOPBACK_IP && packet.dstIp === LOOPBACK_IP;
  let direction;
  if (isLoopback) {
    direction = packet.srcPort < packet.dstPort ? "upload" : "download";
  } else if (srcIsLocal) {
    direction = "upload";
  } else if (dstIsLocal) {
    direction = "download";
  } else {
    return;
  }
  const localPort = direction === "upload" ? packet.srcPort : packet.dstPort;
  const mapKey = localPort + ":" + packet.protocol;
  const procInfo = processMap[mapKey] || { pid: 0, processName: "Unknown" };
  const pid = procInfo.pid;
  const pName = procInfo.processName;
  if (!checkBandwidthLimit(pid, direction, packet.size)) {
    return;
  }
  if (!processStats[pid]) {
    if (Object.keys(processStats).length >= MAX_PROCESSES) {
      evictStaleProcess();
    }
    processStats[pid] = { pid, name: pName, uploadTotal: 0, downloadTotal: 0, uploadRate: 0, downloadRate: 0, ports: {}, lastActive: now };
  }
  if (!portStats[mapKey]) {
    if (Object.keys(portStats).length >= MAX_PORTS) {
      evictStalePort();
    }
    portStats[mapKey] = { port: localPort, protocol: packet.protocol, process: pName, pid, uploadTotal: 0, downloadTotal: 0, uploadRate: 0, downloadRate: 0, lastActive: now };
  }
  if (!processStats[pid].ports[mapKey]) {
    processStats[pid].ports[mapKey] = { port: localPort, protocol: packet.protocol, uploadTotal: 0, downloadTotal: 0 };
  }
  processStats[pid].lastActive = now;
  portStats[mapKey].lastActive = now;
  if (direction === "upload") {
    processStats[pid].uploadTotal += packet.size;
    portStats[mapKey].uploadTotal += packet.size;
    processStats[pid].ports[mapKey].uploadTotal += packet.size;
    currentWindowUpload += packet.size;
    currentWindowProcessUpload[pid] = (currentWindowProcessUpload[pid] || 0) + packet.size;
    currentWindowPortUpload[mapKey] = (currentWindowPortUpload[mapKey] || 0) + packet.size;
  } else {
    processStats[pid].downloadTotal += packet.size;
    portStats[mapKey].downloadTotal += packet.size;
    processStats[pid].ports[mapKey].downloadTotal += packet.size;
    currentWindowDownload += packet.size;
    currentWindowProcessDownload[pid] = (currentWindowProcessDownload[pid] || 0) + packet.size;
    currentWindowPortDownload[mapKey] = (currentWindowPortDownload[mapKey] || 0) + packet.size;
  }
  const elapsed = (now - lastWindowTime) / 1e3;
  if (elapsed >= 1) {
    computeRates(elapsed, now);
  }
  if (now - lastCleanupTime >= STALE_THRESHOLD_MS) {
    cleanupStaleEntries(now);
    lastCleanupTime = now;
  }
}
function computeRates(elapsed, now) {
  const activePids = /* @__PURE__ */ new Set();
  for (const pid in currentWindowProcessUpload)
    activePids.add(pid);
  for (const pid in currentWindowProcessDownload)
    activePids.add(pid);
  for (const pid of activePids) {
    if (processStats[pid]) {
      const uploadRate = (currentWindowProcessUpload[pid] || 0) / elapsed;
      const downloadRate = (currentWindowProcessDownload[pid] || 0) / elapsed;
      processStats[pid].uploadRate = uploadRate;
      processStats[pid].downloadRate = downloadRate;
      checkAlerts(parseInt(pid), processStats[pid].name, uploadRate, downloadRate);
    }
  }
  for (const pid in processStats) {
    if (!activePids.has(pid)) {
      processStats[pid].uploadRate = 0;
      processStats[pid].downloadRate = 0;
    }
  }
  const activePortKeys = /* @__PURE__ */ new Set();
  for (const key in currentWindowPortUpload)
    activePortKeys.add(key);
  for (const key in currentWindowPortDownload)
    activePortKeys.add(key);
  for (const key of activePortKeys) {
    if (portStats[key]) {
      portStats[key].uploadRate = (currentWindowPortUpload[key] || 0) / elapsed;
      portStats[key].downloadRate = (currentWindowPortDownload[key] || 0) / elapsed;
    }
  }
  for (const key in portStats) {
    if (!activePortKeys.has(key)) {
      portStats[key].uploadRate = 0;
      portStats[key].downloadRate = 0;
    }
  }
  const totalUpload = Object.values(processStats).reduce((s, p) => s + p.uploadTotal, 0);
  const totalDownload = Object.values(processStats).reduce((s, p) => s + p.downloadTotal, 0);
  const uploadRateTotal = Object.values(processStats).reduce((s, p) => s + p.uploadRate, 0);
  const downloadRateTotal = Object.values(processStats).reduce((s, p) => s + p.downloadRate, 0);
  history.push({
    timestamp: now,
    uploadRate: uploadRateTotal,
    downloadRate: downloadRateTotal,
    totalUpload,
    totalDownload
  });
  if (history.length > MAX_HISTORY)
    history.shift();
  currentWindowUpload = 0;
  currentWindowDownload = 0;
  currentWindowProcessUpload = {};
  currentWindowProcessDownload = {};
  currentWindowPortUpload = {};
  currentWindowPortDownload = {};
  lastWindowTime = now;
  statsResultDirty = true;
}
function evictStaleProcess() {
  let oldestTime = Infinity;
  let oldestPid = null;
  for (const pid in processStats) {
    if (processStats[pid].lastActive < oldestTime) {
      oldestTime = processStats[pid].lastActive;
      oldestPid = pid;
    }
  }
  if (oldestPid !== null) {
    const removed = processStats[oldestPid];
    if (removed && removed.ports) {
      for (const key in removed.ports) {
        delete portStats[key];
      }
    }
    delete processStats[oldestPid];
  }
}
function evictStalePort() {
  let oldestTime = Infinity;
  let oldestKey = null;
  for (const key in portStats) {
    if (portStats[key].lastActive < oldestTime) {
      oldestTime = portStats[key].lastActive;
      oldestKey = key;
    }
  }
  if (oldestKey !== null) {
    delete portStats[oldestKey];
  }
}
function cleanupStaleEntries(now) {
  const stalePids = [];
  for (const pid in processStats) {
    if (now - processStats[pid].lastActive > STALE_THRESHOLD_MS && processStats[pid].uploadRate === 0 && processStats[pid].downloadRate === 0) {
      stalePids.push(pid);
    }
  }
  for (const pid of stalePids) {
    if (processStats[pid] && processStats[pid].ports) {
      for (const key in processStats[pid].ports) {
        delete portStats[key];
      }
    }
    delete processStats[pid];
  }
  const stalePortKeys = [];
  for (const key in portStats) {
    if (now - portStats[key].lastActive > STALE_THRESHOLD_MS && portStats[key].uploadRate === 0 && portStats[key].downloadRate === 0) {
      stalePortKeys.push(key);
    }
  }
  for (const key of stalePortKeys) {
    delete portStats[key];
  }
  statsResultDirty = true;
}
function getStats() {
  if (!statsResultDirty && cachedStatsResult) {
    return cachedStatsResult;
  }
  const processes = [];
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
    });
  }
  const ports = [];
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
    });
  }
  let totalUpload = 0;
  let totalDownload = 0;
  let uploadRate = 0;
  let downloadRate = 0;
  for (const p of processes) {
    totalUpload += p.uploadTotal;
    totalDownload += p.downloadTotal;
    uploadRate += p.uploadRate;
    downloadRate += p.downloadRate;
  }
  cachedStatsResult = {
    processes,
    ports,
    summary: { totalUpload, totalDownload, uploadRate, downloadRate }
  };
  statsResultDirty = false;
  return cachedStatsResult;
}
function getHistory() {
  return history;
}
function reset() {
  processStats = {};
  portStats = {};
  currentWindowUpload = 0;
  currentWindowDownload = 0;
  currentWindowProcessUpload = {};
  currentWindowProcessDownload = {};
  currentWindowPortUpload = {};
  currentWindowPortDownload = {};
  lastWindowTime = Date.now();
  lastCleanupTime = Date.now();
  history = [];
  cachedStatsResult = null;
  statsResultDirty = true;
  lastAlertTimes = {};
  tokenBuckets = {};
  bandwidthLimits = {};
  processAlertConfigs = {};
  stopTokenRefill();
}
function exportCSV(stats, filePath) {
  try {
    const lines = [];
    lines.push("Process Statistics");
    lines.push("PID,Name,Upload Rate (B/s),Download Rate (B/s),Upload Total (B),Download Total (B)");
    for (const p of stats.processes) {
      lines.push(`${p.pid},"${p.name}",${p.uploadRate},${p.downloadRate},${p.uploadTotal},${p.downloadTotal}`);
    }
    lines.push("");
    lines.push("Port Statistics");
    lines.push("Port,Protocol,Process,Upload Total (B),Download Total (B)");
    for (const p of stats.ports) {
      lines.push(`${p.port},${p.protocol},"${p.process}",${p.uploadTotal},${p.downloadTotal}`);
    }
    lines.push("");
    lines.push("Summary");
    lines.push(`Total Upload (B),Total Download (B),Upload Rate (B/s),Download Rate (B/s)`);
    lines.push(`${stats.summary.totalUpload},${stats.summary.totalDownload},${stats.summary.uploadRate},${stats.summary.downloadRate}`);
    fs.writeFileSync(filePath, lines.join("\n"), "utf-8");
    return { success: true, filePath };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
function exportJSON(stats, filePath) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(stats, null, 2), "utf-8");
    return { success: true, filePath };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
const __filename$1 = url.fileURLToPath(typeof document === "undefined" ? require("url").pathToFileURL(__filename).href : _documentCurrentScript && _documentCurrentScript.tagName.toUpperCase() === "SCRIPT" && _documentCurrentScript.src || new URL("index.js", document.baseURI).href);
const __dirname$1 = path.dirname(__filename$1);
let mainWindow = null;
let statsInterval = null;
let refreshInterval = null;
let isCapturing = false;
function stopAllIntervals() {
  if (statsInterval) {
    clearInterval(statsInterval);
    statsInterval = null;
  }
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }
}
function formatBytes(bytes) {
  if (bytes < 1024)
    return bytes.toFixed(0) + " B/s";
  if (bytes < 1048576)
    return (bytes / 1024).toFixed(1) + " KB/s";
  if (bytes < 1073741824)
    return (bytes / 1048576).toFixed(2) + " MB/s";
  return (bytes / 1073741824).toFixed(2) + " GB/s";
}
function showAlertNotification(alert) {
  const typeText = {
    upload: "上传速率",
    download: "下载速率",
    total: "总速率"
  };
  const title = `流量告警 - ${alert.processName}`;
  const body = `${typeText[alert.alertType]} (${formatBytes(alert.currentRate)}) 超过阈值 (${formatBytes(alert.threshold)})`;
  if (electron.Notification.isSupported()) {
    const notification = new electron.Notification({
      title,
      body,
      silent: false
    });
    notification.show();
  }
}
function createWindow() {
  mainWindow = new electron.BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname$1, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname$1, "../renderer/index.html"));
  }
  mainWindow.on("closed", () => {
    if (isCapturing) {
      stopCapture();
      stopAllIntervals();
      isCapturing = false;
    }
    mainWindow = null;
  });
}
electron.ipcMain.handle("start-capture", async (event, deviceIndex) => {
  try {
    if (isCapturing) {
      stopCapture();
      stopAllIntervals();
    }
    reset();
    refreshProcessMap();
    setAlertCallback((alert) => {
      showAlertNotification(alert);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("traffic-alert", alert);
      }
    });
    startCapture(deviceIndex, (packet) => {
      updatePacket(packet);
    });
    isCapturing = true;
    statsInterval = setInterval(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        const currentStats = getStats();
        const currentHistory = getHistory();
        mainWindow.webContents.send("traffic-update", { stats: currentStats, history: currentHistory });
      }
    }, 1e3);
    refreshInterval = setInterval(() => {
      refreshProcessMap();
    }, 1e4);
    return { success: true };
  } catch (e) {
    isCapturing = false;
    stopAllIntervals();
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("stop-capture", async () => {
  try {
    stopCapture();
    stopAllIntervals();
    isCapturing = false;
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("get-devices", async () => {
  try {
    const devices = listDevices();
    return { success: true, devices };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("get-traffic-data", async () => {
  try {
    return { success: true, stats: getStats(), history: getHistory() };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("export-report", async (event, format, filePath) => {
  try {
    const currentStats = getStats();
    if (format === "csv") {
      return exportCSV(currentStats, filePath);
    } else if (format === "json") {
      return exportJSON(currentStats, filePath);
    }
    return { success: false, error: "Unsupported format" };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("set-global-alert-config", async (event, config) => {
  try {
    setGlobalAlertConfig(config);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("get-global-alert-config", async () => {
  try {
    const config = getGlobalAlertConfig();
    return { success: true, config };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("set-process-alert-config", async (event, pid, config) => {
  try {
    setProcessAlertConfig(pid, config);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("remove-process-alert-config", async (event, pid) => {
  try {
    removeProcessAlertConfig(pid);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("get-process-alert-configs", async () => {
  try {
    const configs = getProcessAlertConfigs();
    return { success: true, configs };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("set-bandwidth-limit", async (event, pid, config) => {
  try {
    setBandwidthLimit(pid, config);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("remove-bandwidth-limit", async (event, pid) => {
  try {
    removeBandwidthLimit(pid);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.ipcMain.handle("get-bandwidth-limits", async () => {
  try {
    const limits = getBandwidthLimits();
    return { success: true, limits };
  } catch (e) {
    return { success: false, error: e.message };
  }
});
electron.app.on("before-quit", () => {
  if (isCapturing) {
    stopCapture();
    stopAllIntervals();
    isCapturing = false;
  }
});
electron.app.whenReady().then(() => {
  createWindow();
  electron.app.on("activate", () => {
    if (electron.BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});
electron.app.on("window-all-closed", () => {
  if (isCapturing) {
    stopCapture();
    stopAllIntervals();
    isCapturing = false;
  }
  if (process.platform !== "darwin") {
    electron.app.quit();
  }
});
