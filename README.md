# SnapNote OCR

SnapNote OCR 是一个面向学术阅读场景的桌面工具。它可以在你看 PDF、论文或书籍时，把截图识别出来的段落整理成可编辑的 Markdown 笔记，并直接保存到 Obsidian 的指定位置。

它更适合放在阅读器旁边作为一个窄侧边栏使用，不需要你专门分屏，也不会挡住正文内容。

## 中文简介

这个项目的核心场景很明确：

1. 阅读学术资料时截取段落。
2. 通过 OCR 提取文本。
3. 对提取结果补充批注、页码和标签。
4. 生成结构化 Markdown。
5. 保存到 Obsidian，方便之后检索和引用。

## 主要功能

- 浮动侧边栏窗口，适合贴在 PDF 旁边
- 截图后 OCR 识别
- 也可通过剪贴板接收外部 OCR 结果
- 选择 Obsidian Vault 作为保存目标
- 书名、页码、标签记忆
- 标签自动补全
- 标签清洗、去重和层级标签支持
- 稳定的 Markdown 输出格式

## 保存格式

保存到 Obsidian 的内容大致如下：

```markdown
## 书名 - 日期 - 摘录标题

你的批注

[补] 额外补充

> OCR 原文第 1 行
> OCR 原文第 2 行
>
> p483-485

#reading #theory/media-studies
```

## 适合什么人

- 经常读论文、书籍、报告的人
- 使用 Obsidian 做知识整理的人
- 需要把摘录、批注、页码统一管理的人

## 技术栈

- Electron
- React
- Vite
- Tesseract.js
- electron-store

## 本地运行

安装依赖：

```bash
npm install
```

开发模式：

```bash
npm run electron:dev
```

构建：

```bash
npm run build
npm run electron:build
```

## 当前重点

当前版本重点放在三件事：

- 标题格式稳定
- 页码输出稳定
- 标签格式稳定

## 后续可做

- 来源管理
- 可折叠预览
- 默认标签模板
- 引用元数据

## License

MIT
