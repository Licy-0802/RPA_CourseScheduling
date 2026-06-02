<template>
  <div class="task-runner">
    <!-- 执行配置 -->
    <el-card class="section-card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>⚙️ 执行配置</span>
        </div>
      </template>

      <el-form :model="config" label-width="120px" size="default">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="填写间隔">
              <el-input-number
                v-model="config.delay"
                :min="100"
                :max="5000"
                :step="100"
              />
              <span class="input-suffix">ms</span>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="提交按钮">
              <el-input
                v-model="config.submitSelector"
                placeholder="填写后自动点击提交，可选"
                clearable
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="弹窗触发">
              <el-input
                v-model="config.openDialogSelector"
                placeholder="如：新增按钮选择器，可选"
                clearable
              />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <!-- 数据概览 -->
      <el-descriptions :column="3" border size="small" style="margin-top: 12px">
        <el-descriptions-item label="字段数量">{{ fieldMappings.length }}</el-descriptions-item>
        <el-descriptions-item label="数据行数">{{ validRowCount }}</el-descriptions-item>
        <el-descriptions-item label="预计操作">{{ fieldMappings.length * validRowCount }} 次</el-descriptions-item>
      </el-descriptions>
    </el-card>

    <!-- 浏览器控制 -->
    <el-card class="section-card" shadow="never" style="margin-top: 16px">
      <template #header>
        <div class="card-header">
          <span>🌐 浏览器控制</span>
          <el-tag v-if="browserStatus.running" type="success" size="small">运行中</el-tag>
          <el-tag v-else type="info" size="small">未启动</el-tag>
        </div>
      </template>

      <el-alert
        title='首次使用：点击「启动浏览器」→ 在打开的 Chrome 中登录系统 → 回到本工具点击「开始执行」'
        type="info"
        :closable="false"
        show-icon
        style="margin-bottom: 16px"
      />

      <div class="control-bar">
        <el-button
          v-if="!browserStatus.running"
          type="success"
          size="large"
          :loading="browserLaunching"
          @click="handleLaunchBrowser"
        >
          启动浏览器
        </el-button>
        <el-button
          v-else
          type="warning"
          size="large"
          @click="handleCloseBrowser"
        >
          关闭浏览器
        </el-button>

        <el-button
          v-if="browserStatus.running"
          type="primary"
          size="large"
          :disabled="isRunning || !canRun"
          @click="startRun"
        >
          {{ isRunning ? '执行中...' : '开始执行' }}
        </el-button>
        <el-button
          v-else
          type="primary"
          size="large"
          disabled
        >
          请先启动浏览器
        </el-button>
      </div>

      <div v-if="browserStatus.url" class="browser-url">
        当前页面：{{ browserStatus.url }}
      </div>
    </el-card>

    <!-- 执行日志 -->
    <el-card class="section-card" shadow="never" style="margin-top: 16px">
      <template #header>
        <div class="card-header">
          <span>📊 执行日志</span>
          <el-button size="small" @click="clearLogs">清空日志</el-button>
        </div>
      </template>

      <div v-if="isRunning" class="progress-info" style="margin-bottom: 12px">
        <el-progress
          :percentage="progressPercent"
          :status="progressStatus"
          :stroke-width="20"
          :text-inside="true"
          style="flex: 1"
        />
        <span class="progress-text">{{ progressText }}</span>
      </div>

      <el-table :data="logs" border stripe size="small" max-height="400">
        <el-table-column type="index" label="#" width="50" align="center" />
        <el-table-column label="时间" width="180">
          <template #default="{ row }">{{ row.time }}</template>
        </el-table-column>
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag
              :type="row.status === 'success' ? 'success' : row.status === 'failed' ? 'danger' : row.status === 'info' ? 'warning' : 'primary'"
              size="small"
            >
              {{ row.status === 'success' ? '成功' : row.status === 'failed' ? '失败' : row.status === 'info' ? '诊断' : '运行' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="消息" min-width="300">
          <template #default="{ row }">{{ row.message }}</template>
        </el-table-column>
        <el-table-column label="截图" width="80" align="center">
          <template #default="{ row }">
            <el-button v-if="row.screenshot" type="primary" link size="small" @click="previewScreenshot(row.screenshot)">
              查看
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 执行结果汇总 -->
      <div v-if="resultSummary" class="result-summary">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="总计">{{ resultSummary.total }} 条</el-descriptions-item>
          <el-descriptions-item label="成功">
            <span style="color: #67c23a">{{ resultSummary.completed }} 条</span>
          </el-descriptions-item>
          <el-descriptions-item label="失败">
            <span style="color: #f56c6c">{{ resultSummary.failed }} 条</span>
          </el-descriptions-item>
        </el-descriptions>
      </div>
    </el-card>

    <!-- 截图预览弹窗 -->
    <el-dialog v-model="screenshotVisible" title="截图预览" width="800px">
      <img :src="currentScreenshot" style="width: 100%" />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'

interface FieldMapping {
  label: string
  selector: string
  type: 'input' | 'select' | 'select-custom' | 'click' | 'textarea'
}

interface DataRow {
  [key: string]: string
}

interface LogEntry {
  time: string
  status: 'running' | 'success' | 'failed' | 'info'
  message: string
  screenshot?: string
}

interface ResultSummary {
  total: number
  completed: number
  failed: number
}

const props = defineProps<{
  fieldMappings: FieldMapping[]
  dataRows: DataRow[]
}>()

// 配置
const config = ref({
  delay: 500,
  openDialogSelector: '',
  submitSelector: '',
})

// 浏览器状态
const browserStatus = ref({ running: false, url: '' })
const browserLaunching = ref(false)

// 执行状态
const isRunning = ref(false)
const logs = ref<LogEntry[]>([])
const resultSummary = ref<ResultSummary | null>(null)
const screenshotVisible = ref(false)
const currentScreenshot = ref('')
const currentProgress = ref({ current: 0, total: 0 })

const validRowCount = computed(() => {
  return props.dataRows.filter(row =>
    Object.values(row).some(v => v && v.trim() !== '')
  ).length
})

const canRun = computed(() => {
  return (
    browserStatus.value.running &&
    props.fieldMappings.length > 0 &&
    props.fieldMappings.every(f => f.selector.trim() !== '') &&
    validRowCount.value > 0
  )
})

const progressPercent = computed(() => {
  if (currentProgress.value.total === 0) return 0
  return Math.round((currentProgress.value.current / currentProgress.value.total) * 100)
})

const progressStatus = computed(() => {
  if (!isRunning.value && resultSummary.value) {
    return resultSummary.value.failed > 0 ? 'warning' : 'success'
  }
  return undefined
})

const progressText = computed(() => {
  return `${currentProgress.value.current} / ${currentProgress.value.total}`
})

// 浏览器操作
async function handleLaunchBrowser() {
  browserLaunching.value = true
  try {
    const result = await window.rpaAPI.launchBrowser()
    if (result.success) {
      ElMessage.success(result.message)
      await refreshBrowserStatus()
    } else {
      ElMessage.error(`启动失败: ${result.error}`)
    }
  } catch (error: any) {
    ElMessage.error(`启动异常: ${error.message}`)
  } finally {
    browserLaunching.value = false
  }
}

async function handleCloseBrowser() {
  try {
    await window.rpaAPI.closeBrowser()
    browserStatus.value = { running: false, url: '' }
    ElMessage.info('浏览器已关闭')
  } catch (error: any) {
    ElMessage.error(`关闭失败: ${error.message}`)
  }
}

async function refreshBrowserStatus() {
  try {
    const status = await window.rpaAPI.getBrowserStatus()
    browserStatus.value = status
  } catch {
    // ignore
  }
}

// 执行自动化
async function startRun() {
  if (!canRun.value) {
    ElMessage.warning('请先启动浏览器并完成配置和数据录入')
    return
  }

  isRunning.value = true
  logs.value = []
  resultSummary.value = null

  const offProgress = window.rpaAPI.onProgress((progress: any) => {
    currentProgress.value = {
      current: progress.current,
      total: progress.total,
    }
    logs.value.push({
      time: new Date().toLocaleTimeString(),
      status: progress.status,
      message: progress.message,
      screenshot: progress.screenshot,
    })
  })

  try {
    const plainConfig = {
      fieldMappings: JSON.parse(JSON.stringify(props.fieldMappings)),
      dataRows: JSON.parse(JSON.stringify(props.dataRows)),
      options: {
        delay: config.value.delay,
        openDialogSelector: config.value.openDialogSelector || undefined,
        submitSelector: config.value.submitSelector || undefined,
      },
    }

    const result = await window.rpaAPI.runAutomation(plainConfig)

    if (result.success) {
      resultSummary.value = {
        total: props.dataRows.length,
        ...result.data,
      }
      ElMessage.success('任务执行完成')
    } else {
      ElMessage.error(`执行失败: ${result.error}`)
    }
  } catch (error: any) {
    ElMessage.error(`执行异常: ${error.message}`)
  } finally {
    isRunning.value = false
    offProgress()
    refreshBrowserStatus()
  }
}

function clearLogs() {
  logs.value = []
  resultSummary.value = null
}

function previewScreenshot(screenshot: string) {
  currentScreenshot.value = screenshot
  screenshotVisible.value = true
}

// 定时刷新浏览器状态
let statusTimer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  refreshBrowserStatus()
  statusTimer = setInterval(refreshBrowserStatus, 3000)
})

onUnmounted(() => {
  if (statusTimer) clearInterval(statusTimer)
})
</script>

<style scoped>
.task-runner {
  width: 100%;
}

.section-card {
  border-radius: 8px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.control-bar {
  display: flex;
  align-items: center;
  gap: 16px;
}

.progress-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
}

.progress-text {
  font-size: 14px;
  color: #606266;
  white-space: nowrap;
}

.result-summary {
  margin-top: 16px;
}

.input-suffix {
  margin-left: 4px;
  font-size: 12px;
  color: #909399;
}

.browser-url {
  margin-top: 12px;
  font-size: 13px;
  color: #909399;
  word-break: break-all;
}
</style>
