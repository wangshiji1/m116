<template>
  <div class="export-container">
    <div class="card">
      <h3>Export Traffic Statistics</h3>
      <div class="export-summary">
        <p>Processes: {{ data.processes.length }}</p>
        <p>Ports: {{ data.ports.length }}</p>
        <p>Total Upload: {{ formatBytes(data.summary.totalUpload) }}</p>
        <p>Total Download: {{ formatBytes(data.summary.totalDownload) }}</p>
      </div>
      <div class="form-group">
        <label>Format</label>
        <div class="radio-group">
          <label>
            <input type="radio" v-model="format" value="csv">
            CSV
          </label>
          <label>
            <input type="radio" v-model="format" value="json">
            JSON
          </label>
        </div>
      </div>
      <div class="form-group">
        <label>File Path</label>
        <input type="text" v-model="filePath" placeholder="Enter file path...">
      </div>
      <button class="btn btn-primary" @click="doExport" :disabled="exporting || !filePath">
        {{ exporting ? 'Exporting...' : 'Export' }}
      </button>
      <div v-if="message" class="message" :class="messageType">
        {{ message }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  data: { type: Object, default: () => ({ processes: [], ports: [], summary: {} }) }
})

const format = ref('csv')
const filePath = ref('')
const exporting = ref(false)
const message = ref('')
const messageType = ref('success')

const defaultPath = computed(() => {
  const desktopPath = 'C:\\Users\\' + (process.env.USERNAME || 'Public') + '\\Desktop'
  const timestamp = new Date().toISOString().slice(0, 10)
  return `${desktopPath}\\traffic-report-${timestamp}.${format.value}`
})

const formatBytes = (bytes) => {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2) + ' ' + units[i]
}

const doExport = async () => {
  exporting.value = true
  message.value = ''
  try {
    const result = await window.api.exportReport(format.value, filePath.value)
    if (result.success) {
      message.value = 'Export successful! File saved to: ' + result.filePath
      messageType.value = 'success'
    } else {
      message.value = 'Export failed: ' + (result.error || 'Unknown error')
      messageType.value = 'error'
    }
  } catch (e) {
    message.value = 'Export failed: ' + e.message
    messageType.value = 'error'
  }
  exporting.value = false
}

watch(format, () => {
  if (filePath.value) {
    filePath.value = filePath.value.replace(/\.[^.]+$/, '.' + format.value)
  }
})

watch(defaultPath, (newPath) => {
  if (!filePath.value) filePath.value = newPath
}, { immediate: true })
</script>

<style scoped>
.export-container {
  max-width: 600px;
}

.export-container h3 {
  margin-bottom: 16px;
}

.export-summary {
  padding: 12px;
  background: var(--bg-secondary);
  border-radius: 6px;
  margin-bottom: 16px;
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.export-summary p {
  margin: 4px 0;
}

.form-group {
  margin-bottom: 16px;
}

.form-group label {
  display: block;
  margin-bottom: 6px;
  color: var(--text-secondary);
  font-size: .85rem;
}

.form-group input[type="text"] {
  width: 100%;
  padding: 8px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
}

.form-group input[type="text"]:focus {
  outline: none;
  border-color: var(--accent);
}

.radio-group {
  display: flex;
  gap: 16px;
}

.radio-group label {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 0.9rem;
  color: var(--text-primary);
}

.radio-group input[type="radio"] {
  accent-color: var(--accent);
}

.message {
  padding: 8px 12px;
  border-radius: 4px;
  margin-top: 12px;
  font-size: 0.9rem;
}

.message.success {
  background: rgba(63, 185, 80, 0.15);
  color: var(--accent-green);
}

.message.error {
  background: rgba(248, 81, 73, 0.15);
  color: var(--accent-red);
}
</style>
