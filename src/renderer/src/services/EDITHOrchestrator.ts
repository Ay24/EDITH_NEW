/**
 * EDITH Orchestrator — Central Intelligence & Execution Coordinator
 *
 * Implements the full EDITH architecture pipeline:
 *
 *   User Input
 *     → preProcess()    — classify, retrieve memory, enrich context
 *     → planTask()      — decompose compound tasks into steps
 *     → scoreRisk()     — risk assessment for tool calls
 *     → requestApproval() — human-in-the-loop gate for risky ops
 *     → postProcess()   — reflect, update memory, learn
 *
 * This is the "operational brain" described in the EDITH spec's
 * Intelligent Orchestration Layer section.
 */

import { modelRouter, type RoutingDecision, type TaskType } from './ModelRouter'
import { cognitiveMemory, type MemoryContext } from './CognitiveMemory'
import { reflectionEngine } from './ReflectionEngine'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PreProcessResult {
  routing: RoutingDecision
  memoryContext: MemoryContext
  enrichedSystemPrompt: string  // Extra context to append to system prompt
  taskSteps: TaskStep[]         // Decomposed steps (empty if simple)
  isCompound: boolean
}

export interface TaskStep {
  description: string
  expectedTool: string
  order: number
}

export interface RiskAssessment {
  score: number         // 0-100
  level: 'low' | 'medium' | 'high' | 'critical'
  reason: string
  requiresApproval: boolean
}

export interface ApprovalRequest {
  toolName: string
  args: Record<string, any>
  risk: RiskAssessment
  taskContext: string
}

// ─── Risk Scoring Table ───────────────────────────────────────────────────────

interface RiskRule {
  match: (toolName: string, args: Record<string, any>) => boolean
  score: number
  reason: string
}

const RISK_RULES: RiskRule[] = [
  // Critical: data loss / irreversible
  {
    match: (n, a) => n === 'manage_file' && a.operation === 'delete',
    score: 90,
    reason: 'Permanently deletes a file from your system.'
  },
  {
    match: (n, a) =>
      n === 'run_terminal' &&
      /\brm\b|\bdel\b|\bformat\b|\brmdir\b|\brd\b|\bshutdown\b|\bpoweroff\b/i.test(a.command || ''),
    score: 88,
    reason: 'Terminal command may delete files or power off the system.'
  },
  {
    match: (n) => n === 'lock_system_vault',
    score: 75,
    reason: 'Will lock EDITH and disconnect the AI session.'
  },
  // High: communication / external actions
  {
    match: (n) => n === 'send_whatsapp',
    score: 65,
    reason: 'Will send a WhatsApp message to a contact.'
  },
  {
    match: (n) => n === 'send_email',
    score: 68,
    reason: 'Will send an email — cannot be unsent.'
  },
  {
    match: (n) => n === 'call_whatsapp',
    score: 60,
    reason: 'Will initiate a WhatsApp call.'
  },
  {
    match: (n) => n === 'hack_live_website',
    score: 72,
    reason: 'Will inject JavaScript into a live website.'
  },
  // Medium: file writes / overwrites
  {
    match: (n) => n === 'write_file',
    score: 38,
    reason: 'Will overwrite or create a file.'
  },
  {
    match: (n, a) => n === 'manage_file' && a.operation === 'move',
    score: 35,
    reason: 'Will move a file from its current location.'
  },
  {
    match: (n) => n === 'run_terminal',
    score: 30,
    reason: 'Will execute a shell command on your system.'
  },
  // Low: reads and open actions
  {
    match: (n) => /^(read_|get_|open_|take_|index_|smart_file)/.test(n),
    score: 5,
    reason: 'Read-only or non-destructive operation.'
  }
]

const APPROVAL_THRESHOLD = 60  // Risk score above this = ask for approval

// ─── Task Decomposition ───────────────────────────────────────────────────────

function decomposeTask(text: string, taskType: TaskType): TaskStep[] {
  if (taskType !== 'compound') return []

  // Split on conjunctions
  const parts = text.split(/\s+(?:and then|then|after that|next|also|and)\s+/i).filter((p) => p.trim().length > 3)

  if (parts.length < 2) return []

  return parts.map((part, i) => {
    const sub = modelRouter.route(part.trim())
    const firstTool = sub.activeTools[0] || 'unknown'
    return {
      description: part.trim(),
      expectedTool: firstTool,
      order: i + 1
    }
  })
}

// ─── EDITH Orchestrator ───────────────────────────────────────────────────────

export class EDITHOrchestrator {
  private currentTask: PreProcessResult | null = null
  private taskStartTime = 0
  private toolsExecutedThisTask: string[] = []
  private toolArgsThisTask: Record<string, any>[] = []

  /**
   * PHASE 1 — Pre-Process
   * Classify, retrieve memory, decompose, enrich context.
   * Call this BEFORE sending to LLM.
   */
  async preProcess(userInput: string, hasVisionFrame = false): Promise<PreProcessResult> {
    const routing = modelRouter.route(userInput, hasVisionFrame)

    console.log(modelRouter.explain(routing))

    // Retrieve relevant memory context (with 200ms timeout to avoid blocking voice)
    let memoryContext: MemoryContext = { facts: [], workflows: [], combined: '', hasRelevantMemory: false }
    try {
      memoryContext = await Promise.race([
        cognitiveMemory.retrieveContext(userInput),
        new Promise<MemoryContext>((resolve) =>
          setTimeout(() => resolve({ facts: [], workflows: [], combined: '', hasRelevantMemory: false }), 200)
        )
      ])
    } catch {}

    // Decompose compound tasks
    const taskSteps = decomposeTask(userInput, routing.taskType)
    const isCompound = taskSteps.length > 1

    // Build enriched system prompt context
    let enrichedSystemPrompt = ''

    if (memoryContext.hasRelevantMemory) {
      enrichedSystemPrompt += memoryContext.combined
    }

    if (isCompound) {
      enrichedSystemPrompt += `\n# 📋 TASK DECOMPOSITION\nThis is a compound task with ${taskSteps.length} steps:\n`
      taskSteps.forEach((step, i) => {
        enrichedSystemPrompt += `  Step ${i + 1}: ${step.description} (use ${step.expectedTool})\n`
      })
      enrichedSystemPrompt += 'Execute steps IN ORDER.\n'
    }

    if (routing.taskType === 'research') {
      enrichedSystemPrompt += '\n# 🔬 RESEARCH MODE\nProvide detailed, structured analysis. Use deep_research tool.\n'
    }

    // Start reflection tracking
    this.taskStartTime = Date.now()
    this.toolsExecutedThisTask = []
    this.toolArgsThisTask = []
    reflectionEngine.startTask(userInput, routing.taskType)

    const result: PreProcessResult = {
      routing,
      memoryContext,
      enrichedSystemPrompt,
      taskSteps,
      isCompound
    }

    this.currentTask = result
    return result
  }

  /**
   * Anti-Loop Protection: Prevent the same tool from being called repeatedly in a single task sequence.
   * If a tool is called 3 times, it implies the LLM is stuck in a failure loop.
   */
  checkAntiLoop(toolName: string): boolean {
    const count = this.toolsExecutedThisTask.filter(t => t === toolName).length
    if (count >= 3) {
      console.warn(`[EDITH Orchestrator] Anti-loop triggered for tool: ${toolName}. Forcing fallback.`)
      return true
    }
    return false
  }

  /**
   * PHASE 2 — Risk Assessment
   * Score risk of a specific tool call.
   * Call this before executing each tool.
   */
  scoreRisk(toolName: string, args: Record<string, any>): RiskAssessment {
    let maxScore = 5
    let reason = 'Standard operation.'

    for (const rule of RISK_RULES) {
      if (rule.match(toolName, args)) {
        if (rule.score > maxScore) {
          maxScore = rule.score
          reason = rule.reason
        }
      }
    }

    let level: RiskAssessment['level'] = 'low'
    if (maxScore >= 80) level = 'critical'
    else if (maxScore >= 60) level = 'high'
    else if (maxScore >= 35) level = 'medium'

    return {
      score: maxScore,
      level,
      reason,
      requiresApproval: maxScore >= APPROVAL_THRESHOLD
    }
  }

  /**
   * PHASE 2b — Human Approval Gate
   * Returns a Promise that resolves to true (approved) or false (denied).
   * Dispatches a CustomEvent that the ApprovalGate UI component handles.
   */
  requestApproval(toolName: string, args: Record<string, any>, risk: RiskAssessment): Promise<boolean> {
    return new Promise((resolve) => {
      const request: ApprovalRequest = {
        toolName,
        args: this.sanitizeArgsForDisplay(args),
        risk,
        taskContext: this.currentTask?.routing.taskType || 'unknown'
      }

      // Dispatch to UI
      window.dispatchEvent(new CustomEvent('edith-approval-request', { detail: request }))

      // Listen for response (with 10s timeout)
      const timeout = setTimeout(() => {
        window.removeEventListener('edith-approval-response', handler as any)
        console.warn(`[Orchestrator] Approval for "${toolName}" timed out — denying.`)
        resolve(false)
      }, 10000)

      const handler = (e: CustomEvent<{ approved: boolean }>) => {
        clearTimeout(timeout)
        window.removeEventListener('edith-approval-response', handler as any)
        resolve(e.detail.approved)
      }

      window.addEventListener('edith-approval-response', handler as any, { once: true })
    })
  }

  /**
   * PHASE 3 — Post-Process (Reflection)
   * Call this AFTER each tool execution and AFTER the full response.
   */
  async recordToolResult(
    toolName: string,
    args: Record<string, any>,
    success: boolean,
    durationMs: number
  ): Promise<void> {
    this.toolsExecutedThisTask.push(toolName)
    this.toolArgsThisTask.push(args)
    reflectionEngine.recordToolExecution(toolName, args, success, durationMs)
  }

  /**
   * PHASE 3b — Finalize task after response is complete.
   */
  async finalizeTask(
    userInput: string,
    overallSuccess: boolean,
    aiResponse: string,
    tokenEstimate: number,
    errorReason?: string
  ): Promise<void> {
    const durationMs = Date.now() - this.taskStartTime

    await reflectionEngine.finalizeTask({
      taskType: this.currentTask?.routing.taskType || 'conversational',
      userInput: userInput.slice(0, 150),
      toolsUsed: [...this.toolsExecutedThisTask],
      toolArgs: [...this.toolArgsThisTask],
      success: overallSuccess,
      durationMs,
      errorReason,
      tokenEstimate
    })

    // Extract facts from user input — fire-and-forget (don't block response)
    if (overallSuccess) {
      cognitiveMemory.extractAndStoreFacts(userInput, aiResponse).catch(() => {})
    }

    // Reset for next task
    this.toolsExecutedThisTask = []
    this.toolArgsThisTask = []
    this.currentTask = null
  }

  /**
   * Get current routing decision (for model tier override in IrisLocalService).
   */
  getCurrentRouting(): RoutingDecision | null {
    return this.currentTask?.routing || null
  }

  /**
   * Get enriched system prompt addition.
   */
  getEnrichedContext(): string {
    return this.currentTask?.enrichedSystemPrompt || ''
  }

  // ── Private ───────────────────────────────────────────────────────────────

  private sanitizeArgsForDisplay(args: Record<string, any>): Record<string, any> {
    const safe: Record<string, any> = {}
    for (const [k, v] of Object.entries(args || {})) {
      if (typeof v === 'string') {
        safe[k] = v.length > 80 ? v.slice(0, 80) + '…' : v
      } else if (typeof v === 'number' || typeof v === 'boolean') {
        safe[k] = v
      }
    }
    return safe
  }
}

export const edithOrchestrator = new EDITHOrchestrator()
