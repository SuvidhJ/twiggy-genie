// The host's side of a group order: open or end it, share an own dish, remove any line.
import { userOf } from '../../../src/auth/session.ts';
import { endGroup, openGroup, removeLine, shareDish } from '../../../src/commerce/group.ts';
import { nudge } from '../../../src/genie/live.ts';
import { Problem, readJson, route } from '../../../src/route.ts';

export const POST = route(async request => {
  const userId = await userOf(request);
  const body = await readJson(request);
  const act = async () => {
    switch (body.action) {
      case 'open':
        return openGroup(userId);
      case 'end':
        return endGroup(userId);
      case 'remove':
        return removeLine(userId, String(body.line_id));
      case 'share':
        return shareDish(userId, String(body.dish_id), body.shared === true);
      default:
        throw new Problem(400, 'Unknown action.');
    }
  };
  const result = await act();
  nudge(userId);
  return Response.json(result ?? { ok: true });
});
