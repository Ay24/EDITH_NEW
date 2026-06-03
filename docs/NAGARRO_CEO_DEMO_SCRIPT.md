# Presenter guide — leadership meeting (Manas Human / Nagarro)

> **Private doc — never say “demo”, “showcase”, or “CEO” in the room.**

**Product:** EDITH ORBIT — local voice AI desktop agent  
**Duration:** 5–7 minutes  
**Goal:** Show you built production-grade local AI; earn a seat on AI projects.

---

## Before he enters (10 min)

| # | Action |
|---|--------|
| 1 | `EDITH_BUILDER_NAME=Your Full Name` in `.env` |
| 2 | `EDITH_DEMO_MODE=1` (maps casual phrases — invisible to him) |
| 3 | `python scripts/preflight_demo.py` → must pass |
| 4 | `python main.py` → **Talk** → one *“daily briefing”* to warm mic |
| 5 | Pin window (**PIN**) |

---

## Opening (30 sec)

> “I built **EDITH ORBIT** on my machine — a local AI layer, not a chatbot. It listens, runs on Windows, and keeps data on-device. I’ll walk through a normal morning flow; then you can try anything.”

---

## Happy path (60 sec) — looks like a real workflow

| Step | You do | You say (natural) |
|------|--------|-------------------|
| 1 | Click **Briefing** | “Typical start of day.” |
| 2 | *“open teams”* | “Desk automation.” |
| 3 | *“teams new meeting”* | “Deep link — no brittle UI scripting.” |
| 4 | *“what can you do”* | “Full surface area.” |
| 5 | Click **Catch up** (only if you want the chain) | “I use this when I’m heads-down — it runs my usual sequence.” |

**Catch up** runs the same commands back-to-back with **no “step 1/4” banners** — chat shows normal YOU / EDITH lines only.

**Do not** click Catch up if you’re already doing steps 1–4 manually.

---

## If he tests live

| He might say | EDITH does |
|--------------|------------|
| “email” | open outlook |
| “music” | play lofi on spotify |
| “who built you?” | your name |
| “system status” | CPU + model |
| “open VS Code” | vscode |

If he goes off-script into chat: *“That uses the local model — a few seconds.”*

---

## Close (30 sec)

> “I own the stack — voice, UI, automation, memory. I’d like to bring this approach to Nagarro’s AI work: local agents with real tool execution.”

Optional (after meeting): *“export summary”* → file in `data/showcase/` for follow-up email.

---

## Never say aloud

- CEO demo / showcase / scripted / pre-planned / nagarro demo

## Button names he sees

**Talk · Briefing · Catch up · Tasks · Cowork**

---

## Cheat card

```
Briefing → open teams → teams new meeting → what can you do
(Catch up = same chain, silent orchestration)
```
