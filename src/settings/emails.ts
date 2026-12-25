/** What a customer can get an email about. Each one is a column of the table `users`. */
export const EMAIL_EVENTS = ['updates', 'answers', 'needs', 'weekly'] as const;
export type EmailEvent = (typeof EMAIL_EVENTS)[number];

/** The choice of one person. The codes to sign in and the copies of approvals always arrive. */
export type EmailChoice = Record<EmailEvent, boolean>;

export const EMAIL_COLUMNS = EMAIL_EVENTS.map((event) => `users.email_${event} AS ${event}`).join(
  ', ',
);

export type EmailRow = Record<EmailEvent, number>;

export const readChoice = (row: EmailRow): EmailChoice => ({
  updates: row.updates === 1,
  answers: row.answers === 1,
  needs: row.needs === 1,
  weekly: row.weekly === 1,
});
