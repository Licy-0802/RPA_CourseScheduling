<template>
  <div class="handwriting-tool">
    <el-card class="section-card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>手写文字添加</span>
        </div>
      </template>

      <!-- 上传区 -->
      <div
        v-if="!originalImage"
        class="upload-zone"
        @click="openFileInput"
        @dragover.prevent="dragover = true"
        @dragleave="dragover = false"
        @drop.prevent="handleDrop"
        :class="{ dragover }"
      >
        <div class="upload-icon">📷</div>
        <p>拖拽图片到这里，或点击选择文件</p>
        <input ref="fileInputRef" type="file" accept="image/*" style="display:none" @change="handleFileSelect" />
      </div>

      <!-- 画布预览 -->
      <div v-else>
        <div class="canvas-wrap" ref="canvasWrapRef" @click="handleCanvasClick">
          <canvas ref="previewCanvasRef"></canvas>
          <div class="click-marker" :style="markerStyle"></div>
          <div v-if="!clickPos" class="hint-overlay">点击图片选择文字位置</div>
        </div>

        <!-- 控制面板 -->
        <div class="controls-row">
          <el-form :model="config" label-width="80px" size="default" inline>
            <el-form-item label="文字内容">
              <el-input v-model="config.text" placeholder="输入要添加的文字" style="width: 200px" />
            </el-form-item>
            <el-form-item label="字体">
              <el-select v-model="config.font" style="width: 200px">
                <el-option label="马克笔手写 (mason)" value="masonhandwriting" />
                <el-option label="福鹿灵感合茶体 (中文)" value="fllght" />
              </el-select>
            </el-form-item>
            <el-form-item label="字号">
              <el-input-number v-model="config.fontSize" :min="10" :max="500" />
              <span class="input-suffix">px</span>
            </el-form-item>
          </el-form>

          <div v-if="clickPos" class="coords-display">
            已选位置：x: {{ Math.round(clickPos.x) }}, y: {{ Math.round(clickPos.y) }}
            <el-button type="danger" link size="small" @click="clearPos">清除</el-button>
          </div>

          <div class="btn-row">
            <el-button type="primary" :disabled="!clickPos || !config.text" @click="generate">
              生成图片
            </el-button>
            <el-button @click="reset">重新开始</el-button>
          </div>
        </div>

        <!-- 结果 -->
        <div v-if="resultImage" class="result-area">
          <canvas ref="resultCanvasRef"></canvas>
          <div class="btn-row" style="margin-top: 12px">
            <el-button type="primary" @click="download">下载图片</el-button>
            <el-button @click="reset">重新开始</el-button>
          </div>
        </div>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, nextTick, onMounted } from 'vue'
import { ElMessage } from 'element-plus'

// ====== Refs ======
const fileInputRef = ref<HTMLInputElement | null>(null)
const previewCanvasRef = ref<HTMLCanvasElement | null>(null)
const resultCanvasRef = ref<HTMLCanvasElement | null>(null)
const canvasWrapRef = ref<HTMLDivElement | null>(null)

// ====== State ======
const dragover = ref(false)
const originalImage = ref<HTMLImageElement | null>(null)
const clickPos = ref<{ x: number; y: number } | null>(null)
const markerStyle = ref<Record<string, string>>({ display: 'none' })
const resultImage = ref(false)

const config = reactive({
  text: '你好世界',
  font: 'masonhandwriting' as 'masonhandwriting' | 'fllght',
  fontSize: 60,
})

const fontsLoaded: Record<string, boolean> = {}

// ====== Font loading ======
function loadFont(family: string, url: string): Promise<void> {
  if (fontsLoaded[family]) return Promise.resolve()
  return fetch(url)
    .then(r => r.blob())
    .then(blob => {
      const font = new FontFace(family, blob)
      return font.load().then(f => {
        document.fonts.add(f)
        fontsLoaded[family] = true
      })
    })
}

function getFontInfo() {
  if (config.font === 'masonhandwriting') {
    return { family: 'masonhandwriting', url: '/fonts/masonhandwriting.ttf' }
  }
  return { family: 'FuLuLingGanHeChaTi', url: '/fonts/FuLuLingGanHeChaTi-2.ttf' }
}

// ====== File handling ======
function openFileInput() {
  fileInputRef.value?.click()
}

function handleFileSelect(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.[0]) loadImage(input.files[0])
}

function handleDrop(e: DragEvent) {
  dragover.value = false
  if (e.dataTransfer?.files[0]) loadImage(e.dataTransfer.files[0])
}

function loadImage(file: File) {
  if (!file.type.startsWith('image/')) {
    ElMessage.warning('请选择图片文件')
    return
  }
  const reader = new FileReader()
  reader.onload = ev => {
    const img = new Image()
    img.onload = () => {
      originalImage.value = img
      clickPos.value = null
      markerStyle.value = { display: 'none' }
      resultImage.value = false
      nextTick(() => drawPreview())
    }
    img.src = ev.target?.result as string
  }
  reader.readAsDataURL(file)
}

// ====== Canvas ======
function drawPreview() {
  const canvas = previewCanvasRef.value
  const img = originalImage.value
  if (!canvas || !img) return
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0)
}

function handleCanvasClick(e: MouseEvent) {
  const canvas = previewCanvasRef.value
  const img = originalImage.value
  if (!canvas || !img) return

  const rect = canvas.getBoundingClientRect()
  const scaleX = img.naturalWidth / rect.width
  const scaleY = img.naturalHeight / rect.height

  const x = (e.clientX - rect.left) * scaleX
  const y = (e.clientY - rect.top) * scaleY

  clickPos.value = { x, y }
  markerStyle.value = {
    display: 'block',
    left: (e.clientX - rect.left) + 'px',
    top: (e.clientY - rect.top) + 'px',
  }
}

function clearPos() {
  clickPos.value = null
  markerStyle.value = { display: 'none' }
}

// ====== Handwriting effect ======
function seededRandom(seed: number) {
  let s = seed
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

function drawHandwritingText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  family: string,
  size: number
) {
  const rng = seededRandom(
    text.split('').reduce((a, c) => a + c.charCodeAt(0), 0) + size
  )

  ctx.textBaseline = 'top'
  ctx.fillStyle = '#000000'

  let curX = x
  const curY = y

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const sizeOffset = size * (0.96 + rng() * 0.08)
    const xOffset = (rng() - 0.5) * size * 0.06
    const yOffset = (rng() - 0.5) * size * 0.05
    const rotation = (rng() - 0.5) * 2.5 * (Math.PI / 180)

    ctx.save()
    ctx.translate(curX + xOffset, curY + yOffset)
    ctx.rotate(rotation)
    ctx.font = `${Math.round(sizeOffset)}px "${family}"`
    ctx.fillText(char, 0, 0)
    ctx.restore()

    const charWidth = ctx.measureText(char).width
    curX += charWidth + (rng() - 0.5) * size * 0.04
  }
}

// ====== Generate & Download ======
async function generate() {
  const pos = clickPos.value
  if (!pos || !config.text.trim()) return
  const img = originalImage.value
  if (!img) return

  const { family, url } = getFontInfo()

  try {
    await loadFont(family, url)
  } catch {
    ElMessage.error('字体加载失败')
    return
  }

  await nextTick()

  const canvas = resultCanvasRef.value
  if (!canvas) return

  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0)

  drawHandwritingText(ctx, config.text, pos.x, pos.y, family, config.fontSize)

  resultImage.value = true
  ElMessage.success('生成完成')
}

function download() {
  const canvas = resultCanvasRef.value
  if (!canvas) return
  const link = document.createElement('a')
  link.download = 'handwriting-result.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
  ElMessage.success('已下载')
}

function reset() {
  originalImage.value = null
  clickPos.value = null
  markerStyle.value = { display: 'none' }
  resultImage.value = false
  config.text = '你好世界'
  config.fontSize = 60
  if (fileInputRef.value) fileInputRef.value.value = ''
}
</script>

<style scoped>
.handwriting-tool {
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
}

.section-card {
  border-radius: 8px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

/* Upload */
.upload-zone {
  border: 2px dashed #dcdfe6;
  border-radius: 10px;
  padding: 48px;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}

.upload-zone:hover,
.upload-zone.dragover {
  border-color: #409eff;
  background: #ecf5ff;
}

.upload-icon {
  font-size: 36px;
  margin-bottom: 8px;
}

.upload-zone p {
  color: #909399;
  font-size: 14px;
}

/* Canvas */
.canvas-wrap {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  cursor: crosshair;
  background: #fff;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
  margin-bottom: 16px;
}

.canvas-wrap canvas {
  display: block;
  width: 100%;
  height: auto;
}

.click-marker {
  position: absolute;
  width: 24px;
  height: 24px;
  border: 2px solid #409eff;
  border-radius: 50%;
  pointer-events: none;
  transform: translate(-50%, -50%);
  z-index: 10;
}

.click-marker::before,
.click-marker::after {
  content: '';
  position: absolute;
  background: #409eff;
}

.click-marker::before {
  width: 2px;
  height: 100%;
  left: 50%;
  transform: translateX(-50%);
}

.click-marker::after {
  height: 2px;
  width: 100%;
  top: 50%;
  transform: translateY(-50%);
}

.hint-overlay {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  padding: 6px 16px;
  border-radius: 20px;
  font-size: 13px;
  pointer-events: none;
}

/* Controls */
.controls-row {
  padding: 16px;
  background: #fafafa;
  border-radius: 8px;
}

.coords-display {
  font-size: 13px;
  color: #909399;
  margin-bottom: 12px;
}

.btn-row {
  display: flex;
  gap: 10px;
}

.input-suffix {
  margin-left: 4px;
  font-size: 12px;
  color: #909399;
}

/* Result */
.result-area {
  margin-top: 16px;
}

.result-area canvas {
  max-width: 100%;
  border-radius: 6px;
}
</style>
