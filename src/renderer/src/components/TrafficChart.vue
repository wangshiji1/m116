<template>
  <div ref="chartContainer" class="traffic-chart"></div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue'
import * as echarts from 'echarts'

const props = defineProps({
  history: { type: Array, default: () => [] }
})

const chartContainer = ref(null)
let chartInstance = null
let uploadGradient = null
let downloadGradient = null

const createGradients = () => {
  uploadGradient = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: 'rgba(210, 153, 34, 0.3)' },
    { offset: 1, color: 'rgba(210, 153, 34, 0)' }
  ])
  downloadGradient = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: 'rgba(63, 185, 80, 0.3)' },
    { offset: 1, color: 'rgba(63, 185, 80, 0)' }
  ])
}

const initChart = () => {
  if (!chartContainer.value) return
  createGradients()
  chartInstance = echarts.init(chartContainer.value)
  updateChart()
}

const updateChart = () => {
  if (!chartInstance || !props.history.length) return
  const timestamps = props.history.map(h => {
    const d = new Date(h.timestamp)
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  })
  const uploadRates = props.history.map(h => h.uploadRate / 1024)
  const downloadRates = props.history.map(h => h.downloadRate / 1024)

  chartInstance.setOption({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#161b22',
      borderColor: '#30363d',
      textStyle: { color: '#e6edf3' },
      formatter: function (params) {
        let result = params[0].axisValue + '<br/>'
        params.forEach(p => {
          result += p.marker + p.seriesName + ': ' + p.value.toFixed(2) + ' KB/s<br/>'
        })
        return result
      }
    },
    legend: {
      data: ['Upload Rate', 'Download Rate'],
      textStyle: { color: '#8b949e' },
      top: 0
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '15%',
      containLabel: true
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: timestamps,
      axisLine: { lineStyle: { color: '#30363d' } },
      axisLabel: { color: '#8b949e', fontSize: 10 }
    },
    yAxis: {
      type: 'value',
      name: 'KB/s',
      nameTextStyle: { color: '#8b949e' },
      axisLine: { lineStyle: { color: '#30363d' } },
      axisLabel: { color: '#8b949e', fontSize: 10 },
      splitLine: { lineStyle: { color: '#30363d', type: 'dashed' } }
    },
    series: [
      {
        name: 'Upload Rate',
        type: 'line',
        smooth: true,
        data: uploadRates,
        areaStyle: { color: uploadGradient },
        lineStyle: { color: '#d29922', width: 2 },
        itemStyle: { color: '#d29922' },
        showSymbol: false
      },
      {
        name: 'Download Rate',
        type: 'line',
        smooth: true,
        data: downloadRates,
        areaStyle: { color: downloadGradient },
        lineStyle: { color: '#3fb950', width: 2 },
        itemStyle: { color: '#3fb950' },
        showSymbol: false
      }
    ]
  }, false, true)
}

const handleResize = () => {
  chartInstance?.resize()
}

watch(() => props.history.length, () => {
  updateChart()
})

onMounted(() => {
  initChart()
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
  if (chartInstance) {
    chartInstance.dispose()
    chartInstance = null
  }
  uploadGradient = null
  downloadGradient = null
})
</script>

<style scoped>
.traffic-chart {
  width: 100%;
  height: 320px;
}
</style>
