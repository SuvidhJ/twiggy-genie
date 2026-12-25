import { handleReadChat, handleSendMessage } from '../../../src/genie/routes.ts';
import { route } from '../../../src/route.ts';

export const dynamic = 'force-dynamic';
export const GET = route(handleReadChat);
export const POST = route(request => handleSendMessage(request));
