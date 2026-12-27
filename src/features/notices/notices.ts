import { msg } from '@/domain/errors'
import type { Notice } from '@/domain/reports/notices'

/**
 * Every notice so far, the old ones too. To announce a change, add one that starts at least 7 days from today:
 * { posted: '2027-01-01', starts: '2027-01-08', text: msg('…') }. Release the change itself on the day it starts.
 */
export const NOTICES: readonly Notice[] = [
  {
    posted: '2026-12-27',
    starts: '2027-01-03',
    text: msg('The person who runs the site keeps safety copies of the database, only to repair it. When you delete your account, your data is gone from them within 30 days.'),
  },
]
