/**
 * EDITH Human Approval Gate
 *
 * Implements the Human Approval Gate from the EDITH spec's
 * Intelligent Orchestration Layer.
 *
 * Shows a sleek, non-blocking overlay when EDITH is about to execute
 * a high-risk operation (delete files, send messages, run dangerous commands).
 *
 * Flow:
 *   1. EDITHOrchestrator dispatches 'edith-approval-request' CustomEvent
 *   2. This component renders the modal with risk details
 *   3. User clicks Approve/Deny (or auto-deny after 10s countdown)
 *   4. Dispatches 'edith-approval-response' CustomEvent back to orchestrator
 */

import { useEffect, useState, useCallback } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  RiShieldLine,
  RiAlertLine,
  RiCheckLine,
  RiCloseLine,
  RiTerminalBoxLine,
  RiDeleteBinLine,
  RiSendPlaneLine,
  RiLockLine
} from 'react-icons/ri'
import type { ApprovalRequest, RiskAssessment } from '../services/EDITHOrchestrator'

// ─── Risk level config ────────────────────────────────────────────────────────

const RISK_CONFIG: Record<
  RiskAssessment['level'],
  { color: string; bg: string; border: string; label: string; icon: any }
> = {
  low: {
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    label: 'LOW RISK',
    icon: RiShieldLine
  },
  medium: {
    color: 'text-yellow-400',
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/30',
    label: 'MEDIUM RISK',
    icon: RiAlertLine
  },
  high: {
    color: 'text-orange-400',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/30',
    label: 'HIGH RISK',
    icon: RiAlertLine
  },
  critical: {
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    label: 'CRITICAL',
    icon: RiAlertLine
  }
}

// ─── Tool icon map ────────────────────────────────────────────────────────────

function getToolIcon(toolName: string) {
  if (toolName.includes('delete') || toolName.includes('manage_file')) return RiDeleteBinLine
  if (toolName.includes('terminal') || toolName.includes('run')) return RiTerminalBoxLine
  if (toolName.includes('whatsapp') || toolName.includes('email') || toolName.includes('send')) return RiSendPlaneLine
  if (toolName.includes('lock')) return RiLockLine
  return RiShieldLine
}

// ─── ApprovalGate Component ───────────────────────────────────────────────────

const TIMEOUT_SECONDS = 9

export default function ApprovalGate() {
  const [request, setRequest] = useState<ApprovalRequest | null>(null)
  const [countdown, setCountdown] = useState(TIMEOUT_SECONDS)

  const respond = useCallback((approved: boolean) => {
    window.dispatchEvent(new CustomEvent('edith-approval-response', { detail: { approved } }))
    setRequest(null)
    setCountdown(TIMEOUT_SECONDS)
  }, [])

  // Listen for incoming approval requests
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<ApprovalRequest>).detail
      setRequest(detail)
      setCountdown(TIMEOUT_SECONDS)
    }
    window.addEventListener('edith-approval-request', handler)
    return () => window.removeEventListener('edith-approval-request', handler)
  }, [])

  // Countdown timer — auto-deny on timeout
  useEffect(() => {
    if (!request) return
    if (countdown <= 0) {
      respond(false)
      return
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [request, countdown, respond])

  if (!request) return null

  const riskCfg = RISK_CONFIG[request.risk.level]
  const ToolIcon = getToolIcon(request.toolName)
  const RiskIcon = riskCfg.icon
  const progressPct = ((countdown / TIMEOUT_SECONDS) * 100).toFixed(1)

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none">
        {/* Backdrop */}
        <motion.div
          className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => respond(false)}
        />

        {/* Modal */}
        <motion.div
          className="relative w-full max-w-md mx-4 bg-zinc-950 border border-white/10 rounded-2xl shadow-2xl shadow-black/80 overflow-hidden pointer-events-auto"
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          transition={{ type: 'spring', damping: 20, stiffness: 300 }}
        >
          {/* Countdown progress bar */}
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-zinc-800">
            <motion.div
              className={`h-full ${request.risk.level === 'critical' ? 'bg-red-500' : request.risk.level === 'high' ? 'bg-orange-500' : 'bg-yellow-500'}`}
              initial={{ width: '100%' }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 1, ease: 'linear' }}
            />
          </div>

          {/* Header */}
          <div className={`px-6 pt-6 pb-4 ${riskCfg.bg} border-b ${riskCfg.border}`}>
            <div className="flex items-start gap-4">
              <div className={`p-2.5 rounded-xl border ${riskCfg.border} ${riskCfg.bg} shrink-0`}>
                <RiskIcon className={`${riskCfg.color} text-xl`} />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[10px] font-bold tracking-[0.25em] ${riskCfg.color}`}>
                    {riskCfg.label}
                  </span>
                  <span className="text-[9px] text-zinc-600 font-mono">
                    AUTO-DENY IN {countdown}s
                  </span>
                </div>
                <h2 className="text-base font-bold text-white tracking-wide">
                  Approval Required
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">{request.risk.reason}</p>
              </div>
            </div>
          </div>

          {/* Tool details */}
          <div className="px-6 py-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-zinc-900 border border-white/5 rounded-lg">
                <ToolIcon className="text-zinc-400 text-base" />
              </div>
              <div>
                <p className="text-xs text-zinc-500 font-mono tracking-widest">TOOL</p>
                <p className="text-sm font-bold text-white font-mono">{request.toolName}</p>
              </div>
            </div>

            {/* Args preview */}
            {Object.keys(request.args).length > 0 && (
              <div className="bg-black/40 border border-white/5 rounded-xl p-3 mb-4">
                <p className="text-[9px] text-zinc-600 font-mono tracking-widest mb-2">PARAMETERS</p>
                <div className="space-y-1">
                  {Object.entries(request.args).slice(0, 5).map(([k, v]) => (
                    <div key={k} className="flex gap-2 text-xs font-mono">
                      <span className="text-zinc-500 shrink-0">{k}:</span>
                      <span className="text-emerald-400/80 truncate">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Risk score bar */}
            <div className="mb-5">
              <div className="flex justify-between items-center mb-1">
                <span className="text-[9px] font-mono text-zinc-600 tracking-widest">RISK SCORE</span>
                <span className={`text-xs font-bold font-mono ${riskCfg.color}`}>
                  {request.risk.score}/100
                </span>
              </div>
              <div className="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${request.risk.level === 'critical' ? 'bg-red-500' : request.risk.level === 'high' ? 'bg-orange-500' : 'bg-yellow-500'}`}
                  style={{ width: `${request.risk.score}%` }}
                />
              </div>
            </div>

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => respond(false)}
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-zinc-900 border border-white/5 text-zinc-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 font-bold text-sm tracking-widest uppercase transition-all"
              >
                <RiCloseLine size={16} />
                DENY
              </button>
              <button
                onClick={() => respond(true)}
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500 hover:text-black font-bold text-sm tracking-widest uppercase transition-all"
              >
                <RiCheckLine size={16} />
                APPROVE
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
