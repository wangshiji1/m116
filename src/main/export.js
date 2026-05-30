import fs from 'fs'

function exportCSV(stats, filePath) {
  try {
    const lines = []

    lines.push('Process Statistics')
    lines.push('PID,Name,Upload Rate (B/s),Download Rate (B/s),Upload Total (B),Download Total (B)')
    for (const p of stats.processes) {
      lines.push(`${p.pid},"${p.name}",${p.uploadRate},${p.downloadRate},${p.uploadTotal},${p.downloadTotal}`)
    }

    lines.push('')
    lines.push('Port Statistics')
    lines.push('Port,Protocol,Process,Upload Total (B),Download Total (B)')
    for (const p of stats.ports) {
      lines.push(`${p.port},${p.protocol},"${p.process}",${p.uploadTotal},${p.downloadTotal}`)
    }

    lines.push('')
    lines.push('Summary')
    lines.push(`Total Upload (B),Total Download (B),Upload Rate (B/s),Download Rate (B/s)`)
    lines.push(`${stats.summary.totalUpload},${stats.summary.totalDownload},${stats.summary.uploadRate},${stats.summary.downloadRate}`)

    fs.writeFileSync(filePath, lines.join('\n'), 'utf-8')
    return { success: true, filePath }
  } catch (e) {
    return { success: false, error: e.message }
  }
}

function exportJSON(stats, filePath) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(stats, null, 2), 'utf-8')
    return { success: true, filePath }
  } catch (e) {
    return { success: false, error: e.message }
  }
}

export { exportCSV, exportJSON }
