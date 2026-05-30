<template>
  <div class="port-summary">
    <div class="filter-bar">
      <button
        class="filter-btn"
        :class="{ active: protocolFilter === 'all' }"
        @click="protocolFilter = 'all'"
      >All</button>
      <button
        class="filter-btn"
        :class="{ active: protocolFilter === 'TCP' }"
        @click="protocolFilter = 'TCP'"
      >TCP</button>
      <button
        class="filter-btn"
        :class="{ active: protocolFilter === 'UDP' }"
        @click="protocolFilter = 'UDP'"
      >UDP</button>
    </div>
    <table>
      <thead>
        <tr>
          <th class="sortable" @click="toggleSort('port')">Port{{ sortIndicator('port') }}</th>
          <th class="sortable" @click="toggleSort('protocol')">Protocol{{ sortIndicator('protocol') }}</th>
          <th class="sortable" @click="toggleSort('process')">Process{{ sortIndicator('process') }}</th>
          <th class="sortable" @click="toggleSort('pid')">PID{{ sortIndicator('pid') }}</th>
          <th class="sortable" @click="toggleSort('uploadTotal')">Upload Total{{ sortIndicator('uploadTotal') }}</th>
          <th class="sortable" @click="toggleSort('downloadTotal')">Download Total{{ sortIndicator('downloadTotal') }}</th>
          <th class="sortable" @click="toggleSort('uploadRate')">Upload Rate{{ sortIndicator('uploadRate') }}</th>
          <th class="sortable" @click="toggleSort('downloadRate')">Download Rate{{ sortIndicator('downloadRate') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in sortedPorts" :key="p.port + '-' + p.protocol">
          <td>{{ p.port }}</td>
          <td>{{ p.protocol }}</td>
          <td>{{ p.process }}</td>
          <td>{{ p.pid }}</td>
          <td>{{ formatBytes(p.uploadTotal) }}</td>
          <td>{{ formatBytes(p.downloadTotal) }}</td>
          <td class="rate-up">{{ formatRate(p.uploadRate) }}</td>
          <td class="rate-down">{{ formatRate(p.downloadRate) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  ports: { type: Array, default: () => [] }
})

const protocolFilter = ref('all')
const sortField = ref('downloadTotal')
const sortOrder = ref('desc')

const toggleSort = (field) => {
  if (sortField.value === field) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortOrder.value = 'desc'
  }
}

const sortIndicator = (field) => {
  if (sortField.value !== field) return ''
  return sortOrder.value === 'asc' ? ' ▲' : ' ▼'
}

const formatBytes = (bytes) => {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2) + ' ' + units[i]
}

const formatRate = (rate) => {
  if (rate === 0) return '0 B/s'
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s']
  const i = Math.floor(Math.log(rate) / Math.log(1024))
  return (rate / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2) + ' ' + units[i]
}

const filteredPorts = computed(() => {
  if (protocolFilter.value === 'all') return props.ports
  return props.ports.filter(p => p.protocol === protocolFilter.value)
})

const sortedPorts = computed(() => {
  const list = [...filteredPorts.value]
  const field = sortField.value
  const order = sortOrder.value === 'asc' ? 1 : -1
  list.sort((a, b) => {
    const va = a[field]
    const vb = b[field]
    if (typeof va === 'string') return va.localeCompare(vb) * order
    return (va - vb) * order
  })
  return list
})
</script>

<style scoped>
.filter-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.filter-btn {
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 0.85rem;
}

.filter-btn.active {
  background: var(--accent);
  color: white;
  border-color: var(--accent);
}

.filter-btn:hover {
  border-color: var(--text-secondary);
}

th.sortable {
  cursor: pointer;
  user-select: none;
}

.rate-up {
  color: var(--accent-orange);
}

.rate-down {
  color: var(--accent-green);
}
</style>
