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
        <div
          class="canvas-wrap"
          ref="canvasWrapRef"
          @mousedown="handleMouseDown"
          @mousemove="handleMouseMove"
          @mouseup="handleMouseUp"
          @mouseleave="handleMouseLeave"
        >
          <canvas ref="previewCanvasRef"></canvas>

          <!-- 拖拽选区 -->
          <div
            v-if="selection"
            class="selection-rect"
            :style="selectionDisplayStyle"
          ></div>

          <!-- 拖拽中临时框 -->
          <div
            v-if="isDragging"
            class="selection-rect selection-dragging"
            :style="dragDisplayStyle"
          ></div>

          <div v-if="!selection && !isDragging" class="hint-overlay">在图片上拖拽选择文字区域</div>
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

          <div v-if="selection" class="coords-display">
            选区：{{ Math.round(selection.x) }}, {{ Math.round(selection.y) }} —
            {{ Math.round(selection.x + selection.w) }}×{{ Math.round(selection.y + selection.h) }}
            <el-button type="danger" link size="small" @click="clearSelection">清除选区</el-button>
          </div>

          <div class="btn-row">
            <el-button type="primary" :disabled="!selection || !config.text" @click="generate">
              生成图片
            </el-button>
            <el-button @click="reset">重新开始</el-button>
          </div>
        </div>

        <!-- 结果 -->
        <div v-if="resultImage" class="result-area">
          <img :src="resultDataUrl" alt="生成结果" class="result-img" />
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
import { ref, reactive, computed, nextTick } from 'vue'
import { ElMessage } from 'element-plus'

// ====== Refs ======
const fileInputRef = ref<HTMLInputElement | null>(null)
const previewCanvasRef = ref<HTMLCanvasElement | null>(null)
const canvasWrapRef = ref<HTMLDivElement | null>(null)

// ====== State ======
const dragover = ref(false)
const originalImage = ref<HTMLImageElement | null>(null)
const resultImage = ref(false)
const resultDataUrl = ref('')

// 选区：图片坐标系下的矩形
interface Selection {
  x: number
  y: number
  w: number
  h: number
}
const selection = ref<Selection | null>(null)

// 拖拽状态（CSS 像素坐标系）
const isDragging = ref(false)
const dragStart = ref({ x: 0, y: 0 })
const dragCurrent = ref({ x: 0, y: 0 })

const config = reactive({
  text: getTodayDate(),
  font: 'fllght' as string,
  fontSize: 26,
})

function getTodayDate(): string {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${m}-${d}`
}

// ====== Font loading（通过 IPC 让主进程读文件，100% 可靠） ======
const FONT_MAP: Record<string, { family: string; fontName: string }> = {
  masonhandwriting: { family: 'masonhandwriting', fontName: 'masonhandwriting' },
  fllght: { family: 'FuLuLingGanHeChaTi', fontName: 'FuLuLingGanHeChaTi' },
}

async function loadFont(fontKey: string): Promise<string> {
  const info = FONT_MAP[fontKey]
  if (!info) throw new Error('未知字体: ' + fontKey)

  const { family, fontName } = info

  // 已加载
  if (document.fonts.check(`16px "${family}"`)) return family

  // 通过 IPC 让主进程读字体文件
  const result = await (window as any).rpaAPI.loadFont(fontName)
  if (!result.success) throw new Error(result.error)

  // 用 ArrayBuffer 创建 FontFace
  const font = new FontFace(family, result.data)
  await font.load()
  document.fonts.add(font)
  await document.fonts.ready

  if (!document.fonts.check(`16px "${family}"`)) {
    throw new Error(`字体 ${family} 注册失败`)
  }

  return family
}

// ====== 坐标转换 ======
function canvasCoords(e: MouseEvent) {
  const canvas = previewCanvasRef.value
  const img = originalImage.value
  if (!canvas || !img) return { cx: 0, cy: 0, ix: 0, iy: 0 }
  const rect = canvas.getBoundingClientRect()
  const scaleX = img.naturalWidth / rect.width
  const scaleY = img.naturalHeight / rect.height
  const cx = e.clientX - rect.left
  const cy = e.clientY - rect.top
  return {
    cx, cy,
    ix: cx * scaleX,
    iy: cy * scaleY,
  }
}

// ====== 选区显示样式 ======
const selectionDisplayStyle = computed(() => {
  if (!selection.value) return { display: 'none' }
  const canvas = previewCanvasRef.value
  const img = originalImage.value
  if (!canvas || !img) return { display: 'none' }
  const rect = canvas.getBoundingClientRect()
  const toCssX = rect.width / img.naturalWidth
  const toCssY = rect.height / img.naturalHeight
  const s = selection.value
  return {
    display: 'block',
    left: s.x * toCssX + 'px',
    top: s.y * toCssY + 'px',
    width: s.w * toCssX + 'px',
    height: s.h * toCssY + 'px',
  }
})

const dragDisplayStyle = computed(() => {
  if (!isDragging.value) return { display: 'none' }
  const x = Math.min(dragStart.value.x, dragCurrent.value.x)
  const y = Math.min(dragStart.value.y, dragCurrent.value.y)
  const w = Math.abs(dragCurrent.value.x - dragStart.value.x)
  const h = Math.abs(dragCurrent.value.y - dragStart.value.y)
  return {
    display: 'block',
    left: x + 'px',
    top: y + 'px',
    width: w + 'px',
    height: h + 'px',
  }
})

// ====== 拖拽事件 ======
function handleMouseDown(e: MouseEvent) {
  if (e.button !== 0) return
  const { cx, cy } = canvasCoords(e)
  isDragging.value = true
  dragStart.value = { x: cx, y: cy }
  dragCurrent.value = { x: cx, y: cy }
  // 阻止选中文本
  e.preventDefault()
}

function handleMouseMove(e: MouseEvent) {
  if (!isDragging.value) return
  const { cx, cy } = canvasCoords(e)
  dragCurrent.value = { x: cx, y: cy }
}

function handleMouseUp(e: MouseEvent) {
  if (!isDragging.value) return
  isDragging.value = false

  const img = originalImage.value
  if (!img) return

  const rect = previewCanvasRef.value!.getBoundingClientRect()
  const scaleX = img.naturalWidth / rect.width
  const scaleY = img.naturalHeight / rect.height

  const { cx: ex, cy: ey, ix: sx, iy: sy } = canvasCoords(e)

  const x = Math.min(sx, dragStart.value.x * scaleX)
  const y = Math.min(sy, dragStart.value.y * scaleY)
  const w = Math.abs(ex - dragStart.value.x) * scaleX
  const h = Math.abs(ey - dragStart.value.y) * scaleY

  // 最小选区阈值：10px（图片坐标系）
  if (w > 10 && h > 10) {
    selection.value = { x, y, w, h }
  }
}

function handleMouseLeave() {
  if (isDragging.value) {
    isDragging.value = false
  }
}

function clearSelection() {
  selection.value = null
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
      selection.value = null
      resultImage.value = false
      config.text = getTodayDate()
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
  sel: Selection,
  family: string,
  size: number
) {
  const rng = seededRandom(
    text.split('').reduce((a, c) => a + c.charCodeAt(0), 0) + size
  )

  ctx.textBaseline = 'top'

  // 第一遍：测量每个字符宽度，计算所需总宽度
  const charWidths: number[] = []
  let totalWidth = 0
  ctx.font = `${size}px "${family}"`
  for (const ch of text) {
    const w = ctx.measureText(ch).width
    charWidths.push(w)
    totalWidth += w
  }

  // 如果文字超宽，可以压缩到 60%；默认 0.9 消除字体自带空隙
  const tightRatio = totalWidth > 0 ? Math.min(sel.w / totalWidth, 0.9) : 0.9
  const compress = Math.max(0.6, tightRatio)

  let curX = sel.x
  const maxX = sel.x + sel.w
  const maxY = sel.y + sel.h
  const lineSpacing = size * 1.3

  // 垂直居中：把文字整体放在选区中间
  const startY = sel.y + (sel.h - size) / 2
  let curY = startY

  for (let i = 0; i < text.length; i++) {
    const char = text[i]

    if (char === '\n') {
      curX = sel.x
      curY += lineSpacing
      continue
    }

    // 换行
    if (curX + charWidths[i] * compress > maxX) {
      curX = sel.x
      curY += lineSpacing
    }

    // 严格不超出选区高度
    if (curY + size > maxY) break

    const sizeJitter = size * (0.95 + rng() * 0.10)
    const xJitter = (rng() - 0.5) * size * 0.04
    const yJitter = (rng() - 0.6) * size * 0.08
    const rotation = (rng() - 0.5) * 4 * (Math.PI / 180)

    ctx.save()
    ctx.translate(curX + xJitter, curY + yJitter)
    ctx.rotate(rotation)
    ctx.font = `${Math.round(sizeJitter)}px "${family}"`
    ctx.fillStyle = '#444444'
    ctx.fillText(char, 0, 0)
    ctx.restore()

    curX += charWidths[i] * compress
  }
}

// ====== Generate & Download ======
async function generate() {
  const sel = selection.value
  if (!sel || !config.text.trim()) {
    ElMessage.warning('请选择文字区域并输入内容')
    return
  }
  const img = originalImage.value
  if (!img) return

  let family: string
  try {
    family = await loadFont(config.font)
  } catch (err: any) {
    ElMessage.error('字体加载失败: ' + err.message)
    return
  }

  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) { ElMessage.error('Canvas 初始化失败'); return }

  ctx.drawImage(img, 0, 0)
  drawHandwritingText(ctx, config.text, sel, family, config.fontSize)

  resultDataUrl.value = canvas.toDataURL('image/png')
  resultImage.value = true
  ElMessage.success('生成完成')
}

function download() {
  if (!resultDataUrl.value) return
  const link = document.createElement('a')
  link.download = 'handwriting-result.png'
  link.href = resultDataUrl.value
  link.click()
  ElMessage.success('已下载')
}

function reset() {
  originalImage.value = null
  selection.value = null
  resultImage.value = false
  resultDataUrl.value = ''
  config.text = getTodayDate()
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
  user-select: none;
}

.canvas-wrap canvas {
  display: block;
  width: 100%;
  height: auto;
}

/* 选区矩形 */
.selection-rect {
  position: absolute;
  border: 2px solid #409eff;
  background: rgba(64, 158, 255, 0.08);
  pointer-events: none;
  z-index: 10;
  box-sizing: border-box;
}

.selection-rect::before {
  content: '';
  position: absolute;
  inset: -4px;
  border: 1px dashed rgba(64, 158, 255, 0.4);
  pointer-events: none;
}

.selection-dragging {
  background: rgba(64, 158, 255, 0.12);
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

.result-img {
  max-width: 100%;
  border-radius: 6px;
  display: block;
}
</style>
