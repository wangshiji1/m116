<template>
  <div class="bandwidth-limit">
    <div class="card">
      <h3>进程网速限制</h3>
      <div class="info-note">
        <span class="note-icon">ℹ️</span>
        <p>对指定进程设置上传/下载速率上限，超出的数据包将被丢弃。设置为 0 表示不限制。</p>
      </div>

      <div class="process-select">
        <select v-model="selectedProcess">
          <option value="">选择要限制的进程...</option>
          <option v-for="p in processes" :key="p.pid" :value="p.pid">
            {{ p.name }} (PID: {{ p.pid }})
          </option>
        </select>
      </div>

      <div v-if="selectedProcess" class="limit-config">
        <div class="form-group">
          <label class="switch-label">
            <input type="checkbox" v-model="limitConfig.enabled">
            <span>启用速率限制</span>
          </label>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>上传限速 (KB/s)</label>
            <input type="number" v-model.number="uploadLimitKB" :disabled="!limitConfig.enabled" min="0" placeholder="0 = 不限制">
          </div>
          <div class="form-group">
            <label>下载限速 (KB/s)</label>
            <input type="number" v-model.number="downloadLimitKB" :disabled="!limitConfig.enabled" min="0" placeholder="0 = 不限制">
          </div>
        </div>
        <div class="btn-group">
          <button class="btn btn-primary" @click="saveLimit" :disabled="!limitConfig.enabled">应用限制</button>
          <button class="btn btn-secondary" @click="removeLimit">移除限制</button>
        </div>
      </div>

      <div class="limit-list">
        <h4>已配置的限速规则</h4>
        <div v-if="Object.keys(limits).length === 0" class="empty-state">暂无限制规则</div>
        <div v-for="(config, pid) in limits" :key="pid" class="limit-item">
          <div class="limit-item-header">
            <span class="process-name">{{ config.processName || 'PID: ' + pid }}</span>
            <span class="badge" :class="{ 'badge-active': config.enabled }">
              {{ config.enabled ? '已启用' : '已禁用' }}
            </span>
          </div>
          <div class="limit-item-info">
            <span class="limit-info">
              <span class="label">↑</span> {{ formatLimit(config.uploadLimit) }}
            </span>
            <span class="limit-info">
              <span class="label">↓</span> {{ formatLimit(config.downloadLimit) }}
            </span>
          </div>
          <div class="limit-item-actions">
            <button class="btn-small btn-secondary" @click="editLimit(pid, config)">编辑</button>
            <button class="btn-small btn-danger" @click="removeLimitRule(pid)">删除</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'

const props = defineProps({
  processes: { type: Array, default: () => [] }
})

const selectedProcess = ref('')
const limitConfig = ref({
  enabled: true,
  uploadLimit: 0,
  downloadLimit: 0,
  processName: ''
})

const limits = ref({})

const uploadLimitKB = computed({
  get: () => Math.round(limitConfig.value.uploadLimit / 1024),
  set: (v) => { limitConfig.value.uploadLimit = v * 1024 }
})

const downloadLimitKB = computed({
  get: () => Math.round(limitConfig.value.downloadLimit / 1024),
  set: (v) => { limitConfig.value.downloadLimit = v * 1024 }
})

function formatLimit(bytes) {
  if (!bytes || bytes <= 0) return '无限制'
  if (bytes < 1024) return bytes.toFixed(0) + ' B/s'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB/s'
  return (bytes / 1048576).toFixed(2) + ' MB/s'
}

function editLimit(pid, config) {
  selectedProcess.value = parseInt(pid)
  limitConfig.value = { ...config }
  const proc = props.processes.find(p => p.pid === parseInt(pid))
  if (proc) limitConfig.value.processName = proc.name
}

async function saveLimit() {
  if (!selectedProcess.value) return
  const proc = props.processes.find(p => p.pid === selectedProcess.value)
  if (proc) limitConfig.value.processName = proc.name
  await window.api.setBandwidthLimit(selectedProcess.value, limitConfig.value)
  await loadLimits()
}

async function removeLimit() {
  if (!selectedProcess.value) return
  await window.api.removeBandwidthLimit(selectedProcess.value)
  await loadLimits()
  limitConfig.value = { enabled: true, uploadLimit: 0, downloadLimit: 0, processName: '' }
}

async function removeLimitRule(pid) {
  await window.api.removeBandwidthLimit(pid)
  await loadLimits()
}

async function loadLimits() {
  const result = await window.api.getBandwidthLimits()
  if (result.success) {
    limits.value = result.limits
  }
}

watch(selectedProcess, (newPid) => {
  if (!newPid) {
    limitConfig.value = { enabled: true, uploadLimit: 0, downloadLimit: 0, processName: '' }
    return
  }
  const existing = limits.value[newPid]
  if (existing) {
    limitConfig.value = { ...existing }
  } else {
    const proc = props.processes.find(p => p.pid === newPid)
    limitConfig.value = {
      enabled: true,
      uploadLimit: 256 * 1024,
      downloadLimit: 512 * 1024,
      processName: proc?.name || ''
    }
  }
})

onMounted(async () => {
  await loadLimits()
})
</script>

<style scoped>
.bandwidth-limit {
  max-width: 800px;
}

.info-note {
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  background: rgba(88, 166, 255, 0.1);
  border: 1px solid rgba(88, 166, 255, 0.3);
  border-radius: 8px;
  margin-bottom: 20px;
}

.info-note p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.note-icon {
  font-size: 1.2rem;
}

.form-row {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}

.form-row .form-group {
  flex: 1;
  min-width: 180px;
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

.limit-config {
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

.limit-list {
  margin-top: 20px;
  border-top: 1px solid var(--border);
  padding-top: 16px;
}

.limit-list h4 {
  margin-bottom: 12px;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.limit-item {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  background: var(--bg-card);
  border-radius: 8px;
  margin-bottom: 8px;
  gap: 16px;
}

.limit-item-header {
  flex: 1;
}

.limit-item-header .process-name {
  font-weight: 500;
  margin-right: 12px;
}

.badge {
  padding: 2px 8px;
  background: var(--text-secondary);
  color: white;
  border-radius: 10px;
  font-size: 0.75rem;
}

.badge-active {
  background: var(--accent-green);
}

.limit-item-info {
  display: flex;
  gap: 24px;
  flex: 1;
}

.limit-info {
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.limit-info .label {
  margin-right: 4px;
  font-weight: bold;
  color: var(--accent);
}

.limit-item-actions {
  display: flex;
  gap: 8px;
}

.empty-state {
  padding: 24px;
  text-align: center;
  color: var(--text-secondary);
  font-style: italic;
}
</style>
