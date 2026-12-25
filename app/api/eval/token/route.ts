import { handleTestToken } from '../../../../src/auth/test-user.ts';
import { route } from '../../../../src/route.ts';

export const POST = route(handleTestToken);
