import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'MITS Booking — Sistem Tempahan Ruang',
    short_name: 'MITS Booking',
    description:
      'Sistem tempahan ruang MITS untuk menyemak ketersediaan, membuat tempahan dan mengurus jadual ruang sekolah.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    lang: 'ms',
    dir: 'ltr',
    background_color: '#f7f5fa',
    theme_color: '#54208c',
    categories: ['education', 'productivity'],
    prefer_related_applications: false,
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Tempah Ruang',
        short_name: 'Tempah',
        description: 'Buat tempahan ruang baharu',
        url: '/reserve',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Jadual Ruang',
        short_name: 'Jadual',
        description: 'Semak jadual ruang kampus',
        url: '/schedule',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  }
}
