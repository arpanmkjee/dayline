import { PicturePanel, pictureFacts, pictureSky } from '../share/picture';
import { describeFacts, type OwnerTestimonial } from './repository';
import { type Permission, publicName, quoted } from './rules';

interface PictureProps {
  testimonial: OwnerTestimonial;
  permission: Exclude<Permission, 'private'>;
  agencyName: string;
  today: string;
}

/** For the owner: the words on a card above the line of days. */
export const TestimonialPicture = (props: PictureProps) => {
  const { testimonial, permission, agencyName, today } = props;
  const { project, words, short } = testimonial;
  const facts = describeFacts(testimonial.facts);
  const { dots, past, isTodayLit } = pictureFacts(project, today);
  const { person, company } = publicName(testimonial, permission);
  const quote = quoted(short ?? words);
  const drawing = {
    title: 'Testimonial',
    detail: '',
    dots,
    past,
    isTodayLit,
    agency: agencyName,
    quote,
    person,
    company,
    facts,
    ...pictureSky(1),
  };
  return (
    <>
      <div class="project-head">
        <a href="/testimonials">All testimonials</a>
        <h1>Picture of a testimonial</h1>
      </div>
      <PicturePanel
        drawing={drawing}
        label={`${quote} ${[person, company, facts].filter(Boolean).join(', ')}`}
      />
    </>
  );
};
