import type { MetadataRoute } from 'next';

/** Lets a phone keep the app on its home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Twiggy Genie',
    short_name: 'Genie',
    description: 'Order food by chatting',
    start_url: '/genie',
    display: 'standalone',
    background_color: '#fff9ea',
    theme_color: '#fff9ea',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
