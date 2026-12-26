import { handleKeepAccount } from '../../../src/auth/account.ts';
import { route } from '../../../src/route.ts';

export const POST = route(handleKeepAccount);
