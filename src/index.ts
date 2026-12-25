import { app } from './app';
import { deleteOldCodes } from './auth/codes';
import { deleteExpiredSessions } from './auth/sessions';
import type { Bindings } from './env';
import { emptyTrash } from './files/trash';
import { deleteUnusedImages } from './images/repository';
import { syncLinear } from './linear/sync';
import { deleteExpiredLinks } from './links/repository';
import { syncProblems } from './problems/linear';
import { sendReminders } from './projects/reminders';
import { receiveReply } from './replies/receive';
import { sendSummaries } from './summary/weekly';

export default {
  fetch: app.fetch,
  /** Gets every email to REPLY_ADDRESS. */
  email: (message, env) => receiveReply(message, env),
  /** Runs every hour. One job that fails does not stop the others. */
  async scheduled(_controller, env) {
    const results = await Promise.allSettled([
      deleteOldCodes(env.DB),
      deleteExpiredSessions(env.DB),
      deleteUnusedImages(env.DB).then(() => emptyTrash(env)),
      deleteExpiredLinks(env.DB),
      syncLinear(env),
      syncProblems(env),
      sendReminders(env),
      sendSummaries(env),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') console.error('A scheduled job failed.', result.reason);
    }
  },
} satisfies ExportedHandler<Bindings>;
