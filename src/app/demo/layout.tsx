import type { ReactNode } from 'react'
import { DemoSite } from '@/features/demo/demo-site'
import { RootDocument } from '@/ui/page/root-document'

export { metadata, viewport } from '../metadata'

export default function DemoLayout({ children }: { children: ReactNode }) {
  return (
    <RootDocument>
      <DemoSite>{children}</DemoSite>
    </RootDocument>
  )
}
