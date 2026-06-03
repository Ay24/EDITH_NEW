export const sendWhatsAppMessage = async (name: string, message: string, filePath?: string) => {
  try {
    if (filePath) {
      await window.electron.ipcRenderer.invoke('copy-file-to-clipboard', filePath)
    }

    // Open WhatsApp — works for both Win32 desktop app and UWP
    await window.electron.ipcRenderer.invoke('open-app', 'whatsapp')

    // ── Phase 1: Wait for WhatsApp to be focused and ready ─────────────────
    await new Promise((r) => setTimeout(r, 4500))

    // Reset any open dialogs / panels
    const resetActions = [
      { type: 'press', key: 'escape' },
      { type: 'wait', ms: 150 },
      { type: 'press', key: 'escape' },
      { type: 'wait', ms: 150 },
      { type: 'press', key: 'escape' },
      { type: 'wait', ms: 300 },
    ]
    await window.electron.ipcRenderer.invoke('ghost-sequence', resetActions)

    // ── Phase 2: Open New Chat search ──────────────────────────────────────
    // WhatsApp Desktop Win32 and UWP both support Ctrl+F to focus the search box
    const searchActions = [
      { type: 'press', key: 'f', modifiers: ['control'] },
      { type: 'wait', ms: 600 },
    ]
    await window.electron.ipcRenderer.invoke('ghost-sequence', searchActions)

    // ── Phase 3: Type the contact name into search ─────────────────────────
    const typeActions = [
      { type: 'press', key: 'a', modifiers: ['control'] },
      { type: 'press', key: 'backspace' },
      { type: 'wait', ms: 100 },
      { type: 'paste', text: name },
      { type: 'wait', ms: 2000 },  // Wait for search results to load
      { type: 'press', key: 'down' },
      { type: 'wait', ms: 300 },
      { type: 'press', key: 'enter' },
      { type: 'wait', ms: 1000 },  // Wait for chat to open
    ]
    await window.electron.ipcRenderer.invoke('ghost-sequence', typeActions)

    // ── Phase 4: Type and send the message ────────────────────────────────
    if (filePath) {
      await window.electron.ipcRenderer.invoke('ghost-sequence', [
        { type: 'press', key: 'v', modifiers: ['control'] },
        { type: 'wait', ms: 2500 },
        { type: 'paste', text: message },
        { type: 'wait', ms: 500 },
        { type: 'press', key: 'enter' }
      ])
    } else {
      await window.electron.ipcRenderer.invoke('ghost-sequence', [
        { type: 'paste', text: message },
        { type: 'wait', ms: 700 },
        { type: 'press', key: 'enter' }
      ])
    }

    return `Message sent to ${name} on WhatsApp.`
  } catch (error) {
    return `Failed to send WhatsApp message to ${name}: ${error}`
  }
}

export const scheduleWhatsAppMessage = async (
  name: string,
  message: string,
  delayMinutes: number,
  filePath?: string
) => {
  if (!delayMinutes || delayMinutes <= 0) {
    return await sendWhatsAppMessage(name, message, filePath)
  }

  setTimeout(
    () => sendWhatsAppMessage(name, message, filePath),
    delayMinutes * 60 * 1000
  )

  return `Scheduled. I'll send "${message}" to ${name} in ${delayMinutes} minute${delayMinutes === 1 ? '' : 's'}.`
}

export const callWhatsApp = async (name: string, isVideo: boolean = false) => {
  try {
    await window.electron.ipcRenderer.invoke('open-app', 'whatsapp')

    await new Promise((r) => setTimeout(r, 4500))

    const navActions = [
      { type: 'press', key: 'escape' },
      { type: 'wait', ms: 150 },
      { type: 'press', key: 'escape' },
      { type: 'wait', ms: 150 },
      { type: 'press', key: 'f', modifiers: ['control'] },
      { type: 'wait', ms: 600 },
      { type: 'press', key: 'a', modifiers: ['control'] },
      { type: 'press', key: 'backspace' },
      { type: 'paste', text: name },
      { type: 'wait', ms: 2000 },
      { type: 'press', key: 'down' },
      { type: 'wait', ms: 300 },
      { type: 'press', key: 'enter' },
      { type: 'wait', ms: 1000 },
      // Video call: Alt+V, Voice call: Alt+P (WhatsApp Desktop shortcuts)
      ...(isVideo
        ? [{ type: 'press', key: 'v', modifiers: ['alt'] }]
        : [{ type: 'press', key: 'p', modifiers: ['alt'] }])
    ]
    await window.electron.ipcRenderer.invoke('ghost-sequence', navActions)
    return `Started ${isVideo ? 'video' : 'voice'} call with ${name}.`
  } catch (error) {
    return `Failed to start call with ${name}.`
  }
}
