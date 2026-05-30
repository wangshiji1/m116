<template>
  <div class="app-layout">
    <header class="app-header">
      <h1 class="app-title">NetFlow Monitor</h1>
      <select v-model="selectedDevice" class="device-select">
        <option v-for="(device, index) in devices" :key="index" :value="index">
          {{ device.description || device.name || `Device ${index}` }}
        </option>
      </select>
      <button class="capture-btn" @click="toggleCapture">
        <span class="status-dot" :class="{ active: isCapturing }"></span>
        {{ isCapturing ? 'Stop Capture' : 'Start Capture' }}
      </button>
    </header>
    <div class="app-body">
      <aside class="app-sidebar">
        <div
          v-for="tab in tabs"
          :key="tab.key"
          class="nav-item"
          :class="{ active: activeTab === tab.key }"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </div>
      </aside>
      <main class="app-content">
        <Dashboard v-if="activeTab === 'dashboard'" :trafficData="trafficData.summary" :history="history" />
        <ProcessTable v-else-if="activeTab === 'processes'" :trafficData="trafficData" />
        <PortSummary v-else-if="activeTab === 'ports'" :ports="trafficData.ports" />
        <AlertConfig v-else-if="activeTab === 'alerts'" :processes="trafficData.processes" @alert="onAlert" />
        <BandwidthLimit v-else-if="activeTab === 'limits'" :processes="trafficData.processes" />
        <ExportDialog v-else-if="activeTab === 'export'" :data="trafficData" />
      </main>
    </div>

    <div class="alert-toast-container">
      <transition-group name="fade">
        <div v-for="(toast, index) in alertToasts" :key="toast.id" class="alert-toast">
          <div class="toast-header">
            <span class="toast-icon">⚠️</span>
            <span class="toast-title">{{ toast.processName }}</span>
            <button class="toast-close" @click="removeToast(index)">×</button>
          </div>
          <div class="toast-body">
            {{ getAlertTypeText(toast.alertType) }} 超过阈值
            <br>
            <span class="toast-rate">当前: {{ formatRate(toast.currentRate) }} / 阈值: {{ formatRate(toast.threshold) }}</span>
          </div>
        </div>
      </transition-group>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import Dashboard from './components/Dashboard.vue'
import ProcessTable from './components/ProcessTable.vue'
import PortSummary from './components/PortSummary.vue'
import AlertConfig from './components/AlertConfig.vue'
import BandwidthLimit from './components/BandwidthLimit.vue'
import ExportDialog from './components/ExportDialog.vue'
import useTraffic from './composables/useTraffic'

const activeTab = ref('dashboard')
const selectedDevice = ref(0)
const devices = ref([])
const isCapturing = ref(false)
const alertToasts = ref([])
let toastId = 0

const { trafficData, history, updateData } = useTraffic()

let unsubscribeTraffic = null
let unsubscribeAlert = null

const tabs = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'processes', label: 'Processes' },
  { key: 'ports', label: 'Ports' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'limits', label: 'Limits' },
  { key: 'export', label: 'Export' }
]

const toggleCapture = async () => {
  if (isCapturing.value) {
    await window.api.stopCapture()
    isCapturing.value = false
  } else {
    const result = await window.api.startCapture(selectedDevice.value)
    if (result.success) {
      isCapturing.value = true
    }
  }
}

const getAlertTypeText = (type) => {
  const map = { upload: '上传速率', download: '下载速率', total: '总速率' }
  return map[type] || type
}

const formatRate = (bytes) => {
  if (!bytes) return '0 B/s'
  if (bytes < 1024) return bytes.toFixed(0) + ' B/s'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB/s'
  return (bytes / 1048576).toFixed(2) + ' MB/s'
}

const onAlert = (alert) => {
  addAlertToast(alert)
}

const addAlertToast = (alert) => {
  const id = ++toastId
  alertToasts.value.unshift({ ...alert, id })
  setTimeout(() => {
    const index = alertToasts.value.findIndex(t => t.id === id)
    if (index >= 0) {
      alertToasts.value.splice(index, 1)
    }
  }, 5000)
}

const removeToast = (index) => {
  alertToasts.value.splice(index, 1)
}

onMounted(async () => {
  const result = await window.api.getDevices()
  if (result.success) {
    devices.value = result.devices
  }
  unsubscribeTraffic = window.api.onTrafficUpdate((data) => {
    updateData(data)
  })
  unsubscribeAlert = window.api.onTrafficAlert((alert) => {
    addAlertToast(alert)
  })
})

onUnmounted(() => {
  if (unsubscribeTraffic) {
    unsubscribeTraffic()
    unsubscribeTraffic = null
  }
  if (unsubscribeAlert) {
    unsubscribeAlert()
    unsubscribeAlert = null
  }
})
</script>

<style scoped>
.app-layout {
  display: grid;
  grid-template-rows: 56px 1fr;
  height: 100vh;
  position: relative;
}

.app-header {
  display: flex;
  align-items: center;
  padding: 0 20px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
  gap: 16px;
}

.app-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.device-select {
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text-primary);
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 13px;
  min-width: 180px;
}

.capture-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--bg-card);
  color: var(--text-primary);
  cursor: pointer;
  font-size: 13px;
  transition: background 0.2s;
}

.capture-btn:hover {
  background: var(--bg-secondary);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #888;
  transition: background 0.2s;
}

.status-dot.active {
  background: #4caf50;
}

.app-body {
  display: flex;
  overflow: hidden;
}

.app-sidebar {
  width: 200px;
  background: var(--bg-secondary);
  border-right: 1px solid var(--border);
  padding: 12px 0;
  flex-shrink: 0;
}

.nav-item {
  padding: 10px 20px;
  cursor: pointer;
  transition: background 0.2s, border-left-color 0.2s;
  border-left: 3px solid transparent;
  color: var(--text-secondary);
  font-size: 14px;
}

.nav-item:hover {
  background: var(--bg-card);
}

.nav-item.active {
  border-left-color: var(--accent);
  color: var(--accent);
  background: rgba(88, 166, 255, 0.1);
}

.app-content {
  flex: 1;
  padding: 20px;
  overflow-y: auto;
}

.alert-toast-container {
  position: fixed;
  top: 70px;
  right: 20px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 380px;
}

.alert-toast {
  background: var(--bg-card);
  border: 1px solid var(--accent-red);
  border-left: 4px solid var(--accent-red);
  border-radius: 8px;
  padding: 12px 16px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
  animation: slideIn 0.3s ease;
}

.toast-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.toast-icon {
  font-size: 16px;
}

.toast-title {
  flex: 1;
  font-weight: 600;
  color: var(--accent-red);
  font-size: 14px;
}

.toast-close {
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
  line-height: 1;
  padding: 0;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.toast-close:hover {
  color: var(--text-primary);
}

.toast-body {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.toast-rate {
  color: var(--text-primary);
  font-family: monospace;
  font-size: 12px;
}

.fade-enter-active,
.fade-leave-active {
  transition: all 0.3s ease;
}

.fade-enter-from {
  opacity: 0;
  transform: translateX(100px);
}

.fade-leave-to {
  opacity: 0;
  transform: translateX(100px);
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateX(100px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
</style>
