/**
 * LM Studio Configuration & Model Manager
 * Provides helpers to read LM Studio connection settings from localStorage.
 * Default: http://localhost:1234 (LM Studio's built-in server port)
 *
 * Includes:
 *  - Auto-model-detection: queries /v1/models at connect time
 *  - Model load/unload via /api/v1/models/load and /api/v1/models/unload
 *  - Vision support: multimodal models (Gemma 4) receive base64 image frames
 *  - Memory-aware scheduling: only keeps required models loaded
 */
import axios from 'axios'

export const LM_STUDIO_DEFAULTS = {
  baseUrl: 'http://192.168.56.1:1234',
  sttUrl: 'http://localhost:8000',
  chatModel: 'llama-3.2-3b-instruct',
  embeddingModel: 'text-embedding-nomic-embed-text-v1.5',
  sttModel: 'base.en',
  imageGenModel: 'none'
}

// ─── Model Profiles ──────────────────────────────────────────────────────────

export interface ModelProfile {
  /** Substring to match against the LM Studio model ID */
  pattern: string
  /** Priority (lower = preferred). Best tool-callers first. */
  priority: number
  /** Does this model reliably emit OpenAI-format tool_calls? */
  nativeToolCalling: boolean
  /** Does this model support vision / image input? */
  supportsVision: boolean
  /** Approximate VRAM usage in GB (for memory scheduling) */
  vramGB: number
  /**
   * Context length to use when loading via /api/v1/models/load.
   * Lower = MUCH faster loading. LM Studio pre-allocates KV cache to this size.
   * Rule of thumb: 2048 loads in ~3-5s, 4096 in ~8-12s, 8192 in ~30-60s.
   */
  contextLength: number
  /** Recommended max_tokens for tool-call payloads */
  toolMaxTokens: number
  /** Recommended max_tokens for plain chat */
  chatMaxTokens: number
}

export const MODEL_PROFILES: ModelProfile[] = [
  // ── Chat priority: Llama 3.2 3B > Llama 3 > Gemma (heavy) > Qwen
  // ── Vision priority: Gemma 4 E2B (lighter) > Gemma 4 E4B > (others: no vision)
  //                                                                                     ctx    tool   chat
  { pattern: 'llama-3.2-3b',  priority: 1,  nativeToolCalling: false, supportsVision: false, vramGB: 1.8, contextLength: 2048, toolMaxTokens: 512,  chatMaxTokens: 384  },
  { pattern: 'llama-3',       priority: 2,  nativeToolCalling: false, supportsVision: false, vramGB: 2.0, contextLength: 2048, toolMaxTokens: 512,  chatMaxTokens: 384  },
  { pattern: 'gemma-4-e2b',   priority: 5,  nativeToolCalling: true,  supportsVision: true,  vramGB: 4.1, contextLength: 2048, toolMaxTokens: 1024, chatMaxTokens: 512  },
  { pattern: 'gemma-4-e4b',   priority: 6,  nativeToolCalling: true,  supportsVision: true,  vramGB: 5.9, contextLength: 2048, toolMaxTokens: 1024, chatMaxTokens: 512  },
  { pattern: 'qwen3',         priority: 10, nativeToolCalling: true,  supportsVision: false, vramGB: 1.6, contextLength: 2048, toolMaxTokens: 1024, chatMaxTokens: 512  },
  { pattern: 'qwen2',         priority: 11, nativeToolCalling: true,  supportsVision: false, vramGB: 1.6, contextLength: 2048, toolMaxTokens: 1024, chatMaxTokens: 512  },
]

/** IDs that are NOT chat models (embeddings, STT, image gen) */
const NON_CHAT_PATTERNS = ['embed', 'nomic', 'whisper', 'clip', 'bert', 'rerank']

/** Returns the profile for a given model ID, or a default fallback. */
export function getModelProfile(modelId: string): ModelProfile {
  const id = modelId.toLowerCase()
  for (const profile of MODEL_PROFILES) {
    if (id.includes(profile.pattern)) return profile
  }
  return { pattern: modelId, priority: 50, nativeToolCalling: false, supportsVision: false, vramGB: 2.0, contextLength: 2048, toolMaxTokens: 512, chatMaxTokens: 384 }
}

// ─── Model Discovery ─────────────────────────────────────────────────────────

/** Query LM Studio /v1/models and return the list of loaded model IDs. */
export async function fetchLoadedModels(baseUrl: string): Promise<string[]> {
  try {
    const res = await axios.get(`${baseUrl}/v1/models`, { timeout: 3000, validateStatus: () => true })
    if (res.status !== 200 || !res.data?.data) return []
    return res.data.data.map((m: any) => m.id as string)
  } catch {
    return []
  }
}

/** From a list of loaded model IDs, pick the best LIGHTWEIGHT chat model (no vision models). */
export function pickBestChatModel(modelIds: string[]): string | null {
  const chatModels = modelIds.filter(id => {
    const lower = id.toLowerCase()
    return !NON_CHAT_PATTERNS.some(p => lower.includes(p))
  })
  if (chatModels.length === 0) return null

  // Prefer lightweight models (non-vision) for everyday chat
  const lightModels = chatModels.filter(id => !getModelProfile(id).supportsVision)
  if (lightModels.length > 0) {
    lightModels.sort((a, b) => getModelProfile(a).priority - getModelProfile(b).priority)
    return lightModels[0]
  }

  // Fallback: use whatever is available (even vision models)
  chatModels.sort((a, b) => getModelProfile(a).priority - getModelProfile(b).priority)
  return chatModels[0]
}

/** From loaded models, find the best vision-capable model. */
export function pickBestVisionModel(modelIds: string[]): string | null {
  const visionModels = modelIds.filter(id => {
    const profile = getModelProfile(id)
    return profile.supportsVision && !NON_CHAT_PATTERNS.some(p => id.toLowerCase().includes(p))
  })
  if (visionModels.length === 0) return null
  visionModels.sort((a, b) => getModelProfile(a).priority - getModelProfile(b).priority)
  return visionModels[0]
}

// ─── Model Load / Unload (LM Studio /api/v1/) ──────────────────────────────

/**
 * Load a model into LM Studio.
 * Uses POST /api/v1/models/load (LM Studio 0.3+).
 * Falls back to POST /v1/models/load if the v1 API isn't available.
 *
 * Key optimization: uses a small context_length from the model profile.
 * LM Studio pre-allocates KV cache memory to (context_length × layers × head_dim),
 * so 2048 ctx loads in ~3-5 seconds vs 8192 ctx in ~30-60 seconds.
 *
 * Returns the runtime model ID if successful, or null.
 */
export async function loadModel(baseUrl: string, modelId: string, ctxOverride?: number): Promise<string | null> {
  // First check if already loaded
  const loaded = await fetchLoadedModels(baseUrl)
  const existing = loaded.find(id => id.toLowerCase() === modelId.toLowerCase() || id.toLowerCase().includes(modelId.toLowerCase()))
  if (existing) {
    console.log(`[ModelManager] "${modelId}" already loaded as "${existing}"`)
    return existing
  }

  // Use profile's optimal context length (or override)
  const profile = getModelProfile(modelId)
  const contextLength = ctxOverride ?? profile.contextLength

  console.log(`[ModelManager] Loading "${modelId}" with context_length=${contextLength}...`)
  const startTime = Date.now()

  // Try /api/v1/models/load (LM Studio 0.3.6+)
  const endpoints = [
    `${baseUrl}/api/v1/models/load`,
    `${baseUrl}/api/v0/models/load`,
    `${baseUrl}/v1/models/load`,
  ]

  for (const endpoint of endpoints) {
    try {
      const res = await axios.post(endpoint, {
        model: modelId,
        context_length: contextLength,
        flash_attention: true,
        gpu_offload: 'max',         // offload as much as possible to GPU for speed
        // Disable thinking/reasoning mode at the chat template level
        chat_template_kwargs: { thinking: false },
      }, {
        timeout: 120000,  // Allow up to 2 min for large models
        validateStatus: () => true
      })

      if (res.status === 200) {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1)
        console.log(`[ModelManager] Loaded "${modelId}" in ${elapsed}s via ${endpoint} (ctx=${contextLength})`)
        // Re-fetch to get the actual runtime ID
        const nowLoaded = await fetchLoadedModels(baseUrl)
        const newModel = nowLoaded.find(id =>
          id.toLowerCase().includes(modelId.toLowerCase().replace(/[^a-z0-9]/g, ''))
        )
        return newModel || modelId
      }
      // If 404 or other error, try next endpoint
      console.log(`[ModelManager] ${endpoint} returned ${res.status}, trying next...`)
    } catch {
      continue
    }
  }

  console.warn(`[ModelManager] Failed to load "${modelId}" — no working endpoint found`)
  return null
}

/**
 * Unload a model from LM Studio to free VRAM/RAM.
 * Uses POST /api/v1/models/unload.
 */
export async function unloadModel(baseUrl: string, modelId: string): Promise<boolean> {
  console.log(`[ModelManager] Unloading model "${modelId}"...`)

  const endpoints = [
    `${baseUrl}/api/v1/models/unload`,
    `${baseUrl}/api/v0/models/unload`,
    `${baseUrl}/v1/models/unload`,
  ]

  for (const endpoint of endpoints) {
    try {
      const res = await axios.post(endpoint, {
        model: modelId,
        instance_id: modelId  // LM Studio uses instance_id in some versions
      }, {
        timeout: 15000,
        validateStatus: () => true
      })

      if (res.status === 200) {
        console.log(`[ModelManager] Successfully unloaded "${modelId}"`)
        return true
      }
    } catch {
      continue
    }
  }

  console.warn(`[ModelManager] Could not unload "${modelId}" — may need manual action in LM Studio`)
  return false
}

// ─── Model Manager (Orchestrator) ────────────────────────────────────────────

/** Available system VRAM budget in GB. From the user's screenshot: 14 GB total. */
const SYSTEM_VRAM_BUDGET_GB = 14

/**
 * High-level model manager that ensures the right models are loaded
 * for the current task while keeping memory stable.
 */
export class ModelManager {
  private baseUrl: string
  private currentChatModel: string | null = null
  private currentVisionModel: string | null = null
  private isVisionActive = false

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  /** Get the currently active chat model */
  get chatModel(): string | null { return this.currentChatModel }
  /** Get the currently active vision model (may be same as chat) */
  get visionModel(): string | null { return this.currentVisionModel }

  /**
   * Initialize: discover loaded models and set the best chat model.
   * Called on EDITH connect.
   */
  async initialize(): Promise<string | null> {
    const loaded = await fetchLoadedModels(this.baseUrl)
    console.log('[ModelManager] Currently loaded:', loaded)

    const best = pickBestChatModel(loaded)
    if (best) {
      this.currentChatModel = best
      const profile = getModelProfile(best)
      if (profile.supportsVision) this.currentVisionModel = best
      console.log(`[ModelManager] Chat model: "${best}" | Vision: ${profile.supportsVision ? 'YES' : 'NO'}`)
    }

    // Check if we have a vision model available
    const visionModel = pickBestVisionModel(loaded)
    if (visionModel) {
      this.currentVisionModel = visionModel
    }

    return best
  }

  /**
   * Ensure a vision-capable model is loaded.
   * If the current chat model already supports vision, use it.
   * Otherwise, try to load gemma-4-e2b (smaller) or gemma-4-e4b.
   * May unload non-vision models to free memory.
   */
  async ensureVisionModel(): Promise<string | null> {
    // If current chat model is vision-capable, just use it
    if (this.currentChatModel) {
      const profile = getModelProfile(this.currentChatModel)
      if (profile.supportsVision) {
        this.currentVisionModel = this.currentChatModel
        this.isVisionActive = true
        console.log(`[ModelManager] Current chat model "${this.currentChatModel}" supports vision — no swap needed`)
        return this.currentChatModel
      }
    }

    // Need to load a vision model. Try to find one already loaded.
    const loaded = await fetchLoadedModels(this.baseUrl)
    const existingVision = pickBestVisionModel(loaded)
    if (existingVision) {
      this.currentVisionModel = existingVision
      // Also switch chat model to the vision model for unified processing
      this.currentChatModel = existingVision
      this.isVisionActive = true
      console.log(`[ModelManager] Found loaded vision model: "${existingVision}"`)
      return existingVision
    }

    // No vision model loaded — need to load one. Calculate memory budget.
    const currentModels = loaded.filter(id => !NON_CHAT_PATTERNS.some(p => id.toLowerCase().includes(p)))
    const currentVRAM = currentModels.reduce((sum, id) => sum + getModelProfile(id).vramGB, 0)
    const embeddingVRAM = 0.1 // nomic is tiny
    const availableVRAM = SYSTEM_VRAM_BUDGET_GB - embeddingVRAM

    // Prefer Gemma 4 E2B (4.1 GB) over E4B (5.9 GB) to leave more room
    const visionCandidates = ['gemma-4-e2b', 'gemma-4-e4b']

    for (const candidate of visionCandidates) {
      const profile = MODEL_PROFILES.find(p => p.pattern === candidate)
      if (!profile) continue

      // If we need to unload to make room
      if (currentVRAM + profile.vramGB > availableVRAM) {
        // Unload non-vision chat models to free space
        for (const loadedId of currentModels) {
          const lp = getModelProfile(loadedId)
          if (!lp.supportsVision) {
            console.log(`[ModelManager] Unloading "${loadedId}" to make room for vision model`)
            await unloadModel(this.baseUrl, loadedId)
          }
        }
      }

      // Try to load the vision model with its optimal (small) context length
      // From the /v1/models output: "google/gemma-4-e2b", "google/gemma-4-e4b"
      const fullId = `google/${candidate}`
      const result = await loadModel(this.baseUrl, fullId, profile.contextLength)
      if (result) {
        this.currentVisionModel = result
        this.currentChatModel = result
        this.isVisionActive = true
        return result
      }
    }

    console.warn('[ModelManager] Could not load any vision model')
    return null
  }

  /**
   * Release the vision model and switch back to a lighter chat model
   * when vision is no longer needed.
   */
  async releaseVisionModel(): Promise<void> {
    this.isVisionActive = false

    if (!this.currentVisionModel) return

    const loaded = await fetchLoadedModels(this.baseUrl)
    const visionProfile = getModelProfile(this.currentVisionModel)

    // If the vision model is big (>3GB) and we have a lighter model available, swap
    if (visionProfile.vramGB > 3) {
      // Check if there's a lighter chat model already loaded
      const lighterModels = loaded.filter(id => {
        const p = getModelProfile(id)
        return !NON_CHAT_PATTERNS.some(np => id.toLowerCase().includes(np)) &&
               !p.supportsVision &&
               p.vramGB < visionProfile.vramGB
      })

      if (lighterModels.length > 0) {
        // Switch to lighter model, keep vision model loaded but inactive
        lighterModels.sort((a, b) => getModelProfile(a).priority - getModelProfile(b).priority)
        this.currentChatModel = lighterModels[0]
        console.log(`[ModelManager] Vision deactivated — switched chat to lighter "${this.currentChatModel}". Vision model "${this.currentVisionModel}" still loaded.`)
      } else {
        // No lighter model available, unload vision and load Llama 3.2 3B
        console.log(`[ModelManager] No lighter model available — unloading vision model "${this.currentVisionModel}"`)
        await unloadModel(this.baseUrl, this.currentVisionModel)
        // Try to load llama first (preferred), then qwen as fallback
        const lightResult = await loadModel(this.baseUrl, 'llama-3.2-3b-instruct')
          || await loadModel(this.baseUrl, 'qwen/qwen3-1.7b')
        if (lightResult) {
          this.currentChatModel = lightResult
        } else {
          // Re-fetch whatever is available
          const nowLoaded = await fetchLoadedModels(this.baseUrl)
          const best = pickBestChatModel(nowLoaded)
          if (best) this.currentChatModel = best
        }
      }
    }

    this.currentVisionModel = null
  }

  /**
   * Ensure the system is in a stable state.
   * Unloads excess models if memory is over budget.
   */
  async stabilize(): Promise<void> {
    const loaded = await fetchLoadedModels(this.baseUrl)
    const chatModels = loaded.filter(id => !NON_CHAT_PATTERNS.some(p => id.toLowerCase().includes(p)))

    const totalVRAM = chatModels.reduce((sum, id) => sum + getModelProfile(id).vramGB, 0)

    if (totalVRAM > SYSTEM_VRAM_BUDGET_GB * 0.85) {
      console.warn(`[ModelManager] High memory usage: ~${totalVRAM.toFixed(1)} GB. Stabilizing...`)

      // Keep only the best chat model and unload the rest
      chatModels.sort((a, b) => getModelProfile(a).priority - getModelProfile(b).priority)
      const keep = chatModels[0]

      for (const id of chatModels) {
        if (id !== keep) {
          console.log(`[ModelManager] Unloading excess model: "${id}"`)
          await unloadModel(this.baseUrl, id)
        }
      }
    }
  }
}

// ─── Config Helpers ──────────────────────────────────────────────────────────

export const getLMStudioConfig = () => {
  return {
    baseUrl:
      localStorage.getItem('iris_lmstudio_url') || LM_STUDIO_DEFAULTS.baseUrl,
    sttUrl:
      localStorage.getItem('iris_stt_url') || LM_STUDIO_DEFAULTS.sttUrl,
    chatModel:
      localStorage.getItem('iris_lmstudio_model') || LM_STUDIO_DEFAULTS.chatModel,
    embeddingModel:
      localStorage.getItem('iris_lmstudio_embed_model') || LM_STUDIO_DEFAULTS.embeddingModel,
    sttModel:
      localStorage.getItem('iris_lmstudio_stt_model') || LM_STUDIO_DEFAULTS.sttModel
  }
}

/**
 * Auto-detect the best chat model from LM Studio and persist it.
 * Returns the resolved config with the correct runtime model ID.
 */
export async function resolveAndCacheBestModel(): Promise<ReturnType<typeof getLMStudioConfig>> {
  const config = getLMStudioConfig()
  const loaded = await fetchLoadedModels(config.baseUrl)

  if (loaded.length === 0) {
    console.warn('[LM Studio] No models returned from /v1/models — is LM Studio running?')
    return config
  }

  console.log('[LM Studio] Loaded models:', loaded)

  // Always pick the best model regardless of what's in localStorage
  // This ensures we upgrade from llama to qwen3 automatically
  const best = pickBestChatModel(loaded)
  if (best && best !== config.chatModel) {
    console.log(`[LM Studio] Upgrading from "${config.chatModel}" → "${best}" (better priority)`)
    localStorage.setItem('iris_lmstudio_model', best)
    config.chatModel = best
  } else if (best) {
    console.log(`[LM Studio] Using best available model: "${best}"`)
  }

  if (!best) {
    console.warn('[LM Studio] No chat models found among loaded models:', loaded)
  }

  // Also fix embedding model if stale
  const embeddingAvailable = loaded.find(id => id.toLowerCase().includes('embed') || id.toLowerCase().includes('nomic'))
  if (embeddingAvailable && embeddingAvailable !== config.embeddingModel) {
    console.log(`[LM Studio] Auto-corrected embedding model: "${embeddingAvailable}"`)
    localStorage.setItem('iris_lmstudio_embed_model', embeddingAvailable)
    config.embeddingModel = embeddingAvailable
  }

  return config
}

// ─── Chat / Embed / Stream ───────────────────────────────────────────────────

/** Call LM Studio chat completions endpoint. */
export const lmStudioChat = async (
  messages: { role: string; content: any }[],
  options: {
    tools?: any[]
    temperature?: number
    maxTokens?: number
    stream?: boolean
  } = {}
): Promise<any> => {
  const { baseUrl, chatModel } = getLMStudioConfig()
  const profile = getModelProfile(chatModel)

  const body: any = {
    model: chatModel,
    messages,
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? profile.chatMaxTokens,
    stream: options.stream ?? false
  }

  if (options.tools && options.tools.length > 0) {
    if (profile.nativeToolCalling) {
      body.tools = options.tools
      body.tool_choice = 'auto'
      body.max_tokens = options.maxTokens ?? profile.toolMaxTokens
    }
  }

  const response = await axios.post(`${baseUrl}/v1/chat/completions`, body, {
    headers: { 'Content-Type': 'application/json' },
    timeout: 30000,
    validateStatus: () => true
  })

  if (response.status !== 200) {
    throw new Error(`LM Studio API error ${response.status}`)
  }

  return response.data
}

/** Call LM Studio embeddings endpoint. */
export const lmStudioEmbed = async (input: string | string[]): Promise<number[][]> => {
  const { baseUrl, embeddingModel } = getLMStudioConfig()

  const response = await axios.post(
    `${baseUrl}/v1/embeddings`,
    { model: embeddingModel, input },
    { headers: { 'Content-Type': 'application/json' }, timeout: 15000, validateStatus: () => true }
  )

  if (response.status !== 200) {
    throw new Error(`LM Studio Embedding error: ${response.status}`)
  }

  return response.data.data.map((d: any) => d.embedding)
}

/** Stream LM Studio chat completions. */
export async function* lmStudioChatStream(
  messages: { role: string; content: string }[]
): AsyncGenerator<string> {
  const { baseUrl, chatModel } = getLMStudioConfig()
  const profile = getModelProfile(chatModel)

  const response = await fetch(`${baseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: chatModel,
      messages,
      stream: true,
      temperature: 0.7,
      max_tokens: profile.chatMaxTokens * 2
    })
  })

  if (!response.ok || !response.body) throw new Error(`LM Studio stream error: ${response.status}`)

  const reader = response.body.getReader()
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    const chunk = decoder.decode(value, { stream: true })
    const lines = chunk.split('\n').filter((l) => l.startsWith('data: '))
    for (const line of lines) {
      const jsonStr = line.slice(6).trim()
      if (jsonStr === '[DONE]') return
      try {
        const parsed = JSON.parse(jsonStr)
        const text = parsed.choices?.[0]?.delta?.content
        if (text) yield text
      } catch {
        // skip malformed chunks
      }
    }
  }
}
