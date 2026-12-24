import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { languageOf, wordsFor } from '../i18n';
import { randomToken } from '../lib/crypto';
import { checkEmail, readFields } from '../lib/form';
import { networkOf } from '../lib/network';
import { rememberOrigin } from '../lib/origin';
import { rememberLanguage } from '../settings/repository';
import { render } from '../ui/render';
import { CODE_LIFETIME, checkCode, sendCode } from './codes';
import { clearCookie, readCookie, writeCookie } from './cookies';
import { returnPage } from './return-to';
import { createSession, deleteSession, findViewer, SESSION_LIFETIME } from './sessions';
import { CodePage, EmailPage } from './views';

export const authRoutes = new Hono<AppEnv>();

authRoutes.get('/sign-in', async (c) => {
  const token = readCookie(c, 'dayline_session');
  if (token && (await findViewer(c.env, token))) return c.redirect('/projects', 303);
  return render(c, <EmailPage language={languageOf(c)} />);
});

authRoutes.post('/sign-in', async (c) => {
  const { email } = await readFields(c, ['email']);
  if (checkEmail(email)) {
    const language = languageOf(c);
    const error = wordsFor(language).signIn.wrongEmail;
    return render(c, <EmailPage language={language} email={email} error={error} />, 422);
  }

  const browserToken = randomToken();
  writeCookie(c, 'dayline_sign_in', browserToken, CODE_LIFETIME);
  // This runs after the response, so the response time does not show whether
  // the address has access.
  c.executionCtx.waitUntil(
    sendCode(c.env, email, browserToken, networkOf(c), languageOf(c)).catch((cause) =>
      console.error('The sign-in code was not sent.', cause),
    ),
  );
  return c.redirect('/sign-in/code', 303);
});

authRoutes.get('/sign-in/code', (c) =>
  readCookie(c, 'dayline_sign_in')
    ? render(c, <CodePage language={languageOf(c)} />)
    : c.redirect('/sign-in', 303),
);

authRoutes.post('/sign-in/code', async (c) => {
  const browserToken = readCookie(c, 'dayline_sign_in');
  if (!browserToken) return c.redirect('/sign-in', 303);
  const { code } = await readFields(c, ['code']);
  const language = languageOf(c);
  const t = wordsFor(language).signIn;
  const digits = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(digits)) {
    return render(c, <CodePage language={language} error={t.allDigits} />, 422);
  }
  const userId = await checkCode(c.env, browserToken, digits);
  if (!userId) {
    return render(c, <CodePage language={language} error={t.wrongCode} />, 422);
  }
  await rememberOrigin(c.env.DB, new URL(c.req.url).origin, userId);
  await rememberLanguage(c.env.DB, userId, language);
  clearCookie(c, 'dayline_sign_in');
  writeCookie(c, 'dayline_session', await createSession(c.env.DB, userId), SESSION_LIFETIME);
  const page = returnPage(readCookie(c, 'dayline_return'));
  clearCookie(c, 'dayline_return');
  return c.redirect(page, 303);
});

authRoutes.post('/sign-out', async (c) => {
  const token = readCookie(c, 'dayline_session');
  if (token) await deleteSession(c.env.DB, token);
  clearCookie(c, 'dayline_session');
  return c.redirect('/sign-in', 303);
});
