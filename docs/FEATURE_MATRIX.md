# JARVIS / EDITH / FRIDAY — Feature matrix (functional audit)

Legend: **Yes** works end-to-end · **Partial** exists but flaky · **No** not implemented

| Capability | Iron Man tier | EDITH ORBIT (this repo) |
|------------|---------------|-------------------------|
| Wake word ("Edith", "Jarvis", "Friday") | Yes | **Yes** (openWakeWord + keyword fallback) |
| Always-on microphone | Yes | **Yes** (Talk / auto-listen) |
| Full-duplex / barge-in while speaking | Yes | **Partial** (interrupt words + energy gate) |
| Local STT (offline) | Yes | **Yes** (Vosk stream) |
| Local TTS (natural) | Yes | **Yes** (Kokoro ONNX + Edge fallback) |
| Local LLM reasoning | Yes | **Yes** (Ollama / llama.cpp) |
| Tool / desktop automation | Yes | **Yes** (apps, files, volume, Wi‑Fi, etc.) |
| WhatsApp desktop control | Yes | **Partial** (UI automation, device-dependent) |
| Screen vision | Yes | **Partial** (on-demand, heavy) |
| Long-term memory | Yes | **Yes** (JSONL + RAG Chroma) |
| Session / pronoun context | Yes | **Partial** (short deque + LLM router) |
| Multi-step plans (ReAct) | Yes | **Yes** (NeuralRouter, capped steps) |
| Proactive suggestions | Yes | **Partial** (task overdue / next task) |
| Emotional tone | Yes | **Partial** (fast-path + persona prompts) |
| Web search / knowledge | Yes | **Partial** (optional online) |
| Task / cowork mode | Yes | **Yes** |
| Voice profile (Edith/Jarvis/Friday) | Yes | **Yes** |
| HUD / cinematic UI | Yes | **Partial** (Tkinter ORBIT — not native GPU shell) |
| Cloud hybrid | Optional | **Yes** (`launch_cloud.py`) |
| Recommendations unprompted | Yes | **Yes** (proactive loop + executive `recommend_next`) |
| Executive daily briefing | Yes | **Yes** (`daily_briefing` + Windows toast) |
| CEO / leadership demo mode | Yes | **Yes** (CEO Demo button, `ceo_demo`, `nagarro` script) |
| Enterprise app launch (Outlook, Office) | Yes | **Yes** (pattern router + `_known_apps`) |
| Teams/Zoom deep-link actions | Yes | **Yes** (`app_action` via `AppControlService`) |
| Personal routines | Yes | **Yes** (`run_routine`, seeded focus/coding/nagarro) |
| Showcase report export | Yes | **Yes** (`export_showcase` → `data/showcase/`) |
| 100% reliability / zero echo | Yes | **No** (hardware + STT limits) |

## Functional issues found (May 2026 pass) — status

| Issue | Cause | Fix applied |
|-------|--------|-------------|
| Mic stops while speaking | Voice loop blocked on `_command_idle`; disarm after each command | Always-on listen; queue while busy; re-arm session |
| Commands cut off early | Streaming intent + queue drain + short pause | Streaming intent **off** by default; no queue drain; longer pause/phrase limits |
| Silent actions (no chat line) | Empty `reply` on fast tool path | `_ensure_visible_reply` + UI fallback text |
| Choppy TTS | Partial STT triggered `on_interrupt` on every partial | Barge-in only on strong partial + energy |
| Wake required every turn | `disarm_command_window` after each utterance | Removed; stay armed in voice mode |

## Recommended `.env` for reliability (GTX 1650)

```env
EDITH_STREAMING_INTENT=0
EDITH_VOICE_TIMEOUT=8
EDITH_VOICE_PAUSE_THRESHOLD=0.58
EDITH_VOICE_PHRASE_LIMIT=12
EDITH_VOICE_CONFIDENCE_THRESHOLD=0.40
OLLAMA_MODEL=llama3.2
```
