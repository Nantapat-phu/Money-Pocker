'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { addDays, dayOfMonth, hourInThailand, todayInThailand } from '@/domain/dates'
import { EMPTY_LEDGER } from '@/domain/empty-ledger'
import type { Day, Ledger } from '@/domain/types'
import { loadDictionary, type Dictionary } from '@/i18n/translate'
import { EmptyCards } from '@/ui/page/empty-cards'
import { Shell } from '../site/shell'
import { SiteProvider } from '../site/site-provider'
import { forgetDemo, HIDE_WRONG_WORDS, readDemo, writeDemo } from './demo-storage'
import { DEMO_PROFILE, sampleLedger } from './sample-ledger'

const USER = { id: 'demo', email: 'pocker@example.com' }
type Start = { today: Day; ledger: Ledger; dictionary: Dictionary }
/** What the server sends: the day and the kept demo are only known in the browser. No day of it is ever shown. */
const WAITING: Start = { today: '2026-01-01', ledger: { ...EMPTY_LEDGER, profile: DEMO_PROFILE }, dictionary: {} }

const EVENING = 20
/** Most people log in the evening. Before that the sample ends yesterday, as the page of its user would, except on the first of a month, which would be empty. */
const lastDayOf = (today: Day) => (hourInThailand() < EVENING && dayOfMonth(today) > 1 ? addDays(today, -1) : today)

/** The whole site on made-up data. It runs in the browser only: nothing is sent and nothing is kept after the tab closes. */
export function DemoSite({ children }: { children: ReactNode }) {
  const [start, setStart] = useState<Start | null>(null)
  useEffect(() => {
    const today = todayInThailand()
    const ledger = readDemo(today) ?? sampleLedger(lastDayOf(today))
    loadDictionary(ledger.profile.language).catch(() => ({})).then((dictionary) => setStart({ today, ledger, dictionary }))
  }, [])
  const keep = useCallback((ledger: Ledger) => writeDemo(todayInThailand(), ledger), [])
  return (
    <SiteProvider key={start ? 'demo' : 'waiting'} mode="demo" user={USER} {...(start ?? WAITING)} onChange={keep}>
      {start ? <Shell>{children}</Shell> : <Frame />}
    </SiteProvider>
  )
}

/** The page before its numbers. Nothing in it can be pressed yet, so no press and no place of the keyboard is lost. */
const Frame = () => (
  <div inert suppressHydrationWarning>
    <script dangerouslySetInnerHTML={{ __html: HIDE_WRONG_WORDS }} />
    <Shell><EmptyCards /></Shell>
  </div>
)

/** Opening Sign in, or signing in from the demo, ends the demo, so the next one starts from the sample again. */
export function EndDemo() {
  useEffect(forgetDemo, [])
  return null
}
