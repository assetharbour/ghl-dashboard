import { useLocation } from 'react-router-dom'
import { Menu, RefreshCw } from 'lucide-react'
import { useData } from '../context/DataContext'
import { relTime } from '../lib/format'
import DateRangePicker from './DateRangePicker'

const TITLES = {
  '/': 'Overview',
  '/leadership': 'Leadership',
  '/leads': 'Leads Received',
  '/introducers': 'Introducer Reports',
  '/advisors': 'Advisor Performance',
  '/calls': 'Call Tracking',
  '/cases': 'Case Management',
  '/offers': 'Offer Expiry',
  '/gapping': 'Gapping',
  '/sales': 'Sales Team',
  '/flags': 'Flags',
}

// The date range filters a different date on different pages. Saying which one removes a common source of confusion.
const DATE_BASIS = {
  '/sales': 'booked date or appointment date (choose on the page)',
  '/flags': 'date flagged',
  '/offers': 'nothing: every open case with an offer expiry date is listed',
  '/leadership': 'lead created date (appointments by booked date)',
}
const DEFAULT_BASIS = 'lead created date'

export default function TopBar({ onMenu }) {
  const { pathname } = useLocation()
  const { lastSync, refresh, refreshing, dateRange, setDateRange, customRange, setCustomRange } = useData()

  return (
    <header className="bg-card border-b border-line px-4 lg:px-6 py-3 flex items-center gap-3 sticky top-0 z-20">
      <button className="lg:hidden p-1.5 -ml-1 text-ink" onClick={onMenu} aria-label="Open menu">
        <Menu size={20} />
      </button>
      <h1 className="page-title truncate">{TITLES[pathname] || 'Dashboard'}</h1>
      <div className="ml-auto flex items-center gap-2 lg:gap-3">
        <span className="hidden md:inline text-xs text-muted whitespace-nowrap">by {DATE_BASIS[pathname] || DEFAULT_BASIS}</span>
        <DateRangePicker
          value={dateRange}
          customRange={customRange}
          onPreset={setDateRange}
          onCustomRange={(range) => {
            setCustomRange(range)
            setDateRange('custom')
          }}
        />
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-muted bg-page border border-line rounded-full px-3 py-1.5 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-green inline-block" />
          Updated {relTime(lastSync)}
        </span>
        <button
          onClick={refresh}
          className="p-2 rounded-lg border border-line text-muted hover:text-ink hover:bg-page transition-colors"
          aria-label="Refresh data"
          title="Refresh"
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>
    </header>
  )
}
