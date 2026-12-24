import type { Errors } from '../lib/form';
import { Checkbox, Field } from '../ui/field';
import type { TeamMember, TeamMemberWithProjects } from './repository';

export interface FailedMember {
  values: { person: string; email: string };
  errors: Errors<'person' | 'email' | 'company'>;
}

const MemberCard = ({ member }: { member: TeamMemberWithProjects }) => (
  <article class="card stack">
    <div>
      <h2>{member.name}</h2>
      <span class="email">{member.email}</span>
    </div>
    <div class="stack-small">
      <h3>Projects</h3>
      {member.projects.length === 0 && (
        <p>No projects yet. You choose the team on the page of a project.</p>
      )}
      <ul class="plain-list">
        {member.projects.map(({ id, name }) => (
          <li>
            <a href={`/projects/${id}`}>{name}</a>
          </li>
        ))}
      </ul>
    </div>
    <div class="row-tools">
      <form method="post" action={`/team/${member.id}/invite`}>
        <button type="submit" class="link-button">
          Invite again<span class="visually-hidden">: {member.name}</span>
        </button>
      </form>
      <details>
        <summary aria-label={`Remove ${member.name}`}>Remove</summary>
        <form method="post" action={`/team/${member.id}/remove`} class="stack-small">
          <p>They lose access at once. Their updates and answers stay.</p>
          <button type="submit" class="button button-danger">
            Yes, remove {member.name}
          </button>
        </form>
      </details>
    </div>
  </article>
);

interface PageProps {
  team: TeamMemberWithProjects[];
  failed?: FailedMember;
}

export const TeamPage = ({ team, failed }: PageProps) => (
  <>
    <div class="stack-small">
      <h1>Team</h1>
      <p class="lead">
        Team members see only the projects that you choose for them. There, they write updates,
        answer customers, and change features, dates and files. Only you see customers and payments.
      </p>
    </div>
    <div class="customer-grid">
      {team.map((member) => (
        <MemberCard member={member} />
      ))}
    </div>
    <form method="post" action="/team" class="card card-tint form-grid">
      <h2>Add a team member</h2>
      <Field
        label="Name"
        name="person"
        value={failed?.values.person}
        error={failed?.errors.person}
        maxlength={90}
        required
      />
      <Field
        label="Email address"
        name="email"
        type="email"
        value={failed?.values.email}
        error={failed?.errors.email}
        required
      />
      <button type="submit" class="button">
        Add and invite
      </button>
    </form>
  </>
);

interface ProjectTeamProps {
  projectPath: string;
  /** Everyone in the agency's team. */
  team: TeamMember[];
  /** The team members who are on this project. */
  members: TeamMember[];
}

/** Here the owner chooses who works on a project. */
export const ProjectTeam = ({ projectPath, team, members }: ProjectTeamProps) => (
  <section class="card" aria-labelledby="team">
    <h2 id="team">Team</h2>
    {team.length === 0 ? (
      <p class="empty">
        You work alone here. <a href="/team">Add people to your team</a>
      </p>
    ) : (
      <form method="post" action={`${projectPath}/team`} class="stack">
        <div class="empty">
          {team.map(({ id, name }) => (
            <Checkbox
              label={name}
              name="member"
              value={id}
              checked={members.some((member) => member.id === id)}
            />
          ))}
        </div>
        <button type="submit" class="button button-light">
          Save team
        </button>
      </form>
    )}
  </section>
);
