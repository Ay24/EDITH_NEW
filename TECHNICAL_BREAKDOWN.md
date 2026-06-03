# 🧠 EDITH AI: Neural OS Architecture & Exhaustive File Breakdown

EDITH (Executive Drone for Interfacing and Tactical Hacking) is an autonomous, local-first AI operating system integrated directly into Windows. It leverages local Large Language Models (LLMs), highly optimized on-device Speech-To-Text (STT), and deep OS-level APIs (via Electron) to control the entire operating system securely and privately.

This document serves as the absolute comprehensive engineering breakdown for the system architecture, component lifecycles, and an exhaustive inventory of every single functional file in the repository.

---

## 🏗️ 1. Core Architecture Overview

EDITH is built on a specialized **Electron** framework, utilizing a distinct separation of concerns between the rendering layer (React/UI) and the system/backend layer (Node.js/Python). 

*   **Frontend (Renderer):** React + TypeScript, handling the dynamic dashboard UI, voice activity detection (VAD), and network orchestration.
*   **Backend (Main Process):** Node.js handling deep OS integration via Electron `ipcMain`, executing shell commands, intercepting keyboard/mouse inputs, and managing the file system.
*   **AI Engine (Local LLM):** LM Studio running a quantized Llama 3.2 (3B) model (`GGUF` format), exposing an OpenAI-compatible REST API on `http://192.168.56.1:1234`.
*   **STT Engine (Transcription):** A standalone FastAPI Python server running `faster-whisper` (`base.en` with int8 quantization) on port `8000`.

---

## 📂 2. Exhaustive File & Directory Inventory

Below is the complete, meticulous inventory of every file in the EDITH project, explicitly stating its name, what it consists of, and exactly what it does.

### 🌐 Root Level Configuration & Scripts
These files sit at the root of the project folder `f:\EDITH_NEW\EDITH\`.

*   **`.changelogrc`**: Configuration file for standardizing git commit changelogs.
*   **`.dockerignore`**: Lists files to exclude when building a Docker container for the project.
*   **`.editorconfig`**: Maintains consistent coding styles (indentation, charset) for multiple developers working on the project across different IDEs.
*   **`.env.example`**: A template file illustrating the required environment variables.
*   **`.gitattributes`**: Configures Git behavior, specifically line ending normalizations.
*   **`.gitignore`**: Tells Git which files/folders (like `node_modules` or `.env`) to ignore.
*   **`.nvmrc`**: Specifies the exact Node.js version required to run this project.
*   **`.prettierignore` & `.prettierrc.yaml`**: Configuration and ignore files for the Prettier code formatter to enforce consistent code styling.
*   **`Agents.md`, `CLAUDE.md`, `README.md`, `README.txt`, `README_COMMANDS.md`, `TECHNICAL_BREAKDOWN.md`**: Markdown documentation files that explain how to use the OS, what voice commands are available, and this exact technical breakdown.
*   **`CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`**: Standard open-source governance documents.
*   **`DockerFile`**: Instructions to containerize the Python STT server or backend if deployed in a distributed environment.
*   **`LICENSE-APACHE`, `LICENSE-MIT`**: Legal licensing texts.
*   **`PRESENTATION.html`**: A cinematic HTML presentation deck for CEO/stakeholder demonstrations.
*   **`banner.jpeg`**: A visual asset used for project readmes.
*   **`electron-builder.yml`**: Configuration for `electron-builder` which compiles the source code into a `.exe` executable for Windows.
*   **`electron.vite.config.ts`**: The Vite bundler configuration, specifying build targets for the Electron main, preload, and renderer processes.
*   **`eslint.config.mjs`**: Configuration for ESLint, setting the TypeScript linting rules to catch code errors.
*   **`package.json` & `package-lock.json`**: Defines all Node.js dependencies, package versions, and start scripts (`npm run dev`).
*   **`run_iris.bat`**: A Windows batch file used to initialize the entire local environment (Electron + Python Server) in one click.
*   **`stt-server.py`**: The local Python Speech-to-Text server. Consists of a FastAPI server importing `faster-whisper`. It uses the Silero VAD algorithm to process audio chunks into text instantly without transcribing pure silence.
*   **`tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`**: TypeScript compiler configurations separating strict typings for the Node backend vs the React web frontend.

---

### ⚙️ `/src/main/` - The Neural Backend (Node.js)
This directory executes system-level tasks. Files here are invoked by the Frontend using Electron's `ipcMain.handle`.

**Core Initialization:**
*   **`index.ts`**: The bootstrap file. Spawns the Electron window, initializes the system tray, handles automatic app updates, registers global keyboard shortcuts, and imports all the backend handlers below.

**`/src/main/auto/` (Automated Background Agents):**
*   **`website-builder.ts`**: Contains logic to generate HTML/CSS programmatically based on LLM output and save it as a local website.
*   **`widget-manager.ts`**: Creates floating, transparent Electron `BrowserWindow` instances to display desktop widgets.

**`/src/main/handlers/` (Complex Automation Pipelines):**
*   **`PhantomControl-handler.ts`**: Orchestrates complex sequences of mouse and keyboard movements (e.g., executing a macro that opens an app, types a password, and hits enter).
*   **`ScreenPeeler-handler.ts`**: Takes silent desktop screenshots using `desktopCapturer`, converts them to base64, and prepares them for EDITH's vision models.
*   **`SmartDropZone-Handler.ts`**: A background Node `fs.watch` daemon that monitors a folder (like Downloads) and auto-sorts files into Pictures, Docs, etc., based on file extension.

**`/src/main/logic/` (Native System Operations):**
*   **`adb-manager.ts`**: Implements Android Debug Bridge (ADB) commands. Allows EDITH to push/pull files, read notifications, and launch apps on a connected Android phone.
*   **`app-launcher.ts`**: Uses Node's `child_process` to find and launch system `.exe` applications (e.g., Spotify, Chrome).
*   **`dir-load.ts`**: Deep system scanner that reads directory trees recursively.
*   **`file-launcher.ts` & `file-open.ts`**: Opens specific files in their default Windows applications.
*   **`file-ops.ts`, `file-write.ts`, `file-read.ts`**: Leverage Node's `fs` to manipulate the local file system (copying, moving, reading, and creating files).
*   **`file-search.ts`**: A fast, local file indexing search algorithm to find files by name.
*   **`gallery-manager.ts`**: Reads the local output folder where AI-generated images are saved.
*   **`get-system-info.ts`**: Pulls live telemetry (CPU temps, RAM usage, active processes) via the `systeminformation` package.
*   **`ghost-control.ts`**: Uses `robotjs` to spoof human keyboard typing and mouse clicks.
*   **`gmail-manager.ts`**: Authenticates with Google APIs to fetch emails or draft replies on behalf of the user.
*   **`EDITH-memory-save.ts` & `permanent-memory.ts`**: Writes arbitrary facts (like "My favorite color is blue") to a permanent JSON store on the hard drive.
*   **`live-location.ts`**: Queries Windows location services to get the physical GPS coordinates of the machine.
*   **`notes-manager.ts`**: Dedicated CRUD operator for saving and reading Markdown files representing user notes.
*   **`reality-hacker.ts`**: Injects custom CSS/JavaScript into live browser windows, allowing EDITH to visually modify running websites.
*   **`telekinesis.ts`**: Manages OS-level window manipulation (resizing, maximizing, snapping active windows to edges).
*   **`terminal-control.ts`**: Executes raw PowerShell commands silently in the background and returns the `stdout` text to the AI.
*   **`web-agent.ts`**: A headless scraper for fetching text content from URLs.

**`/src/main/security/` (Vaults and Locking):**
*   **`lock-system.ts`**: Forces a Windows lock-screen state or overlays a custom EDITH biometric vault screen to lock out the user.
*   **`Security.ts`**: Manages local encryption keys for API secrets.

**`/src/main/services/` (Advanced AI Integrations):**
*   **`RAG-oracle.ts`**: Manages vector embeddings using an in-memory or local vector DB, enabling EDITH to search through codebases.
*   **`deep-research.ts`**: Spawns headless browser sessions to scrape the web, summarize findings, and compile intelligence reports.
*   **`EDITH-coder.ts`**: The dedicated AI agent environment for creating, editing, and executing code blocks.
*   **`wormhole.ts`**: Uses `ngrok` or similar tunneling tech to temporarily expose localhost ports to the public internet.

**`/src/main/workflow/`**:
*   **`workflow-manager.ts`**: Executes JSON-defined macro sequences step-by-step.

---

### 🛡️ `/src/preload/` (The Security Bridge)
*   **`index.ts` & `index.d.ts`**: The Electron preload scripts. These files expose a secure `contextBridge` to the React frontend, allowing the UI to safely call IPC methods (`window.electron.ipcRenderer`) without granting direct Node.js runtime access to the Chromium renderer.

---

### 🖼️ `/resources/` & Static Assets
*   **`resources/icon.png`**: The master high-resolution icon file used for the Windows taskbar and final `.exe` compilation.
*   **`src/renderer/index.html`**: The raw HTML entry point that mounts the Vite/React application structure.
*   **`src/renderer/src/assets/`**: Contains global stylesheets (`main.css`) and static image assets (`electron.svg`, `gsap_logo.png`, `tailwind_logo.png`).
*   **`src/renderer/src/public/models/`**: Stores static 3D models or textures used by the WebGL `Sphere.tsx` neural orb.

---

### 🖥️ `/src/renderer/src/` - The Visual Frontend (React)
This directory contains the Vite + React source code that the user actually sees, alongside the cognitive routing mechanisms.

**Core React Framework:**
*   **`App.tsx` & `main.tsx`**: The React entry points. Mounts the DOM, sets up global CSS, and initializes context providers.
*   **`IndexRoot.tsx`**: The primary React Router file, handling UI state transitions between the Dashboard, settings, and lock screens.
*   **`env.d.ts`**: TypeScript declaration file ensuring type safety for environment variables.

**`/src/renderer/src/UI/` (Unique Layouts):**
*   **`EDITH.tsx`**: Legacy or specific main application layout.
*   **`LockScreen.tsx`**: The biometric/secure lock screen UI that prevents OS usage until authenticated.

**`/src/renderer/src/Widgets/` (Floating Desktop Components):**
*   **`DeepResearch.tsx`, `EmailWidget.tsx`, `ImageWidget.tsx`, `LiveCodingWidget.tsx`, `MapView.tsx`, `RagOrcaleWidget.tsx`, `SematicSearch.tsx`, `SmartZoneWidget.tsx`, `StockWidget.tsx`, `WeatherWidget.tsx`, `WormholeWidget.tsx`**: Individual React components that render inside frameless Electron windows to act as transparent desktop widgets for their respective tools.

**`/src/renderer/src/auth/` & `/src/renderer/src/middleware/` (Security):**
*   **`AuthToken.tsx` & `Login.tsx`**: UI screens for user authentication.
*   **`auth-middleware.tsx`**: A React Router guard that prevents unauthorized access to the dashboard.
*   **`auth-store.ts` (in `/store/`)**: Zustand/Redux state store managing the active session.

**`/src/renderer/src/code/` & `/src/renderer/src/config/`:**
*   **`macro-executor.ts` & `website-builder-api.ts`**: API wrappers for executing automation macros and triggering website generation.
*   **`AxiosInstance.ts`**: Pre-configured HTTP client for local network calls.
*   **`LMStudioConfig.ts`**: Fetches and stores the IP addresses and model names for LM Studio and the STT server.

**`/src/renderer/src/handlers/`, `/src/renderer/src/hooks/`, & `/src/renderer/src/utils/`:**
*   **`LockSystem-handler.ts`**: Dispatches the IPC call to lock the screen.
*   **`CaptureDesktop.ts`**: A custom React hook for handling screen recording streams.
*   **`ErrorBox.tsx` & `audioUtils.ts`**: Reusable UI error banners and audio buffer utilities.
*   **`form-type.ts` (in `/types/`)**: TypeScript interface definitions.

**`/src/renderer/src/components/` (Visual Elements):**
*   **`MacroManagementMenu.tsx`**: UI component for listing and triggering saved workflow macros.
*   **`MiniOverlay.tsx`**: The compact UI state that floats on top of other Windows applications when the global shortcut is pressed.
*   **`ParameterEditorDrawer.tsx`**: A sliding drawer UI used within the Workflow editor to set JSON parameters.
*   **`Sphere.tsx`**: Renders the 3D glowing "Neural Orb" that pulses with EDITH's voice using WebGL/Three.js.
*   **`TerminalOverlay.tsx`**: A simulated hacker terminal UI used to show live PowerShell execution logs.
*   **`Titlebar.tsx`**: The custom frameless window drag region with minimize/close buttons.
*   **`ToolNode.tsx`**: A visual node representing a specific action in the drag-and-drop Workflow Editor.
*   **`ViewSkelrton.tsx`**: A loading skeleton layout displayed while UI views are rendering.

**`/src/renderer/src/views/` (The User Interface Pages):**
*   **`APP.tsx`**: The wrapper layout for the main application pages.
*   **`Dashboard.tsx`**: The main HUD showing the 3D orb, real-time transcript logs, and telemetry graphs (CPU/RAM).
*   **`Gallery.tsx`**: A grid layout UI displaying locally saved AI-generated images.
*   **`Notes.tsx`**: A markdown rendering UI to display saved text files and notes.
*   **`Phone.tsx`**: The mobile integration UI showing Android notifications and battery status pulled from the ADB bridge.
*   **`Settings.tsx`**: Allows the user to configure API keys, toggle Dark Mode, set the LM Studio network IPs, and select Voice profiles.
*   **`WorkFlowEditor.tsx`**: A visual node-based drag-and-drop editor allowing the user to create complex JSON macro sequences.

**`/src/renderer/src/services/` (The Cognitive Engine):**
*   **`IrisLocalService.ts`**: **The central brain of EDITH.** It consists of a large TypeScript class handling:
    *   **VAD Polling:** Reads mic frequencies via Web Audio API to slice audio accurately.
    *   **The Layered Hybrid Tool Router:** A Regex interceptor that filters 55+ tools into chunks of 3-5 to save Context Tokens, preventing LM Studio crashes.
    *   **JSON Hallucination Fixer:** Scans LM Studio text output for raw JSON tool calls, extracts them, executes them, and hides them from the TTS output.
    *   **Feedback Loop Prevention:** Temporarily mutes the microphone while the `SpeechSynthesisUtterance` plays EDITH's voice.
*   **`EDITH-voice-ai.ts`**: An alternative or legacy WebSocket implementation for cloud-based voice.

**`/src/renderer/src/tools/` & `/src/renderer/src/functions/` (IPC Dispatchers):**
These files act as the "glue" between the UI/LLM and the Node Backend. When EDITH's LLM decides to use a tool, it calls a function here, which then dispatches an IPC call via `window.electron.ipcRenderer.invoke()` to trigger the corresponding backend script in `/src/main/`.

*   **`/tools/` (External/Complex APIs)**:
    *   **`Earth-View.ts`**: Opens maps or returns geographical coordinates.
    *   **`Hacker-api.ts`**: Triggers the `reality-hacker.ts` backend IPC.
    *   **`Image-generator.ts`**: Calls local Stable Diffusion or OpenAI APIs to generate images.
    *   **`Mobile-api.ts`**: Dispatches commands to `adb-manager.ts` (e.g., swipe, tap, push file).
    *   **`deepSearch-rag.ts`**: Triggers the `deep-research.ts` intelligence compiler.
    *   **`live-location.ts`**: Triggers the backend location query.
    *   **`rag-oracle-tool.ts`**: Dispatches codebase queries to the RAG database.
    *   **`semantic-search-api.ts`**: Queries local file embeddings.
    *   **`stock-api.ts`**: Calls Yahoo Finance or similar APIs to get stock tickers.
    *   **`weather-api.ts`**: Calls OpenWeatherMap for live temperatures.
    *   **`widget-creator.ts`**: Triggers the `widget-manager.ts` in the main process.
    *   **`wormhole-api.ts`**: Triggers the `wormhole.ts` tunnel.

*   **`/functions/` (Local OS Capabilities)**:
    *   **`DropZone-handler-api.ts`**: Toggles the background folder sorting daemon.
    *   **`Sporify-manager.ts`**: Triggers `robotjs` shortcuts to play/pause media, or uses Spotify APIs.
    *   **`apps-manager-api.ts`**: Sends app launch commands (e.g., "Open Chrome").
    *   **`coding-manager-api.ts`**: Spawns VS Code or runs terminal commands.
    *   **`file-manager-api.ts`**: Exposes file copy/move/read methods to the AI.
    *   **`gallery-managet-api.ts`**: Fetches the image lists for the UI.
    *   **`gmail-manager-api.ts`**: Triggers backend email fetching/sending.
    *   **`keybaord-manager.ts` & `keyboard-manger-api.ts`**: Dispatches keystrokes and screenshot commands to `ghost-control.ts`.
    *   **`notes-manager-api.ts`**: Dispatches note saving/reading.
    *   **`whatsapp-manager-api.ts`**: Dispatches commands to open WhatsApp web/desktop and send targeted messages.

---

## 🎙️ 3. The STT Pipeline & Voice Activity Detection (VAD)

The voice pipeline is fully decoupled from cloud services, making it 100% offline and sub-300ms latency.

1.  **VAD Polling:** `IrisLocalService.ts` analyzes microphone frequencies every `100ms`.
2.  **Audio Segmentation:** If speech energy breaks a `SILENCE_THRESHOLD`, `MediaRecorder` chunks the WebM buffer. 
3.  **Silence Cutoff:** Once speech drops for `700ms`, the recording automatically stops.
4.  **Local API Transmission:** Sent via HTTP POST to the local Python STT server on port 8000.
5.  **Whisper Execution:** The Python server utilizes `vad_filter=True` and `condition_on_previous_text=False` via the Silero VAD module to ensure zero static-hallucinations.
6.  **Resolution:** Transcribed text is sent back to the renderer.

---

## ⚡ 4. The Layered Hybrid Tool Router (LLM Context Optimization)

Llama 3.2 3B is incredibly fast but suffers from context degradation when overloaded with 7,000+ tokens of tool definitions on a 4096 context window.

*   **The Problem:** Passing 55+ JSON schemas to the LLM on every query causes 5-second processing delays.
*   **The Solution:** Before a transcription is sent to LM Studio, a regex-based **Keyword Router** inside `IrisLocalService.ts` analyzes the text.
*   **Dynamic Injection:** If the user says "Create a folder", the router matches the `folder` keyword and injects *only* the tools related to File Management.
*   **Result:** The prompt size drops from 7,000 tokens to ~500 tokens, resulting in near-instant response times and zero crashes.

---

## 🛠️ 5. Tool Execution & Error Handling

1.  **JSON Generation:** The Llama model responds with a tool call intent. 
2.  **Hallucination Interception:** Small quantized models sometimes blurting out raw JSON directly into the text (e.g., `{"name": "create_folder"}`).
3.  **Regex Fallback:** `IrisLocalService.ts` scans the text for JSON syntax. If found, it automatically extracts it, hides it from the TTS engine, and executes it. 
4.  **Fuzzy Mapping:** It maps common hallucinations (e.g., `scroll_to_top` automatically maps to `scroll_screen(up)`).
5.  **IPC Bridge:** Tools invoke `ipcRenderer.invoke()`.
6.  **Node Execution:** Handlers in `src/main/index.ts` intercept the call (e.g., `create-directory`) and use native Node modules to execute it safely.

---

## 🔄 6. Infinite Loop Prevention

When the STT engine listens for voice, it is susceptible to "Feedback Looping" where the microphone picks up EDITH's Text-To-Speech output and processes it as user input.

*   **Mitigation:** During the `this.speak()` function, an `utt.onstart` listener sets `isMuted = true`. The microphone buffer is actively suppressed until `utt.onend` fires 500ms after the AI finishes speaking, perfectly destroying the loop.
