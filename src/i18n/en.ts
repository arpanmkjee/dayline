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
  },
  days: {
    finished: (date: string) => `Finished ${date}`,
    starts: (date: string) => `Starts ${date}`,
    position: (day: number, total: number) => `Day ${day} of ${total}`,
    overtime: (day: number, total: number) => `Day ${day}, planned ${total}`,
    line: 'Line of days',
    today: 'Today',
    day: (day: number) => `Day ${day}`,
    update: 'Update:',
    nothing: 'Nothing is listed for this day.',
  },
  waiting: {
    title: 'Waiting for you',
    neededBy: (date: string) => `Needed by ${date}`,
    received: (date: string) => `Received ${date}`,
    allReceived: 'Already received',
    hint: 'You can answer below an update, or in the way you usually send files.',
  },
  plan: {
    dates: 'Key dates',
    noDates: 'There are no dates yet.',
    kinds: { commitment: 'Commitment', key_date: 'Key date' },
    dateStatus: { planned: 'Planned', done: 'Done', late: 'Late' },
    passed: 'Not confirmed yet',
    movedFrom: (date: string) => `Moved from ${date}`,
    features: 'Features',
    noFeatures: 'There are no features yet.',
    featureStatus: { planned: 'Planned', in_progress: 'In progress', done: 'Done' },
    links: 'Demos and documents',
    demos: 'Demos',
    noDemos: 'There are no demos yet.',
    documents: 'Documents',
    noDocuments: 'There are no documents yet.',
    signInForDocuments: 'Sign in to open the documents',
    download: 'Download',
    newTab: '(opens in a new tab)',
    payment: 'Payment',
    paymentFor: 'Payment for this project',
    paymentStatus: { due: 'Not paid yet', paid: 'Paid' },
    pay: 'Open payment page',
    payAt: (host: string) => `The payment page is on ${host}.`,
    signInForPayment: 'Sign in to see the payment',
  },
  updates: {
    title: 'Updates',
    none: 'There are no updates yet. The first one appears here.',
    by: (name: string) => `by ${name}`,
    comments: 'Comments',
    ask: 'Ask a question or add a comment',
    send: 'Send',
    signIn: 'Sign in to comment',
    playVideo: (provider: string) => `Play video from ${provider}`,
    video: (provider: string) => `Video from ${provider}`,
    enter: 'Enter a comment.',
    tooLong: (max: number) => `Use ${max} characters or fewer.`,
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
    emails: 'Emails about updates',
    each: 'One email for each update and answer',
    weekly: 'One summary each week, on Monday',
    hint: 'When your agency needs something from you, you get an email at once.',
    save: 'Save settings',
    saved: 'Settings saved.',
    for: (email: string) => `These settings are for ${email}.`,
  },
  approvals: {
    title: 'For your approval',
    approve: 'Approve',
    signIn: 'Sign in to approve',
    /** Under the button. It tells people what the button does. */
    asPerson: (name: string) =>
      `You approve as ${name}. Dayline keeps your name, your email address and the time.`,
    notReady: 'Not ready? Ask your question below an update, or answer the email.',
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
    fewer: 'Get one email each week instead:',
    change: 'Change how often you get emails:',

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
    requestLink: 'The complete list "Waiting for you" is here:',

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

    notAddedFiles:
      'Your answer is on the project page, but the files from your email are not. You can add images here:',
    notAddedFilesSubject: (project: string) => `${project}: your files were not added`,

    summarySubject: (agency: string) => `Your week with ${agency}`,
    summaryNew: 'New since the last summary:',
    summaryQuiet: 'There were no new updates.',
    summaryAnswers: (count: number) => (count === 1 ? '1 new answer' : `${count} new answers`),
    summaryNext: (title: string, date: string) => `Next: ${title}, ${date}`,
    summaryWaiting: 'Waiting for you:',
  },
};

/** The same words in another language. A missing one does not pass the type check. */
export type Words = typeof en;
