import type { Metadata } from 'next'
import { DM_Mono, Manrope } from 'next/font/google'
import { Providers } from '@/components/providers'
import './globals.css'

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' })
const dmMono = DM_Mono({ weight: ['400', '500'], subsets: ['latin'], variable: '--font-dm-mono' })

export const metadata: Metadata = {
  applicationName: 'MITS Booking',
  title: 'MITS Booking | Sistem Tempahan Ruang',
  description:
    'Sistem tempahan ruang MITS untuk menyemak ketersediaan, membuat tempahan dan mengurus jadual ruang sekolah.',
  appleWebApp: {
    capable: true,
    title: 'MITS Booking',
    statusBarStyle: 'default',
  },
  other: {
    'apple-mobile-web-app-capable': 'yes',
  },
}

export const viewport = {
  themeColor: '#54208c',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ms" data-scroll-behavior="smooth">
      <body className={`${manrope.variable} ${dmMono.variable} font-sans antialiased`}>
        <a className="skip-link" href="#main-content">
          Langkau ke kandungan utama
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}