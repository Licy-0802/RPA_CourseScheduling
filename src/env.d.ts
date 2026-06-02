/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

interface Window {
  rpaAPI: {
    runAutomation: (config: any) => Promise<{ success: boolean; data?: any; error?: string }>
    stopAutomation: () => Promise<{ success: boolean; error?: string }>
    onProgress: (callback: (progress: any) => void) => () => void
  }
}
