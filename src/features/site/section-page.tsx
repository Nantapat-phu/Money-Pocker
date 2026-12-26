import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { EmptyCards } from '@/ui/page/empty-cards'
import { isReady, PAGES } from './pages'
import { isSection, SECTIONS } from './sections'

type Params = { params: Promise<{ section: string }> }

/** One route shows every page, signed in or in the demo. */
export async function SectionPage({ params }: Params) {
  const { section } = await params
  const Page = isSection(section) ? PAGES[section] : undefined
  if (!Page) redirect('/overview')
  // what comes after the ? in the address is only known in the browser when a page of the demo is built
  return <Suspense fallback={<EmptyCards />}><Page /></Suspense>
}
export async function sectionMetadata({ params }: Params) {
  const { section } = await params
  return isSection(section) ? { title: SECTIONS[section].title } : {}
}
export const readySections = () => Object.keys(SECTIONS).filter(isSection).filter(isReady).map((section) => ({ section }))
