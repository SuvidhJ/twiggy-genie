import type { Metadata } from 'next';
import { GroupPage } from './group-page.tsx';

const title = 'Group order, Twiggy Genie';
const description =
  'Add your own dishes to a friend’s order. Your diet and allergies are checked, and nobody needs an account.';
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: 'website', siteName: 'Twiggy Genie' },
  robots: 'noindex',
  referrer: 'no-referrer',
};
export default GroupPage;
