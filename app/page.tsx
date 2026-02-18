'use client'

import { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import type { AIAgentResponse } from '@/lib/aiAgent'
import { listSchedules, getScheduleLogs, pauseSchedule, resumeSchedule, cronToHuman } from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Loader2,
  LayoutDashboard,
  Eye,
  History,
  Settings,
  Plus,
  X,
  Download,
  Send,
  Play,
  Pause,
  RefreshCw,
  Search,
  FileText,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Mail,
  Calendar,
  ChevronRight,
  Activity,
  BarChart3,
  Info,
} from 'lucide-react'

// ============================================================================
// CONSTANTS
// ============================================================================

const AGENT_IDS = {
  STOCK_ANALYSIS_MANAGER: '69957f259838fedc8ed31b96',
  NEWS_RESEARCH: '69957f125cfd76433be5d49a',
  REPORT_WRITER: '69957f127582602c79da6fff',
  EMAIL_DELIVERY: '69957f3ec764db5254f5ce5e',
} as const

const SCHEDULE_ID = '69957f45399dfadeac379c19'

const AGENTS_INFO = [
  { id: AGENT_IDS.STOCK_ANALYSIS_MANAGER, name: 'Stock Analysis Manager', purpose: 'Orchestrates the full analysis pipeline' },
  { id: AGENT_IDS.NEWS_RESEARCH, name: 'News Research Agent', purpose: 'Gathers latest market news via Perplexity' },
  { id: AGENT_IDS.REPORT_WRITER, name: 'Report Writer Agent', purpose: 'Compiles analysis into a PDF report' },
  { id: AGENT_IDS.EMAIL_DELIVERY, name: 'Email Delivery Agent', purpose: 'Delivers reports via Gmail' },
]

const THEME_VARS: React.CSSProperties & Record<string, string> = {
  '--background': '30 8% 6%',
  '--foreground': '30 10% 90%',
  '--card': '30 6% 9%',
  '--card-foreground': '30 10% 90%',
  '--popover': '30 5% 12%',
  '--popover-foreground': '30 10% 90%',
  '--primary': '40 50% 55%',
  '--primary-foreground': '30 8% 6%',
  '--secondary': '30 5% 14%',
  '--secondary-foreground': '30 10% 85%',
  '--accent': '40 60% 60%',
  '--accent-foreground': '30 8% 6%',
  '--destructive': '0 50% 50%',
  '--destructive-foreground': '30 10% 90%',
  '--muted': '30 5% 18%',
  '--muted-foreground': '30 8% 55%',
  '--border': '30 6% 20%',
  '--input': '30 5% 25%',
  '--ring': '40 50% 55%',
  '--radius': '0rem',
  '--sidebar-background': '30 7% 7%',
  '--sidebar-foreground': '30 10% 90%',
  '--sidebar-border': '30 6% 16%',
  '--sidebar-primary': '40 50% 55%',
  '--sidebar-primary-foreground': '30 8% 6%',
  '--sidebar-accent': '30 5% 12%',
  '--sidebar-accent-foreground': '30 10% 90%',
  '--chart-1': '40 50% 55%',
  '--chart-2': '30 30% 45%',
  '--chart-3': '200 20% 50%',
  '--chart-4': '0 0% 50%',
  '--chart-5': '30 10% 40%',
}

// ============================================================================
// TYPES
// ============================================================================

interface StockAnalysisManagerResponse {
  status?: string
  report_title?: string
  stocks_analyzed?: string[]
  executive_summary?: string
  report_date?: string
  delivery_status?: string
}

interface StockAnalysis {
  ticker?: string
  company_name?: string
  analysis?: string
  key_takeaway?: string
  risk_level?: string
}

interface ReportWriterResponse {
  report_title?: string
  executive_summary?: string
  market_overview?: string
  stock_analyses?: StockAnalysis[]
  watch_today?: string
  report_date?: string
}

interface EmailDeliveryResponse {
  status?: string
  recipient_email?: string
  subject?: string
  delivery_time?: string
  message?: string
}

interface WatchlistItem {
  ticker: string
  companyName: string
}

interface ReportHistoryEntry {
  id: string
  date: string
  reportTitle: string
  stocksAnalyzed: string[]
  status: string
  executiveSummary: string
  pdfUrl: string | null
  managerData: StockAnalysisManagerResponse | null
  reportData: ReportWriterResponse | null
}

interface AppSettings {
  recipientEmail: string
}

type Screen = 'dashboard' | 'watchlist' | 'history' | 'settings'

// ============================================================================
// HELPERS
// ============================================================================

function parseAgentResult(result: AIAgentResponse | null): Record<string, unknown> {
  if (!result) return {}
  try {
    const response = result?.response?.result
    if (typeof response === 'string') {
      try {
        return JSON.parse(response)
      } catch {
        return { text: response }
      }
    }
    return response || {}
  } catch {
    return result?.response?.result || {}
  }
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-medium text-sm mt-3 mb-1 text-foreground">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-medium text-base mt-3 mb-1 text-foreground">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-medium text-lg mt-4 mb-2 text-foreground">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm text-muted-foreground leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm text-muted-foreground leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm text-muted-foreground leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-medium text-foreground">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function getRiskBadgeClasses(risk: string | undefined): string {
  const r = (risk ?? '').toLowerCase()
  if (r.includes('high')) return 'bg-red-900/30 text-red-400 border-red-800/50'
  if (r.includes('medium') || r.includes('moderate')) return 'bg-yellow-900/30 text-yellow-400 border-yellow-800/50'
  if (r.includes('low')) return 'bg-green-900/30 text-green-400 border-green-800/50'
  return 'bg-muted text-muted-foreground border-border'
}

function getStatusBadgeClasses(status: string | undefined): string {
  const s = (status ?? '').toLowerCase()
  if (s.includes('deliver') || s.includes('success') || s.includes('complet')) return 'bg-green-900/30 text-green-400 border-green-800/50'
  if (s.includes('generat') || s.includes('progress') || s.includes('process')) return 'bg-blue-900/30 text-blue-400 border-blue-800/50'
  if (s.includes('schedul') || s.includes('pend')) return 'bg-yellow-900/30 text-yellow-400 border-yellow-800/50'
  if (s.includes('fail') || s.includes('error')) return 'bg-red-900/30 text-red-400 border-red-800/50'
  return 'bg-muted text-muted-foreground border-border'
}

function formatDate(dateStr: string | undefined): string {
  if (!dateStr) return 'N/A'
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })
  } catch {
    return dateStr
  }
}

function formatDateTime(dateStr: string | undefined): string {
  if (!dateStr) return 'N/A'
  try {
    const d = new Date(dateStr)
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

// ============================================================================
// SAMPLE DATA
// ============================================================================

const SAMPLE_WATCHLIST: WatchlistItem[] = [
  { ticker: 'AAPL', companyName: 'Apple Inc.' },
  { ticker: 'TSLA', companyName: 'Tesla, Inc.' },
  { ticker: 'MSFT', companyName: 'Microsoft Corp.' },
  { ticker: 'NVDA', companyName: 'NVIDIA Corp.' },
  { ticker: 'AMZN', companyName: 'Amazon.com, Inc.' },
]

function makeSampleReport(): ReportHistoryEntry {
  return {
    id: 'sample-1',
    date: new Date().toISOString(),
    reportTitle: 'StockPulse Morning Analysis - Market Rally Continues',
    stocksAnalyzed: ['AAPL', 'TSLA', 'MSFT', 'NVDA', 'AMZN'],
    status: 'Delivered',
    executiveSummary: 'Markets showed strong bullish momentum today driven by positive earnings surprises from the tech sector. **NVIDIA** led the charge with a 4.2% gain following analyst upgrades. **Apple** held steady near all-time highs. **Tesla** experienced moderate volatility around production guidance updates.\n\n### Key Highlights\n- S&P 500 rose 1.2% on broad-based buying\n- Tech sector outperformed with Nasdaq up 1.8%\n- Bond yields stabilized, supporting growth stocks\n- Volume was above average, confirming the rally',
    pdfUrl: null,
    managerData: {
      status: 'completed',
      report_title: 'StockPulse Morning Analysis - Market Rally Continues',
      stocks_analyzed: ['AAPL', 'TSLA', 'MSFT', 'NVDA', 'AMZN'],
      executive_summary: 'Markets showed strong bullish momentum today driven by positive earnings surprises from the tech sector.',
      report_date: new Date().toISOString(),
      delivery_status: 'Delivered',
    },
    reportData: {
      report_title: 'StockPulse Morning Analysis - Market Rally Continues',
      executive_summary: 'Markets showed strong bullish momentum today driven by positive earnings surprises from the tech sector. NVIDIA led the charge with a 4.2% gain following analyst upgrades.',
      market_overview: 'Broad market indices moved higher in early trading. The S&P 500 gained 1.2%, the Dow Jones rose 0.8%, and the Nasdaq Composite advanced 1.8%. Volume was above the 20-day average, indicating solid institutional participation.',
      stock_analyses: [
        { ticker: 'AAPL', company_name: 'Apple Inc.', analysis: 'Apple shares traded near all-time highs following strong iPhone 16 demand data. Services revenue continues to be a growth driver with App Store revenue up 14% YoY.', key_takeaway: 'Hold position; Services segment provides stability', risk_level: 'Low' },
        { ticker: 'TSLA', company_name: 'Tesla, Inc.', analysis: 'Tesla saw increased volatility around Q4 production guidance. The company reaffirmed its 2M vehicle target for 2025. Margins remain under pressure from price cuts in China.', key_takeaway: 'Monitor margin trends; FSD revenue potential underappreciated', risk_level: 'High' },
        { ticker: 'MSFT', company_name: 'Microsoft Corp.', analysis: 'Azure cloud growth accelerated to 33% YoY, beating consensus estimates. Copilot enterprise adoption driving incremental revenue.', key_takeaway: 'Strong AI positioning; cloud fundamentals remain robust', risk_level: 'Low' },
        { ticker: 'NVDA', company_name: 'NVIDIA Corp.', analysis: 'NVIDIA surged 4.2% after multiple analyst price target increases. Blackwell GPU demand significantly exceeds supply. Data center revenue expected to grow 80%+ in FY2026.', key_takeaway: 'Demand visibility remains exceptionally strong', risk_level: 'Medium' },
        { ticker: 'AMZN', company_name: 'Amazon.com, Inc.', analysis: 'AWS showed continued acceleration with 19% growth. Retail margins expanded as fulfillment network optimization takes hold.', key_takeaway: 'AWS re-acceleration and margin expansion thesis intact', risk_level: 'Low' },
      ],
      watch_today: 'Watch NVDA for potential pullback entry after 4%+ move. Monitor TSLA for margin commentary from management. MSFT Azure growth rate sustainability is key.',
      report_date: new Date().toISOString(),
    },
  }
}

function makeSampleHistory(): ReportHistoryEntry[] {
  return [
    makeSampleReport(),
    {
      id: 'sample-2',
      date: new Date(Date.now() - 86400000).toISOString(),
      reportTitle: 'StockPulse Morning Analysis - Tech Earnings Preview',
      stocksAnalyzed: ['AAPL', 'TSLA', 'MSFT'],
      status: 'Delivered',
      executiveSummary: 'Markets consolidated ahead of major tech earnings reports. Volatility index (VIX) rose slightly as investors positioned for potential surprises.',
      pdfUrl: null,
      managerData: null,
      reportData: null,
    },
    {
      id: 'sample-3',
      date: new Date(Date.now() - 172800000).toISOString(),
      reportTitle: 'StockPulse Morning Analysis - Fed Decision Impact',
      stocksAnalyzed: ['AAPL', 'TSLA', 'MSFT', 'NVDA'],
      status: 'Delivered',
      executiveSummary: 'The Federal Reserve held rates steady as expected. Market reaction was muted with slight rotation from growth to value.',
      pdfUrl: null,
      managerData: null,
      reportData: null,
    },
  ]
}

// ============================================================================
// SIDEBAR COMPONENT
// ============================================================================

function AppSidebar({ activeScreen, onNavigate }: { activeScreen: Screen; onNavigate: (s: Screen) => void }) {
  const navItems: { key: Screen; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'watchlist', label: 'Watchlist', icon: <Eye className="h-4 w-4" /> },
    { key: 'history', label: 'Reports', icon: <History className="h-4 w-4" /> },
    { key: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ]

  return (
    <div className="w-60 flex-shrink-0 h-full flex flex-col border-r border-border" style={{ background: 'hsl(30 7% 7%)' }}>
      <div className="p-6 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 flex items-center justify-center bg-primary">
            <TrendingUp className="h-4 w-4 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-base font-medium tracking-wider text-foreground font-serif">STOCKPULSE</h1>
            <p className="text-[10px] tracking-wider text-muted-foreground uppercase">Market Intelligence</p>
          </div>
        </div>
      </div>
      <Separator className="bg-border" />
      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => (
          <button
            key={item.key}
            onClick={() => onNavigate(item.key)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm tracking-wider font-serif transition-all duration-200 ${activeScreen === item.key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-secondary'}`}
          >
            {item.icon}
            <span className="font-light">{item.label}</span>
          </button>
        ))}
      </nav>
      <Separator className="bg-border" />
      <div className="p-4">
        <p className="text-[10px] tracking-wider text-muted-foreground uppercase mb-2">Agents</p>
        {AGENTS_INFO.map((agent) => (
          <div key={agent.id} className="flex items-start gap-2 py-1.5">
            <div className="h-1.5 w-1.5 mt-1.5 bg-green-500 flex-shrink-0" />
            <div className="min-w-0">
              <span className="text-[11px] text-muted-foreground truncate block font-serif">{agent.name}</span>
              <span className="text-[9px] text-muted-foreground/60 block font-serif">{agent.purpose}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// DASHBOARD SCREEN
// ============================================================================

function DashboardScreen({
  watchlist,
  latestReport,
  onGenerateReport,
  onSendReport,
  generating,
  sending,
  activeAgentId,
  statusMessage,
  emailSendStatus,
}: {
  watchlist: WatchlistItem[]
  latestReport: ReportHistoryEntry | null
  onGenerateReport: () => void
  onSendReport: () => void
  generating: boolean
  sending: boolean
  activeAgentId: string | null
  statusMessage: string
  emailSendStatus: string
}) {
  const [todayDate, setTodayDate] = useState('')
  useEffect(() => {
    setTodayDate(new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }))
  }, [])

  const reportData = latestReport?.reportData
  const managerData = latestReport?.managerData
  const reportStatus = managerData?.status ?? managerData?.delivery_status ?? latestReport?.status ?? 'No report'
  const stockAnalyses = Array.isArray(reportData?.stock_analyses) ? reportData.stock_analyses : []

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-light tracking-wider text-foreground font-serif">Dashboard</h2>
          <p className="text-sm text-muted-foreground tracking-wider mt-1 font-serif">{todayDate}</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className={`tracking-wider font-serif font-light border ${getStatusBadgeClasses(reportStatus)}`}>
            {reportStatus}
          </Badge>
          <Button onClick={onGenerateReport} disabled={generating || watchlist.length === 0} className="tracking-wider font-serif font-light bg-primary text-primary-foreground hover:bg-primary/90">
            {generating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Play className="mr-2 h-4 w-4" />
                Generate Report Now
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Status Messages */}
      {statusMessage && (
        <div className="flex items-center gap-2 px-4 py-3 bg-secondary border border-border text-sm text-foreground tracking-wider font-serif font-light">
          <Info className="h-4 w-4 text-primary flex-shrink-0" />
          {statusMessage}
        </div>
      )}
      {emailSendStatus && (
        <div className="flex items-center gap-2 px-4 py-3 bg-secondary border border-border text-sm text-foreground tracking-wider font-serif font-light">
          <Mail className="h-4 w-4 text-primary flex-shrink-0" />
          {emailSendStatus}
        </div>
      )}

      {/* Active Agent Indicator */}
      {generating && activeAgentId && (
        <div className="flex items-center gap-2 px-4 py-3 bg-secondary border border-border">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span className="text-sm text-muted-foreground tracking-wider font-serif font-light">
            Active: {AGENTS_INFO.find(a => a.id === activeAgentId)?.name ?? 'Processing...'}
          </span>
        </div>
      )}

      {/* Report Preview */}
      {latestReport ? (
        <div className="space-y-6">
          {/* Executive Summary Card */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between flex-wrap gap-3">
                <div>
                  <CardTitle className="text-lg font-light tracking-wider font-serif text-foreground">
                    {reportData?.report_title ?? managerData?.report_title ?? latestReport.reportTitle}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground tracking-wider mt-1 font-serif">
                    {formatDate(reportData?.report_date ?? managerData?.report_date ?? latestReport.date)}
                  </p>
                </div>
                <div className="flex gap-2">
                  {latestReport.pdfUrl && (
                    <Button variant="outline" size="sm" asChild className="tracking-wider font-serif font-light border-border text-foreground hover:bg-secondary">
                      <a href={latestReport.pdfUrl} target="_blank" rel="noopener noreferrer">
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        PDF
                      </a>
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={onSendReport} disabled={sending} className="tracking-wider font-serif font-light border-border text-foreground hover:bg-secondary">
                    {sending ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Send Report
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-2 font-serif">Executive Summary</h4>
                  {renderMarkdown(reportData?.executive_summary ?? managerData?.executive_summary ?? latestReport.executiveSummary ?? '')}
                </div>
                {reportData?.market_overview && (
                  <div>
                    <h4 className="text-xs uppercase tracking-wider text-muted-foreground mb-2 font-serif">Market Overview</h4>
                    {renderMarkdown(reportData.market_overview)}
                  </div>
                )}
                {reportData?.watch_today && (
                  <div className="p-3 bg-secondary border border-border">
                    <h4 className="text-xs uppercase tracking-wider text-primary mb-1.5 font-serif flex items-center gap-1.5">
                      <Eye className="h-3 w-3" />
                      Watch Today
                    </h4>
                    {renderMarkdown(reportData.watch_today)}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Stocks Analyzed Badges */}
          {Array.isArray(managerData?.stocks_analyzed) && (managerData?.stocks_analyzed?.length ?? 0) > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase tracking-wider text-muted-foreground font-serif mr-1">Stocks Analyzed:</span>
              {managerData.stocks_analyzed.map((t) => (
                <Badge key={t} variant="outline" className="tracking-wider font-serif font-light text-xs text-primary border-primary/30 bg-primary/5">{t}</Badge>
              ))}
            </div>
          )}

          {/* Stock Analyses Grid */}
          {stockAnalyses.length > 0 && (
            <div>
              <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3 font-serif">Stock Analyses</h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {stockAnalyses.map((sa, idx) => (
                  <Card key={`${sa?.ticker ?? idx}-${idx}`} className="bg-card border-border">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="tracking-wider font-serif font-light text-primary border-primary/30 bg-primary/10">{sa?.ticker ?? 'N/A'}</Badge>
                          <span className="text-sm font-light tracking-wider text-foreground font-serif">{sa?.company_name ?? ''}</span>
                        </div>
                        <Badge variant="outline" className={`text-[10px] tracking-wider font-serif font-light border ${getRiskBadgeClasses(sa?.risk_level)}`}>
                          {sa?.risk_level ?? 'N/A'} Risk
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {sa?.analysis && renderMarkdown(sa.analysis)}
                      {sa?.key_takeaway && (
                        <div className="p-2 bg-secondary border border-border mt-2">
                          <p className="text-xs text-muted-foreground tracking-wider font-serif">
                            <strong className="text-primary font-medium">Key Takeaway:</strong> {sa.key_takeaway}
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Delivery Status */}
          {managerData?.delivery_status && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground tracking-wider font-serif font-light">
              <Mail className="h-4 w-4" />
              Delivery: {managerData.delivery_status}
            </div>
          )}
        </div>
      ) : (
        <Card className="bg-card border-border">
          <CardContent className="py-16 text-center">
            <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground/30" />
            <p className="text-lg font-light tracking-wider text-foreground font-serif mb-2">No report generated yet</p>
            <p className="text-sm text-muted-foreground tracking-wider font-serif font-light mb-4">
              {watchlist.length === 0
                ? 'Add stocks to your watchlist, then generate a report.'
                : 'Click "Generate Report Now" to create your morning analysis.'}
            </p>
            {watchlist.length === 0 && (
              <p className="text-xs text-muted-foreground/60 tracking-wider font-serif">
                Navigate to the Watchlist tab to add stock tickers.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Watchlist Summary Strip */}
      {watchlist.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-serif mr-1">Watchlist:</span>
          {watchlist.map((w) => (
            <Badge key={w.ticker} variant="outline" className="tracking-wider font-serif font-light text-xs text-foreground border-border">
              {w.ticker}
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// WATCHLIST SCREEN
// ============================================================================

function WatchlistScreen({
  watchlist,
  onAdd,
  onRemove,
}: {
  watchlist: WatchlistItem[]
  onAdd: (item: WatchlistItem) => void
  onRemove: (ticker: string) => void
}) {
  const [tickerInput, setTickerInput] = useState('')
  const [nameInput, setNameInput] = useState('')

  const handleAdd = () => {
    const ticker = tickerInput.trim().toUpperCase()
    if (!ticker) return
    if (watchlist.some(w => w.ticker === ticker)) return
    onAdd({ ticker, companyName: nameInput.trim() || ticker })
    setTickerInput('')
    setNameInput('')
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-light tracking-wider text-foreground font-serif">Watchlist</h2>
        <p className="text-sm text-muted-foreground tracking-wider mt-1 font-serif font-light">
          Manage the stocks included in your daily analysis report.
        </p>
      </div>

      {/* Add Form */}
      <Card className="bg-card border-border">
        <CardContent className="pt-5">
          <div className="flex gap-3 items-end flex-wrap">
            <div className="flex-1 min-w-[140px]">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">Ticker Symbol</Label>
              <Input
                placeholder="AAPL"
                value={tickerInput}
                onChange={(e) => setTickerInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
                className="bg-secondary border-border text-foreground tracking-wider font-serif placeholder:text-muted-foreground/50"
              />
            </div>
            <div className="flex-1 min-w-[140px]">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">Company Name (optional)</Label>
              <Input
                placeholder="Apple Inc."
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
                className="bg-secondary border-border text-foreground tracking-wider font-serif placeholder:text-muted-foreground/50"
              />
            </div>
            <Button onClick={handleAdd} disabled={!tickerInput.trim()} className="bg-primary text-primary-foreground hover:bg-primary/90 tracking-wider font-serif font-light">
              <Plus className="mr-1.5 h-4 w-4" />
              Add
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Watchlist Grid */}
      {watchlist.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {watchlist.map((item) => (
            <Card key={item.ticker} className="bg-card border-border group hover:border-primary/30 transition-all duration-200">
              <CardContent className="pt-4 pb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <BarChart3 className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-base font-medium tracking-wider text-foreground font-serif">{item.ticker}</p>
                    <p className="text-xs text-muted-foreground tracking-wider font-serif font-light">{item.companyName}</p>
                  </div>
                </div>
                <button
                  onClick={() => onRemove(item.ticker)}
                  className="text-muted-foreground hover:text-destructive transition-colors p-1 opacity-0 group-hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="bg-card border-border">
          <CardContent className="py-16 text-center">
            <Search className="h-12 w-12 mx-auto mb-4 text-muted-foreground/30" />
            <p className="text-lg font-light tracking-wider text-foreground font-serif mb-2">No stocks in your watchlist</p>
            <p className="text-sm text-muted-foreground tracking-wider font-serif font-light">
              Add ticker symbols above to start receiving daily analysis reports.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ============================================================================
// HISTORY SCREEN
// ============================================================================

function HistoryScreen({
  history,
  onViewReport,
}: {
  history: ReportHistoryEntry[]
  onViewReport: (report: ReportHistoryEntry) => void
}) {
  const [filterFrom, setFilterFrom] = useState('')
  const [filterTo, setFilterTo] = useState('')

  const filtered = history.filter((entry) => {
    if (filterFrom) {
      try {
        const from = new Date(filterFrom)
        const entryDate = new Date(entry.date)
        if (entryDate < from) return false
      } catch { return true }
    }
    if (filterTo) {
      try {
        const to = new Date(filterTo)
        to.setDate(to.getDate() + 1)
        const entryDate = new Date(entry.date)
        if (entryDate > to) return false
      } catch { return true }
    }
    return true
  })

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-light tracking-wider text-foreground font-serif">Report History</h2>
        <p className="text-sm text-muted-foreground tracking-wider mt-1 font-serif font-light">
          Browse past analysis reports and download PDFs.
        </p>
      </div>

      {/* Date Filter */}
      <Card className="bg-card border-border">
        <CardContent className="pt-5">
          <div className="flex gap-3 items-end flex-wrap">
            <div className="flex-1 min-w-[140px]">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">From</Label>
              <Input
                type="date"
                value={filterFrom}
                onChange={(e) => setFilterFrom(e.target.value)}
                className="bg-secondary border-border text-foreground tracking-wider font-serif"
              />
            </div>
            <div className="flex-1 min-w-[140px]">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">To</Label>
              <Input
                type="date"
                value={filterTo}
                onChange={(e) => setFilterTo(e.target.value)}
                className="bg-secondary border-border text-foreground tracking-wider font-serif"
              />
            </div>
            <Button
              variant="outline"
              onClick={() => { setFilterFrom(''); setFilterTo('') }}
              className="border-border text-muted-foreground hover:bg-secondary tracking-wider font-serif font-light"
            >
              Clear
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Report List */}
      {filtered.length > 0 ? (
        <div className="space-y-3">
          {filtered.map((entry) => (
            <Card key={entry.id} className="bg-card border-border hover:border-primary/30 transition-all duration-200">
              <CardContent className="py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <div className="h-10 w-10 bg-secondary flex items-center justify-center flex-shrink-0">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-light tracking-wider text-foreground font-serif truncate">{entry.reportTitle}</p>
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      <span className="text-xs text-muted-foreground tracking-wider font-serif">{formatDate(entry.date)}</span>
                      <span className="text-xs text-muted-foreground tracking-wider font-serif">
                        {Array.isArray(entry.stocksAnalyzed) ? entry.stocksAnalyzed.length : 0} stocks
                      </span>
                      <Badge variant="outline" className={`text-[10px] tracking-wider font-serif font-light border ${getStatusBadgeClasses(entry.status)}`}>
                        {entry.status}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {entry.pdfUrl && (
                    <Button variant="outline" size="sm" asChild className="border-border text-foreground hover:bg-secondary tracking-wider font-serif font-light">
                      <a href={entry.pdfUrl} target="_blank" rel="noopener noreferrer">
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => onViewReport(entry)} className="border-border text-foreground hover:bg-secondary tracking-wider font-serif font-light">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="bg-card border-border">
          <CardContent className="py-16 text-center">
            <History className="h-12 w-12 mx-auto mb-4 text-muted-foreground/30" />
            <p className="text-lg font-light tracking-wider text-foreground font-serif mb-2">No reports found</p>
            <p className="text-sm text-muted-foreground tracking-wider font-serif font-light">
              {history.length === 0 ? 'Generate your first report from the Dashboard.' : 'Try adjusting your date filters.'}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ============================================================================
// SETTINGS SCREEN
// ============================================================================

function SettingsScreen({
  settings,
  onSaveSettings,
}: {
  settings: AppSettings
  onSaveSettings: (s: AppSettings) => void
}) {
  const [email, setEmail] = useState(settings.recipientEmail)
  const [saveMsg, setSaveMsg] = useState('')
  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleError, setScheduleError] = useState('')
  const [logs, setLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [toggleLoading, setToggleLoading] = useState(false)
  const [scheduleStatusMsg, setScheduleStatusMsg] = useState('')

  const loadScheduleData = useCallback(async () => {
    setScheduleLoading(true)
    setScheduleError('')
    try {
      const result = await listSchedules({ agentId: AGENT_IDS.STOCK_ANALYSIS_MANAGER })
      if (result.success && Array.isArray(result.schedules) && result.schedules.length > 0) {
        const found = result.schedules.find(s => s.id === SCHEDULE_ID) ?? result.schedules[0]
        setScheduleData(found)
      } else {
        setScheduleError('No schedules found for this agent.')
      }
    } catch {
      setScheduleError('Failed to load schedule data.')
    }
    setScheduleLoading(false)
  }, [])

  const loadLogs = useCallback(async () => {
    if (!scheduleData?.id) return
    setLogsLoading(true)
    try {
      const result = await getScheduleLogs(scheduleData.id, { limit: 5 })
      if (result.success) {
        setLogs(Array.isArray(result.executions) ? result.executions : [])
      }
    } catch {
      // silent
    }
    setLogsLoading(false)
  }, [scheduleData?.id])

  useEffect(() => {
    loadScheduleData()
  }, [loadScheduleData])

  useEffect(() => {
    if (scheduleData?.id) {
      loadLogs()
    }
  }, [scheduleData?.id, loadLogs])

  const handleToggleSchedule = async () => {
    if (!scheduleData) return
    setToggleLoading(true)
    setScheduleStatusMsg('')
    try {
      if (scheduleData.is_active) {
        const res = await pauseSchedule(scheduleData.id)
        setScheduleStatusMsg(res.success ? 'Schedule paused successfully.' : `Error: ${res.error ?? 'Unknown error'}`)
      } else {
        const res = await resumeSchedule(scheduleData.id)
        setScheduleStatusMsg(res.success ? 'Schedule resumed successfully.' : `Error: ${res.error ?? 'Unknown error'}`)
      }
      await loadScheduleData()
    } catch {
      setScheduleStatusMsg('Failed to toggle schedule.')
    }
    setToggleLoading(false)
  }

  const handleSave = () => {
    const trimmed = email.trim()
    onSaveSettings({ recipientEmail: trimmed })
    setSaveMsg('Settings saved successfully.')
    setTimeout(() => setSaveMsg(''), 3000)
  }

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-light tracking-wider text-foreground font-serif">Settings</h2>
        <p className="text-sm text-muted-foreground tracking-wider mt-1 font-serif font-light">
          Configure email delivery and manage your analysis schedule.
        </p>
      </div>

      {/* Email Configuration */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-sm uppercase tracking-wider text-muted-foreground font-serif font-light flex items-center gap-2">
            <Mail className="h-4 w-4" />
            Email Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">Recipient Email Address</Label>
            <Input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-secondary border-border text-foreground tracking-wider font-serif placeholder:text-muted-foreground/50"
            />
            {email.trim() && !isEmailValid && (
              <p className="text-xs text-destructive mt-1 tracking-wider font-serif">Please enter a valid email address.</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={handleSave} disabled={!isEmailValid && email.trim().length > 0} className="bg-primary text-primary-foreground hover:bg-primary/90 tracking-wider font-serif font-light">
              Save Settings
            </Button>
            {saveMsg && (
              <span className="text-sm text-green-400 tracking-wider font-serif font-light flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saveMsg}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Schedule Configuration */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-sm uppercase tracking-wider text-muted-foreground font-serif font-light flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Schedule Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {scheduleLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-5 w-48 bg-muted" />
              <Skeleton className="h-5 w-64 bg-muted" />
              <Skeleton className="h-5 w-40 bg-muted" />
            </div>
          ) : scheduleError ? (
            <div className="flex items-center gap-2 text-sm text-destructive tracking-wider font-serif">
              <AlertCircle className="h-4 w-4" />
              {scheduleError}
            </div>
          ) : scheduleData ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1">Schedule</p>
                    <p className="text-sm text-foreground tracking-wider font-serif font-light">
                      {scheduleData.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1">Timezone</p>
                    <p className="text-sm text-foreground tracking-wider font-serif font-light">{scheduleData.timezone ?? 'N/A'}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1">Cron Expression</p>
                    <code className="text-sm text-primary font-mono">{scheduleData.cron_expression ?? 'N/A'}</code>
                  </div>
                </div>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1">Status</p>
                    <Badge variant="outline" className={`tracking-wider font-serif font-light border ${scheduleData.is_active ? 'bg-green-900/30 text-green-400 border-green-800/50' : 'bg-yellow-900/30 text-yellow-400 border-yellow-800/50'}`}>
                      {scheduleData.is_active ? 'Active' : 'Paused'}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1">Next Run</p>
                    <p className="text-sm text-foreground tracking-wider font-serif font-light">
                      {scheduleData.next_run_time ? formatDateTime(scheduleData.next_run_time) : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1">Last Run</p>
                    <p className="text-sm text-foreground tracking-wider font-serif font-light">
                      {scheduleData.last_run_at ? formatDateTime(scheduleData.last_run_at) : 'Never'}
                    </p>
                  </div>
                </div>
              </div>

              <Separator className="bg-border" />

              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <p className="text-sm text-foreground tracking-wider font-serif font-light">
                    {scheduleData.is_active ? 'Schedule is active' : 'Schedule is paused'}
                  </p>
                  <p className="text-xs text-muted-foreground tracking-wider font-serif font-light mt-0.5">
                    {scheduleData.is_active ? 'Click to pause the daily analysis schedule.' : 'Click to resume the daily analysis schedule.'}
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={handleToggleSchedule}
                  disabled={toggleLoading}
                  className="border-border text-foreground hover:bg-secondary tracking-wider font-serif font-light"
                >
                  {toggleLoading ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : scheduleData.is_active ? (
                    <Pause className="mr-1.5 h-4 w-4" />
                  ) : (
                    <Play className="mr-1.5 h-4 w-4" />
                  )}
                  {scheduleData.is_active ? 'Pause Schedule' : 'Resume Schedule'}
                </Button>
              </div>

              {scheduleStatusMsg && (
                <div className="flex items-center gap-2 text-sm tracking-wider font-serif font-light">
                  {scheduleStatusMsg.startsWith('Error') ? (
                    <AlertCircle className="h-4 w-4 text-destructive" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-green-400" />
                  )}
                  <span className={scheduleStatusMsg.startsWith('Error') ? 'text-destructive' : 'text-green-400'}>
                    {scheduleStatusMsg}
                  </span>
                </div>
              )}
            </>
          ) : null}

          {/* Run History */}
          <Separator className="bg-border" />
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs uppercase tracking-wider text-muted-foreground font-serif">Recent Executions</p>
              <Button variant="ghost" size="sm" onClick={loadLogs} disabled={logsLoading || !scheduleData?.id} className="text-muted-foreground hover:text-foreground tracking-wider font-serif font-light h-8 w-8 p-0">
                <RefreshCw className={`h-3.5 w-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
            {logsLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-10 w-full bg-muted" />)}
              </div>
            ) : logs.length > 0 ? (
              <div className="space-y-2">
                {logs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between py-2 px-3 bg-secondary border border-border text-sm">
                    <div className="flex items-center gap-2">
                      {log.success ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                      )}
                      <span className="text-xs text-foreground tracking-wider font-serif font-light">
                        {formatDateTime(log.executed_at)}
                      </span>
                    </div>
                    <Badge variant="outline" className={`text-[10px] tracking-wider font-serif font-light border ${log.success ? 'bg-green-900/30 text-green-400 border-green-800/50' : 'bg-red-900/30 text-red-400 border-red-800/50'}`}>
                      {log.success ? 'Success' : 'Failed'}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground tracking-wider font-serif font-light py-4 text-center">
                No execution history available.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
// SEND REPORT DIALOG (Email form for Gmail tool parameters)
// ============================================================================

function SendReportOverlay({
  visible,
  onClose,
  onSend,
  sending,
  defaultEmail,
  defaultSubject,
  sendStatus,
}: {
  visible: boolean
  onClose: () => void
  onSend: (email: string, subject: string, body: string) => void
  sending: boolean
  defaultEmail: string
  defaultSubject: string
  sendStatus: string
}) {
  const [recipientEmail, setRecipientEmail] = useState(defaultEmail)
  const [subject, setSubject] = useState(defaultSubject)
  const [body, setBody] = useState('Please find attached the latest StockPulse morning analysis report with market insights and stock recommendations.')

  useEffect(() => {
    setRecipientEmail(defaultEmail)
    setSubject(defaultSubject)
  }, [defaultEmail, defaultSubject])

  if (!visible) return null

  const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <Card className="bg-card border-border w-full max-w-lg mx-4">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm uppercase tracking-wider text-muted-foreground font-serif font-light flex items-center gap-2">
              <Mail className="h-4 w-4" />
              Send Report via Email
            </CardTitle>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
              <X className="h-5 w-5" />
            </button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">Recipient Email *</Label>
            <Input
              type="email"
              placeholder="recipient@example.com"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="bg-secondary border-border text-foreground tracking-wider font-serif placeholder:text-muted-foreground/50"
            />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">Subject *</Label>
            <Input
              placeholder="StockPulse Morning Analysis"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="bg-secondary border-border text-foreground tracking-wider font-serif placeholder:text-muted-foreground/50"
            />
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground font-serif mb-1.5 block">Message *</Label>
            <Textarea
              placeholder="Include a summary of the report..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              className="bg-secondary border-border text-foreground tracking-wider font-serif placeholder:text-muted-foreground/50 resize-none"
            />
          </div>
          {sendStatus && (
            <div className="flex items-center gap-2 text-sm tracking-wider font-serif font-light">
              {sendStatus.toLowerCase().includes('error') || sendStatus.toLowerCase().includes('fail') ? (
                <AlertCircle className="h-4 w-4 text-destructive" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-green-400" />
              )}
              <span className={sendStatus.toLowerCase().includes('error') || sendStatus.toLowerCase().includes('fail') ? 'text-destructive' : 'text-green-400'}>
                {sendStatus}
              </span>
            </div>
          )}
          <div className="flex gap-3 justify-end">
            <Button variant="outline" onClick={onClose} className="border-border text-foreground hover:bg-secondary tracking-wider font-serif font-light">
              Cancel
            </Button>
            <Button
              onClick={() => onSend(recipientEmail.trim(), subject.trim(), body.trim())}
              disabled={sending || !isValid || !subject.trim() || !body.trim()}
              className="bg-primary text-primary-foreground hover:bg-primary/90 tracking-wider font-serif font-light"
            >
              {sending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  Send Email
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================

export default function Page() {
  // Navigation
  const [activeScreen, setActiveScreen] = useState<Screen>('dashboard')

  // Sample data toggle
  const [useSampleData, setUseSampleData] = useState(false)

  // Watchlist state
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([])

  // Report state
  const [latestReport, setLatestReport] = useState<ReportHistoryEntry | null>(null)
  const [reportHistory, setReportHistory] = useState<ReportHistoryEntry[]>([])
  const [generating, setGenerating] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Email send state
  const [sending, setSending] = useState(false)
  const [emailSendStatus, setEmailSendStatus] = useState('')
  const [showSendDialog, setShowSendDialog] = useState(false)

  // Settings
  const [settings, setSettings] = useState<AppSettings>({ recipientEmail: '' })

  // Session for agent activity
  const [sessionId, setSessionId] = useState<string | null>(null)
  const agentActivity = useLyzrAgentEvents(sessionId)

  // Show activity panel
  const [showActivityPanel, setShowActivityPanel] = useState(false)

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const savedWatchlist = localStorage.getItem('stockpulse_watchlist')
      if (savedWatchlist) {
        const parsed = JSON.parse(savedWatchlist)
        if (Array.isArray(parsed)) setWatchlist(parsed)
      }

      const savedHistory = localStorage.getItem('stockpulse_history')
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setReportHistory(parsed)
          setLatestReport(parsed[0])
        }
      }

      const savedSettings = localStorage.getItem('stockpulse_settings')
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings)
        if (parsed && typeof parsed === 'object') setSettings(parsed)
      }
    } catch {
      // localStorage unavailable or corrupt
    }
  }, [])

  // Save watchlist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('stockpulse_watchlist', JSON.stringify(watchlist))
    } catch {}
  }, [watchlist])

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('stockpulse_history', JSON.stringify(reportHistory))
    } catch {}
  }, [reportHistory])

  // Save settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('stockpulse_settings', JSON.stringify(settings))
    } catch {}
  }, [settings])

  // Watchlist CRUD
  const addToWatchlist = (item: WatchlistItem) => {
    setWatchlist(prev => {
      if (prev.some(w => w.ticker === item.ticker)) return prev
      return [...prev, item]
    })
  }

  const removeFromWatchlist = (ticker: string) => {
    setWatchlist(prev => prev.filter(w => w.ticker !== ticker))
  }

  // Effective data based on sample toggle
  const effectiveWatchlist = useSampleData && watchlist.length === 0 ? SAMPLE_WATCHLIST : watchlist
  const effectiveLatestReport = useSampleData && !latestReport ? makeSampleReport() : latestReport
  const effectiveHistory = useSampleData && reportHistory.length === 0 ? makeSampleHistory() : reportHistory

  // Generate Report
  const handleGenerateReport = async () => {
    if (effectiveWatchlist.length === 0) {
      setStatusMessage('Please add stocks to your watchlist first.')
      return
    }

    setGenerating(true)
    setStatusMessage('Initiating analysis pipeline...')
    setActiveAgentId(AGENT_IDS.STOCK_ANALYSIS_MANAGER)
    setEmailSendStatus('')
    agentActivity.reset()
    agentActivity.setProcessing(true)

    const tickers = effectiveWatchlist.map(w => w.ticker).join(', ')
    const message = `Generate morning stock analysis report for the following stocks: ${tickers}`

    try {
      const result = await callAIAgent(message, AGENT_IDS.STOCK_ANALYSIS_MANAGER)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result?.success) {
        const parsed = parseAgentResult(result) as StockAnalysisManagerResponse
        setStatusMessage('Report generated successfully.')
        setActiveAgentId(null)

        // Check for artifact files (PDF) at top-level module_outputs
        const artifactFiles = Array.isArray(result?.module_outputs?.artifact_files) ? result.module_outputs.artifact_files : []
        const pdfFile = artifactFiles.find(f => f?.format_type === 'pdf' || (f?.name ?? '').endsWith('.pdf'))
        const pdfUrl = pdfFile?.file_url ?? (artifactFiles.length > 0 ? artifactFiles[0]?.file_url : null) ?? null

        // Extract report writer data if embedded in the response
        const responseResult = result?.response?.result
        let reportData: ReportWriterResponse | null = null
        if (responseResult && typeof responseResult === 'object' && !Array.isArray(responseResult)) {
          const r = responseResult as Record<string, unknown>
          if (r.stock_analyses || r.market_overview) {
            reportData = r as unknown as ReportWriterResponse
          }
        }

        const entry: ReportHistoryEntry = {
          id: `report-${Date.now()}`,
          date: parsed?.report_date ?? new Date().toISOString(),
          reportTitle: parsed?.report_title ?? `StockPulse Analysis - ${tickers}`,
          stocksAnalyzed: Array.isArray(parsed?.stocks_analyzed) ? parsed.stocks_analyzed : effectiveWatchlist.map(w => w.ticker),
          status: parsed?.delivery_status ?? parsed?.status ?? 'Generated',
          executiveSummary: parsed?.executive_summary ?? '',
          pdfUrl,
          managerData: parsed,
          reportData,
        }

        setLatestReport(entry)
        setReportHistory(prev => [entry, ...prev])
      } else {
        setStatusMessage(`Report generation failed: ${result?.error ?? 'Unknown error'}`)
        setActiveAgentId(null)
      }
    } catch {
      setStatusMessage('An error occurred during report generation.')
      setActiveAgentId(null)
    }

    agentActivity.setProcessing(false)
    setGenerating(false)
  }

  // Open send dialog
  const handleOpenSendDialog = () => {
    setShowSendDialog(true)
    setEmailSendStatus('')
  }

  // Send Report via Email Delivery Agent (collects Gmail tool params: recipient_email, subject, body)
  const handleSendReport = async (recipientEmail: string, subject: string, body: string) => {
    setSending(true)
    setEmailSendStatus('Sending report via email...')
    setActiveAgentId(AGENT_IDS.EMAIL_DELIVERY)

    const message = `Send email to ${recipientEmail} with subject "${subject}" and body: ${body}`

    try {
      const result = await callAIAgent(message, AGENT_IDS.EMAIL_DELIVERY)

      if (result?.session_id) {
        setSessionId(result.session_id)
      }

      if (result?.success) {
        const parsed = parseAgentResult(result) as EmailDeliveryResponse
        const deliveryMsg = parsed?.message ?? parsed?.status ?? 'Email sent successfully.'
        setEmailSendStatus(deliveryMsg)
        setShowSendDialog(false)
      } else {
        setEmailSendStatus(`Email delivery failed: ${result?.error ?? 'Unknown error'}`)
      }
    } catch {
      setEmailSendStatus('An error occurred while sending the email.')
    }

    setActiveAgentId(null)
    setSending(false)
  }

  // View report from history
  const handleViewReport = (report: ReportHistoryEntry) => {
    setLatestReport(report)
    setActiveScreen('dashboard')
  }

  // Save settings
  const handleSaveSettings = (s: AppSettings) => {
    setSettings(s)
  }

  // Default subject for send dialog
  const [defaultSubjectLine, setDefaultSubjectLine] = useState('StockPulse Morning Analysis')
  useEffect(() => {
    const d = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    setDefaultSubjectLine(`StockPulse Morning Analysis - ${d}`)
  }, [])

  return (
    <div style={THEME_VARS} className="h-screen w-screen flex bg-background text-foreground font-serif tracking-wider overflow-hidden">
      {/* Sidebar */}
      <AppSidebar activeScreen={activeScreen} onNavigate={setActiveScreen} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <div className="h-14 flex-shrink-0 flex items-center justify-between px-6 border-b border-border bg-card">
          <div className="flex items-center gap-3">
            {generating && (
              <div className="flex items-center gap-2 text-sm text-primary">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="tracking-wider font-light">Analyzing...</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowActivityPanel(!showActivityPanel)}
              className="border-border text-muted-foreground hover:text-foreground hover:bg-secondary tracking-wider font-serif font-light"
            >
              <Activity className="h-3.5 w-3.5 mr-1.5" />
              {showActivityPanel ? 'Hide' : 'Activity'}
              {agentActivity.isProcessing && <span className="ml-1.5 h-2 w-2 bg-primary animate-pulse inline-block" />}
            </Button>
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground tracking-wider font-serif font-light cursor-pointer">
                Sample Data
              </Label>
              <Switch
                id="sample-toggle"
                checked={useSampleData}
                onCheckedChange={setUseSampleData}
              />
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 flex min-h-0">
          {/* Screen Content */}
          <ScrollArea className="flex-1">
            <div className="p-6 max-w-5xl">
              {activeScreen === 'dashboard' && (
                <DashboardScreen
                  watchlist={effectiveWatchlist}
                  latestReport={effectiveLatestReport}
                  onGenerateReport={handleGenerateReport}
                  onSendReport={handleOpenSendDialog}
                  generating={generating}
                  sending={sending}
                  activeAgentId={activeAgentId}
                  statusMessage={statusMessage}
                  emailSendStatus={emailSendStatus}
                />
              )}
              {activeScreen === 'watchlist' && (
                <WatchlistScreen
                  watchlist={useSampleData && watchlist.length === 0 ? SAMPLE_WATCHLIST : watchlist}
                  onAdd={addToWatchlist}
                  onRemove={removeFromWatchlist}
                />
              )}
              {activeScreen === 'history' && (
                <HistoryScreen
                  history={effectiveHistory}
                  onViewReport={handleViewReport}
                />
              )}
              {activeScreen === 'settings' && (
                <SettingsScreen
                  settings={settings}
                  onSaveSettings={handleSaveSettings}
                />
              )}
            </div>
          </ScrollArea>

          {/* Agent Activity Panel */}
          {showActivityPanel && (
            <div className="w-80 flex-shrink-0 border-l border-border bg-card overflow-hidden">
              <AgentActivityPanel
                isConnected={agentActivity.isConnected}
                events={agentActivity.events}
                thinkingEvents={agentActivity.thinkingEvents}
                lastThinkingMessage={agentActivity.lastThinkingMessage}
                activeAgentId={agentActivity.activeAgentId}
                activeAgentName={agentActivity.activeAgentName}
                isProcessing={agentActivity.isProcessing}
                className="h-full border-0 rounded-none shadow-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Send Report Overlay */}
      <SendReportOverlay
        visible={showSendDialog}
        onClose={() => setShowSendDialog(false)}
        onSend={handleSendReport}
        sending={sending}
        defaultEmail={settings.recipientEmail}
        defaultSubject={defaultSubjectLine}
        sendStatus={emailSendStatus}
      />
    </div>
  )
}
