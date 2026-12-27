import type { Metadata, Viewport } from 'next';
import { Baloo_2, Mukta } from 'next/font/google';
import type { ReactNode } from 'react';
import './styles/base.css';
import './styles/shell.css';
import './styles/food.css';
import './styles/chat.css';
import './styles/pages.css';
import './styles/safety.css';

// Both typefaces are Indian designs and hold Latin and Devanagari letters, so Hindi replies look at home.
const display = Baloo_2({ subsets: ['latin', 'devanagari'], weight: ['600', '700'], variable: '--display' });
const text = Mukta({ subsets: ['latin', 'devanagari'], weight: ['400', '600'], variable: '--text' });

const title = 'Twiggy Genie';
const description = 'Order food by chatting. Genie knows your diet, allergies and budget, and asks before it orders.';
export const metadata: Metadata = {
  // For the picture that goes with a shared link. The pages are built before APP_URL is known.
  metadataBase: new URL('https://genie-twiggy.azurewebsites.net'),
  title,
  description,
  openGraph: { title, description, type: 'website', siteName: title },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fff9ea' },
    { media: '(prefers-color-scheme: dark)', color: '#180b1c' },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
