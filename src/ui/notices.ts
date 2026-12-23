/** The address carries only the key, so a link cannot put its own words on the page. */
export const NOTICES = {
  'project-added': 'Project added.',
  'project-saved': 'Project saved.',
  'update-published': 'Update published.',
  'update-saved': 'Update saved.',
  'update-deleted': 'Update deleted.',
  'draft-saved': 'Draft saved. Only you can see it.',
  'feature-added': 'Feature added.',
  'features-saved': 'Features saved.',
  'date-added': 'Date added.',
  'date-removed': 'Date removed.',
  'link-added': 'Link added.',
  'link-removed': 'Link removed.',
  'customer-added': 'Customer added. Now select the projects they can see.',
  'access-saved': 'Project access saved.',
  'person-added': 'Person added. They can sign in now.',
  'person-removed': 'Person removed. They can no longer sign in.',
} as const;

export type NoticeKey = keyof typeof NOTICES;

export const readNotice = (value: string | undefined): NoticeKey | undefined =>
  value && Object.hasOwn(NOTICES, value) ? (value as NoticeKey) : undefined;
