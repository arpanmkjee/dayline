/**
 * Emails link to a project or an update. When the person must sign in first,
 * a cookie remembers that page. Only these two kinds of address are accepted,
 * so the cookie can never lead to another website.
 */
const PAGE = /^\/projects\/[0-9a-f-]{36}(\/updates\/[0-9a-f-]{36})?$/;

export const RETURN_LIFETIME = 60 * 60;

export const isReturnPage = (path: string) => PAGE.test(path);

export const returnPage = (cookie: string | undefined) =>
  cookie && isReturnPage(cookie) ? cookie : '/projects';
