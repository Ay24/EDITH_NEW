/**
 * EDITH Model Router — Intelligent Task Classification & Model Tier Selection
 *
 * Implements the Multi-Model Routing Engine from the EDITH spec:
 *   - Classifies user intent into 10 task types
 *   - Assigns complexity score (0-10)
 *   - Selects optimal model tier
 *   - Estimates token cost
 *   - Determines if LLM is even needed (can memory answer it?)
 *
 * Design: Rule-based hybrid (fast keyword scoring + complexity heuristics).
 * No LLM needed for routing — keeps latency near zero.
 */

export type TaskType =
  | 'conversational'   // Greetings, small talk, simple questions
  | 'file_ops'         // File read, write, search, directory
  | 'communication'    // WhatsApp, email, scheduling
  | 'automation'       // App launch, keyboard, window, volume
  | 'research'         // Deep web research, reports, analysis
  | 'coding'           // Code generation, terminal, debugging
  | 'creative'         // Image gen, website building, widgets
  | 'data_retrieval'   // Stock, weather, location, system info
  | 'memory_ops'       // Remember facts, recall memory
  | 'compound'         // Multi-step tasks with conjunctions

export type ModelTier =
  | 'fast'        // Llama 3.2 3B, Qwen3-1.7B — simple tasks, < 1s
  | 'balanced'    // Qwen3-4B, Llama 3-8B — tool calls, compound tasks
  | 'reasoning'   // Qwen3-7B+, Gemma 4 — deep research, analysis
  | 'vision'      // Gemma 4 E2B/E4B — image, screen analysis
  | 'coding'      // Any model with coding profile

export interface RoutingDecision {
  taskType: TaskType
  complexity: number       // 0-10
  tier: ModelTier
  requiresLLM: boolean     // false = can answer from memory/tools directly
  estimatedTokens: number  // approximate
  activeTools: string[]    // suggested tools for this task
  confidence: number       // 0-1 routing confidence
}

// ─── Keyword Maps ─────────────────────────────────────────────────────────────

const TASK_KEYWORDS: Record<TaskType, string[]> = {
  conversational: [
    'hello', 'hi', 'hey', 'good morning', 'good night', 'how are you',
    'what time', 'what day', 'who are you', 'what can you do', 'thanks',
    'thank you', 'bye', 'ok', 'okay', 'sure', 'great', 'awesome', 'cool',
    'what is', 'tell me about', 'explain', 'describe', 'can you'
  ],
  file_ops: [
    'file', 'folder', 'directory', 'read', 'write', 'delete', 'copy',
    'move', 'rename', 'search file', 'find file', 'open file', 'download',
    'document', 'pdf', 'excel', 'word', 'csv', 'txt', 'create file',
    'make file', 'save to', 'load', 'scan folder', 'list files'
  ],
  communication: [
    'whatsapp', 'message', 'send message', 'text', 'call', 'email', 'gmail',
    'mail', 'send', 'schedule message', 'notify', 'contact', 'dm', 'chat',
    'invite', 'reply', 'forward', 'draft', 'compose'
  ],
  automation: [
    'open', 'close', 'launch', 'start', 'stop', 'kill', 'app', 'application',
    'volume', 'brightness', 'screenshot', 'click', 'type', 'press', 'shortcut',
    'keyboard', 'scroll', 'window', 'maximize', 'minimize', 'spotify', 'music',
    'play', 'pause', 'mute', 'unmute', 'lock', 'unlock', 'teleport', 'bluetooth',
    'wifi', 'wi-fi', 'sleep', 'shutdown', 'restart', 'youtube', 'video', 'watch'
  ],
  research: [
    'research', 'deep research', 'investigate', 'analyze', 'analysis',
    'report', 'study', 'trend', 'latest news', 'market', 'industry',
    'compare', 'versus', 'vs', 'what happened', 'why did', 'how does',
    'explain in detail', 'comprehensive', 'overview', 'summary of'
  ],
  coding: [
    'code', 'program', 'script', 'function', 'class', 'debug', 'fix bug',
    'terminal', 'run command', 'npm', 'pip', 'git', 'deploy', 'build',
    'compile', 'vscode', 'api', 'backend', 'frontend', 'database', 'sql',
    'python', 'javascript', 'typescript', 'react', 'node', 'server',
    'error', 'exception', 'codebase', 'refactor', 'optimize code', 'hack'
  ],
  creative: [
    'generate image', 'create image', 'draw', 'picture', 'photo', 'art',
    'design', 'website', 'landing page', 'portfolio', 'animated', 'build site',
    'widget', 'create widget', 'dashboard', 'ui', 'logo', 'graphic',
    'illustration', 'avatar', 'banner', 'thumbnail'
  ],
  data_retrieval: [
    'stock', 'price', 'weather', 'temperature', 'location', 'map',
    'navigate', 'direction', 'route', 'system info', 'cpu', 'ram', 'memory',
    'battery', 'disk', 'ip address', 'uptime', 'process', 'ping', 'speed'
  ],
  memory_ops: [
    'remember', 'recall', 'forget', 'save this', 'note this', 'memorize',
    'what did i', 'do you remember', 'my name', 'my birthday', 'my address',
    'preference', 'i like', 'i hate', 'i prefer', 'keep in mind', 'dont forget',
    'store this', 'take note', 'important'
  ],
  compound: [
    'and then', 'after that', 'first', 'then', 'followed by', 'also',
    'and also', 'additionally', 'plus', 'as well', 'simultaneously',
    'while', 'at the same time', 'next', 'finally', 'lastly'
  ]
}

// Tools required for each task type
const TASK_TOOLS: Record<TaskType, string[]> = {
  conversational: [],
  file_ops: ['read_file', 'write_file', 'manage_file', 'open_file', 'read_directory', 'create_folder', 'smart_file_search', 'smart_drop_zones'],
  communication: ['send_whatsapp', 'schedule_whatsapp', 'call_whatsapp', 'read_emails', 'send_email', 'draft_email'],
  automation: ['open_app', 'close_app', 'set_volume', 'take_screenshot', 'click_on_screen', 'scroll_screen', 'press_shortcut', 'ghost_type', 'execute_sequence', 'play_spotify_music', 'play_youtube_video', 'teleport_windows', 'execute_macro', 'set_brightness', 'control_system_hardware', 'lock_system_vault'],
  research: ['deep_research', 'google_search', 'get_weather', 'get_stock_price', 'compare_stocks'],
  coding: ['run_terminal', 'activate_protocol', 'open_project', 'open_in_vscode', 'build_file', 'hack_live_website', 'ingest_codebase', 'consult_oracle'],
  creative: ['generate_image', 'build_animated_website', 'create_widget', 'close_widgets'],
  data_retrieval: ['get_weather', 'get_stock_price', 'compare_stocks', 'open_map', 'get_navigation'],
  memory_ops: ['save_note', 'read_notes', 'save_core_memory', 'retrieve_core_memory'],
  compound: [] // resolved at runtime
}

// Model tier for each task type
const TASK_TIER: Record<TaskType, ModelTier> = {
  conversational: 'fast',
  file_ops: 'fast',
  communication: 'balanced',
  automation: 'fast',
  research: 'reasoning',
  coding: 'coding',
  creative: 'balanced',
  data_retrieval: 'fast',
  memory_ops: 'fast',
  compound: 'balanced'
}

// ─── Complexity Heuristics ────────────────────────────────────────────────────

function scoreComplexity(text: string, taskType: TaskType): number {
  let score = 0
  const lower = text.toLowerCase()
  const wordCount = text.split(/\s+/).length

  // Word count scoring
  if (wordCount > 30) score += 3
  else if (wordCount > 15) score += 2
  else if (wordCount > 8) score += 1

  // Multiple actions = compound task
  const conjunctions = (lower.match(/\band\b|\bthen\b|\balso\b|\bafterwards?\b|\bnext\b/g) || []).length
  score += Math.min(conjunctions * 2, 4)

  // Task-specific complexity boosts
  if (taskType === 'research') score += 3
  if (taskType === 'coding') score += 2
  if (taskType === 'creative') score += 2
  if (taskType === 'compound') score += 3

  // Specificity indicators
  if (lower.match(/\bspecifically\b|\bexactly\b|\bprecisely\b|\bdetailed\b/)) score += 1
  if (lower.match(/\bcomplex\b|\badvanced\b|\bcomprehensive\b|\bfull\b/)) score += 2

  return Math.min(score, 10)
}

// ─── Token Estimation ─────────────────────────────────────────────────────────

function estimateTokens(text: string, includesTools: boolean, contextLength: number = 500): number {
  const inputTokens = Math.ceil(text.split(/\s+/).length * 1.35) + contextLength
  const outputTokens = includesTools ? 256 : 150
  return inputTokens + outputTokens
}

// ─── Main Router ──────────────────────────────────────────────────────────────

export class ModelRouter {
  private taskScores: Record<TaskType, number> = {} as any

  /** Classify input text and return full routing decision */
  route(text: string, hasVisionFrame = false): RoutingDecision {
    const lower = text.toLowerCase().trim()
    this.taskScores = this.scoreAllTasks(lower)

    // Pick the highest scoring task type
    const sorted = Object.entries(this.taskScores).sort(([, a], [, b]) => b - a)
    let taskType = sorted[0][0] as TaskType
    const topScore = sorted[0][1]
    const secondScore = sorted[1]?.[1] ?? 0

    // If two tasks score similarly and one is 'compound', treat as compound
    if (this.taskScores.compound > 1) {
      taskType = 'compound'
    }

    // Vision override: if camera/screen is active and user is pointing at something
    if (hasVisionFrame && lower.match(/\bclick\b|\btap\b|\bwhat is\b|\bwhat do you see\b|\bdescribe\b/)) {
      taskType = 'data_retrieval'
    }

    const complexity = scoreComplexity(text, taskType)
    let tier = TASK_TIER[taskType]

    // Upgrade tier for high-complexity tasks
    if (complexity >= 7 && tier === 'fast') tier = 'balanced'
    if (complexity >= 9 && tier === 'balanced') tier = 'reasoning'

    // Vision override for visual tasks
    if (hasVisionFrame) tier = 'vision'

    // Coding always gets coding tier
    if (taskType === 'coding') tier = 'coding'

    const tools = this.getToolsForTask(taskType, lower)
    const requiresLLM = this.checkRequiresLLM(taskType, lower, tools)

    const confidence = Math.min(topScore / Math.max(topScore + secondScore, 1), 1)

    return {
      taskType,
      complexity,
      tier,
      requiresLLM,
      estimatedTokens: estimateTokens(text, tools.length > 0),
      activeTools: tools,
      confidence
    }
  }

  /** Score all task types for a given text */
  private scoreAllTasks(lower: string): Record<TaskType, number> {
    const scores: Record<string, number> = {}

    for (const [type, keywords] of Object.entries(TASK_KEYWORDS)) {
      let score = 0
      for (const kw of keywords) {
        if (lower.includes(kw)) {
          // Longer keyword matches score higher (more specific)
          score += kw.split(' ').length
        }
      }
      scores[type] = score
    }

    return scores as Record<TaskType, number>
  }

  /** Get appropriate tools for task type, refined by actual text */
  private getToolsForTask(taskType: TaskType, lower: string): string[] {
    const base = TASK_TOOLS[taskType] || []

    if (taskType !== 'compound') return base

    // Compound: merge tools from all matched task types
    const allTools = new Set<string>()
    for (const [type, score] of Object.entries(this.taskScores)) {
      if (score > 0 && type !== 'compound' && type !== 'conversational') {
        const tools = TASK_TOOLS[type as TaskType] || []
        tools.forEach((t) => allTools.add(t))
      }
    }
    return [...allTools]
  }

  /** Determine if LLM is needed or if memory/tools can answer directly */
  private checkRequiresLLM(taskType: TaskType, lower: string, tools: string[]): boolean {
    // Pure automation commands don't need LLM reasoning
    const pureTriggers = [
      /^open\s+\w+$/,
      /^close\s+\w+$/,
      /^set volume\s+\d+/,
      /^take screenshot/,
      /^lock/,
      /^play\s+.+on spotify/
    ]
    for (const trigger of pureTriggers) {
      if (trigger.test(lower)) return false
    }

    // Simple conversational doesn't need heavy reasoning
    if (taskType === 'conversational' && lower.split(' ').length < 6) return true

    return true
  }

  /** Get a brief reasoning string for logging */
  explain(decision: RoutingDecision): string {
    return `[Router] Type=${decision.taskType} | Tier=${decision.tier} | Complexity=${decision.complexity}/10 | Tools=${decision.activeTools.length} | Tokens≈${decision.estimatedTokens} | Confidence=${(decision.confidence * 100).toFixed(0)}%`
  }
}

export const modelRouter = new ModelRouter()
