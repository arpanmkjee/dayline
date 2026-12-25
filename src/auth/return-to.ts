/**
 * Emails link to a project, an update, an approval, a problem or the settings. When the person must sign in first,
 * a cookie remembers that page. Only these kinds of address are accepted,
 * so the cookie can never lead to another website.
 */
const PAGE =
  /^\/settings$|^\/projects\/[0-9a-f-]{36}(\/problems|\/(updates|approvals|problems)\/[0-9a-f-]{36})?$/;

export const RETURN_LIFETIME = 60 * 60;

export const isReturnPage = (path: string) => PAGE.test(path);

export const returnPage = (cookie: string | undefined) =>
  cookie && isReturnPage(cookie) ? cookie : '/projects';
