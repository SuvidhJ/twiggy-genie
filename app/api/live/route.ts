import { handleLive } from '../../../src/genie/routes.ts';
import { route } from '../../../src/route.ts';

export const dynamic = 'force-dynamic';
export const GET = route(handleLive);
