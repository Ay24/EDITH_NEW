import { ipcMain, BrowserWindow, app } from 'electron'
import path from 'path'
import fs from 'fs/promises'
import axios from 'axios'

let previewWin: BrowserWindow | null = null

export default function registerWebsiteBuilder() {
  ipcMain.handle('build-animated-website', async (event, { prompt, lmStudioUrl, chatModel }) => {
    if (!event) return
    try {
      const lmUrl = lmStudioUrl || 'http://localhost:1234'
      const cModel = chatModel || 'llama-3.2-3b-instruct'

      previewWin = new BrowserWindow({
        width: 1280, height: 720,
        title: 'EDITH Live Forge :: Web Synthesis',
        backgroundColor: '#050505',
        autoHideMenuBar: true,
        webPreferences: { nodeIntegration: false, contextIsolation: true }
      })

      const shellHtml = `<html><body style="margin:0; overflow:hidden; background: #050505;">
        <div id="loader" style="position:absolute; top:10px; left:10px; color:#00ffaa; font-family:monospace; font-size:12px; z-index:9999; text-shadow: 0 0 5px #00ffaa;">[ EDITH LIVE FORGE :: LM Studio Synthesizing... ]</div>
        <iframe id="live-frame" style="width:100vw; height:100vh; border:none;"></iframe>
      </body></html>`
      await previewWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(shellHtml)}`)

      const sysPrompt = `You are an elite, Awwwards-winning frontend developer.
Build a highly animated, visually stunning website based on the user prompt.
CRITICAL RULES:
1. FORMAT: Single HTML file. Start strictly with <!DOCTYPE html>. NO markdown fences.
2. TECH STACK: Tailwind CSS CDN, GSAP CDN.
3. IMAGES: Use "https://picsum.photos/1920/1080?random={1-50}" for backgrounds, "https://i.pravatar.cc/150?img={1-50}" for avatars.
4. Include 5-6 distinct sections: Hero, About, Features/Services, Showcase, CTA/Footer.
5. Use GSAP animations, hover effects, glassmorphism.
OUTPUT ONLY RAW HTML.`

      const response = await axios({
        method: 'POST',
        url: `${lmUrl}/v1/chat/completions`,
        data: {
          model: cModel,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: `USER PROMPT: ${prompt}` }
          ],
          stream: true,
          temperature: 0.7,
          max_tokens: 8192
        },
        responseType: 'stream',
        validateStatus: () => true
      })

      if (response.status !== 200) throw new Error(`LM Studio error: ${response.status}`)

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
              let cleanCode = fullCode.replace(/^```html\n?/, '').replace(/```$/, '')
              const safeCode = encodeURIComponent(cleanCode)
              if (previewWin && !previewWin.isDestroyed()) {
                previewWin.webContents.executeJavaScript(
                  `document.getElementById('live-frame').srcdoc = decodeURIComponent('${safeCode.replace(/'/g, "\\'")}');`
                ).catch(() => {})
              }
            }
          } catch {}
        }
      })

      await new Promise((resolve, reject) => {
        response.data.on('end', () => resolve(null))
        response.data.on('error', reject)
      })

      if (previewWin && !previewWin.isDestroyed()) {
        previewWin.webContents.executeJavaScript(
          `document.getElementById('loader').innerText = '[ SYNTHESIS COMPLETE ]'; setTimeout(() => document.getElementById('loader').style.display = 'none', 3000);`
        ).catch(() => {})
      }

      const dirPath = path.join(app.getPath('userData'), 'Websites')
      await fs.mkdir(dirPath, { recursive: true })
      const filePath = path.join(dirPath, `website_${Date.now()}.html`)
      const finalSaveCode = fullCode.replace(/^```html\n?/, '').replace(/```$/, '')
      await fs.writeFile(filePath, finalSaveCode.trim(), 'utf-8')

      return { success: true, filePath }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })
}
