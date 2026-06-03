<template>
  <div class="data-input">
    <!-- 字段配置区域 -->
    <el-card class="section-card" shadow="never">
      <template #header>
        <div class="card-header">
          <span>📋 字段配置</span>
          <span class="card-hint">定义需要填写的字段名称、页面选择器和填写方式</span>
        </div>
      </template>

      <el-table :data="fieldMappings" border stripe size="small">
        <el-table-column label="字段名称" min-width="120">
          <template #default="{ row }">
            <el-input v-model="row.label" placeholder="如：姓名" />
          </template>
        </el-table-column>

        <el-table-column label="CSS 选择器" min-width="200">
          <template #default="{ row }">
            <el-input v-model="row.selector" placeholder="如：#name 或 .input-name" />
          </template>
        </el-table-column>

        <el-table-column label="填写方式" width="130">
          <template #default="{ row }">
            <el-select v-model="row.type">
              <el-option label="输入框" value="input" />
              <el-option label="文本域" value="textarea" />
              <el-option label="下拉选择（原生select）" value="select" />
              <el-option label="下拉选择（自定义组件）" value="select-custom" />
              <el-option label="下拉选择（Select2）" value="select2" />
              <el-option label="点击" value="click" />
            </el-select>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="80" align="center">
          <template #default="{ $index }">
            <el-button type="danger" link size="small" @click="removeField($index)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="action-bar">
        <el-button type="primary" size="small" @click="addField">+ 添加字段</el-button>
      </div>
    </el-card>

    <!-- 数据录入区域 -->
    <el-card class="section-card" shadow="never" style="margin-top: 16px">
      <template #header>
        <div class="card-header">
          <span>📝 数据录入</span>
          <span class="card-hint">每行对应一次表单填写，字段名需与上方配置一致</span>
        </div>
      </template>

      <el-table :data="dataRows" border stripe size="small">
        <el-table-column type="index" label="#" width="50" align="center" />

        <el-table-column
          v-for="field in fieldMappings"
          :key="field.label"
          :label="field.label"
          :min-width="120"
        >
          <template #default="{ row }">
            <el-input
              v-if="field.type === 'input' || field.type === 'textarea' || field.type === 'select-custom' || field.type === 'select2'"
              v-model="row[field.label]"
              :placeholder="field.type === 'select-custom' || field.type === 'select2' ? '填写要选择的选项文本' : '请输入' + field.label"
              size="small"
            />
            <el-select
              v-else-if="field.type === 'select'"
              v-model="row[field.label]"
              placeholder="请选择"
              size="small"
            >
              <el-option label="选项1" value="option1" />
              <el-option label="选项2" value="option2" />
            </el-select>
            <el-checkbox
              v-else-if="field.type === 'click'"
              v-model="row[field.label]"
              :true-value="'true'"
              :false-value="'false'"
            />
          </template>
        </el-table-column>

        <el-table-column label="操作" width="80" align="center">
          <template #default="{ $index }">
            <el-button type="danger" link size="small" @click="removeRow($index)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="action-bar">
        <el-button type="primary" size="small" @click="addRow">+ 添加一行</el-button>
        <el-button size="small" @click="addMultipleRows">批量添加</el-button>
        <el-button size="small" @click="clearAllData">清空数据</el-button>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'

interface FieldMapping {
  label: string
  selector: string
  type: 'input' | 'select' | 'select-custom' | 'click' | 'textarea'
}

interface DataRow {
  [key: string]: string
}

const props = defineProps<{
  fieldMappings: FieldMapping[]
  dataRows: DataRow[]
}>()

const emit = defineEmits<{
  'update:fieldMappings': [value: FieldMapping[]]
  'update:dataRows': [value: DataRow[]]
}>()

// 字段操作
function addField() {
  const newMappings = [...props.fieldMappings, { label: `字段${props.fieldMappings.length + 1}`, selector: '', type: 'input' as const }]
  emit('update:fieldMappings', newMappings)
  // 同步给每行数据添加新字段
  const newRows = props.dataRows.map(row => ({
    ...row,
    [`字段${props.fieldMappings.length + 1}`]: '',
  }))
  emit('update:dataRows', newRows)
}

function removeField(index: number) {
  const field = props.fieldMappings[index]
  const newMappings = props.fieldMappings.filter((_, i) => i !== index)
  emit('update:fieldMappings', newMappings)
  // 同步删除每行中对应字段
  const newRows = props.dataRows.map(row => {
    const newRow = { ...row }
    delete newRow[field.label]
    return newRow
  })
  emit('update:dataRows', newRows)
}

// 数据行操作
function addRow() {
  const newRow: DataRow = {}
  props.fieldMappings.forEach(f => {
    newRow[f.label] = ''
  })
  emit('update:dataRows', [...props.dataRows, newRow])
}

function addMultipleRows() {
  ElMessageBox.prompt('请输入要添加的行数', '批量添加', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    inputPattern: /^[1-9]\d*$/,
    inputErrorMessage: '请输入正整数',
  }).then(({ value }) => {
    const count = parseInt(value)
    const newRows = [...props.dataRows]
    for (let i = 0; i < count; i++) {
      const row: DataRow = {}
      props.fieldMappings.forEach(f => {
        row[f.label] = ''
      })
      newRows.push(row)
    }
    emit('update:dataRows', newRows)
    ElMessage.success(`已添加 ${count} 行`)
  }).catch(() => {})
}

function removeRow(index: number) {
  emit('update:dataRows', props.dataRows.filter((_, i) => i !== index))
}

function clearAllData() {
  ElMessageBox.confirm('确认清空所有数据？此操作不可恢复', '警告', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  }).then(() => {
    const emptyRows: DataRow[] = []
    const row: DataRow = {}
    props.fieldMappings.forEach(f => {
      row[f.label] = ''
    })
    emptyRows.push(row)
    emit('update:dataRows', emptyRows)
    ElMessage.success('已清空')
  }).catch(() => {})
}
</script>

<style scoped>
.data-input {
  width: 100%;
}

.section-card {
  border-radius: 8px;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.card-hint {
  font-size: 12px;
  color: #909399;
}

.action-bar {
  margin-top: 12px;
  display: flex;
  gap: 8px;
}
</style>
