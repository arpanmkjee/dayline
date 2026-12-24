/** The address carries only the key, so a link cannot put its own words on the page. */
export const NOTICES = {
  'project-added': 'Project added.',
  'project-finished': 'Project finished.',
  'project-reopened': 'Project open again.',
  'project-saved': 'Project saved.',
  'update-published': 'Update published. Your customer gets an email.',
  'update-published-unseen': 'Update published. This project has no customer who can read it yet.',
  'update-published-no-email':
    'Update published, but the email was not sent. Please tell your customer yourself.',
  'payment-saved': 'Payment link saved.',
  'payment-removed': 'Payment link removed.',
  'payment-paid': 'Marked as paid.',
  'payment-due': 'Marked as not paid.',
  'file-added': 'File uploaded.',
  'file-removed': 'File removed.',
  'update-saved': 'Update saved.',
  'update-deleted': 'Update deleted.',
  'draft-saved': 'Draft saved. Only you can see it.',
  'feature-added': 'Feature added.',
  'features-saved': 'Features saved.',
  'date-added': 'Date added.',
  'date-done': 'Marked as done.',
  'date-late': 'Marked as late.',
  'date-planned': 'Marked as planned.',
  'date-moved': 'Date moved. Your customer sees the earlier date too.',
  'date-removed': 'Date removed.',
  'link-added': 'Link added.',
  'link-removed': 'Link removed.',
  'customer-added': 'Customer added. Now you can choose them for a project.',
  'person-added': 'Person added. They can sign in now.',
  'member-added': 'This person already had access, so they are now a member of this company too.',
  'person-removed': 'Person removed. They can no longer see the projects of this company.',
} as const;

export type NoticeKey = keyof typeof NOTICES;

export const readNotice = (value: string | undefined): NoticeKey | undefined =>
  value && Object.hasOwn(NOTICES, value) ? (value as NoticeKey) : undefined;
