import type { Metadata } from 'next';
import { Bench } from './bench.tsx';

const title = 'Try to break it, Twiggy Genie';
const description = 'Nine real attacks on our live server, run from your browser. See what it answers.';
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: 'website', siteName: 'Twiggy Genie' },
};
export default Bench;
