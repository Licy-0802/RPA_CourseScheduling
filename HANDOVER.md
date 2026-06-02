# 实用工具箱 — 项目交接文档

> 项目路径：`/Users/licy/MyProject/RPA_CourseScheduling`  
> Git 仓库：已初始化  
> 交接日期：2026-06-02  

---

## 项目背景

这是一个**桌面应用**，用于：
1. **RPA 自动填表**：配置字段选择器和批量数据，自动操控浏览器完成重复的表单录入
2. **手写文字工具**：在图片上叠加模拟手写字体效果，支持中英文手写字体

---

## 技术栈

| 层次 | 技术 |
|------|------|
| 桌面框架 | Electron 35.x |
| 前端 UI | Vue 3 + Element Plus |
| 浏览器自动化 | Playwright Core 1.52 |
| 构建工具 | Vite 6 + vite-plugin-electron |
| 语言 | TypeScript |

---

## 项目结构

```
RPA_CourseScheduling/
├── electron/
│   ├── main.ts                    # 主进程：窗口 + IPC 注册 + app 退出关闭浏览器
│   ├── preload.ts                 # 预加载：contextBridge 暴露 rpaAPI
│   └── automation/
│       └── runner.ts              # 核心：浏览器管理 + 自动化执行逻辑
├── src/
│   ├── main.ts                    # Vue 入口
│   ├── App.vue                    # 主界面：3 个 Tab（数据录入/任务执行/手写文字）
│   ├── env.d.ts                   # TS 类型声明（含 window.rpaAPI 类型）
│   └── views/
│       ├── DataInput.vue          # 字段配置 + 批量数据录入表格
│       ├── TaskRunner.vue         # 任务执行控制台（启动浏览器/执行/日志/截图）
│       └── HandwritingTool.vue    # 手写文字工具（Canvas + FontFace API）
├── public/
│   └── fonts/
│       ├── masonhandwriting.ttf   # 英文手写字体（日文马克笔风格）
│       └── FuLuLingGanHeChaTi-2.ttf  # 中文手写字体（福鹿灵感合茶体）
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tsconfig.node.json
├── electron-builder.yml           # 双平台打包：macOS .dmg + Windows .exe
└── .gitignore
```

---

## 首次运行

```bash
cd /Users/licy/MyProject/RPA_CourseScheduling

# 安装依赖
npm install

# 启动开发模式
npm run dev
```

---

## 打包发布

```bash
# 打 macOS 包
npm run build:mac

# 打 Windows 包（需在 Windows 环境或配置好 Wine）
npm run build:win

# 双平台一起打
npm run build:all
```

---

## 核心功能说明

### Tab 1：数据录入

- **字段配置区**：定义表单字段名称、页面 CSS 选择器、填写方式
- **数据区**：按字段填写每一行数据，支持批量添加
- 填写方式类型：

| 类型 | 说明 | 适用场景 |
|------|------|---------|
| `input` | 键盘输入（click+全选+Backspace+type） | 普通文本输入框 |
| `textarea` | 同 input | 多行文本 |
| `select` | 原生 select 下拉 | 原生 `<select>` 元素 |
| `select-custom` | 点击打开面板，再点选项文本 | Element UI Select / 自定义下拉组件 |
| `click` | 点击操作，值为 `true` 或 `1` 时触发 | 复选框、开关等 |

### Tab 2：任务执行

工作流程：
```
点「启动浏览器」→ Chrome 弹出 → 手动登录系统 → 回到工具 → 配置选择器 → 「开始执行」
```

关键配置项：
- **弹窗触发按钮**：每条数据填写前先点击的按钮（如「新增学生」），CSS 选择器
- **提交按钮**：每条数据填写完后自动点击的提交按钮，CSS 选择器（可选）
- **填写间隔**：每个字段之间的延迟（ms），太快容易漏字，建议 500ms

**浏览器管理机制**：
- 使用 `playwright-core` 的 `launchPersistentContext`，用户数据保存在 Electron userData 目录下的 `chrome-profile`
- **首次**：启动浏览器后需手动登录，登录态自动持久化
- **下次**：直接复用 session，无需重复登录
- 应用退出时浏览器自动关闭

**CSS 选择器获取方法**：
1. 在 Chrome 里右键目标元素 → 「检查」
2. 在 DevTools 右键高亮元素 → Copy → Copy selector
3. ⚠️ DevTools 复制出来的完整路径很长容易失效，建议手写简短选择器：
   - 按 placeholder：`input[placeholder="请输入学生中文姓名"]`
   - 按 ID：`#studentName`
   - 带文本定位按钮：`button:has-text("新增学生")`

### Tab 3：手写文字

- 上传图片 → 点击选择放置位置 → 输入文字 → 选字体/字号/颜色/种子 → 生成 → 下载 PNG
- 随机种子控制手写随机效果（相同种子 = 相同抖动效果）
- 字体文件在 `public/fonts/`，通过 FontFace API 动态加载

---

## 已知问题 / 待完善

1. **CSS 选择器定位失效**：目标页面用了 Element UI，弹窗打开有动画延迟，`waitForSelector` 超时需适当增大
2. **select-custom 选项定位**：当前用 `.el-select-dropdown__item` + `getByText` 匹配，如果目标页面用其他 UI 库需调整选择器
3. **macOS 键盘快捷键**：`Meta+a`（全选）是 macOS 专用，Windows 需改为 `Control+a`，`runner.ts` 里有两处需要根据平台判断
4. **手写工具字体路径**：字体文件走 `public/` 目录，打包后路径正确，开发模式下走 `http://localhost:5173/fonts/` 自动服务

---

## IPC 通信架构

```
渲染进程 (Vue)
  ↓ window.rpaAPI.xxx()  (contextBridge)
预加载 (preload.ts)
  ↓ ipcRenderer.invoke('channel', JSON.parse(JSON.stringify(data)))
主进程 (main.ts)
  ↓ ipcMain.handle('channel', handler)
  ↓ runAutomation / launchBrowser / closeBrowser
Playwright (runner.ts)
```

**重要**：所有通过 IPC 传递的数据必须先 `JSON.parse(JSON.stringify(...))` 深拷贝，去除 Vue Proxy。否则会报 `An object could not be cloned` 错误。三处都要处理：
1. Vue 组件调用 API 前（TaskRunner.vue `startRun` 函数）
2. preload.ts 发送前
3. main.ts 接收到 rawConfig 后

---

## 依赖版本（关键）

```json
{
  "playwright-core": "^1.52.0",
  "electron": "^35.2.1",
  "vite-plugin-electron": "^0.29.0",
  "vue": "^3.5.13",
  "element-plus": "^2.9.1"
}
```

**注意**：`vite.config.ts` 里主进程 rollup 配置了 `external: ['playwright', 'playwright-core']`，不把 Playwright 打包进去，运行时从 `node_modules` 加载。这是必须的，否则原生模块会报 `Cannot find module 'chromium-bidi/...'`。

---

## 后续扩展方向（用户说明）

- 手写文字工具后续会继续扩展
- RPA 部分后续会针对具体业务页面（课程排期相关）做适配
- 目前字段和选择器每次手动配置，后续可以考虑保存预设方案（加 SQLite 或 JSON 文件）
