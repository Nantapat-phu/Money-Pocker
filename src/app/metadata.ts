import type { Metadata, Viewport } from 'next'

const description = 'Log what you spend, see where it goes and know early how the month will end.'

export const metadata: Metadata = {
  metadataBase: new URL('https://money-pocker.vercel.app'),
  title: { default: 'Money Pocker', template: '%s | Money Pocker' },
  description,
  icons: '/logo.svg',
  // every page names its own address, without what comes after the ?
  alternates: { canonical: './' },
  openGraph: {
    siteName: 'Money Pocker',
    title: 'Money Pocker',
    description,
    type: 'website',
    images: { url: '/link-preview.png', width: 1200, height: 630, alt: 'Money Pocker. Will anything be left at the end of the month?' },
  },
  twitter: { card: 'summary_large_image' },
}
export const viewport: Viewport = { themeColor: '#f6f6f6', viewportFit: 'cover' }
