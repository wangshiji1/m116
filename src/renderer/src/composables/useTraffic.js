import { ref } from 'vue'

export default function useTraffic() {
  const trafficData = ref({
    processes: [],
    ports: [],
    summary: {
      totalUpload: 0,
      totalDownload: 0,
      uploadRate: 0,
      downloadRate: 0
    }
  })

  const history = ref([])

  const updateData = (data) => {
    trafficData.value = data.stats || data
    history.value = data.history || []
  }

  return { trafficData, history, updateData }
}
