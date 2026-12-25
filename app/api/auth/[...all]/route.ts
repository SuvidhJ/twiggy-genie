import { handleAuth } from '../../../../src/auth/session.ts';
import { route } from '../../../../src/route.ts';

const handler = route(handleAuth);
export { handler as GET, handler as POST };
