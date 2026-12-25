import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { approvalAdminRoutes, approvalRecordRoutes, approvalRoutes } from './approvals/routes';
import { requireAgency, requireOwner, requireViewer } from './auth/middleware';
import { authRoutes } from './auth/routes';
import { customerRoutes } from './customers/routes';
import type { AppEnv } from './env';
import { fileAdminRoutes, fileRoutes, isUpload } from './files/routes';
import { homeAdminRoutes, homeRoutes } from './home/routes';
import { languageOf, wordsFor } from './i18n';
import { imageRoutes } from './images/routes';
import { invoiceAdminRoutes, invoiceRoutes } from './invoices/routes';
import { landingRoutes } from './landing/routes';
import { isLocal, secretProblems, settingProblems } from './lib/settings';
import { messageRoutes } from './messages/routes';
import { PLAYER_HOSTS } from './messages/video';
import { paymentRoutes, planRoutes } from './plan/routes';
import { problemAdminRoutes, problemRoutes } from './problems/routes';
import { projectAdminRoutes, projectRoutes } from './projects/routes';
import { requestRoutes } from './requests/routes';
import { emailSettingsRoutes, settingsRoutes } from './settings/routes';
import { shareAdminRoutes, shareRoutes } from './share/routes';
import { teamRoutes } from './team/routes';
import { testimonialAdminRoutes, testimonialRoutes } from './testimonials/routes';
import { MessagePage } from './ui/layout';
import { render } from './ui/render';
import { commentRoutes, updateRoutes } from './updates/routes';

export const app = new Hono<AppEnv>();

app.use(
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      fontSrc: ["'self'"],
      imgSrc: ["'self'"],
      connectSrc: ["'self'"],
      frameSrc: PLAYER_HOSTS,
      formAction: ["'self'"],
      baseUri: ["'none'"],
      frameAncestors: ["'none'"],
    },
    // Without "includeSubDomains": other sites of the agency are not our business.
    strictTransportSecurity: 'max-age=31536000',
    referrerPolicy: 'same-origin',
    xFrameOptions: 'DENY',
  }),
);
app.use(async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
});
// A live site with test settings could print sign-in codes, so it stays closed.
app.use(async (c, next) => {
  if (isLocal(new URL(c.req.url).hostname)) return next();
  const problems = [...settingProblems(c.env), ...secretProblems(c.env)];
  if (problems.length === 0) return next();
  console.error(`Dayline is closed until you correct these settings:\n${problems.join('\n')}`);
  return render(
    c,
    <MessagePage
      title="This site is not ready yet"
      text="The person who installed it can find the reason in its logs."
      link={false}
    />,
    503,
  );
});
app.use(csrf());
const formLimit = bodyLimit({ maxSize: 64 * 1024 });
app.use((c, next) => (isUpload(c.req) ? next() : formLimit(c, next)));

app.notFound((c) => {
  const language = languageOf(c);
  const { notFound, notFoundText } = wordsFor(language).messages;
  return render(c, <MessagePage title={notFound} text={notFoundText} language={language} />, 404);
});

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse();
  console.error(error);
  const language = languageOf(c);
  const { failed, failedText } = wordsFor(language).messages;
  return render(c, <MessagePage title={failed} text={failedText} language={language} />, 500);
});

// The order below is the access rule. A route is for the owner only, unless
// it is placed higher on purpose.

// 1. Everyone.
app.route('/', homeRoutes);
app.route('/', landingRoutes);
app.route('/', authRoutes);
// The secret in a public link is the access. These routes only read.
app.route('/', shareRoutes);
// The secret in an email opens only the email settings of one person.
app.route('/', emailSettingsRoutes);

// 2. Signed-in people. Each query limits customers to their own projects, and
// team members to the projects that the owner chose for them.
app.use(requireViewer);
app.route('/', projectRoutes);
app.route('/', commentRoutes);
app.route('/', fileRoutes);
app.route('/', imageRoutes);
app.route('/', invoiceRoutes);
app.route('/', messageRoutes);
app.route('/', approvalRoutes);
app.route('/', problemRoutes);
app.route('/', testimonialRoutes);
app.route('/', settingsRoutes);

// 3. The owner and the team.
app.use(requireAgency);
app.route('/', updateRoutes);
app.route('/', planRoutes);
app.route('/', requestRoutes);
app.route('/', approvalAdminRoutes);
app.route('/', problemAdminRoutes);
app.route('/', fileAdminRoutes);

// 4. The owner.
app.use(requireOwner);
app.route('/', projectAdminRoutes);
app.route('/', shareAdminRoutes);
app.route('/', paymentRoutes);
app.route('/', invoiceAdminRoutes);
app.route('/', approvalRecordRoutes);
app.route('/', customerRoutes);
app.route('/', teamRoutes);
app.route('/', homeAdminRoutes);
app.route('/', testimonialAdminRoutes);
