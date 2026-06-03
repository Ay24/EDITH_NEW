import { IpcMain, app } from 'electron'
import axios from 'axios'
import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'

const getStateDir = () => path.join(app.getPath('userData'), 'iris_scan_states')

interface ScanState {
  dirPath: string
  processedFiles: string[]
  vectorDB: { filePath: string; chunk: string; embedding: number[] }[]
}

const getStateFilePath = (dirPath: string) => {
  const hash = crypto.createHash('md5').update(path.normalize(dirPath)).digest('hex')
  return path.join(getStateDir(), `${hash}.json`)
}

const saveState = async (state: ScanState) => {
  try {
    await fs.mkdir(getStateDir(), { recursive: true })
    await fs.writeFile(getStateFilePath(state.dirPath), JSON.stringify(state, null, 2))
  } catch (e) {}
}

const loadState = async (dirPath: string): Promise<ScanState | null> => {
  try {
    await fs.mkdir(getStateDir(), { recursive: true })
    const data = await fs.readFile(getStateFilePath(dirPath), 'utf-8')
    return JSON.parse(data)
  } catch {
    return null
  }
}

let vectorDB: { filePath: string; chunk: string; embedding: number[] }[] = []
let processedFiles = new Set<string>()
let isCancelled = false

const cosineSimilarity = (vecA: number[], vecB: number[]) => {
  let dot = 0, normA = 0, normB = 0
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i]
    normA += vecA[i] * vecA[i]
    normB += vecB[i] * vecB[i]
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Call LM Studio embedding endpoint (OpenAI-compatible) */
async function getEmbedding(texts: string[], lmUrl: string, embedModel: string): Promise<number[][]> {
  const res = await axios.post(`${lmUrl}/v1/embeddings`, {
    model: embedModel, input: texts
  }, {
    headers: { 'Content-Type': 'application/json' },
    validateStatus: () => true
  })
  if (res.status !== 200) throw new Error(`LM Studio embedding error: ${res.status}`)
  return res.data.data.map((d: any) => d.embedding)
}

/** Call LM Studio chat completions (OpenAI-compatible) */
async function lmChat(messages: any[], lmUrl: string, chatModel: string): Promise<string> {
  const res = await axios.post(`${lmUrl}/v1/chat/completions`, {
    model: chatModel, messages, temperature: 0.3, max_tokens: 1024
  }, {
    headers: { 'Content-Type': 'application/json' },
    validateStatus: () => true
  })
  if (res.status !== 200) throw new Error(`LM Studio chat error: ${res.status}`)
  return res.data.choices[0]?.message?.content || 'No response.'
}

export default function registerOracle({ ipcMain }: { ipcMain: IpcMain }) {
  ipcMain.handle('cancel-ingestion', () => {
    isCancelled = true
    return { success: true }
  })

  ipcMain.handle('ingest-codebase', async (event, { dirPath, lmStudioUrl, embedModel }) => {
    try {
      const lmUrl = lmStudioUrl || 'http://localhost:1234'
      const embModel = embedModel || 'text-embedding-nomic-embed-text-v1.5'
      const targetPath = path.normalize(dirPath.trim())
      isCancelled = false

      const prevState = await loadState(targetPath)
      if (prevState) {
        vectorDB = prevState.vectorDB
        processedFiles = new Set(prevState.processedFiles)
      } else {
        vectorDB = []
        processedFiles = new Set()
      }

      const ignoreDirs = ['node_modules', '.git', 'dist', 'build', '.next', 'out', 'public']
      const ignoreFiles = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'package.json', 'tsconfig.json']
      const allowedExts = ['.js', '.ts', '.jsx', '.tsx', '.py', '.md']
      let allFiles: string[] = []

      async function fastScan(currentPath: string) {
        if (isCancelled) return
        let entries
        try { entries = await fs.readdir(currentPath, { withFileTypes: true }) } catch { return }
        for (const entry of entries) {
          const fullPath = path.join(currentPath, entry.name)
          if (entry.isDirectory() && !ignoreDirs.includes(entry.name)) {
            await fastScan(fullPath)
          } else if (entry.isFile() && allowedExts.includes(path.extname(entry.name)) && !ignoreFiles.includes(entry.name)) {
            allFiles.push(fullPath)
          }
        }
      }

      event.sender.send('oracle-progress', { status: 'scanning', file: 'Initializing...', totalFound: 0 })
      await fastScan(targetPath)

      if (isCancelled) return { success: false, error: 'Aborted by user.' }

      const filesToProcess = allFiles.filter((f) => !processedFiles.has(f))
      const filesWithStats = await Promise.all(filesToProcess.map(async (f) => ({ path: f, size: (await fs.stat(f)).size })))
      filesWithStats.sort((a, b) => a.size - b.size)
      const sortedFilesToProcess = filesWithStats.map((f) => f.path)

      event.sender.send('oracle-progress', {
        status: 'scanning', file: 'Scan Complete', totalFound: allFiles.length,
        filesProcessed: processedFiles.size, chunks: vectorDB.length
      })

      for (let i = 0; i < sortedFilesToProcess.length; i++) {
        if (isCancelled) { event.sender.send('oracle-progress', { status: 'cancelled' }); break }

        const fullPath = sortedFilesToProcess[i]
        const fileName = path.basename(fullPath)

        event.sender.send('oracle-progress', {
          status: 'reading', file: fileName, filesProcessed: processedFiles.size,
          totalFiles: allFiles.length, chunks: vectorDB.length
        })

        const stats = await fs.stat(fullPath)
        if (stats.size > 100000) continue
        const content = await fs.readFile(fullPath, 'utf-8')
        const rawChunks = content.match(/[\s\S]{1,1500}/g) || []
        const validChunks = rawChunks.filter((c) => c.trim().length > 10)
        if (validChunks.length === 0) { processedFiles.add(fullPath); continue }

        try {
          const textInputs = validChunks.map((chunk) => `File: ${fileName}\n\n${chunk}`)
          const embeddings = await getEmbedding(textInputs, lmUrl, embModel)
          embeddings.forEach((emb, idx) => {
            vectorDB.push({ filePath: fullPath, chunk: validChunks[idx], embedding: emb })
          })

          processedFiles.add(fullPath)
          await saveState({ dirPath: targetPath, processedFiles: Array.from(processedFiles), vectorDB })

          event.sender.send('oracle-progress', {
            status: 'embedded', file: fileName, filesProcessed: processedFiles.size,
            totalFiles: allFiles.length, chunks: vectorDB.length
          })
          await sleep(500)
        } catch (apiError) {
          await sleep(1000)
        }
      }

      return { success: true, totalChunks: vectorDB.length, wasResumed: !!prevState }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  ipcMain.handle('consult-oracle', async (_event, { query, lmStudioUrl, chatModel, embedModel }) => {
    try {
      if (vectorDB.length === 0) return { success: false, answer: 'Error: No files loaded into memory.' }

      const lmUrl = lmStudioUrl || 'http://localhost:1234'
      const cModel = chatModel || 'llama-3.2-3b-instruct'
      const embModel = embedModel || 'text-embedding-nomic-embed-text-v1.5'

      const [queryEmbedding] = await getEmbedding([query], lmUrl, embModel)

      const rankedChunks = vectorDB
        .map((item) => ({ ...item, score: cosineSimilarity(queryEmbedding, item.embedding) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)

      const contextText = rankedChunks.map((c) => `// File: ${c.filePath}\n${c.chunk}`).join('\n\n')

      const answer = await lmChat([
        { role: 'system', content: "You are an elite coding assistant. Answer the user's question based ONLY on the provided codebase context. Give direct code snippets and explanations. Be concise." },
        { role: 'user', content: `Context:\n${contextText}\n\nQuestion: ${query}` }
      ], lmUrl, cModel)

      return { success: true, answer, scannedFiles: rankedChunks.map((c) => c.filePath) }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })
}
