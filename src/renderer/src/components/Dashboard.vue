<template>
  <div class="dashboard">
    <div class="dashboard-grid">
      <div class="card summary-card card-green">
        <div class="value">{{ formatRate(trafficData.uploadRate || 0) }}</div>
        <div class="label">Upload Rate</div>
      </div>
      <div class="card summary-card card-blue">
        <div class="value">{{ formatRate(trafficData.downloadRate || 0) }}</div>
        <div class="label">Download Rate</div>
      </div>
      <div class="card summary-card card-orange">
        <div class="value">{{ formatBytes(trafficData.uploadTotal || 0) }}</div>
        <div class="label">Total Upload</div>
      </div>
      <div class="card summary-card card-red">
        <div class="value">{{ formatBytes(trafficData.downloadTotal || 0) }}</div>
        <div class="label">Total Download</div>
      </div>
    </div>
    <TrafficChart :history="history" />
    <div class="top-processes">
      <h3>Top 5 Processes by Traffic</h3>
      <table>
        <thead>
          <tr>
            <th>Process</th>
            <th>Upload</th>
            <th>Download</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in topProcesses" :key="p.pid">
            <td>{{ p.name }}</td>
            <td>{{ formatBytes(p.uploadTotal) }}</td>
            <td>{{ formatBytes(p.downloadTotal) }}</td>
            <td>{{ formatBytes(p.uploadTotal + p.downloadTotal) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import TrafficChart from './TrafficChart.vue'

const props = defineProps({
  trafficData: Object,
  history: Array
})

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1073741824) return (bytes / 1048576).toFixed(1) + ' MB'
  return (bytes / 1073741824).toFixed(2) + ' GB'
}

function formatRate(bytes) {
  return formatBytes(bytes) + '/s'
}

const topProcesses = computed(() => {
  const procs = [...(props.trafficData.processes || [])]
  procs.sort((a, b) => (b.uploadTotal + b.downloadTotal) - (a.uploadTotal + a.downloadTotal))
  return procs.slice(0, 5)
})
</script>

<style scoped>
.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}

.summary-card .value {
  font-size: 1.5rem;
  font-weight: 700;
  margin-bottom: 4px;
}

.summary-card .label {
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.card-green .value {
  color: var(--accent-green);
}

.card-blue .value {
  color: var(--accent);
}

.card-orange .value {
  color: var(--accent-orange);
}

.card-red .value {
  color: var(--accent-red);
}

.top-processes {
  margin-top: 20px;
}

.top-processes h3 {
  margin-bottom: 12px;
  font-size: 1rem;
  color: var(--text-secondary);
}
</style>
