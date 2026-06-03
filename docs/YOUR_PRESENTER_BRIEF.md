# Your presenter brief — AMS trainee → AI / internal tools

**For you only.** Use this to prepare; never read it aloud in the meeting.

---

## Who you are (30-second identity)

> “I’m [Name], 21, AMS trainee — two months in. Outside tickets I build in Python: automation, security-minded tooling, and this — **EDITH ORBIT**, a local AI layer I designed and shipped on my own machine. I learn fast across domains; that’s how I went from scripts to a full voice agent with desktop execution.”

**Tone:** Calm, specific, not desperate. You’re showing **evidence**, not asking for a favor.

---

## What EDITH proves about you

| Skill Nagarro cares about | What the demo shows |
|---------------------------|---------------------|
| Python / engineering | Full app: routing, services, UI, tooling |
| Cybersecurity mindset | Local-first, no cloud STT/TTS required, data stays on device |
| Automation (AMS-adjacent) | Teams, Outlook, system status, routines — L1+ productivity |
| AI / agents | Tool-calling LLM, ReAct loop, not a chatbot wrapper |
| Initiative | Built outside job scope, on trainee bandwidth |
| Learning velocity | Multi-domain stack: voice, LLM, Windows automation, UI |

---

## What you want (say once, clearly)

> “I’m committed to AMS excellence on my shift. I’d also like to contribute where I’m strongest — **internal AI tooling and automation** — even a pilot hour a week or a small internal POC. I’m not asking to skip the ladder; I’m asking for a **visible path** if this is useful to the org.”

That frames **role evolution** without sounding like you’re rejecting L1.

---

## 5-minute flow (no “demo” language)

1. **Briefing** — “How I start my day.”
2. *“open teams”* → *“teams new meeting”* — “Ticket escalation / bridge setup.”
3. *“system status”* — “Ops visibility — CPU, model, network.”
4. *“what can you do”* — capability surface.
5. Optional **Catch up** — only if you want the chain without repeating yourself.

If he asks **“who built you?”** — EDITH names you (set `EDITH_BUILDER_NAME` in `.env`).

---

## If he tests you live

Let him. `EDITH_DEMO_MODE=1` maps casual phrases:

- “email” → Outlook  
- “open VS Code” → dev workflow  
- “system status” → instant reply  

If something hits the LLM and is slow:

> “That path uses the local model — deterministic commands like status and app launch are instant.”

---

## Answers to hard questions

**“Why not just use Copilot / ChatGPT?”**  
> “Those are general assistants. EDITH executes **on my desktop** — Teams, files, tickets-adjacent workflows — with a tool layer I control. It’s a prototype for **internal agent** patterns Nagarro could own.”

**“You’re two months in — should you focus on tickets?”**  
> “Absolutely — that’s the job. I built this on my own time because it’s how I learn. If there’s no fit internally, I still grow; if there is, Nagarro gets a head start from someone already here.”

**“Is this production-ready?”**  
> “It’s a **credible POC** — local voice, automation, extensible tools. Production would need security review, SSO, and central deployment. I’d want to build that **with** a platform team, not alone in a corner.”

**“Cybersecurity angle?”**  
> “Local inference option, no mandatory cloud for voice, explicit tool allow-list, no silent shell. Happy to walk through threat assumptions.”

---

## Before the meeting

```env
EDITH_BUILDER_NAME=Your Full Name
EDITH_DEMO_MODE=1
EDITH_DEMO_SCRIPT=morning
EDITH_STREAMING_INTENT=0
OLLAMA_MODEL=llama3.2
```

```bash
python scripts/preflight_demo.py
python main.py
```

Click **Talk** once. Pin the window.

---

## After — follow-up email (template)

**Subject:** EDITH ORBIT — local agent POC + interest in AI tooling

Hi [Name],

Thank you for the time today. As discussed, I built **EDITH ORBIT** as a local voice + automation agent (Python, Ollama, desktop tools) on my own initiative while in AMS training.

Attached / linked: summary export from the session (`data/showcase/`).

I’d welcome 15 minutes with [team lead / AI practice] to explore whether a small internal pilot makes sense.

Best,  
[Name]  
AMS Trainee · Nagarro

---

## Mindset

- **One great 5-minute showing** beats a 30-minute monologue.  
- Let him interrupt and test — that’s when EDITH shines if voice is working.  
- Your story is **trainee who ships**, not trainee who wishes.

---

## Fix applied for voice

If you saw `unexpected keyword argument 'timeout'` — update to latest `feat/nagarro-ceo-demo` branch; `listen_for_command(timeout=...)` is now supported on `EdithAssistant`.
