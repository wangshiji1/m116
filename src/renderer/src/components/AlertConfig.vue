<template>
  <div class="alert-config">
    <div class="card" style="margin-bottom: 20px;">
      <h3>全局告警阈值</h3>
      <div class="form-group">
        <label class="switch-label">
          <input type="checkbox" v-model="globalConfig.enabled">
          <span>启用全局告警</span>
        </label>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>上传阈值 (KB/s)</label>
          <input type="number" v-model.number="uploadThresholdKB" :disabled="!globalConfig.enabled">
        </div>
        <div class="form-group">
          <label>下载阈值 (KB/s)</label>
          <input type="number" v-model.number="downloadThresholdKB" :disabled="!globalConfig.enabled">
        </div>
        <div class="form-group">
          <label>总阈值 (KB/s)</label>
          <input type="number" v-model.number="totalThresholdKB" :disabled="!globalConfig.enabled">
        </div>
      </div>
      <button class="btn btn-primary" @click="saveGlobalConfig" :disabled="!globalConfig.enabled">保存全局配置</button>
    </div>

    <div class="card">
      <h3>进程告警配置</h3>
      <div class="process-select">
        <select v-model="selectedProcess">
          <option value="">选择进程...</option>
          <option v-for="p in processes" :key="p.pid" :value="p.pid">
            {{ p.name }} (PID: {{ p.pid }})
          </option>
        </select>
      </div>

      <div v-if="selectedProcess" class="process-config">
        <div class="form-group">
          <label class="switch-label">
            <input type="checkbox" v-model="processConfig.enabled">
            <span>启用独立告警</span>
          </label>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>上传阈值 (KB/s)</label>
            <input type="number" v-model.number="procUploadKB" :disabled="!processConfig.enabled" min="0">
          </div>
          <div class="form-group">
            <label>下载阈值 (KB/s)</label>
            <input type="number" v-model.number="procDownloadKB" :disabled="!processConfig.enabled" min="0">
          </div>
          <div class="form-group">
            <label>总阈值 (KB/s)</label>
            <input type="number" v-model.number="procTotalKB" :disabled="!processConfig.enabled" min="0">
          </div>
        </div>
        <div class="btn-group">
          <button class="btn btn-primary" @click="saveProcessConfig" :disabled="!processConfig.enabled">保存</button>
          <button class="btn btn-secondary" @click="removeProcessConfig">移除</button>
        </div>
      </div>

      <div class="alert-list">
        <h4>已配置的进程告警</h4>
        <div v-if="Object.keys(configuredProcesses).length === 0" class="empty-state">暂无配置</div>
        <div v-for="(config, pid) in configuredProcesses" :key="pid" class="alert-item">
          <span class="process-name">{{ config.processName || 'PID: ' + pid }}</span>
          <span class="threshold-info">
            ↑{{ formatRate(config.uploadThreshold) }} / ↓{{ formatRate(config.downloadThreshold) }}
          </span>
          <button class="btn-small btn-secondary" @click="editProcessConfig(pid, config)">编辑</button>
          <button class="btn-small btn-danger" @click="removeProcessAlertConfig(pid)">删除</button>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top: 20px;">
      <h3>最近告警</h3>
      <div v-if="recentAlerts.length === 0" class="empty-state">暂无告警</div>
      <div v-for="(alert, index) in recentAlerts" :key="index" class="alert-item alert-item-danger">
        <span class="alert-time">{{ formatTime(alert.timestamp) }}</span>
        <span class="process-name">{{ alert.processName }}</span>
        <span class="alert-type">{{ getAlertTypeText(alert.alertType) }}</span>
        <span class="threshold-info">{{ formatRate(alert.currentRate) }} / {{ formatRate(alert.threshold) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'

const props = defineProps({
  processes: { type: Array, default: () => [] }
})

const emit = defineEmits(['alert'])

const globalConfig = ref({
  enabled: true,
  uploadThreshold: 1024 * 1024,
  downloadThreshold: 1024 * 1024,
  totalThreshold: 1536 * 1024
})

const selectedProcess = ref('')
const processConfig = ref({
  enabled: false,
  uploadThreshold: 0,
  downloadThreshold: 0,
  totalThreshold: 0,
  processName: ''
})

const configuredProcesses = ref({})
const recentAlerts = ref([])
const MAX_RECENT_ALERTS = 20

let unsubscribeAlert = null

const uploadThresholdKB = computed({
  get: () => Math.round(globalConfig.value.uploadThreshold / 1024),
  set: (v) => { globalConfig.value.uploadThreshold = v * 1024 }
})

const downloadThresholdKB = computed({
  get: () => Math.round(globalConfig.value.downloadThreshold / 1024),
  set: (v) => { globalConfig.value.downloadThreshold = v * 1024 }
})

const totalThresholdKB = computed({
  get: () => Math.round(globalConfig.value.totalThreshold / 1024),
  set: (v) => { globalConfig.value.totalThreshold = v * 1024 }
})

const procUploadKB = computed({
  get: () => Math.round(processConfig.value.uploadThreshold / 1024),
  set: (v) => { processConfig.value.uploadThreshold = v * 1024 }
})

const procDownloadKB = computed({
  get: () => Math.round(processConfig.value.downloadThreshold / 1024),
  set: (v) => { processConfig.value.downloadThreshold = v * 1024 }
})

const procTotalKB = computed({
  get: () => Math.round(processConfig.value.totalThreshold / 1024),
  set: (v) => { processConfig.value.totalThreshold = v * 1024 }
})

function formatRate(bytes) {
  if (!bytes || bytes <= 0) return '∞'
  if (bytes < 1024) return bytes.toFixed(0) + ' B/s'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB/s'
  return (bytes / 1048576).toFixed(2) + ' MB/s'
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString()
}

function getAlertTypeText(type) {
  const map = { upload: '上传', download: '下载', total: '总计' }
  return map[type] || type
}

async function saveGlobalConfig() {
  await window.api.setGlobalAlertConfig(globalConfig.value)
}

function editProcessConfig(pid, config) {
  selectedProcess.value = parseInt(pid)
  processConfig.value = { ...config }
  const proc = props.processes.find(p => p.pid === parseInt(pid))
  if (proc) processConfig.value.processName = proc.name
}

async function saveProcessConfig() {
  if (!selectedProcess.value) return
  const proc = props.processes.find(p => p.pid === selectedProcess.value)
  if (proc) processConfig.value.processName = proc.name
  await window.api.setProcessAlertConfig(selectedProcess.value, processConfig.value)
  await loadConfiguredProcesses()
}

async function removeProcessConfig() {
  if (!selectedProcess.value) return
  await window.api.removeProcessAlertConfig(selectedProcess.value)
  await loadConfiguredProcesses()
  processConfig.value = { enabled: false, uploadThreshold: 0, downloadThreshold: 0, totalThreshold: 0, processName: '' }
}

async function removeProcessAlertConfig(pid) {
  await window.api.removeProcessAlertConfig(pid)
  await loadConfiguredProcesses()
}

async function loadConfiguredProcesses() {
  const result = await window.api.getProcessAlertConfigs()
  if (result.success) configuredProcesses.value = result.configs
}

watch(selectedProcess, (newPid) => {
  if (!newPid) {
    processConfig.value = { enabled: false, uploadThreshold: 0, downloadThreshold: 0, totalThreshold: 0, processName: '' }
    return
  }
  const existing = configuredProcesses.value[newPid]
  if (existing) {
    processConfig.value = { ...existing }
  } else {
    const proc = props.processes.find(p => p.pid === newPid)
    processConfig.value = {
      enabled: true,
      uploadThreshold: 512 * 1024,
      downloadThreshold: 512 * 1024,
      totalThreshold: 768 * 1024,
      processName: proc?.name || ''
    }
  }
})

onMounted(async () => {
  const globalResult = await window.api.getGlobalAlertConfig()
  if (globalResult.success) globalConfig.value = globalResult.config
  await loadConfiguredProcesses()
  unsubscribeAlert = window.api.onTrafficAlert((alert) => {
    recentAlerts.value.unshift(alert)
    if (recentAlerts.value.length > MAX_RECENT_ALERTS) recentAlerts.value.pop()
    emit('alert', alert)
  })
})

onUnmounted(() => {
  if (unsubscribeAlert) unsubscribeAlert()
})
</script>

<style scoped>
.alert-config {
  max-width: 900px;
}

.form-row {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}

.form-row .form-group {
  flex: 1;
  min-width: 140px;
}

.form-group input[type="number"] {
  width: 100%;
  padding: 6px 10px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 4px;
  color: var(--text-primary);
}

.switch-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.switch-label input[type="checkbox"] {
  width: auto;
  accent-color: var(--accent);
}

.process-select select {
  width: 100%;
  padding: 8px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  margin-bottom: 16px;
}

.process-config {
  padding: 16px;
  background: var(--bg-secondary);
  border-radius: 8px;
  margin-bottom: 16px;
}

.btn-group {
  display: flex;
  gap: 12px;
  margin-top: 12px;
}

.btn-small {
  padding: 4px 10px;
  font-size: 0.8rem;
}

.btn-danger {
  background: var(--accent-red);
  border-color: var(--accent-red);
  color: white;
}

.alert-list {
  margin-top: 20px;
  border-top: 1px solid var(--border);
  padding-top: 16px;
}

.alert-list h4 {
  margin-bottom: 12px;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.alert-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: var(--bg-card);
  border-radius: 6px;
  margin-bottom: 8px;
}

.alert-item-danger {
  background: rgba(248, 81, 73, 0.1);
  border-left: 3px solid var(--accent-red);
}

.alert-item .process-name {
  flex: 1;
  font-weight: 500;
}

.alert-item .threshold-info {
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.alert-item .alert-time {
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.alert-item .alert-type {
  padding: 2px 8px;
  background: var(--accent-red);
  color: white;
  border-radius: 4px;
  font-size: 0.75rem;
}

.empty-state {
  padding: 24px;
  text-align: center;
  color: var(--text-secondary);
  font-style: italic;
}
</style>
