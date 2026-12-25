import { userOf } from '../../../src/auth/session.ts';
import { ideasFor } from '../../../src/genie/ideas.ts';
import { route } from '../../../src/route.ts';

export const GET = route(async request => Response.json(await ideasFor(await userOf(request, { orToken: true }))));
