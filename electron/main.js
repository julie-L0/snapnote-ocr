const { app, BrowserWindow, ipcMain, dialog, screen, desktopCapturer, globalShortcut, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('electron-store');

// 初始化存储
const store = new Store({
  defaults: {
    lastBookTitle: '',
    lastPageNumber: 1,
    lastPagePrefix: '',
    lastFolder: '',
    lastTags: [],
    tianruoPath: ''  // 天若OCR路径
  }
});

let mainWindow = null;
let captureWindow = null;

// 开发模式判断
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

function createMainWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  
  mainWindow = new BrowserWindow({
    width: 420,
    height: 680,
    x: width - 440,
    y: 100,
    frame: true,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    icon: path.join(__dirname, '../public/icon.png')
  });

  // 生产模式：直接加载dist目录
  const distPath = path.join(__dirname, '../dist/index.html');
  console.log('加载路径:', distPath);
  console.log('文件存在:', fs.existsSync(distPath));
  mainWindow.loadFile(distPath);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createCaptureWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.size;
  
  captureWindow = new BrowserWindow({
    width: width,
    height: height,
    x: 0,
    y: 0,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // 生产模式：直接加载dist目录
  const captureDistPath = path.join(__dirname, '../dist/index.html');
  captureWindow.loadFile(captureDistPath, { hash: '/capture' });

  captureWindow.setFullScreen(true);
  
  captureWindow.on('closed', () => {
    captureWindow = null;
  });
}

// 应用启动
app.whenReady().then(() => {
  createMainWindow();
  
  // 注册全局截图快捷键
  globalShortcut.register('CommandOrControl+Alt+S', () => {
    if (!captureWindow) {
      createCaptureWindow();
    }
  });
  
  // 注册全局保存快捷键
  globalShortcut.register('CommandOrControl+Alt+D', () => {
    if (mainWindow) {
      mainWindow.webContents.send('trigger-save');
    }
  });
});

app.on('window-all-closed', () => {
  globalShortcut.unregisterAll();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});

// IPC 处理

// 选择文件夹
ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: '选择ObsidianVault文件夹'
  });
  
  if (!result.canceled && result.filePaths.length > 0) {
    const folderPath = result.filePaths[0];
    store.set('lastFolder', folderPath);
    
    // 扫描文件夹获取现有标签
    const tags = await scanTags(folderPath);
    store.set('lastTags', tags);
    
    return { folderPath, tags };
  }
  return null;
});

// 获取保存的设置
ipcMain.handle('get-settings', () => {
  return {
    lastBookTitle: store.get('lastBookTitle', ''),
    lastPageNumber: store.get('lastPageNumber', 1),
    lastFolder: store.get('lastFolder', ''),
    lastTags: store.get('lastTags', [])
  };
});

// 保存设置
ipcMain.handle('save-settings', (event, settings) => {
  if (settings.lastBookTitle !== undefined) {
    store.set('lastBookTitle', settings.lastBookTitle);
  }
  if (settings.lastPageNumber !== undefined) {
    store.set('lastPageNumber', settings.lastPageNumber);
  }
  if (settings.lastFolder !== undefined) {
    store.set('lastFolder', settings.lastFolder);
  }
  return true;
});

// 获取标签列表
ipcMain.handle('get-tags', () => {
  const folder = store.get('lastFolder', '');
  if (folder) {
    return store.get('lastTags', []);
  }
  return [];
});

// 扫描文件夹获取标签
async function scanTags(folderPath) {
  const tags = new Set();
  
  try {
    const files = fs.readdirSync(folderPath, { withFileTypes: true });
    
    for (const file of files) {
      const filePath = path.join(folderPath, file.name);

      if (file.isDirectory()) {
        const childTags = await scanTags(filePath);
        childTags.forEach(tag => tags.add(tag));
      } else if (file.name.endsWith('.md')) {
        try {
          const content = fs.readFileSync(filePath, 'utf-8');
          const tagMatches = content.match(/#[\w\u4e00-\u9fa5/-]+/g);
          if (tagMatches) {
            tagMatches.forEach(tag => {
              // 去掉#号后存入
              const normalized = normalizeTag(tag);
              if (normalized) {
                tags.add(normalized);
              }
            });
          }
        } catch (e) {
          // 跳过无法读取的文件
        }
      }
    }
  } catch (e) {
    console.error('扫描标签失败:', e);
  }
  
  return Array.from(tags);
}

function cleanText(value) {
  return String(value || '').trim();
}

function sanitizeFilePart(value, fallback = 'note') {
  const cleaned = cleanText(value)
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || fallback).substring(0, 60);
}

function normalizeTag(tag) {
  return cleanText(tag)
    .replace(/^#+/, '')
    .replace(/\\/g, '/')
    .replace(/\s+/g, '-')
    .replace(/[^\w\u4e00-\u9fa5/-]/g, '')
    .replace(/\/+/g, '/')
    .replace(/^-+|-+$/g, '')
    .replace(/^\/+|\/+$/g, '');
}

function normalizeTags(tags = []) {
  const seen = new Set();
  return tags
    .map(normalizeTag)
    .filter(Boolean)
    .filter(tag => {
      const key = tag.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function formatPageInfo(pagePrefix, pageRange) {
  const prefix = cleanText(pagePrefix);
  const range = cleanText(pageRange).replace(/^p\.?\s*/i, '');
  if (!range) return '';
  return `${prefix || 'p'}${range}`;
}

function getNextPageNumber(pageRange) {
  const range = cleanText(pageRange);
  if (!range) return '1';

  const matches = range.match(/\d+/g);
  if (!matches || matches.length === 0) return range;

  return String(Number(matches[matches.length - 1]) + 1);
}

function buildMarkdownNote(data) {
  const bookTitle = cleanText(data.bookTitle) || 'Reading Notes';
  const date = cleanText(data.date);
  const titleText = cleanText(data.titleText) || 'Untitled excerpt';
  const annotation = cleanText(data.annotation);
  const supplement = cleanText(data.supplement);
  const ocrText = cleanText(data.ocrText);
  const pageInfo = formatPageInfo(data.pagePrefix, data.pageRange);
  const normalizedTags = normalizeTags(data.tags);
  const titleParts = [bookTitle, date, titleText].filter(Boolean);
  const sections = [`## ${titleParts.join(' - ')}`];

  if (annotation) {
    sections.push(annotation);
  }

  if (supplement) {
    sections.push(`[补] ${supplement}`);
  }

  if (ocrText) {
    const quoteLines = ocrText
      .split(/\r?\n/)
      .map(line => `> ${line.trim()}`)
      .join('\n');
    sections.push(`${quoteLines}${pageInfo ? `\n>\n> ${pageInfo}` : ''}`);
  }

  if (normalizedTags.length > 0) {
    sections.push(normalizedTags.map(tag => `#${tag}`).join(' '));
  }

  return `${sections.join('\n\n')}\n`;
}

// 刷新标签
ipcMain.handle('refresh-tags', async () => {
  const folder = store.get('lastFolder', '');
  if (folder) {
    const tags = await scanTags(folder);
    store.set('lastTags', tags);
    return tags;
  }
  return [];
});

// 截图处理
ipcMain.handle('capture-screen', async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 }
    });
    
    if (sources.length > 0) {
      const image = sources[0].thumbnail;
      return image.toDataURL();
    }
  } catch (e) {
    console.error('截图失败:', e);
  }
  return null;
});

// 保存到Obsidian
ipcMain.handle('save-to-obsidian', async (event, data) => {
  const { bookTitle, date, titleText, annotation, supplement, ocrText, pagePrefix, pageRange, tags } = data;
  
  const folder = store.get('lastFolder', '');
  if (!folder) {
    return { success: false, error: '未选择目标文件夹' };
  }
  
  // 生成文件名：书名_日期_内容概括_时间戳_随机数.md
  const sanitizedBookTitle = sanitizeFilePart(bookTitle, 'Reading Notes');
  const sanitizedDate = sanitizeFilePart(date, 'undated');
  const sanitizedTitle = sanitizeFilePart(titleText, 'note').substring(0, 20);
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 10000);
  const fileName = `${sanitizedBookTitle}_${sanitizedDate}_${sanitizedTitle}_${timestamp}_${random}.md`.replace(/__+/g, '_');
  const filePath = path.join(folder, fileName);
  
  const markdown = buildMarkdownNote({ bookTitle, date, titleText, annotation, supplement, ocrText, pagePrefix, pageRange, tags });
  
  try {
    // 直接写入新文件（不追加）
    fs.writeFileSync(filePath, markdown, 'utf-8');
    
    // 更新页码设置
    const nextPageNum = getNextPageNumber(pageRange);
    store.set('lastPageNumber', nextPageNum);
    store.set('lastPagePrefix', pagePrefix || '');
    store.set('lastBookTitle', bookTitle);
    
    // 刷新标签
    const newTags = await scanTags(folder);
    store.set('lastTags', newTags);
    
    return { success: true, filePath };
  } catch (e) {
    console.error('保存失败:', e);
    return { success: false, error: e.message };
  }
});

// 关闭截图窗口
ipcMain.handle('close-capture', () => {
  if (captureWindow) {
    captureWindow.close();
    captureWindow = null;
  }
});

// 选择天若OCR程序
ipcMain.handle('select-tianruo', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    title: '选择天若OCR程序',
    filters: [
      { name: '可执行文件', extensions: ['exe'] }
    ]
  });
  
  if (!result.canceled && result.filePaths.length > 0) {
    const exePath = result.filePaths[0];
    store.set('tianruoPath', exePath);
    return exePath;
  }
  return null;
});

// 调用天若OCR进行截图识别
ipcMain.handle('trigger-tianruo-ocr', async () => {
  const tianruoPath = store.get('tianruoPath', '');
  
  if (!tianruoPath || !fs.existsSync(tianruoPath)) {
    return { success: false, error: '请先在设置中配置天若OCR程序路径' };
  }
  
  try {
    // 使用child_process启动天若OCR
    const { spawn } = require('child_process');
    
    // 尝试多种天若OCR的启动参数方式
    const result = spawn(tianruoPath, ['-s'], { 
      detached: true,
      stdio: 'ignore'
    });
    
    result.unref();
    
    return { success: true };
  } catch (e) {
    console.error('启动天若OCR失败:', e);
    return { success: false, error: e.message };
  }
});

// 获取天若OCR路径
ipcMain.handle('get-tianruo-path', () => {
  return store.get('tianruoPath', '');
});

// 通知主窗口刷新
ipcMain.on('refresh-main', () => {
  if (mainWindow) {
    mainWindow.webContents.send('refresh-data');
  }
});
