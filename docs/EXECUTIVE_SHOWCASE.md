# Executive showcase — demo guide (Nagarro / leadership)

**Full presenter guide (private):** [`NAGARRO_CEO_DEMO_SCRIPT.md`](NAGARRO_CEO_DEMO_SCRIPT.md)  
**Preflight:** `python scripts/preflight_demo.py`

Use **Catch up** for silent multi-command flow — no “demo” language in the UI.

## Before the meeting (2 minutes)

1. Set your name in `.env`: `EDITH_BUILDER_NAME=Your Name`
2. Start Ollama and run: `python main.py`
3. Click **Talk** (or say wake word **Edith** / **Jarvis**)
4. Confirm **Insights** and **Capabilities** cards are visible on the right

## 60-second wow flow

| Step | Say or click | What they see |
|------|----------------|---------------|
| 1 | **Briefing** button or *"daily briefing"* | Spoken + written executive summary, Windows toast |
| 2 | *"open teams"* then *"teams new meeting"* | Real desktop automation (deep links) |
| 3 | *"what can you do"* | Full capability matrix in chat |
| 4 | **CEO Demo** button | Automated multi-step showcase in chat |

## Nagarro-specific flow

- Say: **"nagarro demo"** or **"run routine nagarro"**
- Opens Teams + Nagarro site + briefing + capabilities

## Talking points (30 seconds each)

1. **Local-first AI** — LLM and voice on your laptop; no cloud STT/TTS required for the demo.
2. **Tool-calling agent** — Not a chatbot; executes OS actions (apps, files, Teams, tasks).
3. **Enterprise routines** — Saved playbooks (`focus`, `coding`, `nagarro`) for repeatable workflows.
4. **Proactive insights** — Background loop surfaces next task and recommendations in **Insights**.
5. **You built it** — Full stack: voice, routing, UI, automation, memory/RAG.

## Voice commands cheat sheet

```
daily briefing
CEO demo / nagarro demo
what can you do
open outlook · open excel · open vscode
teams new meeting
recommend next
run routine focus
export showcase
```

## Export proof

Say **"export showcase"** — saves `data/showcase/edith_showcase_<timestamp>.md` with briefing + capabilities for follow-up email.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Model slow | Set `OLLAMA_MODEL=llama3.2` in `.env` |
| Voice cuts off | `EDITH_STREAMING_INTENT=0` |
| Teams won't open | Install Microsoft Teams desktop app |
