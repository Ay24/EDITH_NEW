import { IpcMain } from 'electron'

// Temporarily disabled due to native module (extract-file-icon/node-window-manager) build failure
export default function registerTelekinesis({ ipcMain }: { ipcMain: IpcMain }) {
  ipcMain.handle('teleport-windows', async (_event, _commands) => {
    return { success: false, error: 'Telekinesis disabled (native module error).' }
  })
}
