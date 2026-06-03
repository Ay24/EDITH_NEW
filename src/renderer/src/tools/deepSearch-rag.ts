import { getLMStudioConfig } from '@renderer/config/LMStudioConfig'

export const runDeepResearch = async (query: string): Promise<string> => {
  try {
    window.dispatchEvent(new CustomEvent('deep-research-start', { detail: { query } }))

    const { baseUrl, chatModel } = getLMStudioConfig()
    // Tavily is optional — pass empty string if not configured
    const tavilyKey = localStorage.getItem('iris_tailvy_api_key') || ''

    const result = await window.electron.ipcRenderer.invoke('execute-deep-research', {
      query,
      tavilyKey,
      lmStudioUrl: baseUrl,
      chatModel
    })

    if (result.success) {
      window.dispatchEvent(
        new CustomEvent('deep-research-done', {
          detail: { success: true, summary: result.summary }
        })
      )
      return `✅ Research complete. Summary: ${result.summary}`
    }

    window.dispatchEvent(new CustomEvent('deep-research-done', { detail: { success: false } }))
    return `❌ Research failed: ${result.error}`
  } catch (error) {
    return `❌ System failure: ${String(error)}`
  }
}
