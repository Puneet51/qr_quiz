import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'QR Quiz Arena',
    short_name: 'QR Quiz',
    description: 'Scan, play, and win real rewards in live timed quizzes.',
    start_url: '/history',
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#4f46e5',
    orientation: 'portrait',
    icons: [
      {
        src: '/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}