const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // 文件夹选择
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  
  // 获取设置
  getSettings: () => ipcRenderer.invoke('get-settings'),
  
  // 保存设置
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  
  // 获取标签
  getTags: () => ipcRenderer.invoke('get-tags'),
  
  // 刷新标签
  refreshTags: () => ipcRenderer.invoke('refresh-tags'),
  
  // 截图
  captureScreen: () => ipcRenderer.invoke('capture-screen'),
  
  // 保存到Obsidian
  saveToObsidian: (data) => ipcRenderer.invoke('save-to-obsidian', data),
  
  // 关闭截图窗口
  closeCapture: () => ipcRenderer.invoke('close-capture'),
  
  // 天若OCR
  selectTianruo: () => ipcRenderer.invoke('select-tianruo'),
  triggerTianruoOCR: () => ipcRenderer.invoke('trigger-tianruo-ocr'),
  getTianruoPath: () => ipcRenderer.invoke('get-tianruo-path'),
  
  // 监听刷新事件
  onRefreshData: (callback) => {
    ipcRenderer.on('refresh-data', callback);
    return () => ipcRenderer.removeListener('refresh-data', callback);
  },
  
  // 监听保存触发事件（Ctrl+Alt+D快捷键）
  onTriggerSave: (callback) => {
    ipcRenderer.on('trigger-save', callback);
    return () => ipcRenderer.removeListener('trigger-save', callback);
  },
  
  // 通知主窗口刷新
  refreshMain: () => ipcRenderer.send('refresh-main')
});
