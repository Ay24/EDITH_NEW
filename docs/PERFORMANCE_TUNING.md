# EDITH performance tuning (4 GB VRAM / 16 GB RAM)

Target hardware: Ryzen 5600H, GTX 1650 4 GB, 16 GB RAM, Windows 11.

## Goals

- Sub-second path for yes/no, organize, open app, play media
- Voice turns skip RAG and use 1–2 ReAct steps
- Ollama calls time out instead of hanging ~55s
- Full feature set retained (cowork, RAG, executive, WhatsApp, multi-agent)

## Recommended `.env` block

Copy into your project `.env` (adjust model names to what you have pulled in Ollama):

```env
# Models (keep one small model warm; use complex only for cowork/brainstorm)
OLLAMA_MODEL=llama3.2:3b
EDITH_FAST_MODEL=llama3.2:3b
EDITH_COMPLEX_MODEL=llama3.2
EDITH_PLANNER_MODEL=llama3.2
EDITH_CREATIVE_MODEL=llama3.2

# Latency profile
EDITH_ULTRA_LATENCY=1
EDITH_LIGHTWEIGHT_MODE=1
EDITH_NEURAL_MAX_STEPS=2
EDITH_NEURAL_MAX_STEPS_VOICE=1
EDITH_SKIP_RAG_ON_VOICE=1
EDITH_SKIP_LLM_STT_NORMALIZE=1
EDITH_OLLAMA_QUICK_TIMEOUT=22
EDITH_COMMAND_TIMEOUT=45

# Voice
EDITH_VOICE_TIMEOUT=8
EDITH_UI_VOICE_POLL_MS=16
EDITH_TTS_CHUNK_MIN_CHARS=14
EDITH_TTS_MAX_REPLY_CHARS=360
EDITH_PRELOAD_VOSK_MODEL=1
EDITH_PREFER_OFFLINE_VOICE=1

# RAG on CPU (avoids VRAM fight with Ollama)
EDITH_RAG_EMBED_MODEL=BAAI/bge-base-en-v1.5
EDITH_RAG_RETRIEVAL_K=4
EDITH_AUTO_WARM_MODELS=0
EDITH_WARM_MODEL_COUNT=1

# Demo / executive (phrase map is exact-match only; media topics use semantic play)
EDITH_DEMO_MODE=1
EDITH_EXECUTIVE_MODE=1

# Diagnostics
EDITH_DIAGNOSTICS_SLOW_S=2.0
```

## Ollama tips (4 GB VRAM)

- Prefer **3B** quantised models (`llama3.2:3b`, `phi3:mini`, `qwen2.5:3b`)
- Set `OLLAMA_NUM_GPU=999` only if a single small model fits; otherwise force CPU layers for embed/RAG
- Keep `keep_alive` warm for `EDITH_FAST_MODEL` only; avoid loading vision + chat + embed simultaneously
- Pull models once: `ollama pull llama3.2:3b`

## Routing layers (fastest first)

1. Pending yes/no (organization, WhatsApp, message) — no LLM
2. Pattern router (organize desktop, play related to X, volume, open apps)
3. Orchestrator lanes for system/media
4. Neural router — fast model, compact tool manifest when `EDITH_ULTRA_LATENCY=1`

## Troubleshooting

| Symptom | Check |
|--------|--------|
| Stuck “Processing…” | Watchdog clears at 90s; see `data/edith_runtime.log` for `processing stuck` |
| Slow voice | `EDITH_SKIP_RAG_ON_VOICE=1`, `EDITH_NEURAL_MAX_STEPS_VOICE=1` |
| Demo hijacks play commands | `DEMO_PHRASE_MAP` is exact-only; use “play something related to networking” |
| Rambling replies | Vague “summarize conversation” blocked; shorten with ultra latency |
