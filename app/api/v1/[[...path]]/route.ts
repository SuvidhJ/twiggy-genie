import { handleRest } from '../../../../src/api/rest.ts';
import { route } from '../../../../src/route.ts';

const handler = route(handleRest);
export { handler as GET, handler as POST, handler as PUT, handler as DELETE };
