import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { languageOf, wordsFor } from '../i18n';
import { MessagePage } from '../ui/layout';
import { render } from '../ui/render';
import { findVisibleProject } from './repository';

const findProject = (c: Context<AppEnv>) =>
  findVisibleProject(c.env.DB, c.var.viewer, c.req.param('id') ?? '');

/** The pages with a form that changes something. */
const isForm = (path: string) => /\/(edit|new)$/.test(path);

/**
 * Finds the project in the address for this viewer, or answers "not found".
 * Every route below a project uses this, so none can forget the access rule.
 * It also keeps archived projects as they are.
 */
export const withProject = createMiddleware<AppEnv>(async (c, next) => {
  const project = await findProject(c);
  if (!project) return c.notFound();
  if (project.archivedOn && (c.req.method !== 'GET' || isForm(c.req.path))) {
    const language = languageOf(c);
    const { archived, archivedText } = wordsFor(language).messages;
    return render(c, <MessagePage title={archived} text={archivedText} language={language} />, 409);
  }
  c.set('project', project);
  await next();
});

/** Only for routes that archive, restore or delete a project. */
export const withArchivedProject = createMiddleware<AppEnv>(async (c, next) => {
  const project = await findProject(c);
  if (!project) return c.notFound();
  c.set('project', project);
  await next();
});
