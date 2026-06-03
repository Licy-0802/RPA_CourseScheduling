import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { app } from 'electron'
import { join } from 'path'

// ========== 类型定义 ==========
interface FieldMapping {
  label: string
  selector: string
  type: 'input' | 'select' | 'select-custom' | 'select2' | 'click' | 'textarea'
  value?: string
}

interface DataRow {
  [key: string]: string
}

interface AutomationConfig {
  fieldMappings: FieldMapping[]
  dataRows: DataRow[]
  options?: {
    delay?: number
    openDialogSelector?: string
    submitSelector?: string
  }
}

interface ProgressInfo {
  current: number
  total: number
  status: 'running' | 'success' | 'failed' | 'info'
  message: string
  rowData?: DataRow
  error?: string
  screenshot?: string
}

// ========== 浏览器管理（持久化 Context） ==========

let browserContext: BrowserContext | null = null
let userDataDir = ''

function getUserDataDir(): string {
  if (!userDataDir) {
    userDataDir = join(app.getPath('userData'), 'chrome-profile')
  }
  return userDataDir
}

/**
 * 启动浏览器（持久化用户数据，登录态自动保存）
 * @param url 可选：启动后自动打开的目标页面
 */
export async function launchBrowser(url?: string, onProgress?: (msg: string, screenshot?: string) => void): Promise<string> {
  // 如果已有 context，直接返回
  if (browserContext) {
    const pages = browserContext.pages()
    const page = pages[pages.length - 1]
    const title = await page.title()
    return `浏览器已在运行，当前页面：${title}`
  }

  const dir = getUserDataDir()

  onProgress?.('正在启动浏览器...')

  // 使用系统 Chrome + 持久化用户数据目录（保存 cookies/session）
  browserContext = await chromium.launchPersistentContext(dir, {
    headless: false,
    // 使用系统安装的 Chrome
    executablePath: process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    viewport: { width: 1280, height: 800 },
    args: ['--disable-blink-features=AutomationControlled'],
  })

  const page = browserContext.pages()[0] || await browserContext.newPage()

  if (url) {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 })
  }

  // 截图反馈
  const screenshot = await page.screenshot({ encoding: 'base64' }).catch(() => '')
  onProgress?.('浏览器已启动，请登录系统后回到工具点击"开始执行"', screenshot ? `data:image/png;base64,${screenshot}` : undefined)

  return '浏览器启动成功'
}

/**
 * 关闭浏览器
 */
export async function closeBrowser(): Promise<void> {
  if (browserContext) {
    await browserContext.close()
    browserContext = null
  }
}

/**
 * 获取浏览器状态
 */
export function getBrowserStatus(): { running: boolean; url?: string } {
  if (!browserContext) return { running: false }
  const pages = browserContext.pages()
  const page = pages[pages.length - 1]
  return {
    running: true,
    url: page?.url(),
  }
}

// ========== 自动化执行 ==========

export async function runAutomation(
  config: AutomationConfig,
  onProgress: (progress: ProgressInfo) => void
): Promise<{ completed: number; failed: number }> {
  const { fieldMappings, dataRows, options = {} } = config
  const { delay = 500, openDialogSelector, submitSelector } = options

  let completed = 0
  let failed = 0

  if (!browserContext) {
    throw new Error('浏览器未启动，请先点击"启动浏览器"按钮')
  }

  const pages = browserContext.pages()
  if (pages.length === 0) {
    throw new Error('浏览器中没有打开的页面')
  }
  const page = pages[pages.length - 1]

  // 发送当前页面截图
  const initScreenshot = await page.screenshot({ encoding: 'base64' })
  onProgress({
    current: 0,
    total: dataRows.length,
    status: 'info',
    message: `已连接到当前页面，共 ${dataRows.length} 条数据待填写`,
    screenshot: `data:image/png;base64,${initScreenshot}`,
  })

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i]

    onProgress({
      current: i + 1,
      total: dataRows.length,
      status: 'running',
      message: `正在处理第 ${i + 1}/${dataRows.length} 条数据...`,
      rowData: JSON.parse(JSON.stringify(row)),
    })

    try {
      // 1. 点击弹窗触发按钮（如"新增学生"）
      if (openDialogSelector) {
        await page.waitForSelector(openDialogSelector, { state: 'visible', timeout: 10000 })
        await page.click(openDialogSelector)
        await page.waitForTimeout(800)

        const dialogScreenshot = await page.screenshot({ encoding: 'base64' })
        onProgress({
          current: i + 1,
          total: dataRows.length,
          status: 'info',
          message: `弹窗已打开（第 ${i + 1} 条）`,
          screenshot: `data:image/png;base64,${dialogScreenshot}`,
        })
      }

      // 2. 逐字段填写
      for (const mapping of fieldMappings) {
        const value = row[mapping.label] ?? mapping.value ?? ''
        await fillField(page, mapping, value)
        await page.waitForTimeout(delay)
      }

      // 3. 点击提交按钮
      if (submitSelector) {
        await page.waitForSelector(submitSelector, { state: 'visible', timeout: 5000 })
        await page.click(submitSelector)
        await page.waitForTimeout(800)
      }

      // 4. 截图记录
      const screenshot = await page.screenshot({ encoding: 'base64' })

      completed++
      onProgress({
        current: i + 1,
        total: dataRows.length,
        status: 'success',
        message: `第 ${i + 1} 条数据填写完成`,
        rowData: JSON.parse(JSON.stringify(row)),
        screenshot: `data:image/png;base64,${screenshot}`,
      })
    } catch (error: any) {
      failed++
      const screenshot = await page.screenshot({ encoding: 'base64' }).catch(() => '')
      onProgress({
        current: i + 1,
        total: dataRows.length,
        status: 'failed',
        message: `第 ${i + 1} 条失败: ${error.message}`,
        rowData: JSON.parse(JSON.stringify(row)),
        error: error.message,
        screenshot: screenshot ? `data:image/png;base64,${screenshot}` : undefined,
      })
    }
  }

  // 不关闭浏览器！用户可能还需要继续操作
  return { completed, failed }
}

// ========== 字段填写逻辑 ==========

async function fillField(page: Page, mapping: FieldMapping, value: string): Promise<void> {
  const { selector, type } = mapping

  await page.waitForSelector(selector, { state: 'visible', timeout: 5000 })

  // 平台适配：macOS 用 Meta+a，Windows/Linux 用 Control+a
  const selectAllKey = process.platform === 'darwin' ? 'Meta+a' : 'Control+a'

  switch (type) {
    case 'input':
      // 先清空再填写，兼容 readonly 的 Element UI input
      await page.click(selector)
      await page.waitForTimeout(100)
      await page.keyboard.press(selectAllKey)
      await page.waitForTimeout(50)
      await page.keyboard.press('Backspace')
      await page.waitForTimeout(50)
      await page.keyboard.type(value, { delay: 30 })
      break

    case 'textarea':
      await page.click(selector)
      await page.waitForTimeout(100)
      await page.keyboard.press(selectAllKey)
      await page.keyboard.press('Backspace')
      await page.keyboard.type(value, { delay: 30 })
      break

    case 'select':
      await page.selectOption(selector, value)
      break

    case 'select-custom':
      // 自定义下拉组件（如 Element UI Select）
      await page.click(selector)
      await page.waitForTimeout(500)
      // 在下拉列表中查找并点击匹配文本的选项
      const option = page.locator('.el-select-dropdown__item, .el-cascader-node').getByText(value, { exact: false })
      await option.click()
      await page.waitForTimeout(300)
      break

    case 'select2':
      // Select2 组件：点击 → 输入搜索 → 点击匹配选项
      await page.click(selector)
      await page.waitForTimeout(400)
      // 在 Select2 搜索框中输入文本
      const searchBox = page.locator('.select2-search__field').first()
      if (await searchBox.isVisible().catch(() => false)) {
        await searchBox.fill(value)
        await page.waitForTimeout(600)
      }
      // 点击匹配文本的选项（支持模糊匹配）
      const select2Option = page.locator('.select2-results__option').getByText(value, { exact: false })
      await select2Option.click()
      await page.waitForTimeout(300)
      break

    case 'click':
      if (value === 'true' || value === '1') {
        await page.click(selector)
      }
      break

    default:
      await page.fill(selector, value)
  }
}
