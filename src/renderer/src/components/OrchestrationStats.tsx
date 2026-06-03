/**
 * EDITH Intelligence Dashboard Widget
 *
 * Shows real-time stats from the Cognitive Orchestration Layer:
 *   - Task success rate from Reflection Engine
 *   - Top tools used this session
 *   - Token usage (today)
 *   - Model routing decisions
 *
 * Displayed in the Settings page or as a floating overlay.
 */

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { reflectionEngine } from '../services/ReflectionEngine'
import { cognitiveMemory } from '../services/CognitiveMemory'
import {
  RiCpuLine,
  RiBrainLine,
  RiFlashlightLine,
  RiShieldCheckLine,
  RiTimeLine
} from 'react-icons/ri'

interface Stats {
  sessionSuccessRate: number
  topTools: { tool: string; successRate: number; calls: number; avgDurationMs: number }[]
  totalFacts: number
  totalReflections: number
  totalTokensUsed: number
  totalWorkflows: number
  recommendations: string[]
}

export default function OrchestrationStats() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [globalStats, setGlobalStats] = useState<any>(null)

  useEffect(() => {
    const load = async () => {
      const sessionTools = reflectionEngine.getAllSessionStats()
      const sessionRecs = reflectionEngine.getRecommendations()

      const allCalls = sessionTools.reduce((s, t) => s + t.calls, 0)
      const allSuccess = sessionTools.reduce((s, t) => s + Math.round((t.successRate / 100) * t.calls), 0)
      const sessionSuccessRate = allCalls > 0 ? Math.round((allSuccess / allCalls) * 100) : 100

      setStats({
        sessionSuccessRate,
        topTools: sessionTools.slice(0, 6),
        totalFacts: 0,
        totalReflections: 0,
        totalTokensUsed: 0,
        totalWorkflows: 0,
        recommendations: sessionRecs
      })

      const global = await cognitiveMemory.getStats()
      if (global) {
        setGlobalStats(global)
      }
    }

    load()
    const interval = setInterval(load, 10000)
    return () => clearInterval(interval)
  }, [])

  if (!stats) return null

  const merged = {
    ...stats,
    totalFacts: globalStats?.totalFacts ?? 0,
    totalReflections: globalStats?.totalReflections ?? 0,
    totalTokensUsed: globalStats?.totalTokensUsed ?? 0,
    totalWorkflows: globalStats?.totalWorkflows ?? 0
  }

  return (
    <div className="space-y-4">
      {/* Overview cards */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={<RiShieldCheckLine />}
          label="Session Success"
          value={`${merged.sessionSuccessRate}%`}
          color={merged.sessionSuccessRate >= 80 ? 'emerald' : merged.sessionSuccessRate >= 60 ? 'yellow' : 'red'}
        />
        <StatCard
          icon={<RiBrainLine />}
          label="Memory Facts"
          value={String(merged.totalFacts)}
          color="violet"
        />
        <StatCard
          icon={<RiFlashlightLine />}
          label="Total Reflections"
          value={String(merged.totalReflections)}
          color="cyan"
        />
        <StatCard
          icon={<RiCpuLine />}
          label="Workflows Learned"
          value={String(merged.totalWorkflows)}
          color="orange"
        />
      </div>

      {/* Token usage */}
      {globalStats?.tokenUsageLast7Days?.length > 0 && (
        <div className="bg-zinc-900/60 border border-white/5 rounded-xl p-4">
          <p className="text-[9px] text-zinc-500 font-mono tracking-[0.2em] mb-3">TOKEN USAGE — LAST 7 DAYS</p>
          <div className="flex items-end gap-1.5 h-16">
            {globalStats.tokenUsageLast7Days.map((day: any, i: number) => {
              const maxTokens = Math.max(...globalStats.tokenUsageLast7Days.map((d: any) => d.estimatedTokens), 1)
              const height = Math.max((day.estimatedTokens / maxTokens) * 100, 4)
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className="w-full bg-emerald-500/40 rounded-sm"
                    style={{ height: `${height}%` }}
                    title={`${day.date}: ${day.estimatedTokens} tokens`}
                  />
                  <span className="text-[7px] text-zinc-600 font-mono">
                    {day.date.slice(5)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Top tools */}
      {merged.topTools.length > 0 && (
        <div className="bg-zinc-900/60 border border-white/5 rounded-xl p-4">
          <p className="text-[9px] text-zinc-500 font-mono tracking-[0.2em] mb-3">TOP TOOLS THIS SESSION</p>
          <div className="space-y-2">
            {merged.topTools.map((tool) => (
              <div key={tool.tool} className="flex items-center gap-3">
                <span className="text-xs font-mono text-zinc-300 w-36 truncate">{tool.tool}</span>
                <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${tool.successRate >= 80 ? 'bg-emerald-500' : tool.successRate >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                    style={{ width: `${tool.successRate}%` }}
                  />
                </div>
                <span className="text-[10px] text-zinc-500 font-mono w-12 text-right">
                  {tool.calls}× {tool.successRate}%
                </span>
                <span className="text-[9px] text-zinc-600 font-mono w-14 text-right">
                  <RiTimeLine className="inline mb-0.5" /> {tool.avgDurationMs}ms
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommendations */}
      {merged.recommendations.length > 0 && (
        <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4">
          <p className="text-[9px] text-yellow-500/80 font-mono tracking-[0.2em] mb-2">⚠ RECOMMENDATIONS</p>
          {merged.recommendations.map((rec, i) => (
            <p key={i} className="text-xs text-yellow-400/70 mb-1">• {rec}</p>
          ))}
        </div>
      )}
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
  color
}: {
  icon: React.ReactNode
  label: string
  value: string
  color: string
}) {
  const colors: Record<string, string> = {
    emerald: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    violet: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
    cyan: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    orange: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
    yellow: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
    red: 'text-red-400 bg-red-500/10 border-red-500/20'
  }
  const cls = colors[color] || colors.emerald

  return (
    <motion.div
      className={`p-3.5 rounded-xl border ${cls} flex items-center gap-3`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <span className="text-xl">{icon}</span>
      <div>
        <p className="text-[8px] font-mono tracking-[0.15em] opacity-60 mb-0.5">{label.toUpperCase()}</p>
        <p className="text-lg font-bold font-mono">{value}</p>
      </div>
    </motion.div>
  )
}
