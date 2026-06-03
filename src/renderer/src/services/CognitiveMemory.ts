/**
 * EDITH Cognitive Memory Client (Renderer)
 *
 * Renderer-side client for the Cognitive Memory Layer.
 * Communicates with the main process cognitive-memory IPC handlers.
 *
 * Responsibilities:
 *   - Pre-request memory retrieval (inject relevant context into system prompt)
 *   - Post-execution fact extraction and storage
 *   - Workflow pattern recognition
 *   - Memory-first gate (answer from memory before calling LLM)
 */

export interface MemoryContext {
  facts: string[]
  workflows: string[]
  combined: string  // Formatted context string for system prompt injection
  hasRelevantMemory: boolean
}

// Simple localStorage cache to avoid IPC on every call
const LOCAL_CACHE_KEY = 'edith_mem_cache'
const CACHE_TTL_MS = 5 * 60 * 1000  // 5 minutes

interface LocalCache {
  timestamp: number
  facts: string[]
}

function getLocalCache(): LocalCache | null {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY)
    if (!raw) return null
    const cache: LocalCache = JSON.parse(raw)
    if (Date.now() - cache.timestamp > CACHE_TTL_MS) return null
    return cache
  } catch { return null }
}

function setLocalCache(facts: string[]): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify({ timestamp: Date.now(), facts }))
  } catch {}
}

// ─── CognitiveMemory Client ───────────────────────────────────────────────────

export class CognitiveMemoryClient {
  private ipc = window.electron?.ipcRenderer

  private async invoke<T>(channel: string, args?: any): Promise<T> {
    if (!this.ipc) return null as any
    return this.ipc.invoke(channel, args)
  }

  /**
   * Retrieve memory context relevant to a user query.
   * Used to inject into the system prompt before every LLM call.
   */
  async retrieveContext(query: string): Promise<MemoryContext> {
    try {
      // Run fact search and workflow search in parallel
      const [facts, workflows] = await Promise.all([
        this.invoke<any[]>('cm-get-facts', { query, limit: 4 }),
        this.invoke<any[]>('cm-get-workflows', { query, limit: 2 })
      ])

      const factStrings = (facts || []).map((f: any) => `• ${f.content}`)
      const workflowStrings = (workflows || []).map(
        (w: any) => `• Workflow "${w.name}": ${w.steps?.map((s: any) => s.tool).join(' → ')}`
      )

      const hasRelevantMemory = factStrings.length > 0 || workflowStrings.length > 0

      let combined = ''
      if (hasRelevantMemory) {
        combined = '\n# 🧠 MEMORY CONTEXT\n'
        if (factStrings.length > 0) {
          combined += `Known facts:\n${factStrings.join('\n')}\n`
        }
        if (workflowStrings.length > 0) {
          combined += `Relevant workflows:\n${workflowStrings.join('\n')}\n`
        }
      }

      return { facts: factStrings, workflows: workflowStrings, combined, hasRelevantMemory }
    } catch {
      return { facts: [], workflows: [], combined: '', hasRelevantMemory: false }
    }
  }

  /**
   * Extract and store facts from AI response or user input.
   * Called post-execution to build the organizational knowledge base.
   */
  async extractAndStoreFacts(userInput: string, aiResponse: string): Promise<void> {
    try {
      const factsToStore: string[] = []

      // Pattern: "My [thing] is [value]" or "I [verb] [thing]"
      const userPatterns = [
        /(?:my|our)\s+(name|birthday|address|email|phone|preference|hobby|job|company|project)\s+is\s+(.+)/gi,
        /I\s+(?:like|prefer|hate|love|use|work at|live in)\s+(.+)/gi,
        /(?:remember|note|save)\s+that\s+(.+)/gi,
        /my\s+\w+\s+is\s+(.+)/gi
      ]

      for (const pattern of userPatterns) {
        const matches = [...userInput.matchAll(pattern)]
        for (const match of matches) {
          const content = match[0].trim()
          if (content.length > 10 && content.length < 200) {
            factsToStore.push(content)
          }
        }
      }

      for (const fact of factsToStore.slice(0, 3)) {
        await this.invoke('cm-store-fact', {
          content: fact,
          type: 'user_fact',
          tags: ['auto-extracted']
        })
      }
    } catch {}
  }

  /**
   * Store a fact explicitly (called by save_core_memory tool).
   */
  async storeFact(content: string, type = 'user_fact', tags: string[] = []): Promise<void> {
    try {
      await this.invoke('cm-store-fact', { content, type, tags })
    } catch {}
  }

  /**
   * Store a successful workflow pattern for future reuse.
   */
  async storeWorkflow(
    name: string,
    triggerKeywords: string[],
    steps: { tool: string; args: Record<string, any> }[]
  ): Promise<void> {
    try {
      await this.invoke('cm-store-workflow', { name, triggerKeywords, steps })
    } catch {}
  }

  /**
   * Get analytics stats (for Settings dashboard).
   */
  async getStats(): Promise<any> {
    try {
      return await this.invoke('cm-get-stats')
    } catch { return null }
  }

  /**
   * Full keyword search across all memory types.
   */
  async search(query: string, limit = 8): Promise<any[]> {
    try {
      return await this.invoke('cm-keyword-search', { query, limit })
    } catch { return [] }
  }
}

export const cognitiveMemory = new CognitiveMemoryClient()
