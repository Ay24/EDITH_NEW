/**
 * EDITH Reflection Engine — Post-Execution Learning & Adaptive Optimization
 *
 * Implements the Reflection & Adaptive Optimization layer from the EDITH spec:
 *   - After each task: Task → Result → Evaluation → Insight Extraction → Knowledge Update
 *   - Tracks tool success rates for preference learning
 *   - Detects repeated failure patterns and adapts routing
 *   - Stores successful multi-step workflows for future reuse
 *   - Provides analytics for the Settings dashboard
 */

import { cognitiveMemory } from './CognitiveMemory'

export interface ExecutionRecord {
  taskType: string
  userInput: string
  toolsUsed: string[]
  toolArgs: Record<string, any>[]
  success: boolean
  durationMs: number
  errorReason?: string
  tokenEstimate: number
}

// ─── Tool Success Tracker (in-memory, session only) ──────────────────────────

interface ToolStats {
  calls: number
  successes: number
  totalDurationMs: number
  lastUsed: number
}

// ─── Reflection Engine ────────────────────────────────────────────────────────

export class ReflectionEngine {
  private sessionStats: Record<string, ToolStats> = {}
  private pendingWorkflowSteps: { tool: string; args: Record<string, any> }[] = []
  private currentTaskStart = 0
  private currentTaskInput = ''
  private currentTaskType = ''

  /** Called BEFORE a task begins */
  startTask(userInput: string, taskType: string): void {
    this.currentTaskStart = Date.now()
    this.currentTaskInput = userInput
    this.currentTaskType = taskType
    this.pendingWorkflowSteps = []
  }

  /** Called after EACH tool execution within a task */
  recordToolExecution(toolName: string, args: any, success: boolean, durationMs: number): void {
    // Update session stats
    if (!this.sessionStats[toolName]) {
      this.sessionStats[toolName] = { calls: 0, successes: 0, totalDurationMs: 0, lastUsed: 0 }
    }
    const stat = this.sessionStats[toolName]
    stat.calls++
    if (success) stat.successes++
    stat.totalDurationMs += durationMs
    stat.lastUsed = Date.now()

    // Accumulate workflow steps
    if (success) {
      this.pendingWorkflowSteps.push({ tool: toolName, args: this.sanitizeArgs(args) })
    }
  }

  /** Called AFTER a task completes (success or failure) */
  async finalizeTask(record: ExecutionRecord): Promise<void> {
    // 1. Store reflection record (fire-and-forget, never block response)
    try {
      window.electron?.ipcRenderer.invoke('cm-store-reflection', {
        timestamp: Date.now(),
        taskType: record.taskType,
        userInput: record.userInput.slice(0, 100),
        toolsUsed: record.toolsUsed,
        success: record.success,
        durationMs: record.durationMs,
        errorReason: record.errorReason,
        tokenEstimate: record.tokenEstimate
      }).catch(() => {})  // swallow IPC errors
    } catch {}

    // 2. If multi-step success → store as workflow pattern
    if (record.success && this.pendingWorkflowSteps.length >= 2) {
      const name = this.generateWorkflowName(record.userInput, record.toolsUsed)
      const keywords = this.extractKeywords(record.userInput)
      await cognitiveMemory.storeWorkflow(name, keywords, this.pendingWorkflowSteps)
      console.log(`[Reflection] Stored workflow: "${name}" (${this.pendingWorkflowSteps.length} steps)`)
    }

    // 3. Log performance
    const elapsed = Date.now() - this.currentTaskStart
    const successSymbol = record.success ? '✅' : '❌'
    console.log(
      `[Reflection] ${successSymbol} ${record.taskType} | Tools: ${record.toolsUsed.join('+') || 'none'} | ${elapsed}ms | ~${record.tokenEstimate} tokens`
    )
  }

  /** Get session stats for a specific tool */
  getToolStats(toolName: string): ToolStats | null {
    return this.sessionStats[toolName] || null
  }

  /** Get all session tool stats sorted by usage */
  getAllSessionStats(): { tool: string; successRate: number; avgDurationMs: number; calls: number }[] {
    return Object.entries(this.sessionStats)
      .map(([tool, stats]) => ({
        tool,
        successRate: stats.calls > 0 ? Math.round((stats.successes / stats.calls) * 100) : 0,
        avgDurationMs: stats.calls > 0 ? Math.round(stats.totalDurationMs / stats.calls) : 0,
        calls: stats.calls
      }))
      .sort((a, b) => b.calls - a.calls)
  }

  /** Get recommendations based on session patterns */
  getRecommendations(): string[] {
    const recs: string[] = []

    for (const [tool, stats] of Object.entries(this.sessionStats)) {
      if (stats.calls >= 3 && stats.successes / stats.calls < 0.5) {
        recs.push(`Tool "${tool}" is failing frequently. Consider checking its configuration.`)
      }
      const avgMs = stats.calls > 0 ? stats.totalDurationMs / stats.calls : 0
      if (avgMs > 10000) {
        recs.push(`Tool "${tool}" is slow (avg ${(avgMs / 1000).toFixed(1)}s). Consider alternatives.`)
      }
    }

    return recs
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private generateWorkflowName(input: string, tools: string[]): string {
    const words = input.split(/\s+/).slice(0, 4).join(' ')
    return `Auto: ${words} (${tools[0] || 'multi-step'})`
  }

  private extractKeywords(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter((w) => w.length > 3 && !STOP_WORDS.has(w))
      .slice(0, 6)
  }

  private sanitizeArgs(args: any): Record<string, any> {
    if (!args || typeof args !== 'object') return {}
    const safe: Record<string, any> = {}
    for (const [k, v] of Object.entries(args)) {
      if (typeof v === 'string' && v.length < 100) safe[k] = v
      else if (typeof v === 'number') safe[k] = v
      else if (typeof v === 'boolean') safe[k] = v
    }
    return safe
  }
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'been', 'with', 'that',
  'this', 'from', 'they', 'have', 'had', 'not', 'but', 'can', 'will',
  'just', 'into', 'than', 'then', 'some', 'what', 'there', 'their',
  'when', 'your', 'also', 'each', 'which', 'about', 'would', 'make'
])

export const reflectionEngine = new ReflectionEngine()
