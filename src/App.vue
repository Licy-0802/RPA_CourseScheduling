<template>
  <div class="app-container">
    <el-container>
      <!-- 顶部标题栏 -->
      <el-header class="app-header">
        <div class="header-left">
          <span class="app-icon">⚡</span>
          <span class="app-title">实用工具箱</span>
        </div>
        <div class="header-right">
          <el-tag type="info" size="small">v1.0.0</el-tag>
        </div>
      </el-header>

      <el-main class="app-main">
        <el-tabs v-model="activeTab" type="border-card" class="main-tabs">
          <!-- 数据录入 -->
          <el-tab-pane label="数据录入" name="data">
            <DataInput
              :field-mappings="fieldMappings"
              :data-rows="dataRows"
              @update:fieldMappings="fieldMappings = $event"
              @update:dataRows="dataRows = $event"
            />
          </el-tab-pane>

          <!-- 任务执行 -->
          <el-tab-pane label="任务执行" name="runner">
            <TaskRunner
              :field-mappings="fieldMappings"
              :data-rows="dataRows"
            />
          </el-tab-pane>

          <!-- 手写文字 -->
          <el-tab-pane label="手写文字" name="handwriting">
            <HandwritingTool />
          </el-tab-pane>
        </el-tabs>
      </el-main>
    </el-container>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import DataInput from './views/DataInput.vue'
import TaskRunner from './views/TaskRunner.vue'
import HandwritingTool from './views/HandwritingTool.vue'

interface FieldMapping {
  label: string
  selector: string
  type: 'input' | 'select' | 'click' | 'textarea'
}

interface DataRow {
  [key: string]: string
}

const activeTab = ref('data')

// 全局共享状态
const fieldMappings = ref<FieldMapping[]>([
  { label: '字段1', selector: '', type: 'input' },
])

const dataRows = ref<DataRow[]>([
  { '字段1': '' },
])
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background: #f5f7fa;
}

.app-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #409eff;
  color: white;
  padding: 0 20px;
  height: 50px !important;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.app-icon {
  font-size: 20px;
}

.app-title {
  font-size: 16px;
  font-weight: 600;
}

.header-right .el-tag {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  color: white;
}

.app-main {
  flex: 1;
  padding: 16px;
  overflow: auto;
}

.main-tabs {
  height: 100%;
}

.el-tabs__content {
  padding: 16px;
}
</style>
