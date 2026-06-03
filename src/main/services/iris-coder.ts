import fs from 'fs'
import path from 'path'
import { IpcMain, App } from 'electron'
import { exec } from 'child_process'
import axios from 'axios'

export default function registerIrisCoder({ ipcMain, app }: { ipcMain: IpcMain; app: App }) {
  const PROJECTS_DIR = path.resolve(app.getPath('userData'), 'Projects')
  if (!fs.existsSync(PROJECTS_DIR)) fs.mkdirSync(PROJECTS_DIR, { recursive: true })

  ipcMain.handle('start-live-coding', async (event, { prompt, filename, lmStudioUrl, chatModel }) => {
    try {
      const filePath = path.join(PROJECTS_DIR, filename)
      const lmUrl = lmStudioUrl || 'http://localhost:1234'
      const cModel = chatModel || 'llama-3.2-3b-instruct'

      fs.writeFileSync(filePath, '// EDITH Neural Forge — LM Studio stream connecting...\n')

      const response = await axios({
        method: 'POST',
        url: `${lmUrl}/v1/chat/completions`,
        data: {
          model: cModel,
          messages: [
            {
              role: 'system',
              content: 'You are an elite developer. Output ONLY raw code with no markdown fences, no explanations.'
            },
            {
              role: 'user',
              content: `Write the complete code for: "${prompt}". Output ONLY the raw code for the file ${filename}.`
            }
          ],
          stream: true,
          temperature: 0.2,
          max_tokens: 4096
        },
        responseType: 'stream',
        validateStatus: () => true
      })

      if (response.status !== 200) {
        throw new Error(`LM Studio error: ${response.status} — Is LM Studio running at ${lmUrl}?`)
      }

      let fullCode = ''
      let buffer = ''

      response.data.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8')
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const jsonStr = line.slice(6).trim()
          if (jsonStr === '[DONE]') continue
          try {
            const parsed = JSON.parse(jsonStr)
            const text = parsed.choices?.[0]?.delta?.content
            if (text) {
              fullCode += text
              event.sender.send('live-code-chunk', text)
            }
          } catch {}
        }
      })

      await new Promise((resolve, reject) => {
        response.data.on('end', () => resolve(null))
        response.data.on('error', reject)
      })

      fs.writeFileSync(filePath, fullCode)
      return { success: true, filePath }
    } catch (err) {
      event.sender.send('live-code-chunk', `\n\n❌ [SYSTEM FAILURE]: ${String(err)}`)
      return { success: false, error: String(err) }
    }
  })

  ipcMain.handle('open-in-vscode', async (_event, filePath) => {
    try {
      exec(`code "${filePath}"`)
      return { success: true }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })
}
