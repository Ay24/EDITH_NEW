import { IpcMain } from 'electron'
import { exec } from 'child_process'
import path from 'path'
import fs from 'fs'

const PROTECTED_PROCESSES = [
  'explorer.exe', 'dwm.exe', 'svchost.exe', 'lsass.exe',
  'csrss.exe', 'wininit.exe', 'winlogon.exe', 'services.exe',
  'taskmgr.exe', 'system', 'registry'
]

// ── Strategy 1: Direct command / protocol ────────────────────────────────────
const APP_COMMANDS: Record<string, string[]> = {
  // Browsers
  chrome:         ['start chrome', 'start "" "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"'],
  'google chrome':['start chrome', 'start "" "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"'],
  edge:           ['start msedge'],
  brave:          ['start brave', 'start "" "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"'],
  firefox:        ['start firefox', 'start "" "C:\\Program Files\\Mozilla Firefox\\firefox.exe"'],
  opera:          ['start opera'],

  // Messaging / Social
  whatsapp: [
    // Win32 desktop app (most common install location)
    `start "" "%LOCALAPPDATA%\\WhatsApp\\WhatsApp.exe"`,
    `start "" "%APPDATA%\\WhatsApp\\WhatsApp.exe"`,
    // UWP protocol
    'start whatsapp:',
    // Microsoft Store shortcut
    'start explorer "shell:AppsFolder\\5319275A.WhatsApp_cv1g1gvanyjgm!App"'
  ],
  discord: [
    `start "" "%LOCALAPPDATA%\\Discord\\Update.exe" --processStart Discord.exe`,
    'start discord:'
  ],
  telegram: [
    `start "" "%APPDATA%\\Telegram Desktop\\Telegram.exe"`,
    'start telegram:'
  ],
  slack: ['start slack:', `start "" "%LOCALAPPDATA%\\slack\\slack.exe"`],
  zoom:  ['start zoommtg:', `start "" "C:\\Users\\%USERNAME%\\AppData\\Roaming\\Zoom\\bin\\Zoom.exe"`],
  teams: [`start "" "C:\\Users\\%USERNAME%\\AppData\\Local\\Microsoft\\Teams\\current\\Teams.exe"`, 'start msteams:'],

  // Music / Media
  spotify:  ['start spotify:', `start "" "%APPDATA%\\Spotify\\Spotify.exe"`],
  vlc:      [`start "" "C:\\Program Files\\VideoLAN\\VLC\\vlc.exe"`],
  'media player': ['start wmplayer'],

  // Dev Tools
  vscode:          ['code', `start "" "C:\\Users\\%USERNAME%\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe"`],
  code:            ['code', `start "" "C:\\Users\\%USERNAME%\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe"`],
  'visual studio code': ['code'],
  terminal:        ['wt', 'start cmd'],
  cmd:             ['start cmd'],
  powershell:      ['start powershell'],
  git:             ['start git-bash', `start "" "C:\\Program Files\\Git\\git-bash.exe"`],
  'git bash':      [`start "" "C:\\Program Files\\Git\\git-bash.exe"`],
  postman:         [`start "" "%LOCALAPPDATA%\\Postman\\Postman.exe"`],
  insomnia:        [`start "" "%LOCALAPPDATA%\\insomnia\\Insomnia.exe"`],

  // System / Utilities
  notepad:         ['notepad'],
  'notepad++':     [
    `start "" "C:\\Program Files\\Notepad++\\notepad++.exe"`,
    `start "" "C:\\Program Files (x86)\\Notepad++\\notepad++.exe"`
  ],
  wordpad:         ['wordpad'],
  paint:           ['mspaint'],
  calculator:      ['calc'],
  settings:        ['start ms-settings:'],
  explorer:        ['explorer'],
  files:           ['explorer'],
  'task manager':  ['taskmgr'],
  'system info':   ['msinfo32'],
  'disk cleanup':  ['cleanmgr'],
  camera:          ['start microsoft.windows.camera:'],
  photos:          ['start microsoft.windows.photos:'],
  'snipping tool': ['snippingtool', 'start ms-screenclip:'],
  'screen record': ['start ms-screenrecord:'],

  // Productivity
  word:    [`start "" "C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE"`],
  excel:   [`start "" "C:\\Program Files\\Microsoft Office\\root\\Office16\\EXCEL.EXE"`],
  outlook: [`start "" "C:\\Program Files\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE"`, 'start outlook:'],
  onenote: ['start onenote:'],
  obs:     [`start "" "C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe"`],

  // Gaming
  steam:      ['start steam:', `start "" "C:\\Program Files (x86)\\Steam\\steam.exe"`],
  'epic games':[`start "" "C:\\Program Files (x86)\\Epic Games\\Launcher\\Portal\\Binaries\\Win32\\EpicGamesLauncher.exe"`],
  minecraft:  ['start minecraft:', 'MinecraftLauncher'],

  // Folders
  downloads:   [`explorer "%USERPROFILE%\\Downloads"`],
  desktop:     [`explorer "%USERPROFILE%\\Desktop"`],
  documents:   [`explorer "%USERPROFILE%\\Documents"`],
  pictures:    [`explorer "%USERPROFILE%\\Pictures"`],
  videos:      [`explorer "%USERPROFILE%\\Videos"`],
  music:       [`explorer "%USERPROFILE%\\Music"`],
  'recycle bin':['explorer shell:RecycleBinFolder'],
  trash:       ['explorer shell:RecycleBinFolder'],
  'this pc':   ['explorer ::{20D04FE0-3AEA-1069-A2D8-08002B30309D}'],
  'my computer':['explorer ::{20D04FE0-3AEA-1069-A2D8-08002B30309D}'],
}

const PROCESS_NAMES: Record<string, string> = {
  chrome: 'chrome.exe', 'google chrome': 'chrome.exe',
  edge: 'msedge.exe', brave: 'brave.exe', firefox: 'firefox.exe',
  whatsapp: 'WhatsApp.exe', discord: 'Discord.exe',
  spotify: 'Spotify.exe', telegram: 'Telegram.exe',
  code: 'Code.exe', vscode: 'Code.exe', 'visual studio code': 'Code.exe',
  terminal: 'WindowsTerminal.exe', notepad: 'notepad.exe',
  'notepad++': 'notepad++.exe', vlc: 'vlc.exe',
  steam: 'steam.exe', 'epic games': 'EpicGamesLauncher.exe',
  camera: 'WindowsCamera.exe', calculator: 'CalculatorApp.exe',
  settings: 'SystemSettings.exe', 'task manager': 'Taskmgr.exe',
  photos: 'Microsoft.Photos.exe', explorer: 'explorer.exe', files: 'explorer.exe',
  obs: 'obs64.exe', zoom: 'Zoom.exe', teams: 'Teams.exe', slack: 'slack.exe'
}

// ── Try a list of commands in sequence, resolve on first success ─────────────
function tryCommandList(commands: string[], appName: string, resolve: (r: any) => void) {
  const [first, ...rest] = commands
  if (!first) {
    // All strategies exhausted — try PowerShell as last resort
    launchViaPowerShell(appName, resolve)
    return
  }

  // Expand environment variables in command
  const expanded = first.replace(/%([^%]+)%/g, (_, k) => process.env[k] || `%${k}%`)

  // If the command is an explicit path like start "" "C:\...", check if it exists first
  // This prevents Windows from popping up a "Cannot find..." error dialog
  const pathMatch = expanded.match(/^start\s+""\s+"([^"]+)"/i)
  if (pathMatch) {
    const exePath = pathMatch[1]
    if (!fs.existsSync(exePath)) {
      // Path doesn't exist, skip this command silently
      if (rest.length > 0) tryCommandList(rest, appName, resolve)
      else launchViaPowerShell(appName, resolve)
      return
    }
  }

  exec(expanded, (error) => {
    if (!error) {
      resolve({ success: true, message: `Opened ${appName}` })
    } else if (rest.length > 0) {
      tryCommandList(rest, appName, resolve)
    } else {
      launchViaPowerShell(appName, resolve)
    }
  })
}

function launchViaPowerShell(appName: string, resolve: (r: any) => void) {
  // Strategy: PowerShell Start-Process (handles most installed apps)
  const psStart = `powershell -Command "Start-Process '${appName.replace(/'/g, '"')}'" 2>$null`
  exec(psStart, (err1) => {
    if (!err1) {
      resolve({ success: true, message: `Opened ${appName}` })
      return
    }
    // Strategy: Get-StartApps (UWP / Microsoft Store apps)
    const psCmd = `powershell -Command "Get-StartApps | Where-Object { $_.Name -like '*${appName}*' } | Select-Object -First 1 -ExpandProperty AppID"`
    exec(psCmd, (err2, stdout) => {
      if (err2 || !stdout.trim()) {
        resolve({ success: false, error: `Could not find '${appName}'. Make sure it is installed.` })
        return
      }
      const appId = stdout.trim()
      exec(`start explorer "shell:AppsFolder\\${appId}"`, (err3) => {
        if (err3) {
          resolve({ success: false, error: `Found '${appName}' but could not launch it.` })
        } else {
          resolve({ success: true, message: `Opened ${appName} via App Store` })
        }
      })
    })
  })
}

export default function registerAppLauncher(ipcMain: IpcMain) {
  ipcMain.removeHandler('open-app')
  ipcMain.handle('open-app', async (_event, appName: string) => {
    return new Promise((resolve) => {
      const lowerName = appName.toLowerCase().trim()
      const commands = APP_COMMANDS[lowerName]

      if (commands && commands.length > 0) {
        tryCommandList(commands, appName, resolve)
      } else {
        // Unknown app — try direct start then PowerShell fallback
        tryCommandList([`start ${appName}`, `start "" "${appName}"`], appName, resolve)
      }
    })
  })

  ipcMain.removeHandler('close-app')
  ipcMain.handle('close-app', async (_event, appName: string) => {
    return new Promise((resolve) => {
      const lowerName = appName.toLowerCase().trim()

      if (lowerName.includes('browser') || lowerName === 'internet') {
        const browsers = ['chrome.exe', 'msedge.exe', 'brave.exe', 'firefox.exe', 'opera.exe']
        browsers.forEach(b => exec(`taskkill /IM "${b}" /F /T`))
        resolve({ success: true, message: `Terminated all browsers` })
        return
      }

      let processName = PROCESS_NAMES[lowerName]
      if (!processName) {
        processName = appName.endsWith('.exe') ? appName : `${appName}.exe`
      }

      if (PROTECTED_PROCESSES.includes(processName.toLowerCase())) {
        resolve({ success: false, error: `Security Protocol: Cannot close '${appName}' (System Critical Process).` })
        return
      }

      exec(`taskkill /IM "${processName}" /F /T`, (error) => {
        if (error) resolve({ success: false, error: `Could not close ${appName}. Is it running?` })
        else resolve({ success: true, message: `Terminated ${appName}` })
      })
    })
  })
}
