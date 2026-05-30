<template>
  <div class="process-table">
    <div class="search-bar">
      <input v-model="searchQuery" placeholder="Search process..." />
    </div>
    <table>
      <thead>
        <tr>
          <th></th>
          <th class="sortable" @click="toggleSort('name')">
            Process Name
            <span v-if="sortField === 'name'" class="sort-indicator">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
          </th>
          <th class="sortable" @click="toggleSort('pid')">
            PID
            <span v-if="sortField === 'pid'" class="sort-indicator">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
          </th>
          <th class="sortable" @click="toggleSort('uploadRate')">
            Upload Rate
            <span v-if="sortField === 'uploadRate'" class="sort-indicator">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
          </th>
          <th class="sortable" @click="toggleSort('downloadRate')">
            Download Rate
            <span v-if="sortField === 'downloadRate'" class="sort-indicator">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
          </th>
          <th class="sortable" @click="toggleSort('uploadTotal')">
            Upload Total
            <span v-if="sortField === 'uploadTotal'" class="sort-indicator">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
          </th>
          <th class="sortable" @click="toggleSort('downloadTotal')">
            Download Total
            <span v-if="sortField === 'downloadTotal'" class="sort-indicator">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
          </th>
          <th class="sortable" @click="toggleSort('portCount')">
            Ports
            <span v-if="sortField === 'portCount'" class="sort-indicator">{{ sortOrder === 'asc' ? '▲' : '▼' }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <template v-for="p in sortedProcesses" :key="p.pid">
          <tr>
            <td>
              <span class="expand-btn" @click="toggleExpand(p.pid)">
                {{ expandedPids.has(p.pid) ? '▼' : '▶' }}
              </span>
            </td>
            <td>{{ p.name }}</td>
            <td>{{ p.pid }}</td>
            <td class="rate-up">{{ formatRate(p.uploadRate) }}</td>
            <td class="rate-down">{{ formatRate(p.downloadRate) }}</td>
            <td>{{ formatBytes(p.uploadTotal) }}</td>
            <td>{{ formatBytes(p.downloadTotal) }}</td>
            <td>{{ p.ports?.length || 0 }}</td>
          </tr>
          <tr v-if="expandedPids.has(p.pid)" class="port-details">
            <td colspan="8">
              <table>
                <thead>
                  <tr>
                    <th>Port</th>
                    <th>Protocol</th>
                    <th>Upload Total</th>
                    <th>Download Total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(port, idx) in p.ports" :key="idx">
                    <td>{{ port.port }}</td>
                    <td>{{ port.protocol }}</td>
                    <td>{{ formatBytes(port.uploadTotal) }}</td>
                    <td>{{ formatBytes(port.downloadTotal) }}</td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { ref, computed, reactive } from 'vue'

const props = defineProps({
  trafficData: Object
})

const searchQuery = ref('')
const sortField = ref('downloadTotal')
const sortOrder = ref('desc')
const expandedPids = reactive(new Set())

function toggleSort(field) {
  if (field === sortField.value) {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortField.value = field
    sortOrder.value = 'desc'
  }
}

function toggleExpand(pid) {
  if (expandedPids.has(pid)) {
    expandedPids.delete(pid)
  } else {
    expandedPids.add(pid)
  }
}

const filteredProcesses = computed(() => {
  const procs = props.trafficData?.processes || []
  if (!searchQuery.value) return procs
  const q = searchQuery.value.toLowerCase()
  return procs.filter(p => p.name.toLowerCase().includes(q))
})

const sortedProcesses = computed(() => {
  const list = [...filteredProcesses.value]
  const field = sortField.value
  const order = sortOrder.value
  list.sort((a, b) => {
    let va = field === 'portCount' ? (a.ports?.length || 0) : a[field]
    let vb = field === 'portCount' ? (b.ports?.length || 0) : b[field]
    if (typeof va === 'string') {
      const cmp = va.localeCompare(vb)
      return order === 'asc' ? cmp : -cmp
    }
    return order === 'asc' ? va - vb : vb - va
  })
  return list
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
</script>

<style scoped>
.search-bar {
  margin-bottom: 16px;
}

.search-bar input {
  width: 100%;
  max-width: 400px;
  padding: 8px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 0.9rem;
}

.search-bar input:focus {
  outline: none;
  border-color: var(--accent);
}

th.sortable {
  cursor: pointer;
  user-select: none;
}

th.sortable:hover {
  color: var(--accent);
}

.sort-indicator {
  font-size: 0.75rem;
  margin-left: 4px;
}

.expand-btn {
  cursor: pointer;
  color: var(--accent);
  font-size: 0.8rem;
}

.port-details {
  background: var(--bg-secondary);
}

.port-details table {
  margin: 12px 0;
}

.port-details td {
  font-size: 0.85rem;
  color: var(--text-secondary);
  padding: 6px 12px;
}

.rate-up {
  color: var(--accent-orange);
}

.rate-down {
  color: var(--accent-green);
}
</style>
