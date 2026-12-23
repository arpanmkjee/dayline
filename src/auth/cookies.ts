import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import type { AppEnv } from '../env';

type CookieName = 'dayline_session' | 'dayline_sign_in' | 'dayline_return';

/**
 * On HTTPS the cookies get the strict __Host- prefix. Plain HTTP happens only
 * in local work, where some browsers refuse secure cookies.
 */
const optionsFor = (c: Context<AppEnv>): CookieOptions => {
  const secure = new URL(c.req.url).protocol === 'https:';
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    ...(secure ? { prefix: 'host' as const } : {}),
  };
};

export const readCookie = (c: Context<AppEnv>, name: CookieName) =>
  getCookie(c, name, optionsFor(c).prefix);

export const writeCookie = (c: Context<AppEnv>, name: CookieName, value: string, maxAge: number) =>
  setCookie(c, name, value, { ...optionsFor(c), maxAge });

export const clearCookie = (c: Context<AppEnv>, name: CookieName) =>
  deleteCookie(c, name, optionsFor(c));
