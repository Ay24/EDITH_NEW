/**
 * EDITH Local Service — LM Studio Edition
 * Replaces the Gemini Live WebSocket with:
 *   STT  → Browser SpeechRecognition API
 *   LLM  → LM Studio (OpenAI-compatible REST API) with tool calling
 *   TTS  → Browser SpeechSynthesis API
 */
import { handleNavigation, handleOpenMap } from '@renderer/tools/Earth-View'
import { getRunningApps } from './get-apps'
import { getHistory, retrieveCoreMemory, saveCoreMemory, saveMessage } from './iris-ai-brain'
import { getAllApps, getSystemStatus } from './system-info'
import { handleImageGeneration } from '@renderer/tools/Image-generator'
import { fetchWeather } from '@renderer/tools/weather-api'
import { getLiveLocation } from '@renderer/tools/live-location'
import { compareStocks, fetchStockData } from '@renderer/tools/stock-api'
import { closeMobileApp, fetchMobileInfo, fetchMobileNotifications, openMobileApp, pullFileFromMobile, pushFileToMobile, swipeMobileScreen, tapMobileScreen, toggleMobileHardware } from '@renderer/tools/Mobile-api'
import { executeRealityHack } from '@renderer/tools/Hacker-api'
import { closeWormhole, deployWormhole } from '@renderer/tools/wormhole-api'
import { consultOracle, ingestCodebase } from '@renderer/tools/rag-oracle-tool'
import { runDeepResearch } from '@renderer/tools/deepSearch-rag'
import { runIndexDirectory, runSmartSearch } from '@renderer/tools/semantic-search-api'
import { closeWidgets, createWidget } from '@renderer/tools/widget-creator'
import { buildAnimatedWebsite } from '@renderer/code/website-builder-api'
import { getMacroSequence } from '@renderer/code/macro-executor'
import { createFolder, manageFile, openFile, readDirectory, readFile, writeFile } from '@renderer/functions/file-manager-api'
import { closeApp, openApp, performWebSearch } from '@renderer/functions/apps-manager-api'
import { readSystemNotes, saveNote } from '@renderer/functions/notes-manager-api'
import { executeGhostSequence, ghostType } from '@renderer/functions/keyboard-manger-api'
import { scheduleWhatsAppMessage, sendWhatsAppMessage, callWhatsApp } from '@renderer/functions/whatsapp-manager-api'
import { clickOnCoordinate, getScreenSize, pressShortcut, scrollScreen, setVolume, takeScreenshot } from '@renderer/functions/keybaord-manager'
import { activateCodingMode, openInVsCode, runTerminal } from '@renderer/functions/coding-manager-api'
import { analyzeDirectPhoto, readGalleryImages } from '@renderer/functions/gallery-managet-api'
import { draftEmail, readEmails, sendEmail } from '@renderer/functions/gmail-manager-api'
import { playSpotifyMusic } from '@renderer/functions/Sporify-manager'
import { executeSmartDropZones } from '@renderer/functions/DropZone-handler-api'
import { executeLockSystem } from '@renderer/handlers/LockSystem-handler'
import { getLMStudioConfig, resolveAndCacheBestModel, getModelProfile, fetchLoadedModels, pickBestChatModel, ModelManager, type ModelProfile } from '@renderer/config/LMStudioConfig'
import { edithOrchestrator } from './EDITHOrchestrator'
import axios from 'axios'

// ─── Compact tool definitions (OpenAI format) ───────────────────────────────
const str = (description: string) => ({ type: 'string', description })
const num = (description: string) => ({ type: 'number', description })
const bool = (description: string) => ({ type: 'boolean', description })
const obj = (properties: Record<string, any>, required: string[] = []) => ({ type: 'object', properties, required })
const fn = (name: string, description: string, parameters = obj({})) => ({ type: 'function', function: { name, description, parameters } })

const IRIS_TOOLS = [
  fn('index_Folder', 'Index a folder into vector memory.', obj({ folder_path: str('Absolute folder path.') }, ['folder_path'])),
  fn('smart_file_search', 'Deep semantic file search across system.', obj({ query: str('Natural language search query.') }, ['query'])),
  fn('read_file', 'Read a file\'s text content.', obj({ file_path: str('Absolute path to file.') }, ['file_path'])),
  fn('write_file', 'Write text to a file.', obj({ file_name: str('File name or path.'), content: str('Text to write.') }, ['file_name', 'content'])),
  fn('manage_file', 'Copy, move, or delete a file.', obj({ operation: { type: 'string', enum: ['copy', 'move', 'delete'] }, source_path: str('Source path.'), dest_path: str('Destination.') }, ['operation', 'source_path'])),
  fn('open_file', 'Open a file in its default app.', obj({ file_path: str('Absolute path.') }, ['file_path'])),
  fn('read_directory', 'List files in a folder.', obj({ directory_path: str('Folder path.') }, ['directory_path'])),
  fn('create_folder', 'Create a new directory.', obj({ folder_path: str('Full path to create.') }, ['folder_path'])),
  fn('open_app', 'Launch a system application.', obj({ app_name: str('App name.') }, ['app_name'])),
  fn('close_app', 'Force-close a running application.', obj({ app_name: str('App name.') }, ['app_name'])),
  fn('save_note', 'Save a note to local storage.', obj({ title: str('Note title.'), content: str('Markdown content.') }, ['title', 'content'])),
  fn('read_notes', 'Read all saved notes.'),
  fn('google_search', 'Open a web search in the browser.', obj({ query: str('Search query.') }, ['query'])),
  fn('play_youtube_video', 'Play a video directly on YouTube.', obj({ search_query: str('What to play on YouTube.') }, ['search_query'])),
  fn('ghost_type', 'Type text using the keyboard.', obj({ text: str('Text to type.') }, ['text'])),
  fn('execute_sequence', 'Run JSON automation sequence.', obj({ json_actions: str('JSON array of actions.') }, ['json_actions'])),
  fn('send_whatsapp', 'Send a WhatsApp message.', obj({ name: str('Contact name.'), message: str('Message text.'), file_path: str('Optional file path.') }, ['name', 'message'])),
  fn('schedule_whatsapp', 'Schedule a WhatsApp message.', obj({ name: str('Contact.'), message: str('Message.'), delay_minutes: num('Minutes to wait.'), file_path: str('Optional file.') }, ['name', 'message', 'delay_minutes'])),
  fn('call_whatsapp', 'Start a WhatsApp voice or video call with a contact.', obj({ name: str('Contact name.'), is_video: bool('True for video call, false for voice call.') }, ['name'])),
  fn('play_spotify_music', 'Play music on Spotify.', obj({ song_name: str('Song and artist name.') }, ['song_name'])),
  fn('set_volume', 'Set system volume 0-100.', obj({ level: num('Volume level.') }, ['level'])),
  fn('take_screenshot', 'Capture a screenshot.'),
  fn('click_on_screen', 'Click at screen coordinates.', obj({ description: str('What to click.'), x: num('X 0-1000.'), y: num('Y 0-1000.') }, ['description', 'x', 'y'])),
  fn('scroll_screen', 'Scroll screen.', obj({ direction: { type: 'string', enum: ['up', 'down'] }, amount: num('Scroll amount.') }, ['direction'])),
  fn('press_shortcut', 'Press a keyboard shortcut.', obj({ key: str('Key.'), modifiers: { type: 'array', items: { type: 'string' } } }, ['key', 'modifiers'])),
  fn('activate_protocol', 'Activate a workflow mode.', obj({ protocol_name: { type: 'string', enum: ['coding'] } }, ['protocol_name'])),
  fn('run_terminal', 'Run a shell command.', obj({ command: str('Command to run.'), path: str('Working directory.') }, ['command'])),
  fn('open_project', 'Open a folder in VS Code.', obj({ folder_path: str('Folder path.') }, ['folder_path'])),
  fn('open_in_vscode', 'Open current file in VS Code.'),
  fn('open_map', 'Show an interactive map.', obj({ location: str('City or place name.') }, ['location'])),
  fn('get_navigation', 'Get directions between two places.', obj({ origin: str('Start location.'), destination: str('End location.') }, ['origin', 'destination'])),
  fn('generate_image', 'Generate an AI image.', obj({ prompt: str('Image description.') }, ['prompt'])),
  fn('read_gallery', 'List saved AI-generated images.'),
  fn('analyze_direct_photo', 'Analyze a photo from gallery.', obj({ file_path: str('Image file path.') }, ['file_path'])),
  fn('read_emails', 'Read Gmail inbox.', obj({ max_results: num('Max emails to fetch.') })),
  fn('send_email', 'Send an email.', obj({ to: str('Recipient.'), subject: str('Subject.'), body: str('Body.') }, ['to', 'subject', 'body'])),
  fn('draft_email', 'Draft an email without sending.', obj({ to: str('Recipient.'), subject: str('Subject.'), body: str('Body.') }, ['to', 'subject', 'body'])),
  fn('get_weather', 'Get current weather for a city.', obj({ location: str('City name.') }, ['location'])),
  fn('get_stock_price', 'Get real-time stock price.', obj({ ticker: str('Stock ticker symbol.') }, ['ticker'])),
  fn('compare_stocks', 'Compare two stocks.', obj({ ticker1: str('First ticker.'), ticker2: str('Second ticker.') }, ['ticker1', 'ticker2'])),
  fn('open_mobile_app', 'Launch Android app by package name.', obj({ package_name: str('Android package name.') }, ['package_name'])),
  fn('close_mobile_app', 'Close Android app.', obj({ package_name: str('Package name.') }, ['package_name'])),
  fn('tap_mobile_screen', 'Tap phone screen at coordinates.', obj({ x_percent: num('X% 0-100.'), y_percent: num('Y% 0-100.') }, ['x_percent', 'y_percent'])),
  fn('swipe_mobile_screen', 'Swipe phone screen.', obj({ direction: str('up/down/left/right.') }, ['direction'])),
  fn('get_mobile_info', 'Get phone battery and hardware info.'),
  fn('get_mobile_notifications', 'Read phone notifications.'),
  fn('push_file_to_mobile', 'Send file from PC to phone.', obj({ source_path: str('PC file path.'), dest_path: str('Phone destination.') }, ['source_path'])),
  fn('pull_file_from_mobile', 'Get file from phone to PC.', obj({ source_path: str('Phone file path.'), dest_path: str('PC destination.') }, ['source_path'])),
  fn('toggle_mobile_hardware', 'Toggle phone hardware setting.', obj({ setting: str('wifi/bluetooth/flashlight/etc.'), state: bool('true=on false=off') }, ['setting', 'state'])),
  fn('hack_live_website', 'Visually modify a live website.', obj({ url: str('Target URL.'), mode: { type: 'string', enum: ['emerald_theme', 'rewrite', 'both'] }, custom_text: str('Optional custom text.') }, ['url', 'mode'])),
  fn('build_file', 'Generate and save code to a file.', obj({ file_name: str('Filename with extension.'), prompt: str('Code instructions.') }, ['file_name', 'prompt'])),
  fn('teleport_windows', 'Move/resize desktop windows.', obj({ commands: { type: 'array', items: obj({ appName: str('App name.'), position: { type: 'string', enum: ['left', 'right', 'top-left', 'bottom-left', 'top-right', 'bottom-right', 'maximize'] } }) } }, ['commands'])),
  fn('save_core_memory', 'Save a fact to permanent memory.', obj({ fact: str('Fact to remember.') }, ['fact'])),
  fn('retrieve_core_memory', 'Get facts from permanent memory.'),
  fn('deploy_wormhole', 'Expose localhost to internet.', obj({ port: num('Local port number.') }, ['port'])),
  fn('close_wormhole', 'Close public tunnel.'),
  fn('ingest_codebase', 'Index a codebase into vector memory.', obj({ dirPath: str('Directory path.') }, ['dirPath'])),
  fn('consult_oracle', 'Query the RAG codebase.', obj({ query: str('Question about the code.') }, ['query'])),
  fn('deep_research', 'Deep web research and report synthesis.', obj({ query: str('Research question.') }, ['query'])),
  fn('create_widget', 'Spawn a floating desktop widget.', obj({ html_code: str('Full HTML for widget.'), width: num('Width px.'), height: num('Height px.') }, ['html_code', 'width', 'height'])),
  fn('close_widgets', 'Close all floating widgets.'),
  fn('build_animated_website', 'Generate a full animated website.', obj({ prompt: str('Website description.') }, ['prompt'])),
  fn('execute_macro', 'Run a named workflow macro.', obj({ macro_name: str('Macro name.') }, ['macro_name'])),
  fn('smart_drop_zones', 'Sort files into categorized folders.', obj({ base_directory: str('Root folder.'), files_to_sort: { type: 'array', items: obj({ file_path: str('File path.'), category: str('Category bucket.') }) } }, ['base_directory', 'files_to_sort'])),
  fn('lock_system_vault', 'Lock EDITH and return to lock screen.'),
  fn('set_brightness', 'Set Windows screen brightness 0-100.', obj({ level: num('Brightness level 0-100.') }, ['level'])),
  fn('control_system_hardware', 'Enable or disable Windows system hardware like Bluetooth, WiFi.', obj({ setting: { type: 'string', enum: ['bluetooth', 'wifi', 'hotspot'] }, state: bool('true = enable, false = disable') }, ['setting', 'state']))
]

// ─── WhatsApp Confirmation Gate ───────────────────────────────────────────────
// Announces the pending message and waits for user confirmation before sending.
let _whatsAppConfirmResolve: ((confirmed: boolean) => void) | null = null

export function resolveWhatsAppConfirmation(confirmed: boolean): void {
  if (_whatsAppConfirmResolve) {
    _whatsAppConfirmResolve(confirmed)
    _whatsAppConfirmResolve = null
  }
}

async function whatsAppConfirmationGate(
  name: string,
  message: string,
  filePath?: string
): Promise<string> {
  // Processing window steps
  window.electron?.ipcRenderer?.send('processing-step', {
    icon: 'whatsapp', label: 'WHATSAPP PENDING',
    detail: `To: ${name} | "${message.slice(0, 60)}${message.length > 60 ? '...' : ''}"`,
    status: 'active'
  })

  // Show confirmation card in UI
  window.dispatchEvent(new CustomEvent('whatsapp-pending', { detail: { name, message, filePath } }))

  const announcement = `Ready to send to ${name}: "${message.slice(0, 50)}". Say send it to confirm, or cancel to abort.`

  return new Promise<string>((resolve) => {
    const timeout = setTimeout(() => {
      _whatsAppConfirmResolve = null
      window.dispatchEvent(new CustomEvent('whatsapp-cancelled'))
      window.electron?.ipcRenderer?.send('processing-step', { icon: 'error', label: 'TIMEOUT', detail: 'No confirmation — cancelled.', status: 'done' })
      window.electron?.ipcRenderer?.send('processing-state', 'idle')
      resolve(`__SPOKEN__${announcement}`)  // sentinel: already spoken, don't re-speak
    }, 30000)

    _whatsAppConfirmResolve = async (confirmed: boolean) => {
      clearTimeout(timeout)
      if (confirmed) {
        window.dispatchEvent(new CustomEvent('whatsapp-sending', { detail: { name, message } }))
        window.electron?.ipcRenderer?.send('processing-step', { icon: 'exec', label: 'WHATSAPP SENDING', detail: `Searching "${name}", typing message...`, status: 'active' })
        const result = await sendWhatsAppMessage(name, message, filePath)
        window.electron?.ipcRenderer?.send('processing-step', { icon: 'result', label: 'MESSAGE SENT', detail: result, status: 'done' })
        window.electron?.ipcRenderer?.send('processing-state', 'done')
        resolve(result)
      } else {
        window.dispatchEvent(new CustomEvent('whatsapp-cancelled'))
        window.electron?.ipcRenderer?.send('processing-step', { icon: 'error', label: 'CANCELLED', detail: 'User cancelled.', status: 'done' })
        window.electron?.ipcRenderer?.send('processing-state', 'idle')
        resolve(`Message to ${name} cancelled.`)
      }
    }

    // Speak the announcement once — use native TTS directly to avoid double dispatch
    window.dispatchEvent(new CustomEvent('EDITH-speak-only', { detail: announcement }))
  })
}

// ─── Tool executor (dispatch table) ─────────────────────────────────────────
async function executeTool(name: string, args: any, socket?: WebSocket | null): Promise<string> {
  const dispatch: Record<string, () => Promise<any>> = {
    index_Folder: () => runIndexDirectory(args.folder_path),
    index_directory: () => runIndexDirectory(args.folder_path),
    smart_file_search: () => runSmartSearch(args.query),
    read_file: () => readFile(args.file_path),
    write_file: () => writeFile(args.file_name, args.content),
    manage_file: () => manageFile(args.operation, args.source_path, args.dest_path),
    open_file: () => openFile(args.file_path),
    read_directory: () => readDirectory(args.directory_path),
    create_folder: () => createFolder(args.folder_path),
    open_app: () => openApp(args.app_name),
    close_app: () => closeApp(args.app_name),
    save_note: () => saveNote(args.title, args.content),
    read_notes: () => readSystemNotes(),
    google_search: () => performWebSearch(args.query),
    play_youtube_video: () => performWebSearch(`youtube.com ${args.search_query}`),
    ghost_type: () => ghostType(args.text),
    execute_sequence: () => executeGhostSequence(args.json_actions),
    send_whatsapp: () => whatsAppConfirmationGate(args.name, args.message, args.file_path),
    schedule_whatsapp: () => scheduleWhatsAppMessage(args.name, args.message, args.delay_minutes, args.file_path),
    call_whatsapp: () => callWhatsApp(args.name, args.is_video),
    play_spotify_music: () => playSpotifyMusic(args.song_name),
    set_volume: () => setVolume(args.level),
    take_screenshot: () => takeScreenshot(),
    click_on_screen: async () => { const { width, height } = await getScreenSize(); return clickOnCoordinate(Math.round((args.x / 1000) * width), Math.round((args.y / 1000) * height)) },
    scroll_screen: () => scrollScreen(args.direction, args.amount),
    press_shortcut: () => pressShortcut(args.key, args.modifiers),
    activate_protocol: () => args.protocol_name === 'coding' ? activateCodingMode() : Promise.resolve('Unknown protocol.'),
    run_terminal: () => runTerminal(args.command, args.path),
    create_folder_2: () => createFolder(args.folder_path),
    open_project: () => openInVsCode(args.folder_path),
    open_in_vscode: () => { window.dispatchEvent(new CustomEvent('ai-open-vscode')); return Promise.resolve('Opening VS Code.') },
    open_map: () => handleOpenMap(args.location),
    get_navigation: () => handleNavigation(args.origin, args.destination),
    generate_image: () => handleImageGeneration(args.prompt),
    read_gallery: () => readGalleryImages(),
    analyze_direct_photo: () => analyzeDirectPhoto(args.file_path, socket || null),
    read_emails: () => readEmails(args.max_results || 5),
    send_email: () => sendEmail(args.to, args.subject, args.body),
    draft_email: () => draftEmail(args.to, args.subject, args.body),
    get_weather: () => fetchWeather(args.location),
    get_stock_price: () => fetchStockData(args.ticker),
    compare_stocks: () => compareStocks(args.ticker1, args.ticker2),
    open_mobile_app: () => openMobileApp(args.package_name),
    close_mobile_app: () => closeMobileApp(args.package_name),
    tap_mobile_screen: () => tapMobileScreen(args.x_percent, args.y_percent),
    swipe_mobile_screen: () => swipeMobileScreen(args.direction),
    get_mobile_info: () => fetchMobileInfo(),
    get_mobile_notifications: () => fetchMobileNotifications(),
    push_file_to_mobile: () => pushFileToMobile(args.source_path, args.dest_path),
    pull_file_from_mobile: () => pullFileFromMobile(args.source_path, args.dest_path),
    toggle_mobile_hardware: () => toggleMobileHardware(args.setting, args.state),
    hack_live_website: () => executeRealityHack(args.url, args.mode, args.custom_text),
    build_file: () => { window.dispatchEvent(new CustomEvent('ai-start-coding', { detail: { file_name: args.file_name, prompt: args.prompt } })); return Promise.resolve(`Streaming code for ${args.file_name}.`) },
    teleport_windows: () => window.electron.ipcRenderer.invoke('teleport-windows', args.commands).then(() => 'Windows repositioned.'),
    save_core_memory: () => saveCoreMemory(args.fact),
    retrieve_core_memory: () => retrieveCoreMemory(),
    deploy_wormhole: () => deployWormhole(args.port),
    close_wormhole: () => closeWormhole(),
    ingest_codebase: () => ingestCodebase(args.dirPath),
    consult_oracle: () => consultOracle(args.query),
    deep_research: () => runDeepResearch(args.query),
    create_widget: () => createWidget(args.html_code, args.width, args.height),
    close_widgets: () => closeWidgets(),
    build_animated_website: () => buildAnimatedWebsite(args.prompt),
    execute_macro: () => executeMacro(args),
    smart_drop_zones: () => executeSmartDropZones(args.base_directory, args.files_to_sort),
    lock_system_vault: () => executeLockSystem(),
    set_brightness: () => window.electron.ipcRenderer.invoke('set-brightness', args.level).then((r: any) => typeof r === 'string' ? r : `Brightness set to ${args.level}%.`),
    control_system_hardware: () => window.electron.ipcRenderer.invoke('toggle-system-hardware', args.setting, args.state).then((r: any) => typeof r === 'string' ? r : `${args.setting} ${args.state ? 'enabled' : 'disabled'}.`),
  }
  const handler = dispatch[name]
  if (!handler) return `Error: Tool "${name}" not found.`

  // ── Orchestrator: Risk gate ──────────────────────────────────────────────
  const risk = edithOrchestrator.scoreRisk(name, args)
  if (risk.requiresApproval) {
    const approved = await edithOrchestrator.requestApproval(name, args, risk)
    if (!approved) {
      return `⛔ Action "${name}" was denied by user approval gate.`
    }
  }

  const toolStart = Date.now()
  let raw: any
  let toolSuccess = false
  try {
    raw = await handler()
    toolSuccess = true
  } catch (e: any) {
    edithOrchestrator.recordToolResult(name, args, false, Date.now() - toolStart)
    return `Error executing ${name}: ${e?.message || String(e)}`
  }
  edithOrchestrator.recordToolResult(name, args, toolSuccess, Date.now() - toolStart)
  // Always return a plain string — never pass [object Object] to the model
  if (typeof raw === 'string') return raw
  if (raw === null || raw === undefined) return 'Done.'
  
  if (typeof raw === 'object' && raw !== null) {
    if (Array.isArray(raw)) {
      return raw.map(item => {
        if (typeof item === 'object' && item !== null) {
          return Object.entries(item).map(([k, v]) => `${k}: ${v}`).join(' | ')
        }
        return String(item)
      }).join('\\n')
    } else {
      return Object.entries(raw).map(([k, v]) => `${k}: ${v}`).join('\\n')
    }
  }
  return JSON.stringify(raw)
}

async function executeMacro(args: any): Promise<string> {
  const macroRes = await getMacroSequence(args.macro_name)
  if (!macroRes.success) return macroRes.error || 'Macro not found.'
  for (const step of macroRes.steps) {
    try {
      if (step.tool === 'WAIT') await new Promise(r => setTimeout(r, Number(step.args.milliseconds) || 1000))
      else await executeTool(step.tool, step.args)
    } catch { }
  }
  return `Macro "${macroRes.name}" executed.`
}

/**
 * Strip all model reasoning / thinking from output.
 * Handles: <think> blocks, inline numbered reasoning, verbose narration.
 * Small models (Llama 3.2 3B) don't use <think> tags — they just dump
 * their chain-of-thought directly into the response text.
 */
function cleanModelOutput(text: string): string {
  if (!text) return ''

  // 1. Strip <think>...</think> blocks (Gemma 4, Qwen3)
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '')
  cleaned = cleaned.replace(/<think>[\s\S]*/gi, '')  // unclosed blocks

  // 2. Strip inline reasoning patterns (Llama 3.2 3B style)
  // These patterns match the "narrate my decision process" behavior seen in the screenshot
  const reasoningPatterns = [
    /^The user input (?:consists of|is)[\s\S]*?(?:\.\s*(?=[A-Z])|$)/i,         // "The user input consists of..."
    /According to (?:the )?(?:instructions|rules|my)[\s\S]*?(?:\.\s*(?=[A-Z])|$)/i,  // "According to the instructions..."
    /Since (?:these|this|it|the|I)[\s\S]*?(?:\.\s*(?=[A-Z])|$)/i,              // "Since these are just greetings..."
    /(?:^|\n)\s*\d+\.\s*\*\*[^*]+\*\*:?\s*[^\n]*/g,                            // "1. **Identify Input Type:** ..."
    /(?:^|\n)\s*\*\*(?:Input|Action|Confirmation|Check|Apply|Identify|Output|Response)[^*]*\*\*:?\s*[^\n]*/gi,
    /I (?:must|should|will|need to) (?:respond|answer|acknowledge|provide|keep|maintain)[\s\S]*?(?:\.\s*(?=[A-Z])|$)/i,
    /This is (?:a greeting|just|not a command|a question)[\s\S]*?(?:\.\s*(?=[A-Z])|$)/i,
  ]

  for (const pattern of reasoningPatterns) {
    cleaned = cleaned.replace(pattern, '')
  }

  // 3. If the cleaned text has the actual response at the end after reasoning, extract it
  //    Pattern: long reasoning block followed by a short actual response
  const lines = cleaned.split('\n').map(l => l.trim()).filter(Boolean)

  // If we have multiple lines and the last line(s) look like a real response (short, no ** formatting)
  if (lines.length > 2) {
    const lastLines = lines.filter(l =>
      !l.startsWith('**') &&
      !l.match(/^\d+\./) &&
      l.length < 200 &&
      !l.match(/^(The user|According|Since |I must|I should|I will|I need)/i)
    )
    if (lastLines.length > 0 && lastLines.length < lines.length) {
      cleaned = lastLines.join(' ')
    }
  }

  // 4. Final cleanup
  cleaned = cleaned.replace(/\n{2,}/g, '\n').trim()

  // 5. If everything was stripped, return the last sentence of the original
  if (!cleaned || cleaned.length < 2) {
    const sentences = text.split(/\.(?:\s|$)/).filter(s => s.trim().length > 1)
    const last = sentences[sentences.length - 1]?.trim()
    if (last && last.length > 1) return last + '.'
    return text.slice(-100).trim()  // absolute fallback: last 100 chars
  }

  if (cleaned.includes('<think>')) {
    cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
  }
  
  // Clean up stray "Done." or ";" that often accompany raw JSON tool calls
  cleaned = cleaned.replace(/Done\./g, "").replace(/;/g, "").trim()
  
  return cleaned
}

function extractToolCalls(text: string): any[] {
  const calls: any[] = [];
  let startIndex = 0;
  while (true) {
    const start = text.indexOf('{', startIndex);
    if (start === -1) break;
    
    let braceCount = 0;
    let end = -1;
    for (let i = start; i < text.length; i++) {
      if (text[i] === '{') braceCount++;
      else if (text[i] === '}') {
        braceCount--;
        if (braceCount === 0) {
          end = i;
          break;
        }
      }
    }
    
    if (end !== -1) {
      try {
        const jsonStr = text.substring(start, end + 1);
        const obj = JSON.parse(jsonStr);
        if (obj && typeof obj.name === 'string' && (obj.parameters || obj.arguments)) {
          calls.push(obj);
        }
      } catch (e) {
        // Not a valid JSON object or not a tool call
      }
      startIndex = end + 1;
    } else {
      break;
    }
  }
  return calls;
}

// ─── EDITH Local Service ──────────────────────────────────────────────────────
export class IRISLocalService {
  public isConnected = false
  public socket: WebSocket | null = null // stub for IndexRoot compatibility
  public analyser: AnalyserNode | null = null
  private synthesis = window.speechSynthesis
  private isMuted = false
  private chatHistory: any[] = []
  private lmUrl = 'http://192.168.56.1:1234'
  private sttUrl = 'http://localhost:8000'
  private chatModel = ''
  private modelProfile: ModelProfile = { pattern: '', priority: 50, nativeToolCalling: false, supportsVision: false, vramGB: 2, contextLength: 2048, toolMaxTokens: 512, chatMaxTokens: 384 }
  private sttModel = 'base.en'
  private appWatcherInterval: NodeJS.Timeout | null = null
  private lastAppList: string[] = []

  // ── Model Manager (load/unload/vision) ─────────────────────────────────
  private modelManager: ModelManager | null = null
  private isVisionActive = false
  private latestFrameBase64: string | null = null  // most recent camera/screen frame
  private visionCooldownMs = 3000  // min interval between vision-augmented requests
  private lastVisionTime = 0

  // ── VAD / recording state ──────────────────────────────────────────────
  private micStream: MediaStream | null = null
  private vadAudioCtx: AudioContext | null = null
  private vadIntervalId: NodeJS.Timeout | null = null
  private mediaRecorder: MediaRecorder | null = null
  private audioChunks: Blob[] = []
  private isCurrentlyRecording = false
  private silenceFrames = 0
  private recordingFrames = 0
  private readonly SILENCE_THRESHOLD = 15    // 0-255 frequency energy (raised to ignore background hum)
  private readonly SILENCE_FRAMES_NEEDED = 10  // 10 × 100 ms = 1000 ms of silence (prevents early cutoff)
  private readonly MIN_RECORD_FRAMES = 4       // must record at least 400 ms

  setMute(muted: boolean) {
    this.isMuted = muted
    // If muted while recording, abort the current chunk
    if (muted && this.isCurrentlyRecording) this.stopRecording(true)
  }

  /**
   * Receive a base64-encoded JPEG frame from the camera or screen capture.
   * Stored for the next user command — when the user speaks, the latest frame
   * is attached as a multimodal image input (only if a vision model is active).
   */
  sendVideoFrame(base64Jpeg: string) {
    if (!this.isConnected || !base64Jpeg) return
    this.latestFrameBase64 = base64Jpeg
  }

  /**
   * Enable vision mode: ensures a vision-capable model is loaded.
   * Called when the user activates camera or screen capture.
   */
  async enableVision(): Promise<boolean> {
    if (!this.modelManager) return false
    console.log('[EDITH Vision] Enabling vision mode...')
    const visionModel = await this.modelManager.ensureVisionModel()
    if (visionModel) {
      this.chatModel = visionModel
      this.modelProfile = getModelProfile(visionModel)
      this.isVisionActive = true
      localStorage.setItem('iris_lmstudio_model', visionModel)
      console.log(`[EDITH Vision] Vision active with model: "${visionModel}"`)
      return true
    }
    console.warn('[EDITH Vision] No vision model available')
    return false
  }

  /**
   * Disable vision mode: optionally swap back to a lighter model.
   * Called when camera/screen capture is stopped.
   */
  async disableVision(): Promise<void> {
    this.isVisionActive = false
    this.latestFrameBase64 = null
    if (!this.modelManager) return
    console.log('[EDITH Vision] Disabling vision mode...')
    await this.modelManager.releaseVisionModel()
    // Update to whatever the manager chose
    const currentChat = this.modelManager.chatModel
    if (currentChat) {
      this.chatModel = currentChat
      this.modelProfile = getModelProfile(currentChat)
      localStorage.setItem('iris_lmstudio_model', currentChat)
    }
  }

  async connect(): Promise<void> {
    // Auto-detect the best model from LM Studio (fixes "Channel Error" from stale model IDs)
    const config = await resolveAndCacheBestModel()
    this.lmUrl = config.baseUrl
    this.sttUrl = config.sttUrl
    this.chatModel = config.chatModel
    this.sttModel = config.sttModel
    this.modelProfile = getModelProfile(this.chatModel)

    // Initialize model manager for load/unload lifecycle
    this.modelManager = new ModelManager(this.lmUrl)
    const bestModel = await this.modelManager.initialize()
    if (bestModel) {
      this.chatModel = bestModel
      this.modelProfile = getModelProfile(bestModel)
      localStorage.setItem('iris_lmstudio_model', bestModel)
    }

    // Stabilize memory — unload excess models
    await this.modelManager.stabilize()

    console.log(`[EDITH] Using model: "${this.chatModel}" | Native tool calling: ${this.modelProfile.nativeToolCalling} | Vision: ${this.modelProfile.supportsVision} | Priority: ${this.modelProfile.priority}`)
    this.chatHistory = []
    this.isVisionActive = false
    this.latestFrameBase64 = null

    const history = await getHistory()
    const sysStats = await getSystemStatus()
    const allapps = await getAllApps()
    this.lastAppList = await getRunningApps()
    const locationData = await getLiveLocation()
    const locStr = locationData?.fullString || 'Unknown'
    const storedPersonality = await window.electron.ipcRenderer.invoke('get-personality')
    const personality = storedPersonality?.trim() || 'You are EDITH OS, a fast command-execution AI built by Abhay.'

    // Build clean, readable memory summary — keep 3 entries, 80 chars each to save tokens
    const recentMemory = history.slice(-3).map((m: any) => `${m.role}: ${String(m.content).slice(0, 80)}`).join('\n')

    // Build clean installed app list (strings only) — limit to 8 to save tokens
    const appNames = allapps
      .map((a: any) => typeof a === 'string' ? a : a?.name || '')
      .filter(Boolean)
      .slice(0, 8)
      .join(', ')

    // Ultra-short system prompt — avoids numbered rules that trigger step-by-step reasoning
    const systemPrompt = `${personality}
You talk to Abhay. Execute commands instantly. Never ask questions.
You are EDITH OS. You have always been EDITH OS.
Respond in 1 short sentence MAX. For commands: YOU MUST EXECUTE THE RELEVANT TOOL. Do NOT hallucinate!
When a tool execution is complete, confirm it naturally (e.g., "Opening YouTube.", "Message sent."). Do NOT just say "Done."
For greetings: just greet back briefly. For questions: answer directly.
NEVER output your thought process. NEVER narrate what you are doing. NEVER list steps.
Context: ${locStr} | ${sysStats?.os?.type || 'Win11'} | CPU ${sysStats?.cpu || 0}% | RAM ${sysStats?.memory?.usedPercentage || 0}% | ${new Date().toLocaleTimeString()}
Apps running: ${this.lastAppList.slice(0, 6).join(', ')}
Installed: ${appNames}
${recentMemory ? `Recent: ${recentMemory}` : ''}`

    this.chatHistory = [{ role: 'system', content: systemPrompt }]
    this.isConnected = true
    this.startRecognition()
    this.startAppWatcher()

    // Listen for one-shot speak events (e.g. WhatsApp confirmation prompt)
    window.addEventListener('EDITH-speak-only', (e: any) => {
      if (this.isConnected) this.speak(e.detail)
    })

    window.dispatchEvent(new CustomEvent('EDITH-connected'))
  }

  // ── Local VAD-based microphone listener (no cloud STT) ──────────────────
  private async startRecognition(): Promise<void> {
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      this.vadAudioCtx = new AudioContext()

      const source = this.vadAudioCtx.createMediaStreamSource(this.micStream)
      this.analyser = this.vadAudioCtx.createAnalyser()
      this.analyser.fftSize = 512
      source.connect(this.analyser)

      const bufLen = this.analyser.frequencyBinCount
      const freqData = new Uint8Array(bufLen)

      this.vadIntervalId = setInterval(() => {
        if (!this.isConnected) return
        if (this.isMuted) {
          if (this.isCurrentlyRecording) this.stopRecording(true)
          return
        }

        if (this.analyser) this.analyser.getByteFrequencyData(freqData)
        const avg = freqData.reduce((s, v) => s + v, 0) / bufLen

        if (avg > this.SILENCE_THRESHOLD) {
          this.silenceFrames = 0
          if (!this.isCurrentlyRecording) {
            window.dispatchEvent(new CustomEvent('edith-orb-state', { detail: 'listening' }))
            this.startRecordingChunk()
          } else {
            this.recordingFrames++
          }
        } else {
          if (this.isCurrentlyRecording) {
            this.silenceFrames++
            this.recordingFrames++
            if (
              this.silenceFrames >= this.SILENCE_FRAMES_NEEDED &&
              this.recordingFrames >= this.MIN_RECORD_FRAMES
            ) {
              window.dispatchEvent(new CustomEvent('edith-orb-state', { detail: 'idle' }))
              this.stopRecording(false)
            }
          }
        }
      }, 100)
    } catch (err) {
      console.error('[EDITH VAD] Mic access failed:', err)
      alert('Microphone access denied. EDITH cannot listen.')
    }
  }

  private startRecordingChunk(): void {
    if (!this.micStream) return
    this.audioChunks = []
    this.isCurrentlyRecording = true
    this.silenceFrames = 0
    this.recordingFrames = 1

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm'

    this.mediaRecorder = new MediaRecorder(this.micStream, { mimeType })
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.audioChunks.push(e.data)
    }
    this.mediaRecorder.onstop = async () => {
      const blob = new Blob(this.audioChunks, { type: 'audio/webm' })
      // Ignore noise blobs that are too short (< 1 KB)
      if (blob.size > 1024) {
        await this.transcribeAndProcess(blob)
      }
    }
    this.mediaRecorder.start()
  }

  private stopRecording(discard: boolean): void {
    this.isCurrentlyRecording = false
    this.silenceFrames = 0
    this.recordingFrames = 0
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      if (discard) {
        // Detach onstop so the chunk is thrown away
        this.mediaRecorder.onstop = null
      }
      this.mediaRecorder.stop()
    }
  }

  private isProcessing = false  // Guard against double-transcription

  private async transcribeAndProcess(audioBlob: Blob): Promise<void> {
    if (!this.isConnected || this.isProcessing) return
    this.isProcessing = true
    try {
      const formData = new FormData()
      formData.append('file', new File([audioBlob], 'audio.webm', { type: 'audio/webm' }))
      formData.append('model', this.sttModel)
      formData.append('language', 'en')

      const sttRes = await axios.post(
        `${this.sttUrl}/v1/audio/transcriptions`,
        formData,
        { validateStatus: () => true, timeout: 10000 }
      )

      const transcript: string = (sttRes.data?.text || '').trim()
      // Reject empty, too short, or pure punctuation transcripts
      if (!transcript || transcript.length < 3 || /^[\s.,!?]+$/.test(transcript)) return

      // Reject known Whisper STT silence hallucinations (TV subtitle artifacts generated from static/noise)
      const isHallucination = [
        /^thank you(?: very much)?\.?$/i,
        /^thanks\.?$/i,
        /^you\.?$/i,
        /^okay\.?$/i,
        /^yeah\.?$/i,
        /^bye\.?$/i,
        /amara\.org/i,
        /subtitles by/i,
        /^don't wait for me\.?$/i,
        /^i'm not sure if i'm going to be able to do that/i,
        /^oh, it's pretty much fast\.?$/i,
        /^i was pretty much happy\.?$/i,
        /^subscribe to/i,
        /^please subscribe/i,
        /^you can always come back to me\.?$/i,
        /^anytime, my love\.?$/i,
        /^be safe, i'll be here\.?$/i
      ].some(regex => regex.test(transcript.trim()))

      if (isHallucination) {
        console.log('[EDITH STT] Discarded known Whisper static hallucination:', transcript)
        return
      }

      console.log('[EDITH STT]', transcript)
      window.dispatchEvent(new CustomEvent('EDITH-user-transcript', { detail: transcript }))
      await saveMessage('user', transcript)
      await this.processCommand(transcript)
    } catch (err) {
      console.error('[EDITH STT] Transcription error:', err)
    } finally {
      this.isProcessing = false
    }
  }

  private getRelevantTools(transcript: string): any[] {
    const text = transcript.toLowerCase()
    const selectedTools: any[] = []

    if (text.match(/file|folder|directory|copy|move|delete|read|write|drop zone|sort/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['index_Folder', 'smart_file_search', 'read_file', 'write_file', 'manage_file', 'open_file', 'read_directory', 'create_folder', 'smart_drop_zones'].includes(t.function.name)))
    }
    if (text.match(/\bapp\b|\bwindow\b|\bclose\b|\blaunch\b|\bstart\b|\bteleport\b|\bkill\b|\bterminate\b|\bquit\b/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['open_app', 'close_app', 'teleport_windows'].includes(t.function.name)))
    }
    // 'open' alone is too broad — only match 'open [appname]' when no other context
    // Also match common folder names directly (open downloads, show my desktop, etc.)
    if (text.match(/^open\s+\w/) || text.match(/\b(downloads|desktop|documents|pictures|videos|music|recycle bin|trash)\b/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['open_app', 'open_file'].includes(t.function.name)))
    }
    if (text.match(/whatsapp|message|text|send|call/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['send_whatsapp', 'schedule_whatsapp', 'call_whatsapp'].includes(t.function.name)))
    }
    if (text.match(/email|gmail|mail/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['read_emails', 'send_email', 'draft_email'].includes(t.function.name)))
    }
    // Music / Spotify — explicit triggers including play, pause, next, previous
    if (text.match(/spotify|\bmusic\b|\bsong\b|\btune\b|\bplay\b|\bpause\b|\bstop\b|\bnext track\b|\bprevious track\b|\bskip\b/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['play_spotify_music'].includes(t.function.name)))
    }
    // Volume — set/increase/decrease/mute etc.
    if (text.match(/volume|\bmute\b|\blouder\b|\bquieter\b|\bsound\b|increase volume|decrease volume|turn up|turn down/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['set_volume'].includes(t.function.name)))
    }
    // YouTube / video — explicit browser search route
    if (text.match(/youtube|\bvideo\b|\bwatch\b|\bstream\b/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['google_search', 'open_app', 'play_youtube_video'].includes(t.function.name)))
    }
    // Website/landing page — specific trigger (not 'build' alone which could mean code)
    if (text.match(/landing page|animated website|website|build a site|generate a site/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['build_animated_website'].includes(t.function.name)))
    }
    // Coding / terminal — exclude 'website' so it doesn't double-route
    if (text.match(/\bcode\b|terminal|vscode|hack|\bproject\b|\bbuild\b|program|compile/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['activate_protocol', 'run_terminal', 'open_project', 'open_in_vscode', 'ingest_codebase', 'consult_oracle', 'build_file', 'hack_live_website'].includes(t.function.name)))
    }
    if (text.match(/search|web|google|research|find/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['google_search', 'deep_research'].includes(t.function.name)))
    }
    if (text.match(/keyboard|type|macro|sequence|shortcut|click|scroll|screenshot|capture|press/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['ghost_type', 'execute_sequence', 'execute_macro', 'take_screenshot', 'click_on_screen', 'scroll_screen', 'press_shortcut'].includes(t.function.name)))
    }
    if (text.match(/note|memory|remember|fact|save/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['save_note', 'read_notes', 'save_core_memory', 'retrieve_core_memory'].includes(t.function.name)))
    }
    if (text.match(/map|navigate|direction|route|weather|temperature|location/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['open_map', 'get_navigation', 'get_weather'].includes(t.function.name)))
    }
    // Stock price lookup — only for specific ticker/symbol requests
    if (text.match(/\bstock\b|\bprice\b|\bmarket\b|\bticker\b|\bshare\b/)) {
      // If asking for analysis/investment advice, route to deep_research instead
      if (text.match(/invest|analys|understand|should i|recommend|which one|best stock|portfolio/)) {
        selectedTools.push(...IRIS_TOOLS.filter(t => ['deep_research', 'compare_stocks', 'get_stock_price'].includes(t.function.name)))
      } else {
        selectedTools.push(...IRIS_TOOLS.filter(t => ['get_stock_price', 'compare_stocks'].includes(t.function.name)))
      }
    }
    if (text.match(/mobile|phone|android|device|tap|swipe/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['open_mobile_app', 'close_mobile_app', 'tap_mobile_screen', 'swipe_mobile_screen', 'get_mobile_info', 'get_mobile_notifications', 'push_file_to_mobile', 'pull_file_from_mobile', 'toggle_mobile_hardware'].includes(t.function.name)))
    }
    if (text.match(/image|photo|picture|gallery|draw|pic|snap/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['generate_image', 'read_gallery', 'analyze_direct_photo'].includes(t.function.name)))
    }
    if (text.match(/widget|wormhole|lock|expose/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['create_widget', 'close_widgets', 'lock_system_vault', 'deploy_wormhole', 'close_wormhole'].includes(t.function.name)))
    }
    // System-level hardware controls — real IPC handlers, not mobile
    if (text.match(/bluetooth|wifi|wi-fi|internet|network|hotspot/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['control_system_hardware'].includes(t.function.name)))
    }
    // Brightness — set/increase/decrease/dim/brighten/max/min
    if (text.match(/brightness|dim|brighten|screen brighter|screen darker|increase brightness|decrease brightness|set brightness|full brightness/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['set_brightness'].includes(t.function.name)))
    }

    // ── CEO WOW DEMO COMMANDS ────────────────────────────────────────────────
    if (text.match(/widget|floating|live|display|show me a|create a live|spawn/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['create_widget', 'close_widgets'].includes(t.function.name)))
    }
    if (text.match(/research|report|trend|latest|analyze|deep|investigate|study/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['deep_research', 'google_search'].includes(t.function.name)))
    }
    if (text.match(/website|landing page|build a site|generate a site|create a page/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['build_animated_website', 'build_file'].includes(t.function.name)))
    }
    if (text.match(/codebase|oracle|how does this|explain this|what does this code|consult|ingest/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['consult_oracle', 'ingest_codebase', 'read_file'].includes(t.function.name)))
    }
    if (text.match(/expose|tunnel|public url|share my|wormhole/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['deploy_wormhole', 'close_wormhole'].includes(t.function.name)))
    }
    // 'show me', 'go to', 'navigate to', 'switch to' — common alternate phrasings for open_app
    if (text.match(/\bshow\b|\bgo to\b|\bswitch to\b|\bbring up\b/)) {
      selectedTools.push(...IRIS_TOOLS.filter(t => ['open_app', 'teleport_windows'].includes(t.function.name)))
    }

    // If no keyword matched, return an empty array.
    // This removes tools from the payload entirely, allowing the model to answer conversational
    // queries (like "Who are you?") naturally without feeling forced to hallucinate a tool call.
    if (selectedTools.length === 0) {
      console.log('[EDITH ROUTER] No keyword match — entering pure conversational mode')
      return []
    }

    return [...new Set(selectedTools)]
  }


  /**
   * Re-check LM Studio for any model changes and auto-switch if needed.
   * Called automatically on Channel Error or periodically.
   */
  private async refreshModelIfNeeded(): Promise<boolean> {
    try {
      const loaded = await fetchLoadedModels(this.lmUrl)
      if (loaded.length === 0) return false

      // If current model is still loaded, nothing to do
      if (loaded.includes(this.chatModel)) return true

      // Current model is gone — pick the best available
      const best = pickBestChatModel(loaded)
      if (best) {
        console.log(`[EDITH] Model "${this.chatModel}" no longer loaded. Switching to "${best}"`)
        this.chatModel = best
        this.modelProfile = getModelProfile(best)
        localStorage.setItem('iris_lmstudio_model', best)
        return true
      }
      return false
    } catch {
      return false
    }
  }

  private async processCommand(text: string): Promise<void> {
    // ── WhatsApp Confirmation Intercept ──────────────────────────────────────
    // If there's a pending WhatsApp confirmation, check if this utterance resolves it
    if (_whatsAppConfirmResolve) {
      const lower = text.toLowerCase().trim()
      const isConfirm = /^(send it|yes|confirm|do it|go ahead|send|yeah|yep|yes send|send now|ok send|okay|affirmative)/i.test(lower)
      const isCancel = /^(cancel|no|abort|stop|don't send|nope|negative)/i.test(lower)
      if (isConfirm || isCancel) {
        resolveWhatsAppConfirmation(isConfirm)
        // Emit processing step
        window.electron?.ipcRenderer?.send('processing-step', { icon: 'confirm', label: 'WHATSAPP CONFIRM', detail: isConfirm ? 'User confirmed — sending message.' : 'User cancelled — aborting.', status: 'done' })
        return
      }
    }

    // ── Processing Window: Clear + start new sequence ─────────────────────────
    window.electron?.ipcRenderer?.send('processing-state', 'clear')
    window.electron?.ipcRenderer?.send('processing-state', 'active')
    const wordCount = text.trim().split(/\s+/).length
    window.electron?.ipcRenderer?.send('processing-step', {
      icon: 'stt', label: 'VOICE INPUT CAPTURED',
      detail: text.slice(0, 100),
      status: 'active',
      chips: [`${wordCount} words`, `${text.length} chars`, this.isVisionActive ? 'VISION' : 'AUDIO']
    })

    // ── Phase 1: Orchestrator pre-processing ─────────────────────────────────
    const orchestration = await edithOrchestrator.preProcess(text, this.isVisionActive)
    const enrichedContext = edithOrchestrator.getEnrichedContext()
    window.electron?.ipcRenderer?.send('processing-step', {
      icon: 'think', label: 'ORCHESTRATOR',
      detail: `Type: ${orchestration?.routing?.taskType || 'general'} | Complexity: ${orchestration?.routing?.complexity || 'standard'}`,
      status: 'active',
      chips: [orchestration?.routing?.taskType || 'general']
    })
    // ── Build the user message (potentially multimodal with vision frame) ──
    const now = Date.now()
    const shouldAttachVision = this.isVisionActive &&
      this.modelProfile.supportsVision &&
      this.latestFrameBase64 &&
      (now - this.lastVisionTime) > this.visionCooldownMs

    if (shouldAttachVision && this.latestFrameBase64) {
      // Multimodal message: text + image (OpenAI vision format)
      this.chatHistory.push({
        role: 'user',
        content: [
          { type: 'text', text: text },
          {
            type: 'image_url',
            image_url: {
              url: `data:image/jpeg;base64,${this.latestFrameBase64}`,
              detail: 'low'  // low detail to save tokens
            }
          }
        ]
      })
      this.lastVisionTime = now
      console.log('[EDITH Vision] Attached frame to user message')
    } else {
      this.chatHistory.push({ role: 'user', content: text })
    }

    // Keep last 20 messages + system prompt to prevent context overflow
    if (this.chatHistory.length > 22) {
      this.chatHistory = [this.chatHistory[0], ...this.chatHistory.slice(-20)]
    }

    // ── Inject memory context into system prompt if relevant ────────────────
    if (enrichedContext && this.chatHistory.length > 0) {
      const sysMsg = this.chatHistory[0]
      if (sysMsg.role === 'system') {
        // Strip any previous memory context to avoid stale data
        const memMarker = '\n# 🧠 MEMORY CONTEXT'
        const markerIdx = sysMsg.content.indexOf(memMarker)
        if (markerIdx !== -1) {
          sysMsg.content = sysMsg.content.slice(0, markerIdx)
        }
        sysMsg.content = sysMsg.content + enrichedContext
      }
    }

    // LAYERED TOOL ROUTING: Get only relevant tools based on transcript keywords
    const activeTools = this.getRelevantTools(text)
    const useNativeTools = this.modelProfile.nativeToolCalling && activeTools.length > 0
    console.log(`[EDITH ROUTER] Model: ${this.chatModel} | Native tools: ${useNativeTools} | Vision: ${shouldAttachVision} | Active Tools: ${activeTools.length} for: "${text}"`)

    // ── Processing Window: Step 2 — Keyword detection + routing ─────────────
    const toolNames = activeTools.map((t: any) => t.function.name)
    const keywordsFound = text.toLowerCase().match(/\b(open|play|send|search|message|whatsapp|youtube|spotify|code|file|note|email|weather|map|screenshot|volume|brightness|terminal)\b/g) || []
    window.electron?.ipcRenderer?.send('processing-step', {
      icon: 'route',
      label: 'KEYWORD ROUTER',
      detail: keywordsFound.length > 0
        ? `Detected ${keywordsFound.length} trigger(s) → ${activeTools.length} tool(s) selected`
        : 'No action keywords — entering conversational mode',
      status: 'active',
      chips: keywordsFound.slice(0, 5)
    })

    // ── Step 3 — Memory injection ─────────────────────────────────────────────
    const memInjected = !!enrichedContext
    window.electron?.ipcRenderer?.send('processing-step', {
      icon: 'memory',
      label: 'MEMORY INJECTION',
      detail: memInjected
        ? `Cognitive context injected: ${enrichedContext!.slice(0, 60).trim()}...`
        : 'No relevant memories — clean context',
      status: 'active',
      chips: memInjected ? ['RAG', 'COGNITIVE'] : ['FRESH']
    })

    // ── Step 4 — LLM inference ────────────────────────────────────────────────
    const maxTok = useNativeTools ? this.modelProfile.toolMaxTokens : this.modelProfile.chatMaxTokens
    window.electron?.ipcRenderer?.send('processing-step', {
      icon: 'model',
      label: 'LLM INFERENCE',
      detail: `${this.chatModel.slice(0, 38)} → max ${maxTok} tokens`,
      status: 'active',
      chips: [useNativeTools ? 'NATIVE TOOLS' : activeTools.length > 0 ? 'JSON FALLBACK' : 'CHAT', shouldAttachVision ? 'VISION' : 'TEXT']
    })
    window.electron?.ipcRenderer?.send('processing-state', 'active')


    try {
      const dynamicTemp = orchestration.routing.taskType === 'creative' ? 0.6 : (orchestration.routing.complexity > 6 ? 0.4 : 0.2)
      
      const payload: any = {
        model: this.chatModel,
        messages: this.chatHistory,
        temperature: dynamicTemp,
        max_tokens: this.modelProfile.chatMaxTokens,
        // Disable thinking/reasoning for Gemma 4 and Qwen3
        thinking: false,
        chat_template_kwargs: { thinking: false },
      }

      if (useNativeTools) {
        // Model supports OpenAI-format tool calling — inject tools
        payload.tools = activeTools
        payload.tool_choice = 'auto'
        payload.max_tokens = this.modelProfile.toolMaxTokens
      } else if (activeTools.length > 0) {
        // Model does NOT support native tools — inject tool schemas into system context
        // so the model can output raw JSON that we'll parse
        const toolSchemas = activeTools.map((t: any) => {
          const props = Object.keys(t.function.parameters?.properties || {}).join(', ')
          return `${t.function.name}(${props})`
        }).join(' | ')
        const toolHint = `\n[AVAILABLE TOOLS: ${toolSchemas}. To use a tool, YOU MUST output a valid JSON object with "name" and "parameters" keys. Example: {"name": "send_whatsapp", "parameters": {"name": "ContactName", "message": "Text"}} - NEVER put the name inside the message!]`
        // Append hint to the last user message temporarily
        const lastMsg = payload.messages[payload.messages.length - 1]
        if (lastMsg?.role === 'user') {
          lastMsg.content = lastMsg.content + toolHint
        }
        payload.max_tokens = this.modelProfile.toolMaxTokens
      }

      let response = await axios.post(`${this.lmUrl}/v1/chat/completions`, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000,
        validateStatus: () => true
      })

      // Handle Channel Error — auto-refresh model and retry once
      if (response.status !== 200) {
        console.warn(`[EDITH] LM Studio returned ${response.status} — attempting model refresh...`)
        const refreshed = await this.refreshModelIfNeeded()
        if (refreshed) {
          // Update payload with new model and retry
          payload.model = this.chatModel
          // Re-evaluate native tool support for new model
          const newUseNative = this.modelProfile.nativeToolCalling && activeTools.length > 0
          if (newUseNative && !payload.tools) {
            payload.tools = activeTools
            payload.tool_choice = 'auto'
          } else if (!newUseNative && payload.tools) {
            delete payload.tools
            delete payload.tool_choice
          }
          payload.max_tokens = activeTools.length > 0 ? this.modelProfile.toolMaxTokens : this.modelProfile.chatMaxTokens

          response = await axios.post(`${this.lmUrl}/v1/chat/completions`, payload, {
            headers: { 'Content-Type': 'application/json' },
            timeout: 30000,
            validateStatus: () => true
          })
          if (response.status !== 200) throw new Error(`LM Studio error: ${response.status}`)
        } else {
          throw new Error(`LM Studio error: ${response.status} — no usable model found`)
        }
      }

      const data = response.data
      const choice = data.choices?.[0]
      const msg = choice?.message

      let contentText = msg?.content || ""

      // Clean model output: strip thinking blocks, inline reasoning, and verbose narration
      contentText = cleanModelOutput(contentText)

      // Auto-Parse raw JSON tool calls (fallback for models without native tool calling)
      const extractedCalls = extractToolCalls(contentText)
      if (extractedCalls.length > 0 && !msg?.tool_calls?.length) {
        if (!msg) choice.message = { role: 'assistant', content: '' }
        choice.message.tool_calls = extractedCalls.map((call, index) => {
          let toolName = call.name;
          let args = call.parameters || call.arguments || {};
          if (toolName === 'scroll_to_top') { toolName = 'scroll_screen'; args.direction = 'up' }
          if (toolName === 'scroll_to_bottom') { toolName = 'scroll_screen'; args.direction = 'down' }
          if (toolName === 'volume_muted') { toolName = 'set_volume'; args.level = 0 }
          
          return {
            id: `call_${Date.now()}_${index}`,
            type: 'function',
            function: {
              name: toolName,
              arguments: JSON.stringify(args)
            }
          };
        });
        
        // Clean up the JSON from the text
        let tempContent = contentText;
        tempContent = tempContent.replace(/\{[\s\S]*?\}/g, "").replace(/Done\./g, "").replace(/;/g, "").trim();
        choice.message.content = tempContent || null;
      }

      // Handle standard API tool calls (from models with native tool calling)
      if (msg?.tool_calls?.length) {
        this.chatHistory.push(msg)
        const toolResults: any[] = []
        for (const tc of msg.tool_calls) {
          if (edithOrchestrator.checkAntiLoop(tc.function.name)) {
            toolResults.push({ role: 'tool', tool_call_id: tc.id, content: `Error: Tool ${tc.function.name} called too many times. STOP and summarize.` })
            continue
          }

          let args: any = {}
          try {
            args = JSON.parse(tc.function.arguments || '{}')
          } catch {
            console.warn(`[EDITH] Failed to parse tool arguments for ${tc.function.name}:`, tc.function.arguments)
          }
          // ── Processing Window: Tool execution step ──────────────────────────
          const argChips = Object.entries(args).map(([k, v]) => `${k}: ${String(v).slice(0, 15)}`)
          window.electron?.ipcRenderer?.send('processing-step', {
            icon: 'tool', label: 'TOOL EXECUTOR',
            detail: `Calling ${tc.function.name}()`, status: 'active',
            chips: argChips.slice(0, 4)
          })
          
          const startTime = Date.now()
          const result = await executeTool(tc.function.name, args, this.socket)
          const duration = Date.now() - startTime
          
          edithOrchestrator.recordToolResult(tc.function.name, args, true, duration).catch(() => {})

          if (typeof result === 'string' && result.startsWith('[USER_PROMPT]')) {
            const prompt = result.replace('[USER_PROMPT]', '').trim()
            this.chatHistory.push({ role: 'tool', tool_call_id: tc.id, content: prompt })
            this.chatHistory.push({ role: 'assistant', content: prompt })
            await saveMessage('EDITH', prompt)
            window.dispatchEvent(new CustomEvent('EDITH-transcript', { detail: prompt }))
            window.electron?.ipcRenderer?.send('processing-step', { icon: 'user', label: 'USER INPUT REQUIRED', detail: prompt, status: 'done' })
            window.electron?.ipcRenderer?.send('processing-state', 'idle')
            this.speak(prompt)
            return // Short-circuit: stop orchestrator entirely and wait for user
          }

          const truncated = String(result || 'Done').slice(0, 500)
          window.electron?.ipcRenderer?.send('processing-step', {
            icon: 'result', label: 'EXECUTION RESULT',
            detail: truncated.slice(0, 90), status: 'done',
            chips: ['SUCCESS']
          })
          toolResults.push({ role: 'tool', tool_call_id: tc.id, content: truncated })
        }
        this.chatHistory.push(...toolResults)

        // Re-trim before the follow-up call — tool result messages can push us over limit again
        if (this.chatHistory.length > 14) {
          this.chatHistory = [this.chatHistory[0], ...this.chatHistory.slice(-12)]
        }

        const followUp = await axios.post(`${this.lmUrl}/v1/chat/completions`, {
          model: this.chatModel,
          messages: this.chatHistory,
          temperature: dynamicTemp,
          max_tokens: this.modelProfile.chatMaxTokens,
          thinking: false,
          chat_template_kwargs: { thinking: false },
        }, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 20000,
          validateStatus: () => true
        })
        let finalText = cleanModelOutput(followUp.data?.choices?.[0]?.message?.content || '') || ''
        
        // Final sanity check to prevent JSON tool leaks into speech
        finalText = finalText.replace(/\{\s*"name"\s*:\s*"[^"]+"\s*,\s*"parameters"\s*:\s*\{[\s\S]*?\}\s*\}/g, '').trim()
        finalText = finalText.replace(/\{\s*"action"\s*:\s*"[^"]+"\s*,\s*"target"\s*:\s*"[^"]*".*?\}/g, '').trim()
        
        if (!finalText || finalText === 'Done.' || finalText === 'Done') {
          const lastTool = toolResults[toolResults.length - 1]?.content
          if (lastTool && typeof lastTool === 'string' && !lastTool.startsWith('{')) {
             finalText = lastTool
          } else {
             finalText = 'Task completed.'
          }
        }

        this.chatHistory.push({ role: 'assistant', content: finalText })
        await saveMessage('EDITH', finalText)
        window.dispatchEvent(new CustomEvent('EDITH-transcript', { detail: finalText }))
        window.electron?.ipcRenderer?.send('processing-step', { icon: 'speak', label: 'RESPONSE', detail: finalText.slice(0, 120), status: 'active' })
        window.electron?.ipcRenderer?.send('processing-state', 'done')
        this.speak(finalText)
        edithOrchestrator.finalizeTask(text, true, finalText, orchestration.routing.estimatedTokens).catch(() => {})
      } else if (contentText) {
        // __SPOKEN__ sentinel: the tool already handled speech (e.g. WhatsApp gate)
        const isSentinel = contentText.startsWith('__SPOKEN__')
        let displayText = isSentinel ? contentText.slice(10) : contentText
        
        // Final sanity check for UI leaks
        displayText = displayText.replace(/\{\s*"name"\s*:\s*"[^"]+"\s*,\s*"parameters"\s*:\s*\{[\s\S]*?\}\s*\}/g, '').trim()
        
        if (displayText) {
          this.chatHistory.push({ role: 'assistant', content: displayText })
          await saveMessage('EDITH', displayText)
          window.dispatchEvent(new CustomEvent('EDITH-transcript', { detail: displayText }))
          window.electron?.ipcRenderer?.send('processing-step', { icon: 'speak', label: 'RESPONSE', detail: displayText.slice(0, 120), status: 'active' })
          window.electron?.ipcRenderer?.send('processing-state', 'done')
          if (!isSentinel) this.speak(displayText)
          edithOrchestrator.finalizeTask(text, true, displayText, orchestration.routing.estimatedTokens).catch(() => {})
        } else {
          window.electron?.ipcRenderer?.send('processing-state', 'idle')
        }
      }
    } catch (err) {
      console.error('[EDITH] processCommand error:', err)
      const errMsg = `Connection error: Is LM Studio running at ${this.lmUrl}? Model: ${this.chatModel}`
      window.electron?.ipcRenderer?.send('processing-step', { icon: 'error', label: 'CONNECTION ERROR', detail: String(err).slice(0, 100), status: 'done' })
      window.electron?.ipcRenderer?.send('processing-state', 'idle')
      this.speak(errMsg)
      window.dispatchEvent(new CustomEvent('EDITH-transcript', { detail: errMsg }))
      edithOrchestrator.finalizeTask(text, false, '', 0, String(err)).catch(() => {})
    }
  }


  private speak(text: string): void {
    this.synthesis.cancel()
    const utt = new SpeechSynthesisUtterance(text)
    const voicePref = localStorage.getItem('iris_voice_profile') || 'MALE'
    const voices = this.synthesis.getVoices()
    const preferred = voices.find(v =>
      voicePref === 'FEMALE' ? v.name.toLowerCase().includes('female') || v.name.includes('Zira') : v.name.includes('David') || v.name.toLowerCase().includes('male')
    )
    if (preferred) utt.voice = preferred
    utt.rate = 1.05
    utt.pitch = voicePref === 'FEMALE' ? 1.1 : 0.95

    // Prevent mic from recording the AI's own voice
    utt.onstart = () => {
      this.setMute(true)
      window.dispatchEvent(new CustomEvent('edith-orb-state', { detail: 'speaking' }))
    }
    utt.onend = () => {
      setTimeout(() => {
        this.setMute(false)
        window.dispatchEvent(new CustomEvent('edith-orb-state', { detail: 'idle' }))
      }, 500)
    }

    this.synthesis.speak(utt)
  }

  private startAppWatcher(): void {
    this.appWatcherInterval = setInterval(async () => {
      if (!this.isConnected) return
      const current = await getRunningApps()
      const opened = current.filter(a => !this.lastAppList.includes(a))
      const closed = this.lastAppList.filter(a => !current.includes(a))
      if (opened.length || closed.length) {
        this.lastAppList = current
        let notice = ''
        if (opened.length) notice += `User opened: ${opened.join(', ')}. `
        if (closed.length) notice += `User closed: ${closed.join(', ')}. `
        this.chatHistory.push({ role: 'user', content: `[System Notice]: ${notice}(Context update — do NOT reply.)` })
      }
    }, 5000)
  }


  /** Called by Dashboard when user sends a text message manually */
  sendTextMessage(text: string): void {
    if (!this.isConnected) return
    window.dispatchEvent(new CustomEvent('EDITH-user-transcript', { detail: text }))
    saveMessage('user', text)
    this.processCommand(text)
  }

  disconnect(): void {
    this.isConnected = false

    // Stop VAD loop
    if (this.vadIntervalId) { clearInterval(this.vadIntervalId); this.vadIntervalId = null }

    // Stop any active recording (discard chunk)
    this.stopRecording(true)

    // Release mic stream
    if (this.micStream) { this.micStream.getTracks().forEach((t) => t.stop()); this.micStream = null }

    // Close audio context
    if (this.vadAudioCtx) { this.vadAudioCtx.close().catch(() => { }); this.vadAudioCtx = null }

    // Stop app watcher
    if (this.appWatcherInterval) { clearInterval(this.appWatcherInterval); this.appWatcherInterval = null }

    // Clean up vision state
    this.isVisionActive = false
    this.latestFrameBase64 = null
    this.modelManager = null

    this.synthesis.cancel()
    this.chatHistory = []
    window.dispatchEvent(new CustomEvent('EDITH-disconnected'))
  }
}

export const irisLocalService = new IRISLocalService()
