import React, { useState, useEffect, useRef, useCallback } from 'react';
import Tesseract from 'tesseract.js';

function App() {
  // 检查是否是截图模式
  const isCaptureMode = window.location.hash === '#/capture';
  
  if (isCaptureMode) {
    return <CaptureOverlay />;
  }
  
  return <MainApp />;
}

function MainApp() {
  // 状态管理
  const [settings, setSettings] = useState({
    lastBookTitle: '',
    lastPageNumber: 1,
    lastPagePrefix: '',
    lastFolder: '',
    lastTags: []
  });
  
  const [bookTitle, setBookTitle] = useState('');
  const [date, setDate] = useState('');
  const [titleText, setTitleText] = useState('');
  const [pagePrefix, setPagePrefix] = useState('');
  const [pageRange, setPageRange] = useState('');
  const [annotation, setAnnotation] = useState('');
  const [supplement, setSupplement] = useState('');
  const [showSupplement, setShowSupplement] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [suggestedTags, setSuggestedTags] = useState([]);
  
  const [isLoading, setIsLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState('');
  const [notification, setNotification] = useState(null);
  
  // 天若OCR状态
  const [tianruoPath, setTianruoPath] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  
  const tagInputRef = useRef(null);
  const workerRef = useRef(null);
  
  // 初始化 - 加载设置
  useEffect(() => {
    loadSettings();
    
    // 监听刷新事件
    if (window.electronAPI) {
      window.electronAPI.onRefreshData(() => {
        loadSettings();
      });
      
      // 监听Ctrl+Alt+D快捷键触发保存
      window.electronAPI.onTriggerSave(() => {
        handleSave();
      });
    }
    
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
      }
    };
  }, []);
  
  // 加载设置
  const loadSettings = async () => {
    if (window.electronAPI) {
      const s = await window.electronAPI.getSettings();
      setSettings(s);
      setBookTitle(s.lastBookTitle || '');
      // 设置页码分栏内容
      const pageNumStr = String(s.lastPageNumber || 1);
      // 尝试解析页码范围
      if (pageNumStr.includes('-')) {
        const parts = pageNumStr.split('-');
        setPageRange(pageNumStr);
        setPagePrefix(s.lastPagePrefix || '');
      } else {
        setPageRange(pageNumStr);
        setPagePrefix(s.lastPagePrefix || '');
      }
      setSuggestedTags(s.lastTags || []);
      
      // 加载天若OCR路径
      const tianruo = await window.electronAPI.getTianruoPath();
      setTianruoPath(tianruo || '');
    }
  };
  
  // 选择文件夹
  const handleSelectFolder = async () => {
    if (window.electronAPI) {
      const result = await window.electronAPI.selectFolder();
      if (result) {
        setSettings(prev => ({
          ...prev,
          lastFolder: result.folderPath,
          lastTags: result.tags
        }));
        setSuggestedTags(result.tags);
        showNotification('已选择目标文件夹', 'success');
      }
    }
  };
  
  // 剪贴板监控
  const [clipboardMonitoring, setClipboardMonitoring] = useState(false);
  const clipboardIntervalRef = useRef(null);
  const lastClipboardRef = useRef('');
  
  // 开始监控剪贴板
  const startClipboardMonitoring = useCallback(() => {
    if (clipboardMonitoring) return;
    
    setClipboardMonitoring(true);
    showNotification('已启动剪贴板监控，请使用其他OCR工具截图识别', 'success');
    
    // 每秒检查一次剪贴板
    clipboardIntervalRef.current = setInterval(async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text !== lastClipboardRef.current && text.length > 2) {
          // 检测是否是有效的OCR结果（不是太短）
          lastClipboardRef.current = text;
          
          // 检查是否有换行（OCR结果通常有换行）
          if (text.includes('\n') || text.length > 10) {
            setOcrText(text);
            // 保持监控状态，不调用 stopClipboardMonitoring()
            showNotification('已获取识别结果，请继续或保存', 'success');
          }
        }
      } catch (e) {
        // 忽略剪贴板读取错误
      }
    }, 1000);
  }, [clipboardMonitoring]);
  
  // 停止监控剪贴板
  const stopClipboardMonitoring = useCallback(() => {
    if (clipboardIntervalRef.current) {
      clearInterval(clipboardIntervalRef.current);
      clipboardIntervalRef.current = null;
    }
    setClipboardMonitoring(false);
  }, []);
  
  // 清理
  useEffect(() => {
    return () => {
      stopClipboardMonitoring();
    };
  }, [stopClipboardMonitoring]);
  
  // 选择天若OCR程序
  const handleSelectTianruo = async () => {
    if (window.electronAPI) {
      const path = await window.electronAPI.selectTianruo();
      if (path) {
        setTianruoPath(path);
        showNotification('已选择天若OCR程序', 'success');
      }
    }
  };
  
  // 开始截图
  const handleCapture = async () => {
    if (window.electronAPI) {
      // 检查是否配置了天若OCR
      if (tianruoPath) {
        // 使用天若OCR
        try {
          setIsLoading(true);
          setOcrProgress('启动天若OCR...');
          const result = await window.electronAPI.triggerTianruoOCR();
          if (result.success) {
            showNotification('天若OCR已启动，请进行截图识别', 'success');
          } else {
            showNotification(result.error || '启动失败', 'error');
          }
        } catch (err) {
          console.error('启动天若OCR失败:', err);
          showNotification('启动失败', 'error');
        } finally {
          setIsLoading(false);
          setOcrProgress('');
        }
        return;
      }
      
      // 使用内置截图和OCR
      try {
        setIsLoading(true);
        setOcrProgress('正在获取屏幕...');
        
        const imageData = await window.electronAPI.captureScreen();
        
        if (imageData) {
          setOcrProgress('请在截图选择区域...');
          await performOCR(imageData);
        }
      } catch (err) {
        console.error('截图失败:', err);
        showNotification('截图失败', 'error');
      } finally {
        setIsLoading(false);
        setOcrProgress('');
      }
    }
  };
  
  // 执行OCR
  const performOCR = async (imageData) => {
    try {
      setIsLoading(true);
      setOcrProgress('正在识别文字...');
      
      // 使用Tesseract进行OCR
      const result = await Tesseract.recognize(
        imageData,
        'chi_sim+eng',
        {
          logger: (m) => {
            if (m.status === 'recognizing text') {
              setOcrProgress(`识别中: ${Math.round(m.progress * 100)}%`);
            }
          }
        }
      );
      
      const text = result.data.text.trim();
      setOcrText(text);
      setIsLoading(false);
      setOcrProgress('');
      
      if (!text) {
        showNotification('未识别到文字', 'error');
      }
    } catch (err) {
      console.error('OCR失败:', err);
      showNotification('OCR识别失败', 'error');
      setIsLoading(false);
      setOcrProgress('');
    }
  };
  
  // 处理标签输入
  const normalizeTag = (tag) => tag
    .trim()
    .replace(/^#+/, '')
    .replace(/\\/g, '/')
    .replace(/\s+/g, '-')
    .replace(/[^\w\u4e00-\u9fa5/-]/g, '')
    .replace(/\/+/g, '/')
    .replace(/^-+|-+$/g, '')
    .replace(/^\/+|\/+$/g, '');

  const getNextPageNumber = (rangeValue) => {
    const range = String(rangeValue || '').trim();
    if (!range) return '1';

    const matches = range.match(/\d+/g);
    if (!matches || matches.length === 0) return range;

    return String(Number(matches[matches.length - 1]) + 1);
  };

  const addTag = (value) => {
    const tag = normalizeTag(value);
    if (!tag) return;

    const exists = tags.some(existing => existing.toLowerCase() === tag.toLowerCase());
    if (!exists) {
      setTags([...tags, tag]);
    }
  };

  const handleTagInputChange = (e) => {
    const value = e.target.value;
    setTagInput(value);
    
    if (value.startsWith('#')) {
      const searchTerm = value.slice(1).toLowerCase();
      const filtered = settings.lastTags.filter(tag => 
        tag.toLowerCase().includes(searchTerm)
      );
      setSuggestedTags(filtered.slice(0, 10));
    } else {
      setSuggestedTags([]);
    }
  };
  
  // 添加标签
  const handleTagKeyDown = (e) => {
    if ((e.key === 'Enter' || e.key === ',') && tagInput.trim()) {
      e.preventDefault();
      addTag(tagInput);
      setTagInput('');
      setSuggestedTags([]);
    }
  };
  
  // 选择建议的标签
  const handleSelectTag = (tag) => {
    addTag(tag);
    setTagInput('');
    setSuggestedTags([]);
  };
  
  // 移除标签
  const handleRemoveTag = (tagToRemove) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };
  
  // 保存到Obsidian
  const handleSave = async () => {
    if (!settings.lastFolder) {
      showNotification('请先选择目标文件夹', 'error');
      return;
    }
    
    if (!ocrText.trim()) {
      showNotification('请先进行OCR识别', 'error');
      return;
    }
    
    setIsLoading(true);
    
    try {
      const data = {
        bookTitle,
        date,
        titleText,
        annotation,
        supplement: showSupplement ? supplement : '',
        ocrText,
        pagePrefix,
        pageRange,
        tags
      };
      
      const result = await window.electronAPI.saveToObsidian(data);
      
      if (result.success) {
        showNotification('已保存到Obsidian', 'success');
        
        // 更新页码设置
        setPageRange(getNextPageNumber(pageRange));
        
        // 清空当前条目内容（保留书名和日期）
        setTitleText('');
        setAnnotation('');
        setSupplement('');
        setShowSupplement(false);
        setOcrText('');
        setTags([]);
        
        // 刷新标签
        const newTags = await window.electronAPI.refreshTags();
        setSuggestedTags(newTags);
      } else {
        showNotification(result.error || '保存失败', 'error');
      }
    } catch (err) {
      console.error('保存失败:', err);
      showNotification('保存失败', 'error');
    } finally {
      setIsLoading(false);
    }
  };
  
  // 显示通知
  const showNotification = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };
  
  return (
    <div className="app">
      {/* Header */}
      <div className="header">
        <span className="header-title">SnapNote OCR</span>
        <button 
          className="settings-btn" 
          onClick={() => setShowSettings(!showSettings)}
          title="设置"
        >
          ⚙
        </button>
      </div>
      
      {/* 设置面板 */}
      {showSettings && (
        <div className="settings-panel">
          <div className="settings-title">设置</div>
          
          <div className="settings-item">
            <label className="settings-label">天若OCR程序路径</label>
            <div className="settings-input-row">
              <div className="settings-path">
                {tianruoPath || '未配置'}
              </div>
              <button 
                className="settings-btn-small"
                onClick={handleSelectTianruo}
              >
                选择
              </button>
            </div>
            <div className="settings-hint">
              配置后天若OCR负责截图和识别，体验更好
            </div>
          </div>
          
          <div className="settings-item">
            <div className="settings-label">快捷键</div>
            <div className="settings-hint">
              Ctrl+Alt+S - 截图识别<br/>
              Ctrl+Alt+D - 保存到Obsidian
            </div>
          </div>
        </div>
      )}
      
      {/* Main Content */}
      <div className="main-content">
        {/* 文件夹选择 */}
        <div className="folder-section">
          <label className="folder-label">目标文件夹</label>
          <div className="folder-input">
            <div className="folder-path">
              {settings.lastFolder || '未选择'}
            </div>
            <button className="folder-btn" onClick={handleSelectFolder}>
              选择
            </button>
          </div>
        </div>
        
        {/* 书名和日期 */}
        <div className="meta-row">
          <div className="form-group">
            <label className="form-label">书名</label>
            <input
              type="text"
              className="form-input"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="输入书名"
            />
          </div>
          <div className="form-group">
            <label className="form-label">日期</label>
            <input
              type="text"
              className="form-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              placeholder="如 2026 或 2026-02-26"
            />
          </div>
        </div>
        
        {/* 标题文字 */}
        <div className="form-group">
          <label className="form-label">标题文字</label>
          <input
            type="text"
            className="form-input"
            value={titleText}
            onChange={(e) => setTitleText(e.target.value)}
            placeholder="输入内容概括"
          />
        </div>
        
        {/* 页码分栏 */}
        <div className="form-group">
          <label className="form-label">页码</label>
          <div className="page-row">
            <input
              type="text"
              className="form-input page-prefix"
              value={pagePrefix}
              onChange={(e) => setPagePrefix(e.target.value)}
              placeholder="文字（如「第」）"
            />
            <input
              type="text"
              className="form-input page-range"
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
              placeholder="数字（如22-34）"
            />
          </div>
        </div>
        
        {/* OCR区域 */}
        <div className="ocr-section">
          <div className="ocr-header">
            <span className="ocr-label">OCR识别内容</span>
            {isLoading && <span className="ocr-status">{ocrProgress}</span>}
          </div>
          <textarea
            className="ocr-textarea"
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder="点击「截图识别」按钮进行OCR..."
          />
        </div>
        
        {/* 截图按钮 */}
        <button 
          className="btn btn-secondary" 
          onClick={handleCapture}
          disabled={isLoading}
          style={{ marginBottom: '12px', width: '100%' }}
        >
          {isLoading ? '处理中...' : '📷 截图识别 (Ctrl+Alt+S)'}
        </button>
        
        {/* 剪贴板监控按钮 */}
        <button 
          className={`btn ${clipboardMonitoring ? 'btn-active' : 'btn-outline'}`}
          onClick={clipboardMonitoring ? stopClipboardMonitoring : startClipboardMonitoring}
          disabled={isLoading}
          style={{ marginBottom: '16px', width: '100%' }}
        >
          {clipboardMonitoring ? '⏹ 停止监控剪贴板' : '📋 监控剪贴板 (使用其他OCR后自动获取)'}
        </button>
        
        {/* 批注 - 改为textarea */}
        <div className="form-group">
          <label className="form-label">批注（正文第一行）</label>
          <textarea
            className="annotation-textarea"
            value={annotation}
            onChange={(e) => setAnnotation(e.target.value)}
            placeholder="输入批注..."
            rows={3}
          />
        </div>
        
        {/* 补充内容 */}
        {!showSupplement ? (
          <button 
            className="supplement-btn"
            onClick={() => setShowSupplement(true)}
          >
            + 添加补充内容
          </button>
        ) : (
          <div className="supplement-section">
            <input
              type="text"
              className="supplement-input"
              value={supplement}
              onChange={(e) => setSupplement(e.target.value)}
              placeholder="输入补充内容..."
            />
            <button 
              className="supplement-remove"
              onClick={() => { setShowSupplement(false); setSupplement(''); }}
            >
              ×
            </button>
          </div>
        )}
        
        {/* 标签 */}
        <div className="tags-section">
          <label className="form-label">标签（输入#联想）</label>
          <div className="tags-input-container">
            <input
              ref={tagInputRef}
              type="text"
              className="tags-input"
              value={tagInput}
              onChange={handleTagInputChange}
              onKeyDown={handleTagKeyDown}
              placeholder="#标签"
            />
            {suggestedTags.length > 0 && (
              <div className="tags-dropdown">
                {suggestedTags.map((tag, index) => (
                  <div
                    key={index}
                    className="tags-dropdown-item"
                    onClick={() => handleSelectTag(tag)}
                  >
                    #{tag}
                  </div>
                ))}
              </div>
            )}
          </div>
          {tags.length > 0 && (
            <div className="tags-list">
              {tags.map((tag, index) => (
                <span key={index} className="tag-item">
                  #{tag}
                  <button
                    className="tag-remove"
                    onClick={() => handleRemoveTag(tag)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      
      {/* Action Buttons */}
      <div className="action-buttons">
        <button 
          className="btn btn-primary"
          onClick={handleSave}
          disabled={isLoading || !ocrText.trim()}
        >
          {isLoading ? '保存中...' : '保存到Obsidian'}
        </button>
      </div>
      
      {/* Notification */}
      {notification && (
        <div className={`notification ${notification.type}`}>
          {notification.message}
        </div>
      )}
    </div>
  );
}

// 截图覆盖层组件
function CaptureOverlay() {
  const [isSelecting, setIsSelecting] = useState(false);
  const [startPoint, setStartPoint] = useState({ x: 0, y: 0 });
  const [endPoint, setEndPoint] = useState({ x: 0, y: 0 });
  const [screenshotData, setScreenshotData] = useState(null);
  
  useEffect(() => {
    // 获取屏幕截图
    const captureScreen = async () => {
      if (window.electronAPI) {
        const data = await window.electronAPI.captureScreen();
        setScreenshotData(data);
      }
    };
    captureScreen();
  }, []);
  
  const handleMouseDown = (e) => {
    setIsSelecting(true);
    setStartPoint({ x: e.clientX, y: e.clientY });
    setEndPoint({ x: e.clientX, y: e.clientY });
  };
  
  const handleMouseMove = (e) => {
    if (isSelecting) {
      setEndPoint({ x: e.clientX, y: e.clientY });
    }
  };
  
  const handleMouseUp = async () => {
    setIsSelecting(false);
    
    // 计算选区
    const x = Math.min(startPoint.x, endPoint.x);
    const y = Math.min(startPoint.y, endPoint.y);
    const width = Math.abs(endPoint.x - startPoint.x);
    const height = Math.abs(endPoint.y - startPoint.y);
    
    if (width > 10 && height > 10 && screenshotData) {
      // 裁剪图片
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();
      
      img.onload = async () => {
        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, x, y, width, height, 0, 0, width, height);
        
        const croppedData = canvas.toDataURL('image/png');
        
        // 执行OCR
        try {
          const result = await Tesseract.recognize(
            croppedData,
            'chi_sim+eng',
            { logger: m => console.log(m) }
          );
          
          const text = result.data.text.trim();
          
          // 关闭截图窗口并返回结果
          if (window.electronAPI) {
            window.electronAPI.closeCapture();
            // 发送结果回主窗口
            window.opener?.postMessage({ ocrText: text }, '*');
          }
        } catch (err) {
          console.error('OCR失败:', err);
        }
      };
      
      img.src = screenshotData;
    } else {
      // 选区太小，关闭
      if (window.electronAPI) {
        window.electronAPI.closeCapture();
      }
    }
  };
  
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (window.electronAPI) {
        window.electronAPI.closeCapture();
      }
    }
  };
  
  const selectionStyle = {
    position: 'fixed',
    left: Math.min(startPoint.x, endPoint.x),
    top: Math.min(startPoint.y, endPoint.y),
    width: Math.abs(endPoint.x - startPoint.x),
    height: Math.abs(endPoint.y - startPoint.y),
    border: '2px solid #7c3aed',
    background: 'rgba(124, 58, 237, 0.1)',
    pointerEvents: 'none'
  };
  
  return (
    <div
      className="capture-overlay"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div className="capture-instructions">
        拖动鼠标选择区域，按 ESC 退出
      </div>
      
      {screenshotData && (
        <img
          src={screenshotData}
          alt="screenshot"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100vw',
            height: '100vh',
            objectFit: 'cover',
            pointerEvents: 'none',
            opacity: 0.5
          }}
        />
      )}
      
      {isSelecting && <div style={selectionStyle} />}
    </div>
  );
}

export default App;
