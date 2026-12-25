import { en, type Words } from '../i18n';

/** The address carries only the key, so a link cannot put its own words on the page. */
const NOTICES = {
  'project-added': 'Project added.',
  'project-finished': 'Project finished.',
  'project-reopened': 'Project open again.',
  'project-saved': 'Project saved.',
  'type-saved': 'Type saved. You can choose it for a new project.',
  'type-removed': 'Type removed. The projects stay as they are.',
  'project-added-no-linear':
    'Project added, but Dayline could not read the Linear project. Check its address and the key LINEAR_API_KEY.',
  'project-saved-no-linear':
    'Project saved, but Dayline could not read the Linear project. Check its address and the key LINEAR_API_KEY.',
  'update-published': 'Update published. Your customer gets an email.',
  'update-published-quiet': 'Update published. Your customer chose to get no email about updates.',
  'update-published-unseen': 'Update published. This project has no customer who can read it yet.',
  'update-published-no-email':
    'Update published, but the email was not sent. Please tell your customer yourself.',
  'payment-added': 'Payment added.',
  'payment-removed': 'Payment removed.',
  'payment-paid': 'Marked as paid.',
  'payment-due': 'Marked as not paid.',
  'payment-asked': 'Your customer sees this payment at the top of the page now.',
  'payment-not-asked': 'The payment is no longer at the top of the page of your customer.',
  'invoice-added': 'Invoice saved. Your customer sees it next to the payment.',
  'invoice-removed': 'Invoice removed.',
  'file-added': 'File uploaded.',
  'file-removed': 'File removed.',
  'update-saved': 'Update saved.',
  'update-deleted': 'Update deleted.',
  'draft-saved': 'Draft saved. Your customer cannot see it.',
  'feature-added': 'Feature added.',
  'features-saved': 'Features saved.',
  'phase-added': 'Phase added.',
  'phase-saved': 'Phase saved.',
  'phase-hidden': 'Hidden. Your customer does not see this phase or its features.',
  'phase-shown': 'Your customer sees this phase again.',
  'phase-removed': 'Phase removed. Its features are still in the project.',
  'date-added': 'Date added.',
  'date-done': 'Marked as done.',
  'date-late': 'Marked as late.',
  'date-planned': 'Marked as planned.',
  'date-moved': 'Date moved. Your customer sees the earlier date too.',
  'date-removed': 'Date removed.',
  'request-added': 'Added. Your customer sees it at the top of the page.',
  'request-received': 'Marked as received.',
  'request-open': 'Waiting for your customer again.',
  'request-removed': 'Removed from the list.',
  'approval-added': 'Added. Your customer gets an email.',
  'approval-added-unseen': 'Added. This project has no customer who can approve it yet.',
  'approval-added-quiet':
    'Added. Your customer chose to get no email about this, so please tell them.',
  'approval-added-no-email':
    'Added, but the email was not sent. Your customer sees it at the top of the page.',
  'approval-removed': 'Removed. Your customer cannot approve it any more.',
  'problem-added': 'Added. Your customer sees it on the page.',
  'problem-received': 'Marked as received.',
  'problem-in-progress': 'Marked as in progress.',
  'problem-fixed': 'Marked as fixed. Your customer gets an email.',
  'problem-fixed-quiet':
    'Marked as fixed. Nobody gets an email about it, so please tell your customer.',
  'problem-fixed-no-email':
    'Marked as fixed, but the email was not sent. Please tell your customer yourself.',
  'problem-out-of-scope':
    'Marked as not in the scope. If it becomes extra work, ask for an approval on this page.',
  'link-added': 'Link added.',
  'link-removed': 'Link removed.',
  'public-link-on': 'The public link is on.',
  'public-link-new': 'The project has a new public link. The earlier link does not work now.',
  'public-link-off': 'The public link is off. Your customer signs in to read this project.',
  'project-archived': 'Project archived. Nobody can change it now.',
  'project-restored': 'Project restored.',
  'project-deleted': 'Project deleted.',
  'testimonial-short':
    'Your customer gets an email. The shorter text appears here when they approve it.',
  'testimonial-short-quiet':
    'Saved, but your customer gets no email about it. Please ask them to open the project page.',
  'testimonial-deleted': 'Testimonial deleted.',
  'home-on': 'Your home page is on. Everyone can see it.',
  'home-off': 'Your home page is off. Only you can see it.',
  'home-saved': 'Saved.',
  'home-removed': 'Removed.',
  'team-added': 'Team member added. Choose their projects on the page of each project.',
  'team-removed': 'Team member removed. They no longer have access.',
  'project-team-saved': 'Team saved.',
  'customer-renamed': 'Customer renamed.',
  'customer-archived': 'Customer archived. These people can no longer sign in.',
  'customer-restored': 'Customer restored. The projects stay archived until you restore them.',
  'customer-deleted': 'Customer deleted.',
  'customer-added':
    'Customer added. The contact person gets an email. Now you can choose the customer for a project.',
  'person-added': 'Person added. They get an email with a link to sign in.',
  'member-added':
    'This person already had access. They are now a member of this company too, and get an email.',
  invited: 'Invitation sent.',
  'invitation-not-sent':
    'This person has access, but the email was not sent. Try "Invite again" later.',
  'person-removed':
    'Person removed. They can no longer sign in to the projects of this company. If they know a public link, make a new one on the page of that project.',
} as const;

/** The notices for customers, in their language. The others are for the agency. */
const customerNotices = (t: Words) => ({
  'settings-saved': t.settings.saved,
  approved: t.approvals.thanks,
  'problem-reported': t.problems.thanks,
  'problem-reopened': t.problems.reopened,
  'testimonial-thanks': t.testimonials.thanks,
  'testimonial-saved': t.testimonials.saved,
  'testimonial-removed': t.testimonials.removed,
});

type AgencyKey = keyof typeof NOTICES;
export type NoticeKey = AgencyKey | keyof ReturnType<typeof customerNotices>;

export const noticeText = (key: NoticeKey, t: Words) =>
  ({ ...NOTICES, ...customerNotices(t) })[key];

const CUSTOMER_KEYS = customerNotices(en);

export const readNotice = (value: string | undefined): NoticeKey | undefined =>
  value && (Object.hasOwn(NOTICES, value) || Object.hasOwn(CUSTOMER_KEYS, value))
    ? (value as NoticeKey)
    : undefined;
