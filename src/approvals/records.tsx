import { type ApprovalRecord, describeTime } from './repository';

/** For the owner: every approval, also those of deleted projects and customers. */
export const ApprovalRecords = ({
  records,
  timeZone,
}: {
  records: ApprovalRecord[];
  timeZone: string;
}) => (
  <>
    <div class="project-head">
      <a href="/projects">All projects</a>
      <h1>Approval records</h1>
      <p class="lead">
        Each record is a fixed copy of what a customer approved after they signed in. Nobody can
        change or delete it in Dayline. It stays when you delete the project or the customer.
      </p>
    </div>
    {records.length === 0 && <p class="card">There are no approvals yet.</p>}
    {records.map((record) => (
      <article class="card stack-small">
        <h2>{record.title}</h2>
        {record.details && <p class="prose">{record.details}</p>}
        <dl class="facts">
          <dt>Approved by</dt>
          <dd>
            {record.personName}, {record.company}
          </dd>
          <dt>Signed in as</dt>
          <dd>{record.personEmail}</dd>
          <dt>Approved</dt>
          <dd>{describeTime(record.approvedAt, timeZone)}</dd>
          <dt>Asked</dt>
          <dd>{describeTime(record.askedAt, timeZone)}</dd>
          <dt>Project</dt>
          <dd>{record.projectName}</dd>
          <dt>Record</dt>
          <dd>{record.id}</dd>
        </dl>
      </article>
    ))}
  </>
);
