import { app } from './app';
import { deleteOldCodes } from './auth/codes';
import { deleteExpiredSessions } from './auth/sessions';
import type { Bindings } from './env';

export default {
  fetch: app.fetch,
  async scheduled(_controller, env) {
    await Promise.all([deleteOldCodes(env.DB), deleteExpiredSessions(env.DB)]);
  },
} satisfies ExportedHandler<Bindings>;
