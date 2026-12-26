import { handleConnectedMcp } from '../../../src/mcp/http.ts';
import { route } from '../../../src/route.ts';

export const dynamic = 'force-dynamic';
const handler = route(handleConnectedMcp);
export { handler as DELETE, handler as GET, handler as OPTIONS, handler as POST };
