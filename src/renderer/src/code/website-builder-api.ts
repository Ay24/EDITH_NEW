import { getLMStudioConfig } from '@renderer/config/LMStudioConfig'

export const buildAnimatedWebsite = async (prompt: string) => {
  try {
    const { baseUrl, chatModel } = getLMStudioConfig()
    const res = await window.electron.ipcRenderer.invoke('build-animated-website', {
      prompt,
      lmStudioUrl: baseUrl,
      chatModel
    })
    if (res.success) {
      return `✅ Website generated successfully and saved to ${res.filePath}.`
    } else {
      return `❌ System Error during synthesis: ${res.error}`
    }
  } catch (error) {
    return `System Error: Unable to connect to EDITH Live Forge — Is LM Studio running?`
  }
}
