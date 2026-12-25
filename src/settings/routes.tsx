import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { type Language, languageOf, wordsFor } from '../i18n';
import { TOKEN } from '../lib/id';
import { findPersonalLink } from '../links/repository';
import { DeadLinkPage } from '../links/views';
import { Page, VisitorPage } from '../ui/layout';
import { readNotice } from '../ui/notices';
import { render } from '../ui/render';
import { readSettingsForm } from './form';
import { readSettings, saveSettings } from './repository';
import { SettingsForm, SignOut } from './views';

/** For customers. The agency has no settings of this kind. */
export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.get('/settings', async (c) => {
  const { viewer } = c.var;
  const settings = await readSettings(c.env.DB, viewer.userId);
  if (!settings) return c.notFound();
  return render(
    c,
    <Page
      title={wordsFor(viewer.language).settings.title}
      viewer={viewer}
      agencyName={c.env.AGENCY_NAME}
      current="settings"
      notice={readNotice(c.req.query('notice'))}
    >
      <SettingsForm settings={settings} action="/settings" />
      <SignOut name={viewer.name} />
    </Page>,
  );
});

settingsRoutes.post('/settings', async (c) => {
  const { viewer } = c.var;
  const choice = await readSettingsForm(c);
  if (!choice || viewer.role !== 'customer') return c.notFound();
  await saveSettings(c.env.DB, viewer.userId, choice);
  return c.redirect('/settings?notice=settings-saved', 303);
});

const LINK = `/emails/${TOKEN}` as const;

/** Finds the person of a personal link. The link opens only these settings. */
const withPerson = createMiddleware<AppEnv>(async (c, next) => {
  const link = await findPersonalLink(c.env, 'settings', c.req.param('token') ?? '');
  if (!link) return render(c, <DeadLinkPage language={languageOf(c)} />, 404);
  c.set('viewer', link.viewer);
  await next();
});

/** The same settings from the link in an email, without a sign-in. */
export const emailSettingsRoutes = new Hono<AppEnv>();

emailSettingsRoutes.get(LINK, withPerson, async (c) => {
  const settings = await readSettings(c.env.DB, c.var.viewer.userId);
  if (!settings) return c.notFound();
  const language: Language = c.var.viewer.language;
  const t = wordsFor(language).settings;
  return render(
    c,
    <VisitorPage title={t.title} language={language} end={null}>
      {readNotice(c.req.query('notice')) === 'settings-saved' && (
        <p role="status" class="notice">
          {t.saved}
        </p>
      )}
      <SettingsForm settings={settings} action={c.req.path} />
    </VisitorPage>,
  );
});

emailSettingsRoutes.post(LINK, withPerson, async (c) => {
  const choice = await readSettingsForm(c);
  if (!choice) return c.notFound();
  await saveSettings(c.env.DB, c.var.viewer.userId, choice);
  return c.redirect(`${c.req.path}?notice=settings-saved`, 303);
});
