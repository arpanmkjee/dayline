import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { listTestimonials } from '../testimonials/repository';
import { listTypes } from '../types/repository';
import { DAYLINE_TYPES } from '../types/types';
import { Page } from '../ui/layout';
import { type NoticeKey, readNotice } from '../ui/notices';
import { render } from '../ui/render';
import { isPart, type Part } from './form';
import {
  listHomeProjects,
  listOffers,
  listOtherProjects,
  readHome,
  type Service,
  type Step,
} from './repository';
import { HomeSettings } from './views';

/** A form in one part of the settings that had errors, with what the owner typed. */
export interface FailedPart {
  part: Part;
  /** The project, the offer or the testimonial. */
  id?: string;
  values?: Partial<Record<string, string>>;
  /** The lines of the services or of the experience. */
  rows?: Service[] | Step[];
  errors?: Partial<Record<string, string>>;
  /** For a part with one message. */
  error?: string;
}

/** The address of one part of the settings, which opens it. */
export const partPath = (part: Part, notice?: NoticeKey, item?: string) =>
  `/home?open=${part}${item ? `&item=${item}` : ''}${notice ? `&notice=${notice}` : ''}#${part}`;

/** The settings of the home page, for the owner. */
export async function showHome(c: Context<AppEnv>, failed?: FailedPart) {
  const [home, projects, others, testimonials, offers, types] = await Promise.all([
    readHome(c.env.DB),
    listHomeProjects(c.env.DB),
    listOtherProjects(c.env.DB),
    listTestimonials(c.env.DB),
    listOffers(c.env.DB),
    listTypes(c.env.DB),
  ]);
  const { open, item, notice } = c.req.query();
  return render(
    c,
    <Page
      title="Your home page"
      viewer={c.var.viewer}
      agencyName={c.env.AGENCY_NAME}
      current="home"
      notice={readNotice(notice)}
    >
      <HomeSettings
        home={home}
        projects={projects}
        others={others}
        testimonials={testimonials}
        offers={offers}
        types={[...DAYLINE_TYPES, ...types]}
        host={new URL(c.req.url).host}
        timeZone={c.env.TIME_ZONE}
        hasLanding={c.env.PUBLIC_PAGES === 'on'}
        open={failed?.part ?? (isPart(open) ? open : undefined)}
        openItem={failed ? failed.id : item}
        failed={failed}
      />
    </Page>,
    failed ? 422 : 200,
  );
}
