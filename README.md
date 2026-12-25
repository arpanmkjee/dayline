<p align="center">
  <img src="docs/images/banner.png" width="100%" alt="Dayline. The page your client checks instead of asking for an update. Below the title, a line of days forms the horizon and the sun rises at today.">
</p>

<p align="center">
  <a href="#why-dayline">Why Dayline</a> ·
  <a href="#who-it-is-for">Who it is for</a> ·
  <a href="#what-a-client-sees">What a client sees</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#privacy-and-access">Privacy and access</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

**Dayline is an open source client portal for freelancers and small agencies.** Each client project gets one calm page that shows which day it is on, what changed last and what comes next. You write a short update once, and your client no longer has to ask for it.

> [!IMPORTANT]
> **There is no release yet.** The features on this page are built, and you can [run Dayline on your computer](#run-it-on-your-computer) with demo data. The connection to Linear is not tested with a real workspace yet. The [roadmap](#roadmap) shows what is left. All pictures show the real app with made-up data.

## Why Dayline

A client who cannot see progress has to ask about it. Every answer takes you away from the work, and the same answer ends up in email, chat and calls. Dayline puts it in one place, before the question comes.

| Your client wonders | Dayline shows |
| --- | --- |
| *Where does my project stand?* | Today on the line of days, with the newest update below it |
| *What happens next?* | The next commitment and key date, on the same line |
| *What did we agree?* | The feature list, the documents and the demos |

Many client portals also handle proposals, contracts and invoices. Dayline is small on purpose: it does one job, and your client has one page to learn.

## Who it is for

**For now, Dayline is single tenant: one installation serves one agency.** That agency has one owner, and as many team members, customers and projects as it needs. Another agency installs its own copy, with its own database.

It is made for freelancers and small agencies. As a rough guide, think of up to about 20 active projects at the same time. This number is an estimate, because nobody has done a load test yet. It comes from the free plans, which stop at these limits:

| Limit of the free plans | What it means for you |
| --- | --- |
| [100 emails each day, 3,000 each month](https://resend.com/pricing) | You reach this one first. With 20 projects, one update a day and two people for each project, updates use 40 emails. Comments, invitations, reminders and sign-in codes use the rest |
| [1 GB of files](https://developers.cloudflare.com/kv/platform/limits/) | For example, 200 files of 5 MB. Images in messages count too, but videos do not |
| [100,000 requests each day](https://developers.cloudflare.com/workers/platform/limits/) | Far more than the page views of a small agency |
| [500 MB for the database](https://developers.cloudflare.com/d1/platform/limits/) | Text is small, so this lasts for years |

Dayline is not made for several agencies in one installation, or for public sites with many visitors.

## What a client sees

<p align="center">
  <img src="docs/images/project-page.png" width="100%" alt="The page of a project called Online shop relaunch, on day 14 of 21. A line of 21 days is the horizon of a sunrise, and the sun stands above today. Below it are three cards. The first one says that the client must send the final logo, and the others say what is new and what is next.">
</p>

The **line of days** is the horizon, and the sun stands above today. The first day is night, and the last day is full daylight. One sentence gives the status, such as "On track. Next: Launch, on Tuesday. We need nothing from you." Dayline writes it from the dates and requests of the project, and it never says "On track" when a date is late or not confirmed.

Past days are filled, future days are open, and today is lit. Commitments and key dates sit on the same line, so a client can see where the project stands at a glance.

A project can also be long, or have no end date, such as monthly support. The line then shows this month, with links to the months before and after it. You leave the number of days empty, and there is nothing else to set up.

Three cards answer what clients ask most: What do you need from me? What is new? What is next? When you need something, that card comes first.

The newest update is open, and older ones open with a click. A long project shows the newest five, with one link to the older ones. Clients can ask a question under each one, and the answer stays there instead of getting lost in email.

A part shows only when it has something in it, so a small project has a short page. A longer project can have phases, and your client sees them as a roadmap:

<p align="center">
  <img src="docs/images/roadmap.png" width="100%" alt="The roadmap of a project called Patient portal, in phase 2 of 4. The phase Design is finished. The phase Build is open, with 2 of 5 parts ready. The phases Test with patients and Launch come next, each with a date.">
</p>

## What you see

<table>
  <tr>
    <td width="50%"><img src="docs/images/projects.png" alt="The projects list. Each project card shows a small line of days, the latest update, the next date and what waits for the customer."></td>
    <td width="50%"><img src="docs/images/write-update.png" alt="The form for writing an update. A short note can become a draft, and a preview shows what the customer sees."></td>
  </tr>
  <tr>
    <td><strong>Every project at a glance.</strong> Each card shows the current day, the latest update, the next date and what waits for your client.</td>
    <td><strong>Write it once.</strong> Type a few words, check the draft and publish. Your client gets an email with a link to it.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/finish-page.png" alt="The page of a finished project called Gift card page. It took 20 days of 21 planned days, and 3 of 4 dates were kept."></td>
    <td width="50%"><img src="docs/images/home-page.png" alt="The public home page of a made-up web developer in Lisbon, with a title, a button to write to them and the first project."></td>
  </tr>
  <tr>
    <td><strong>A clear end.</strong> The finish page shows how long the project took and which dates were kept. Then it asks your client for a testimonial.</td>
    <td><strong>A page about you.</strong> Show finished projects, testimonials, services and standard offers to new clients.</td>
  </tr>
</table>

## Features

### Your client follows the project

| Feature | What it does |
| --- | --- |
| **Line of days** | The whole project at a glance, with today lit and key dates marked. A project of more than 60 days, or with no end date, shows one month at a time. You say if a date was done, is late or moved. Nothing turns to "done" on its own |
| **Updates** | Short posts, newest first, with bold text, lists, links and images. YouTube and Loom links play on the page |
| **Scope** | One agreed feature list, with each item planned, in progress or done |
| **Roadmap** | For a longer project. Put the features in phases such as Design and Build, with a planned date if you want one. Dayline finds the current phase from the features, so there is nothing more to update |
| **Documents and demos** | Upload files up to 20 MB, or link to what you already keep elsewhere. PDFs open in the browser |
| **Hours** | For work that your client pays by the hour. Turn it on for a project, and add the hours when you write an update. Your client sees one line, such as "12 of 20 hours used", and a click shows the hours of each update. The hours can count for the full project, or start again each month |
| **No empty parts** | Your client sees a part only when it has something in it. You still see the empty ones, so that you can fill them |
| **Languages** | Each client reads the pages and emails in English, German or Arabic, with the page from right to left for Arabic. What you write stays in your language |

### Your client answers

| Feature | What it does |
| --- | --- |
| **Public link** | Your client opens the project from a link, with no sign-in. It is on for each new project, and you can turn it off |
| **Sign-in by email** | A one-time code to comment, open documents or pay, with no password to forget |
| **What do you need from me?** | A short list of what you need from your client, such as a logo, a text, an approval or a payment that you ask for |
| **Comments** | Questions and answers stay under the update they belong to. Your client can also answer the email, and the text appears as a comment |
| **Approvals** | Your client signs in and approves a demo or a change with one click. A fixed record keeps the name, the email address, the company, the time and the exact text, and both sides get a copy by email |
| **Problems** | Turn it on for a project, and your client can report a problem in a few words, with a picture. Each problem is received, in progress, fixed or not in the scope. They get an email when you fix it, and one click opens it again |
| **Payment** | Paste links from any payment provider: one for the full amount, one for each part, or both, so that your client can choose. Ask for one when it is time to pay, and it moves to the top of the page. You mark each one as paid |
| **Invoice** | Add your invoice to a payment, as a PDF up to 5 MB or as a link. Your client opens it next to the payment button, and it stays there after the payment. Dayline does not make invoices |
| **Emails that your client chooses** | Updates, answers, what you need from them, or one summary each Monday. They change it from the link in any of these emails, with no sign-in |

### You spend less time on it

| Feature | What it does |
| --- | --- |
| **Project types** | Start a project as fixed price, hourly, monthly support or a long project, and the right settings are filled in. Save the settings of a project as a type of your own |
| **Written for you** | Type a short note, or name the GitHub repository or the Linear project. Dayline writes a draft, and you check it before you publish. It reads the titles of new commits and finished issues, and never the code |
| **Email notices** | New people get an invitation. Your client hears about each update and answer, and you hear about each comment and reported problem |
| **Reminders** | You get an email when a project had no update for some days. You choose how many |
| **Team** | One team list for the agency. Each team member sees only the projects that you choose |
| **Archive** | Close a project or a customer without losing it, restore it later, or delete it for good |

### A finished project brings the next one

| Feature | What it does |
| --- | --- |
| **Finish page** | When you mark a project as finished, the page of your client says how long it took, and which dates were kept, moved or late |
| **Testimonials** | The finish page asks each person at your client one time how it was to work with you. They decide if you can publish it with their name and company, only with their first name, or not at all, and they can take it back. You copy the text or save it as a picture. You can propose a shorter text, but only your client can approve it |
| **Picture to share** | One click saves a picture of the line of days, such as "Day 14 of 21". The names of the project and your client are not on it, unless you select them |
| **Your home page** | A public page about you, if you want one: your projects, what clients say, your services, your experience and how to write to you. It shows your time now and the hours when you and the visitor both work. In English, German and Arabic, and your own texts stay as you wrote them |
| **Standard offers** | Fixed packages on your home page, with what is included, the days and a price if you want to show it. A visitor asks about one by email, and cannot order or pay there. A new project can start from an offer, with its days, features and project type filled in |

### If you plan in Linear

This connection is optional, and not tested with a real Linear workspace yet.

| Feature | What it does |
| --- | --- |
| **Phases from Linear** | Name the Linear project, and its milestones become the phases, with a count such as "8 of 12 parts ready" that is read each hour. Your client never sees issue titles, people, comments or priorities |
| **Problems in Linear** | Each reported problem becomes an issue, and its state comes back every hour. When you complete the issue, your client sees "Fixed" and gets the email |

### What is left out

Dayline leaves out chat, task boards, timers, timesheets, hourly rates, making invoices and card processing. A feature belongs on the project page only if it helps a client see where the project stands.

## How it works

```mermaid
flowchart LR
  people(["You and your clients"]) --> app
  subgraph cf["Your Cloudflare account"]
    app["Dayline<br/>Hono on Workers"] --> db[("D1 database")]
  end
  app --> mail["Resend"]
  mail -. "sign-in codes and notices" .-> people
  people -. "answers by email" .-> app
  github["GitHub"] -. "titles of new work" .-> app
  linear["Linear"] <-. "phases and reported problems" .-> app
```

| Part | Choice | Why |
| --- | --- | --- |
| Language | TypeScript | One typed language from database to page |
| Runtime | [Cloudflare Workers](https://developers.cloudflare.com/workers/) | No server to maintain |
| Web framework | [Hono](https://hono.dev/) | Small, and built on web standards |
| Database | [Cloudflare D1](https://developers.cloudflare.com/d1/) | SQL, in the same account as the app |
| Files | [Workers KV](https://developers.cloudflare.com/kv/) | 1 GB free, in the same account as the app |
| Email | [Resend](https://resend.com/) | Sends to your clients from your own domain |
| Answers by email | [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) | Optional, and free |
| Drafts | [Workers AI](https://developers.cloudflare.com/workers-ai/) | Stays in your Cloudflare account. The free part is enough for the drafts of a small agency |

The design target is to run a small agency within the free plans of these services.

<details>
<summary><strong>Data model</strong></summary>

<br>

A client is a company with one or more people. Each project belongs to one company, and a person can be a member of more than one company.

```mermaid
erDiagram
  customers ||--o{ memberships : "has people"
  users ||--o{ memberships : "is a member through"
  customers |o--o{ projects : "owns"
  projects ||--o{ phases : "has parts"
  phases |o--o{ features : "groups"
  projects ||--o{ features : "has scope"
  projects ||--o{ payments : "asks for"
  payments ||--o| invoices : "can have"
  projects ||--o{ milestones : "has dates"
  projects ||--o{ links : "has documents and demos"
  projects ||--o{ files : "has uploaded"
  projects ||--o{ requests : "waits for"
  projects ||--o{ approvals : "asks for"
  projects ||--o{ problems : "has reported"
  problems ||--o{ problem_messages : "has"
  projects ||--o{ testimonials : "ends with"
  users ||--o{ testimonials : "writes"
  projects ||--o| home_projects : "is shown to visitors as"
  projects ||--o{ updates : "has"
  projects ||--o{ images : "shows in messages"
  projects ||--o{ project_team : "is assigned to"
  team_members ||--o{ project_team : "works through"
  users ||--o| team_members : "can be"
  updates ||--o{ comments : "has"
  users ||--o{ login_codes : "signs in with"
  users ||--o{ sessions : "has"
  users ||--o{ personal_links : "answers through"
```

</details>

## Privacy and access

Client work is confidential, so these rules come first:

- **The public link only reads.** It has a random part that nobody can guess, but anyone who gets the link can read the project, with its updates, comments, dates, features and demos. Documents, the payment and its invoice, the hours and reported problems stay behind the sign-in. You can replace the link or turn it off for each project, and the earlier link stops at once. A project that moves to another client gets a new link.
- **Signed-in clients see only their own projects.** Each project belongs to one company. The server checks access on every request, and [automated tests](test/access.test.ts) prove that one client cannot reach another client's project.
- **Clients can comment, approve and report problems, and nothing else.** A comment or a report can contain images, with limits on size and number. Only the agency can change a project.
- **Nobody approves without a sign-in.** Neither the public link nor an email can approve anything, and the agency can never approve for a client. The text cannot change after you ask. The record cannot change either, and it stays when the project or the client is deleted. It shows who approved what and when. It is not a qualified electronic signature, so use a signed contract where the law asks for one.
- **An answer by email needs two things.** Each email has its own secret answer address for one person and one update, and the answer must come from the address of that person. Anything else is sent back. These secrets, and the link to the email settings, open no page of a project.
- **Team members see only their projects.** On these, they write updates, answer comments, and change features, dates and files. Only the owner sees customers, payments and invoices, and only the owner manages the team.
- **Emails say little.** They name the project, the update and the person who wrote, with a link. The text of an update, a comment or a problem is not in them. For each project, you can choose to put the text of updates in the email. The copy of an approval has the full text, because it is the proof.
- **A testimonial belongs to the person who wrote it.** It is private unless they select something else. Only the owner and that person can read it in Dayline, unless the person allows more and the owner selects it for the home page. Nobody at the agency can change its words. When they take it back, it leaves Dayline and the home page at once, and you get an email so that you can remove your own copies.
- **Your home page shows only what you select.** It is off until you turn it on. No client project is on it until you select it and write its public text, and the name of the client stays off until you turn it on for that project. The browser of a visitor calculates the shared working hours, so Dayline never learns where they are.
- **Videos load only after a click.** Until then, the browser of your client does not contact YouTube or Loom. Dayline gets the preview picture itself.
- **Photos lose their hidden data.** A JPEG photo is written again before the upload, so the place where it was taken does not go with it.
- **Drafts leave out private things.** For a draft, the model gets the name of the project, your note and the titles of new commits and finished Linear issues. It runs on Workers AI in your own Cloudflare account. Clients never see a draft.
- **Test settings stay on your computer.** A live site with test or example settings shows no pages until you correct them.
- **No passwords are stored.** Sign-in codes expire quickly, work once and allow few attempts. The database keeps only hashes of codes and session tokens.
- **Nobody can lock a client out.** Limits on sign-in codes count each network on its own, and the database keeps only a hash of the network address.
- **One installation serves one agency.** Your project data stays in your own Cloudflare account. Email goes through your own Resend account. If you connect Linear, the reported problems of that project go there too, with the name of the person who wrote them.

Uploaded files are only for people who sign in and can see the project. Links to documents and demos keep the sharing settings of the place where they are stored.

Did you find a security problem? Please [report it in private](SECURITY.md).

## Roadmap

- [x] Plan the first version
- [x] Approve the clickable design
- [x] Build sign-in, clients, projects and access rules, with tests
- [x] Build the project page: line of days, updates, comments, scope, dates and links
- [x] Add email notices and the payment link
- [x] Add the landing page and a public sample project
- [x] Review security and write the installation guide
- [x] Add the payment status, file uploads and PDF preview
- [x] Add one command that installs and updates Dayline
- [x] Add a team, images and videos, reminders, invitations and the archive
- [x] Let a client pay in full or in parts
- [x] Show the invoice next to each payment
- [x] Add languages, answers by email, approvals, email choices and drafts
- [x] Show the hours of projects that a client pays by the hour
- [x] Support long projects and projects without an end date
- [x] Let clients report problems and see when they are fixed
- [x] Add a finish page and a picture of the line of days to share
- [x] Ask for a testimonial when a project is finished
- [x] Start a project from a type, and hide empty parts from the client
- [x] Show phases as a roadmap, with an optional connection to Linear
- [x] Add a home page for the freelancer, with projects, testimonials, services and standard offers
- [ ] Install it on a real Cloudflare account and make the first release

## Run it on your computer

You need [Node.js](https://nodejs.org/) 22.19 or later. You do not need a Cloudflare account for this.

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run setup   # creates the local database
npm run seed    # adds demo customers and projects, or resets them
npm run dev
```

Open the address that the last command prints. It shows the landing page and a sample project. The demo has a home page of a freelancer too: sign in as the agency and select "Home page" and "Preview". Sign in as the agency with `maya@northlight.example`, or as a client with `lina@fernfold.example`. No email is sent: the code appears in the terminal.

`npm run check` runs the linter, the type check and the tests. `npm run test:browser` clicks through the main steps in Chromium, at desktop and phone size. It needs `npx playwright install chromium` once.

## Install it for your agency

You need a Cloudflare account, and a domain that is verified in Resend for the emails. Then one command does the rest:

```sh
npm ci
npm run deploy
```

It asks for your name, your email address and a few settings, creates the database and the file storage, and puts Dayline online. The database starts empty, unless you ask for demo data. Run the same command again to update. The [installation guide](docs/install.md) explains each step.

## License

Dayline is open source under the [MIT License](LICENSE).

---

<p align="center">
  Built by <strong>8tomic labs</strong>, a one-person software agency.
</p>
