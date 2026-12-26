'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { activeAccounts, haveAndOwe, mainAccount } from '@/domain/ledger/accounts'
import { accountBalances, isNew } from '@/domain/ledger/ledger'
import type { Ledger } from '@/domain/types'
import { baht } from '@/i18n/format'
import { useT } from '@/i18n/provider'
import { cx } from '@/ui/cx'
import { useSite } from '../site/site-provider'

/** Whether the other cards have something to say: a first transaction, or something that has to be paid. */
export const hasStarted = (ledger: Ledger) => !isNew(ledger) || [ledger.subscriptions, ledger.installments, ledger.bills, ledger.loans].some((list) => list.length)

/** What somebody new can do first, in place of cards that have nothing in them yet. */
export function StartHere() {
  const t = useT()
  const { base, ledger } = useSite()
  const isSet = useMemo(() => {
    const balances = accountBalances(ledger)
    return activeAccounts(ledger.accounts).some((a) => balances.get(a.id))
  }, [ledger])
  const steps = [
    { to: `accounts?account=${mainAccount(ledger.accounts)!.id}&adjust=1`, title: t('Set what each account holds now'), about: isSet ? t('You have {have}', { have: baht(haveAndOwe(ledger).have) }) : t('Every account says ฿0'), button: t('Set balances') },
    { to: 'add?kind=income', title: t('Add your income this month'), about: t('Then you see what you can spend a day'), button: t('Add income') },
    { to: 'add', title: t('Log the first thing you buy'), about: t('The category is chosen for you'), button: t('Add transaction') },
    { to: 'import', title: t('Bring in a file you already have'), about: t('Excel or CSV'), button: t('Import') },
  ]
  return (
    <section className="card is-roomy start-here" style={{ '--span': 5 }}>
      <h2>{t('Start here')}</h2>
      <ul className="lines">
        {steps.map(({ to, title, about, button }, i) => (
          <li key={to}>
            <span className="main"><b>{title}</b><small className="sub">{about}</small></span>
            <Link className={cx('button', i === (isSet ? 1 : 0) && 'is-primary')} href={`${base}/${to}`}>{button}</Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
