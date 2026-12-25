/**
 * Every word that a customer can read, on the pages and in the emails. The
 * pages for the agency are in English only, so their words are not here.
 */
export const en = {
  /** For dates and numbers. */
  locale: 'en-US',
  and: ' and ',
  comma: ', ',

  frame: {
    skip: 'Skip to content',
    main: 'Main',
    projects: 'Projects',
    settings: 'Settings',
    signIn: 'Sign in',
    signOut: 'Sign out',
    toProjects: 'Go to your projects',
  },
  messages: {
    notFound: 'Page not found',
    notFoundText: 'This page does not exist, or you do not have access to it.',
    failed: 'Something went wrong',
    failedText: 'Please try again in a few minutes.',
    archived: 'This project is archived',
    archivedText: 'You can read it, but nobody can change it or write comments.',
    deadLink: 'This link does not work',
    deadLinkText:
      'It may have been replaced or turned off. Sign in to see your projects, or ask for a new link.',
    oldLinkText: 'It may be too old. Sign in to see your projects.',
  },
  signIn: {
    title: 'Sign in',
    heading: 'Sign in to see your projects',
    text: 'We email you a six-digit code. You do not need a password.',
    email: 'Email address',
    send: 'Email me a code',
    wrongEmail: 'Enter an email address, such as name@company.com.',
    codeHeading: 'Enter your code',
    codeText:
      'If your address has access, we sent a code to it. The code works once, for ten minutes, in this browser.',
    code: 'Six-digit code',
    again: 'Use another email address, or get a new code',
    allDigits: 'Enter all six digits.',
    wrongCode: 'This code did not work. Check the digits, or get a new code.',
  },

  projects: {
    yours: 'Your projects',
    none: 'There are no projects here yet. You see a project as soon as your agency opens it.',
    archived: 'Archived projects',
    all: 'All projects',
    open: 'Open project',
    latest: 'Latest update',
    noUpdates: 'No updates yet',
    next: 'Next:',
    noDates: 'No dates left',
    lateDates: (count: number) => (count === 1 ? '1 date is late' : `${count} dates are late`),
    team: 'Working on this project:',
    closed: 'This project is archived. You can read it, but nobody can change it.',
    agreed: 'What we agreed',
    where: 'Where the project stands',
    forCustomer: (company: string) => `for ${company}`,
    about: 'About this project',
    madeWith: 'Make a page like this for your clients',
  },
  days: {
    ofDays: (total: number) => `of ${total}`,
    finished: (date: string) => `Finished ${date}`,
    starts: (date: string) => `Starts ${date}`,
    position: (day: number, total: number) => `Day ${day} of ${total}`,
    overtime: (day: number, total: number) => `Day ${day}, planned ${total}`,
    line: 'Line of days',
    /** For screen readers: the links to other months, on a long project. */
    months: 'Months',
    today: 'Today',
    day: (day: number) => `Day ${day}`,
    update: 'Update:',
    nothing: 'Nothing is listed for this day.',
  },
  answers: {
    new: 'What is new?',
    first: 'The first update comes soon',
    next: 'What is next?',
    done: 'The work is done',
    need: 'What do you need from me?',
    nothing: 'Nothing now',
    answer: 'Answer',
  },
  /** One line that says where the project stands. */
  status: {
    today: 'today',
    tomorrow: 'tomorrow',
    on: (day: string) => `on ${day}`,
    done: 'The work is done.',
    allKept: 'Every date was kept.',
    starts: (when: string) => `The project starts ${when}`,
    onTrack: 'On track.',
    late: (title: string) => `${title} is late.`,
    lateCount: (count: number) => `${count} dates are late.`,
    next: (title: string, when: string) => `Next: ${title}, ${when}`,
    nextMoved: (title: string, when: string, from: string) =>
      `Next: ${title}, ${when}, moved from ${from}`,
    needNothing: 'We need nothing from you.',
    needOne: (title: string) => `We need one thing from you: ${title}.`,
    needCount: (count: number) => `We need ${count} things from you.`,
  },
  waiting: {
    title: 'Waiting for you',
    neededBy: (date: string) => `Needed by ${date}`,
    allReceived: 'Already received',
  },
  plan: {
    dates: 'Key dates',
    noDates: 'There are no dates yet.',
    kinds: { commitment: 'Commitment', key_date: 'Key date' },
    dateStatus: { planned: 'Planned', done: 'Done', late: 'Late' },
    passed: 'Not confirmed yet',
    movedFrom: (date: string) => `Moved from ${date}`,
    features: 'What you get',
    noFeatures: 'There are no features yet.',
    featureStatus: { planned: 'Planned', in_progress: 'In progress', done: 'Done' },
    now: 'Now',
    readyBy: (date: string) => `Planned for ${date}`,
    partsReady: (done: number, total: number) => `${done} of ${total} parts ready`,
    otherFeatures: 'Also included',
    links: 'Demos and documents',
    demos: 'Demos',
    noDemos: 'There are no demos yet.',
    documents: 'Documents',
    noDocuments: 'There are no documents yet.',
    download: 'Download',
    newTab: '(opens in a new tab)',
    payment: 'Payment',
    paymentFor: 'Payment for this project',
    paymentStatus: { due: 'Not paid yet', paid: 'Paid' },
    pay: 'Open payment page',
    payAt: (host: string) => `The payment page is on ${host}.`,
    partsPaid: (paid: number, total: number) => `${paid} of ${total} parts paid`,
    payAll: 'Or pay everything at once',
    paymentAndDocuments: 'Payment and documents',
    closed: 'Only your company can open this part.',
    openWithEmail: 'Open with my email',
  },
  updates: {
    title: 'Updates',
    none: 'There are no updates yet. The first one appears here.',
    by: (name: string) => `by ${name}`,
    comments: 'Comments',
    ask: 'Your question or comment',
    question: 'Ask a question',
    commentCount: (count: number) => (count === 1 ? '1 comment' : `${count} comments`),
    send: 'Send',
    signIn: 'Sign in to comment',
    playVideo: (provider: string) => `Play video from ${provider}`,
    video: (provider: string) => `Video from ${provider}`,
    enter: 'Enter a comment.',
    tooLong: (max: number) => `Use ${max} characters or fewer.`,
  },
  /** Only on projects that show their hours. */
  hours: {
    used: (used: string, total: string) => `${used} of ${total} hours used`,
    soFar: (used: string) => (used === '1' ? '1 hour so far' : `${used} hours so far`),
    count: (used: string) => (used === '1' ? '1 hour' : `${used} hours`),
    short: (hours: string) => `${hours} h`,
    signIn: 'Sign in to see the hours',
  },
  /** Only on projects where the customer can report problems. */
  problems: {
    title: 'Problems',
    report: 'Report a problem',
    signIn: 'Sign in to report a problem',
    what: 'What is wrong?',
    enter: 'Enter a few words about the problem.',
    count: (open: number, fixed: number) =>
      `${open === 0 ? 'None' : open} open${fixed > 0 ? `, ${fixed} fixed` : ''}`,
    none: 'No problems reported.',
    all: 'Show all',
    states: {
      received: 'Received',
      in_progress: 'In progress',
      fixed: 'Fixed',
      out_of_scope: 'Not in the scope',
    },
    reported: (person: string, date: string) => `Reported by ${person}, ${date}`,
    comment: 'Add a comment',
    yourComment: 'Your comment',
    still: 'Still a problem',
    thanks: 'Thank you. We got your report. This page shows what happens to it.',
    reopened: 'The problem is open again.',
  },
  editor: {
    images: 'Images',
    bold: 'Bold',
    list: 'List',
    link: 'Link',
    image: 'Add image',
    boldText: 'bold text',
    linkText: 'words',
    busy: 'Adding the image…',
    remove: 'Remove',
    tooMany: (max: number) => `Use ${max} images or fewer.`,
    failed: 'The image was not added. Load the page again and retry.',
    offline: 'The image was not added. Check your connection and try again.',
    noName: 'This image has no name that can be used.',
    empty: 'This image is empty.',
    tooLarge: 'This image is too large. The limit is 5 MB.',
    wrongType: 'Use a PNG, JPEG, GIF or WebP image.',
    tooManyToday: 'You added many images today. Please add more tomorrow.',
    noSpace: 'The image was not stored. The free file storage may be full.',
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    emails: 'Email me about',
    events: {
      updates: 'New updates',
      answers: 'Answers to comments, and fixed problems',
      needs: 'What you need from me',
      weekly: 'A summary of the week, on Monday',
    },
    hint: 'You always get the codes to sign in and a copy of each approval.',
    save: 'Save settings',
    saved: 'Settings saved.',
    for: (email: string) => `These settings are for ${email}.`,
  },
  approvals: {
    approve: 'Approve',
    signIn: 'Sign in to approve',
    /** Under the button. It tells people what the button does. */
    asPerson: (name: string) =>
      `You approve as ${name}. Dayline keeps your name, your email address and the time.`,
    done: 'Approved',
    by: (name: string, date: string) => `Approved by ${name}, ${date}`,
    thanks: 'Approved. Thank you.',
  },

  email: {
    replyAbove: 'Write your answer above this line',
    canReply: 'You can answer this email. Your answer shows below the update.',
    footer: (agency: string, project: string) =>
      `You get this email because ${agency} works with you on "${project}".`,
    linkWarning: 'Anyone who has the link in this email can read the project.',
    choose: 'Choose which emails you get:',

    codeSubject: (agency: string) => `Your sign-in code for ${agency}`,
    code: (code: string) =>
      `Your code is ${code}\n\nIt works once, for ten minutes, in the browser where you asked for it.\nIf you did not ask for a code, you can ignore this email.`,

    invitationSubject: (agency: string, company: string) =>
      `${agency} opened a project page for ${company}`,
    invitation: (person: string, agency: string, company: string) =>
      `${person} from ${agency} invites you to the project page of ${company}.\n\nThere you see where each project stands and what comes next, and you can ask questions:`,
    invitationSignIn: (email: string) =>
      `Sign in with this email address: ${email}\nYou get a code by email each time, so you need no password.\n\nIf you did not expect this email, you can ignore it.`,

    update: (person: string, project: string) => `${person} posted an update on "${project}":`,
    updateLink: 'Read it and ask your questions here:',
    updateTextLink: 'Ask your questions here:',
    commentSubject: (project: string, person: string) => `${project}: new comment from ${person}`,
    comment: (person: string, update: string, project: string) =>
      `${person} wrote a comment on "${update}" in "${project}".`,
    commentLink: 'Read it and answer here:',

    requestSubject: (project: string, agency: string) =>
      `${project}: ${agency} needs something from you`,
    request: (agency: string, project: string) => `${agency} needs this from you for "${project}":`,
    requestItem: (title: string, date: string) => `${title} (needed by ${date})`,
    requestLink: 'The full list is here:',
    approvalSubject: (project: string, title: string) => `${project}: please approve "${title}"`,
    approval: (agency: string, project: string) =>
      `${agency} asks for your approval on "${project}":`,
    approvalLink: 'Sign in, and approve it with one click:',
    approvalQuestion: 'Do you have a question first? Answer this email.',
    approvedSubject: (project: string, title: string) => `${project}: "${title}" is approved`,
    approved: (person: string, project: string, time: string) =>
      `${person}, signed in and approved this on "${project}", ${time}:`,
    approvedKeep: 'Please keep this email. It is your copy of the approval.',
    approvedWrong: 'Is this not correct? Answer this email today.',
    approvedRecord: (id: string) => `Record: ${id}`,

    problemFixedSubject: (project: string) => `${project}: a problem is fixed`,
    problemFixed: (person: string, date: string, project: string) =>
      `The problem in "${project}" that ${person} reported (${date}) is fixed.`,
    problemFixedLink: 'See it here. If it is not fixed, click "Still a problem":',
    problemComment: (person: string, project: string) =>
      `${person} wrote a comment on a problem in "${project}".`,

    notAddedFiles:
      'Your answer is on the project page, but the files from your email are not. You can add images here:',
    notAddedFilesSubject: (project: string) => `${project}: your files were not added`,

    summarySubject: (agency: string) => `Your week with ${agency}`,
    summaryNew: 'New since the last summary:',
    summaryQuiet: 'There were no new updates.',
    summaryAnswers: (count: number) => (count === 1 ? '1 new answer' : `${count} new answers`),
    summaryFixed: (count: number) => (count === 1 ? '1 problem fixed' : `${count} problems fixed`),
    summaryNext: (title: string, date: string) => `Next: ${title}, ${date}`,
    summaryWaiting: 'Waiting for you:',
  },
};

/** The same words in another language. A missing one does not pass the type check. */
export type Words = typeof en;
