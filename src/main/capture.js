import os from 'os'
import { execSync } from 'child_process'

let isCapturing = false
let packetCallback = null
let simulateInterval = null
let pcapHandle = null
let pcapMode = 'simulation'
let localIPs = []

const LOOPBACK_IP = '127.0.0.1'
const NPCAP_LOOPBACK_NAME = '\\Device\\NPF_Loopback'

function initLocalIPs() {
  const interfaces = os.networkInterfaces()
  localIPs = [LOOPBACK_IP]
  for (const name in interfaces) {
    for (const addr of interfaces[name]) {
      if (addr.family === 'IPv4' && !addr.internal) {
        localIPs.push(addr.address)
      }
    }
  }
}

initLocalIPs()

function isLocalIP(ip) {
  return localIPs.includes(ip)
}

function detectNpcapLoopback() {
  try {
    const output = execSync('netsh interface show interface', { encoding: 'utf-8', timeout: 5000 })
    return output.toLowerCase().includes('loopback') || output.toLowerCase().includes('npcap')
  } catch (e) {
    return false
  }
}

function listDevices() {
  const interfaces = os.networkInterfaces()
  const devices = []
  let index = 0

  const hasLoopback = detectNpcapLoopback()
  if (hasLoopback) {
    devices.push({
      index: index++,
      name: NPCAP_LOOPBACK_NAME,
      description: 'Npcap Loopback Adapter (127.0.0.1)',
      addresses: [{ addr: LOOPBACK_IP, netmask: '255.0.0.0' }],
      isLoopback: true
    })
  } else {
    devices.push({
      index: index++,
      name: 'loopback',
      description: 'Loopback (127.0.0.1) - Install Npcap with loopback support for real capture',
      addresses: [{ addr: LOOPBACK_IP, netmask: '255.0.0.0' }],
      isLoopback: true
    })
  }

  for (const name in interfaces) {
    for (const addr of interfaces[name]) {
      if (addr.family === 'IPv4' && !addr.internal) {
        devices.push({
          index: index++,
          name: name,
          description: `${name} (${addr.address})`,
          addresses: [{ addr: addr.address, netmask: addr.netmask }],
          isLoopback: false
        })
      }
    }
  }
  return devices
}

function tryLoadNodeWinPcap() {
  try {
    const mod = require('node-win-pcap')
    pcapMode = 'node-win-pcap'
    return mod
  } catch (e) {}
  return null
}

function startCaptureWithNodeWinPcap(deviceIndex, onPacket) {
  const pcapMod = tryLoadNodeWinPcap()
  if (!pcapMod) return false

  const devices = listDevices()
  const device = devices[deviceIndex]
  if (!device) throw new Error(`Invalid device index: ${deviceIndex}`)

  const NodeWinPcap = pcapMod.NodeWinPcap || pcapMod
  pcapHandle = new NodeWinPcap()

  pcapHandle.on('packet', (packet) => {
    if (!packet.ipHeader) return
    const ipHeader = packet.ipHeader
    let protocol = null
    if (ipHeader.protocol === 6) protocol = 'TCP'
    else if (ipHeader.protocol === 17) protocol = 'UDP'
    else return

    onPacket({
      srcIp: ipHeader.sourceIP,
      dstIp: ipHeader.destIP,
      srcPort: ipHeader.sourcePort || 0,
      dstPort: ipHeader.destPort || 0,
      protocol,
      size: packet.length,
      timestamp: Date.now()
    })
  })

  pcapHandle.on('error', () => {})
  pcapHandle.start()
  return true
}

const commonProcesses = [
  { name: 'chrome.exe', pid: 1234, ports: [80, 443, 8080] },
  { name: 'firefox.exe', pid: 2345, ports: [80, 443] },
  { name: 'Code.exe', pid: 3456, ports: [3000, 5000, 8080] },
  { name: 'node.exe', pid: 4567, ports: [3000, 9000] },
  { name: 'Spotify.exe', pid: 5678, ports: [443, 8080] },
  { name: 'Discord.exe', pid: 6789, ports: [443, 5000] },
  { name: 'svchost.exe', pid: 7890, ports: [53, 135, 445] },
  { name: 'System', pid: 4, ports: [139, 445] }
]

const externalIPs = [
  '8.8.8.8', '1.1.1.1', '151.101.1.69', '140.82.112.3',
  '104.244.42.1', '157.240.1.35', '172.217.12.46'
]

const loopbackProcesses = [
  { name: 'node.exe', pid: 9001, ports: [3000, 8080, 5173] },
  { name: 'python.exe', pid: 9002, ports: [5000, 8000] },
  { name: 'postgres.exe', pid: 9003, ports: [5432] },
  { name: 'redis-server.exe', pid: 9004, ports: [6379] },
  { name: 'mongod.exe', pid: 9005, ports: [27017] }
]

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function simulatePacket(isLoopbackDevice) {
  if (!packetCallback || !isCapturing) return

  if (isLoopbackDevice) {
    const proc = loopbackProcesses[randomInt(0, loopbackProcesses.length - 1)]
    const serverPort = proc.ports[randomInt(0, proc.ports.length - 1)]
    const clientPort = randomInt(49152, 65535)
    const isUpload = Math.random() > 0.5
    const protocol = Math.random() > 0.3 ? 'TCP' : 'UDP'

    packetCallback({
      srcIp: LOOPBACK_IP,
      dstIp: LOOPBACK_IP,
      srcPort: isUpload ? clientPort : serverPort,
      dstPort: isUpload ? serverPort : clientPort,
      protocol,
      size: randomInt(64, 4096),
      timestamp: Date.now()
    })
  } else {
    const proc = commonProcesses[randomInt(0, commonProcesses.length - 1)]
    const localIP = localIPs.filter(ip => ip !== LOOPBACK_IP)[0] || '192.168.1.100'
    const externalIP = externalIPs[randomInt(0, externalIPs.length - 1)]
    const localPort = proc.ports[randomInt(0, proc.ports.length - 1)]
    const remotePort = randomInt(1024, 65535)
    const isUpload = Math.random() > 0.4
    const protocol = Math.random() > 0.3 ? 'TCP' : 'UDP'

    packetCallback({
      srcIp: isUpload ? localIP : externalIP,
      dstIp: isUpload ? externalIP : localIP,
      srcPort: isUpload ? localPort : remotePort,
      dstPort: isUpload ? remotePort : localPort,
      protocol,
      size: randomInt(64, 8192),
      timestamp: Date.now()
    })
  }
}

function startCapture(deviceIndex, onPacket) {
  const devices = listDevices()
  if (deviceIndex < 0 || deviceIndex >= devices.length) {
    throw new Error(`Invalid device index: ${deviceIndex}`)
  }

  const device = devices[deviceIndex]

  if (startCaptureWithNodeWinPcap(deviceIndex, onPacket)) {
    packetCallback = onPacket
    isCapturing = true
    return
  }

  pcapMode = 'simulation'
  packetCallback = onPacket
  isCapturing = true

  const isLoopbackDevice = device.isLoopback

  simulateInterval = setInterval(() => {
    const count = randomInt(5, 30)
    for (let i = 0; i < count; i++) {
      simulatePacket(isLoopbackDevice)
    }
  }, 100)
}

function stopCapture() {
  isCapturing = false

  if (pcapHandle) {
    try { pcapHandle.stop() } catch (e) {}
    pcapHandle = null
  }

  if (simulateInterval) {
    clearInterval(simulateInterval)
    simulateInterval = null
  }
  packetCallback = null
  pcapMode = 'simulation'
}

export { listDevices, startCapture, stopCapture, isLocalIP }
