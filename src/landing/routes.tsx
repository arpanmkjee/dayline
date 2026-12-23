import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';
import { todayIn } from '../projects/days';
import { pickedDay } from '../projects/page';
import { render } from '../ui/render';
import { sampleProject } from './sample';
import { LandingPage, SamplePage } from './views';

/** An agency's own installation shows no page about Dayline itself. */
const whenPublic = createMiddleware<AppEnv>(async (c, next) => {
  if (c.env.PUBLIC_PAGES !== 'on') {
    return c.req.path === '/' ? c.redirect('/projects', 303) : c.notFound();
  }
  await next();
});

/** Pages for everyone. They never read the database. */
export const landingRoutes = new Hono<AppEnv>();

landingRoutes.get('/', whenPublic, (c) => {
  const today = todayIn(c.env.TIME_ZONE);
  return render(c, <LandingPage sample={sampleProject(today)} today={today} />);
});

landingRoutes.get('/sample', whenPublic, (c) => {
  const today = todayIn(c.env.TIME_ZONE);
  const sample = sampleProject(today);
  const day = pickedDay(c, sample.project);
  return render(c, <SamplePage sample={sample} today={today} pickedDay={day} />);
});
