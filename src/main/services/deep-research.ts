import { IpcMain } from 'electron'
import { tavily } from '@tavily/core'
import axios from 'axios'

export default function registerDeepResearch({ ipcMain }: { ipcMain: IpcMain }) {
  ipcMain.handle('execute-deep-research', async (event, { query, tavilyKey, lmStudioUrl, chatModel }) => {
    try {
      const lmUrl = lmStudioUrl || 'http://localhost:1234'
      const cModel = chatModel || 'llama-3.2-3b-instruct'

      event.sender.send('oracle-progress', {
        status: 'scanning', file: 'EDITH Neural Search Active...', totalFound: 1
      })

      let rawContext = ''

      // Tavily web search is optional — use it only if a key is provided
      if (tavilyKey && tavilyKey.trim()) {
        const tvly = tavily({ apiKey: tavilyKey })
        const tavilyData = await tvly.search(query, {
          searchDepth: 'advanced',
          includeAnswer: true,
          maxResults: 5
        })
        rawContext = tavilyData.results
          .map((r: any) => `Source: ${r.url}\nContent: ${r.content}`)
          .join('\n\n')
      } else {
        rawContext = `[No live web context available — Tavily key not configured. Answering from model knowledge only.]`
      }

      event.sender.send('oracle-progress', {
        status: 'reading', file: 'LM Studio Synthesizing Data...', totalFound: 2
      })

      const prompt = `You are an elite research analyst. Answer: "${query}".
Output ONLY a JSON object with a key "summary" containing a detailed, well-formatted markdown summary of your findings.
Context: ${rawContext}`

      const res = await axios.post(`${lmUrl}/v1/chat/completions`, {
        model: cModel,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.4,
        max_tokens: 2048,
        response_format: { type: 'json_object' }
      }, {
        headers: { 'Content-Type': 'application/json' },
        validateStatus: () => true
      })

      if (res.status !== 200) throw new Error(`LM Studio error: ${res.status} ${JSON.stringify(res.data)}`)

      const data = res.data
      const jsonString = data.choices[0]?.message?.content || '{"summary": "No data generated."}'

      let extractedSummary = 'No data generated.'
      try {
        const parsedData = JSON.parse(jsonString)
        extractedSummary = parsedData.summary || extractedSummary
      } catch {
        extractedSummary = jsonString
      }

      event.sender.send('oracle-progress', {
        status: 'embedded', file: 'Research synthesis complete...', totalFound: 3
      })

      return { success: true, summary: extractedSummary }
    } catch (error) {
      return { success: false, error: String(error) }
    }
  })
}
