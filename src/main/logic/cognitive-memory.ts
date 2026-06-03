/**
 * EDITH Cognitive Memory — Main Process IPC Handler
 *
 * Implements the Cognitive Memory Layer from the EDITH spec:
 *   - Fact storage (long-term user/org knowledge)
 *   - Reflection records (post-execution outcomes for learning)
 *   - Workflow patterns (successful multi-step sequences)
 *   - Keyword-weighted retrieval across all memory types
 *
 * Storage: JSON file in userData/edith_cognitive_memory.json
 */

import { IpcMain, app } from 'electron'
import fs from 'fs/promises'
import path from 'path'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface CognitiveFact {
  id: string
  timestamp: number
  type: 'user_fact' | 'org_knowledge' | 'preference' | 'project_context'
  content: string
  tags: string[]
  accessCount: number
  lastAccessed: number
}

export interface ReflectionRecord {
  id: string
  timestamp: number
  taskType: string
  userInput: string
  toolsUsed: string[]
  success: boolean
  durationMs: number
  errorReason?: string
  feedback?: 'positive' | 'negative' | 'neutral'
  tokenEstimate: number
}

export interface WorkflowPattern {
  id: string
  name: string
  triggerKeywords: string[]
  steps: { tool: string; args: Record<string, any> }[]
  successCount: number
  failCount: number
  avgDurationMs: number
  lastUsed: number
}

export interface TokenUsageRecord {
  date: string // YYYY-MM-DD
  estimatedTokens: number
  callCount: number
  toolCallCount: number
}

interface CognitiveMemoryStore {
  facts: CognitiveFact[]
  reflections: ReflectionRecord[]
  workflows: WorkflowPattern[]
  tokenUsage: TokenUsageRecord[]
  meta: {
    version: number
    createdAt: number
    totalReflections: number
    totalTokensUsed: number
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const getMemoryPath = () =>
  path.join(app.getPath('userData'), 'edith_cognitive_memory.json')

const defaultStore = (): CognitiveMemoryStore => ({
  facts: [],
  reflections: [],
  workflows: [],
  tokenUsage: [],
  meta: {
    version: 2,
    createdAt: Date.now(),
    totalReflections: 0,
    totalTokensUsed: 0
  }
})

let memoryCache: CognitiveMemoryStore | null = null

async function loadMemory(): Promise<CognitiveMemoryStore> {
  if (memoryCache) return memoryCache
  try {
    const data = await fs.readFile(getMemoryPath(), 'utf-8')
    memoryCache = { ...defaultStore(), ...JSON.parse(data) }
    return memoryCache!
  } catch {
    memoryCache = defaultStore()
    return memoryCache
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null

async function saveMemory(store: CognitiveMemoryStore): Promise<void> {
  memoryCache = store
  // Debounce disk writes: batch all saves within a 2-second window
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(async () => {
    try {
      await fs.writeFile(getMemoryPath(), JSON.stringify(store, null, 2))
    } catch (e) {
      console.error('[CognitiveMemory] Save failed:', e)
    }
  }, 2000)
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/** Simple TF-IDF-style keyword score between a query and a text */
function keywordScore(query: string, text: string): number {
  const qWords = query.toLowerCase().split(/\s+/).filter((w) => w.length > 2)
  const tWords = text.toLowerCase()
  let score = 0
  for (const word of qWords) {
    if (tWords.includes(word)) score += 1
  }
  return score / Math.max(qWords.length, 1)
}

// ─── IPC Registration ─────────────────────────────────────────────────────────

export default function registerCognitiveMemory(ipcMain: IpcMain): void {
  // ── Store a fact ──────────────────────────────────────────────────────────
  ipcMain.handle(
    'cm-store-fact',
    async (
      _,
      {
        content,
        type,
        tags
      }: { content: string; type: CognitiveFact['type']; tags?: string[] }
    ) => {
      const store = await loadMemory()

      // Deduplicate: don't store if 90%+ similar content already exists
      const similar = store.facts.find(
        (f) => keywordScore(content, f.content) > 0.85 && f.content.length > 10
      )
      if (similar) {
        similar.accessCount++
        similar.lastAccessed = Date.now()
        await saveMemory(store)
        return { success: true, duplicate: true, id: similar.id }
      }

      const fact: CognitiveFact = {
        id: generateId(),
        timestamp: Date.now(),
        type: type || 'user_fact',
        content,
        tags: tags || [],
        accessCount: 1,
        lastAccessed: Date.now()
      }

      // Keep max 500 facts, evict least accessed when full
      if (store.facts.length >= 500) {
        store.facts.sort((a, b) => a.accessCount - b.accessCount)
        store.facts.shift()
      }

      store.facts.push(fact)
      await saveMemory(store)
      return { success: true, duplicate: false, id: fact.id }
    }
  )

  // ── Retrieve facts by keyword ─────────────────────────────────────────────
  ipcMain.handle('cm-get-facts', async (_, data?: { query?: string; limit?: number }) => {
    const query = data?.query
    const limit = data?.limit
    const store = await loadMemory()
    let facts = store.facts

    if (query && query.trim()) {
      facts = facts
        .map((f) => ({ ...f, _score: keywordScore(query, f.content + ' ' + f.tags.join(' ')) }))
        .filter((f: any) => f._score > 0)
        .sort((a: any, b: any) => b._score - a._score) as any[]
    } else {
      // No query: return most recently accessed
      facts = [...facts].sort((a, b) => b.lastAccessed - a.lastAccessed)
    }

    // Update access count for returned facts
    const top = facts.slice(0, limit || 5)
    const now = Date.now()
    for (const f of top) {
      const stored = store.facts.find((x) => x.id === f.id)
      if (stored) {
        stored.accessCount++
        stored.lastAccessed = now
      }
    }
    await saveMemory(store)
    return top
  })

  // ── Store a reflection record ─────────────────────────────────────────────
  ipcMain.handle('cm-store-reflection', async (_, record: any) => {
    try {
    const store = await loadMemory()

    const reflection: ReflectionRecord = {
      id: generateId(),
      ...record
    }

    // Keep last 2000 reflections
    if (store.reflections.length >= 2000) {
      store.reflections.shift()
    }

    store.reflections.push(reflection)
    store.meta.totalReflections++
    store.meta.totalTokensUsed += record.tokenEstimate || 0

    // Update daily token usage
    const today = new Date().toISOString().split('T')[0]
    const dayRecord = store.tokenUsage.find((r) => r.date === today)
    if (dayRecord) {
      dayRecord.estimatedTokens += record.tokenEstimate || 0
      dayRecord.callCount++
      if (record.toolsUsed.length > 0) dayRecord.toolCallCount++
    } else {
      store.tokenUsage.push({
        date: today,
        estimatedTokens: record.tokenEstimate || 0,
        callCount: 1,
        toolCallCount: record.toolsUsed.length > 0 ? 1 : 0
      })
      // Keep 90 days of history
      if (store.tokenUsage.length > 90) store.tokenUsage.shift()
    }

    await saveMemory(store)
    return { success: true, id: reflection.id }
    } catch (e) {
      console.error('[CognitiveMemory] store-reflection failed:', e)
      return { success: false, id: '' }
    }
  })

  // ── Get reflections (for analytics / debugging) ───────────────────────────
  ipcMain.handle('cm-get-reflections', async (_, { limit, taskType }: { limit?: number; taskType?: string }) => {
    const store = await loadMemory()
    let records = store.reflections

    if (taskType) {
      records = records.filter((r) => r.taskType === taskType)
    }

    return records.slice(-(limit || 50)).reverse()
  })

  // ── Store a workflow pattern ──────────────────────────────────────────────
  ipcMain.handle(
    'cm-store-workflow',
    async (
      _,
      pattern: Omit<WorkflowPattern, 'id' | 'successCount' | 'failCount' | 'avgDurationMs' | 'lastUsed'>
    ) => {
      const store = await loadMemory()

      // Check if similar workflow already exists (by trigger keywords overlap)
      const existing = store.workflows.find((w) => {
        const overlap = w.triggerKeywords.filter((k) =>
          pattern.triggerKeywords.includes(k)
        ).length
        return overlap / Math.max(w.triggerKeywords.length, 1) > 0.6
      })

      if (existing) {
        existing.successCount++
        existing.lastUsed = Date.now()
        // Merge trigger keywords
        for (const kw of pattern.triggerKeywords) {
          if (!existing.triggerKeywords.includes(kw)) {
            existing.triggerKeywords.push(kw)
          }
        }
        await saveMemory(store)
        return { success: true, merged: true, id: existing.id }
      }

      const workflow: WorkflowPattern = {
        id: generateId(),
        name: pattern.name,
        triggerKeywords: pattern.triggerKeywords,
        steps: pattern.steps,
        successCount: 1,
        failCount: 0,
        avgDurationMs: 0,
        lastUsed: Date.now()
      }

      // Keep max 100 workflows
      if (store.workflows.length >= 100) {
        store.workflows.sort((a, b) => a.successCount - b.successCount)
        store.workflows.shift()
      }

      store.workflows.push(workflow)
      await saveMemory(store)
      return { success: true, merged: false, id: workflow.id }
    }
  )

  // ── Get workflows matching a query ────────────────────────────────────────
  ipcMain.handle('cm-get-workflows', async (_, data?: { query?: string; limit?: number }) => {
    const query = data?.query
    const limit = data?.limit
    const store = await loadMemory()
    let workflows = store.workflows

    if (query) {
      workflows = workflows
        .map((w) => ({
          ...w,
          _score: keywordScore(query, w.triggerKeywords.join(' ') + ' ' + w.name)
        }))
        .filter((w: any) => w._score > 0)
        .sort((a: any, b: any) => b._score * b.successCount - a._score * a.successCount) as any[]
    }

    return workflows.slice(0, limit || 5)
  })

  // ── Get token usage stats ─────────────────────────────────────────────────
  ipcMain.handle('cm-get-stats', async () => {
    const store = await loadMemory()
    const successRate = store.meta.totalReflections > 0
      ? store.reflections.filter((r) => r.success).length / store.reflections.length
      : 0

    // Tool usage frequency
    const toolFreq: Record<string, number> = {}
    for (const r of store.reflections) {
      for (const t of r.toolsUsed) {
        toolFreq[t] = (toolFreq[t] || 0) + 1
      }
    }

    return {
      totalFacts: store.facts.length,
      totalReflections: store.meta.totalReflections,
      totalTokensUsed: store.meta.totalTokensUsed,
      totalWorkflows: store.workflows.length,
      successRate: Math.round(successRate * 100),
      tokenUsageLast7Days: store.tokenUsage.slice(-7),
      topTools: Object.entries(toolFreq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([tool, count]) => ({ tool, count }))
    }
  })

  // ── Full keyword search across all memory types ───────────────────────────
  ipcMain.handle('cm-keyword-search', async (_, { query, limit }: { query: string; limit?: number }) => {
    const store = await loadMemory()
    const results: { type: string; content: string; score: number }[] = []

    for (const f of store.facts) {
      const score = keywordScore(query, f.content + ' ' + f.tags.join(' '))
      if (score > 0.1) results.push({ type: 'fact', content: f.content, score })
    }

    for (const w of store.workflows) {
      const score = keywordScore(query, w.name + ' ' + w.triggerKeywords.join(' '))
      if (score > 0.1) {
        results.push({
          type: 'workflow',
          content: `Workflow "${w.name}" (${w.successCount} successes): ${w.steps.map((s) => s.tool).join(' → ')}`,
          score
        })
      }
    }

    results.sort((a, b) => b.score - a.score)
    return results.slice(0, limit || 8)
  })

  // ── Clear all memory (used in Settings) ──────────────────────────────────
  ipcMain.handle('cm-clear-all', async () => {
    memoryCache = defaultStore()
    await saveMemory(memoryCache)
    return { success: true }
  })
}
