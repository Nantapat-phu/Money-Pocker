import type { Day, Ledger } from '@/domain/types'

const KEY = 'demo'

/** The demo as it was before a reload, when that was today. A browser that keeps nothing only loses this. */
export function readDemo(today: Day): Ledger | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { today: Day; ledger: Ledger } | null
    return kept?.today === today ? kept.ledger : null
  } catch {
    return null
  }
}
export function writeDemo(today: Day, ledger: Ledger) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ today, ledger }))
  } catch {
    // full or blocked: the demo goes on without it
  }
}
/** The server draws the frame in English with small letters. Runs before it is seen, and hides it when the kept demo is not like that. */
export const HIDE_WRONG_WORDS = `try{if(/"language":"th"|"ui_size":"large"/.test(sessionStorage.${KEY}))document.currentScript.parentNode.style.visibility='hidden'}catch{}`
export function forgetDemo() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // nothing was kept
  }
}
