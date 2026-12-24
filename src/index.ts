import { app } from './app';
import { deleteOldCodes } from './auth/codes';
import { deleteExpiredSessions } from './auth/sessions';
import type { Bindings } from './env';
import { emptyTrash } from './files/trash';
import { deleteUnusedImages } from './images/repository';
import { sendReminders } from './projects/reminders';

export default {
  fetch: app.fetch,
  /** Runs every hour. One job that fails does not stop the others. */
  async scheduled(_controller, env) {
    const results = await Promise.allSettled([
      deleteOldCodes(env.DB),
      deleteExpiredSessions(env.DB),
      deleteUnusedImages(env.DB).then(() => emptyTrash(env)),
      sendReminders(env),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') console.error('A scheduled job failed.', result.reason);
    }
  },
} satisfies ExportedHandler<Bindings>;
