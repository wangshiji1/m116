"use strict";
const { contextBridge, ipcRenderer } = require("electron");
let trafficUpdateCallback = null;
let trafficAlertCallback = null;
contextBridge.exposeInMainWorld("api", {
  startCapture: (deviceIndex) => ipcRenderer.invoke("start-capture", deviceIndex),
  stopCapture: () => ipcRenderer.invoke("stop-capture"),
  getDevices: () => ipcRenderer.invoke("get-devices"),
  getTrafficData: () => ipcRenderer.invoke("get-traffic-data"),
  exportReport: (format, filePath) => ipcRenderer.invoke("export-report", format, filePath),
  onTrafficUpdate: (callback) => {
    if (trafficUpdateCallback) {
      ipcRenderer.removeListener("traffic-update", trafficUpdateCallback);
    }
    trafficUpdateCallback = (event, data) => callback(data);
    ipcRenderer.on("traffic-update", trafficUpdateCallback);
    return () => {
      ipcRenderer.removeListener("traffic-update", trafficUpdateCallback);
      trafficUpdateCallback = null;
    };
  },
  onTrafficAlert: (callback) => {
    if (trafficAlertCallback) {
      ipcRenderer.removeListener("traffic-alert", trafficAlertCallback);
    }
    trafficAlertCallback = (event, alert) => callback(alert);
    ipcRenderer.on("traffic-alert", trafficAlertCallback);
    return () => {
      ipcRenderer.removeListener("traffic-alert", trafficAlertCallback);
      trafficAlertCallback = null;
    };
  },
  setGlobalAlertConfig: (config) => ipcRenderer.invoke("set-global-alert-config", config),
  getGlobalAlertConfig: () => ipcRenderer.invoke("get-global-alert-config"),
  setProcessAlertConfig: (pid, config) => ipcRenderer.invoke("set-process-alert-config", pid, config),
  removeProcessAlertConfig: (pid) => ipcRenderer.invoke("remove-process-alert-config", pid),
  getProcessAlertConfigs: () => ipcRenderer.invoke("get-process-alert-configs"),
  setBandwidthLimit: (pid, config) => ipcRenderer.invoke("set-bandwidth-limit", pid, config),
  removeBandwidthLimit: (pid) => ipcRenderer.invoke("remove-bandwidth-limit", pid),
  getBandwidthLimits: () => ipcRenderer.invoke("get-bandwidth-limits")
});
