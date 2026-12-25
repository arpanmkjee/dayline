# Install Dayline

This guide puts Dayline on your own Cloudflare account and your own domain. One installation serves one agency. The free plans of Cloudflare and Resend are enough for a small agency.

> [!NOTE]
> Dayline has no release yet. The steps follow the current Cloudflare and Resend documentation, but nobody has tried the complete guide on a new account yet.

## What you need

- [Node.js](https://nodejs.org/) 22.19 or later, and Git
- A [Cloudflare](https://dash.cloudflare.com/sign-up) account
- A [Resend](https://resend.com/signup) account, and a domain for the emails
- For your own web address: a domain that is [active on Cloudflare](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/). Without one, you get a free `workers.dev` address.

The examples use `portal.example.com` for Dayline and `updates.example.com` for its emails. Use names on your own domain.

## 1. Let Resend send your emails

Dayline has no passwords. You and your customers sign in with a code from an email, so the emails must work first.

1. In Resend, open **Domains** and add `updates.example.com`. A separate name for these emails protects the reputation of your main domain.
2. Add the DNS records that Resend shows. With a domain on Cloudflare, Resend can add them for you. Wait until the domain is verified. This usually takes minutes, but it can take up to 72 hours.
3. Open **API Keys** and create a key with **Sending access** only. The next step asks for it.

## 2. Put it online

```sh
git clone https://github.com/arpanmkjee/dayline.git
cd dayline
npm ci
npm run deploy
```

The command opens Cloudflare in your browser to sign you in, and then asks these questions. It changes nothing before you confirm.

| Question | Meaning |
| --- | --- |
| Name of the app | Its name on Cloudflare. The database gets the same name. |
| Name of your agency, your name | Your customers see both. |
| Your email address | The address of the owner, who sees everything. Do not add this address as a customer. You add team members later, in the app. |
| Address for emails | The sender. It must use the domain that you verified in step 1. |
| Time zone | Decides when a new project day starts. Use a [time zone name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones). |
| Web address | Such as `portal.example.com`. It must not have a DNS record yet, because Cloudflare creates it. |
| Address for answers | Turns answers by email into comments. Type `none` for now, and add it later with [Answers by email](#answers-by-email). |
| Demo data | Adds made-up customers and projects. The answer is no unless you type `y`. |
| API key of Resend | The key from step 1. The terminal does not show it. |
| Linear key | Only for [phases](#phases-from-linear) and [reported problems](#problems-in-linear) in Linear. |
| GitHub token | Only for drafts from private repositories. See [Drafts from GitHub](#drafts-from-github). |
| European Union | Stores the database and the files only there. You cannot change this later. Cloudflare can still keep short-lived copies of uploaded files [in other places](https://developers.cloudflare.com/kv/reference/data-location/). |

Then the command creates the database and the file storage, makes a secret for the sign-in codes, and puts the app online. If it stops in the middle, run it again: it continues with what is already there.

Your answers are in `wrangler.live.json`. Git ignores this file, and it contains no secrets. Keep a copy of it. If you lose it, the command asks again and offers to use the database that it finds.

## 3. Check it

1. Open your address and sign in with your email address. The code arrives by email.
2. Add a customer with a second email address of your own. That address gets an invitation. Then add a project for that customer.
3. Publish an update. The second address gets an email with the public link, which opens the project without a sign-in.
4. Sign in with the second address in a private window. You see only that one project.
5. Open the test customer, and choose **Delete**. This also deletes its project.

If no code arrives, look at **Emails** in Resend first, and then run `npx wrangler tail dayline` while you ask for a new code. If the page says "This site is not ready yet", the same command shows which settings are wrong.

## Update

```sh
git pull
npm ci
npm run deploy
```

It asks nothing, and it keeps your settings, your secrets and your data.

## Change the settings

```sh
npm run deploy -- --edit
```

The current values are the suggestions, so press Enter to keep one. To show the page about Dayline and a sample project to everyone, set `PUBLIC_PAGES` to `on` in `wrangler.live.json` and deploy again. Agencies usually want `off`.

## Turn on your home page

Your installation can also have a public page about you, with your projects, testimonials, services and standard offers. Sign in, open **Home page**, and save at least a title and a contact address. **Preview** shows the page only to you. **Turn on** shows it to everyone at the address of your installation, and clients then find "Client sign-in" at the top. The page about Dayline moves to `/dayline`, if you show it.

## Answers by email

Without this, an answer to an email from Dayline goes to your own inbox. With it, the answer appears as a comment under the update. It is free, but the domain of the address must use the DNS of Cloudflare.

Use a subdomain that has no email yet, such as `answers.example.com`. Email Routing changes the records for incoming email, so do not use a domain where you already get email.

1. In Cloudflare, open your domain, then **Email Routing**. Turn it on, and add the subdomain under **Settings**. Cloudflare adds the DNS records.
2. In the same **Settings**, turn on **Subaddressing**. Each email has its own answer address, such as `reply+1a2b@answers.example.com`, and all of them must arrive.
3. Run `npm run deploy -- --edit`, and type `reply@answers.example.com` when it asks for the address.
4. Publish an update for a test customer, and answer the email. The answer appears on the page.

A person must answer from the address that got the email. If they do not, or if the project is archived, they get the email back with the reason. Files in an answer are not added, and Dayline tells the person.

## Drafts from GitHub

Open **Edit project** and enter the repository, such as `northlight/shop`. Then **Write an update** offers a draft from the titles of the commits since your last update. When a project had no update for some days, the reminder already contains a link to a draft.

A public repository needs nothing else. For private ones, make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) that can only read **Contents** of the repositories you choose. Then run `npm run deploy -- --edit` and paste it when it asks. A token ends after some time, and Dayline then says that it cannot read the repository.

Workers AI writes the drafts. Its free part has a limit for each day, and on the free plan it stops there and costs nothing. Dayline then puts your note and the titles in the form instead. On the paid plan of Workers, use above the free part costs money.

## Phases from Linear

If you plan in [Linear](https://linear.app), Dayline can fill the phases of a project from its milestones. This is optional, and it is off until you add a key.

> [!NOTE]
> This connection has automated tests with made-up answers, but nobody has tested it with a real Linear workspace yet. Compare the first counts with Linear before you show them to a client.

1. In Linear, make a [personal API key](https://linear.app/settings/account/security). Give it only the **Read** permission, or **Read** and **Write** if [reported problems](#problems-in-linear) become issues. Give it only the teams of your client projects. An admin may first have to allow keys for members.
2. Run `npm run deploy -- --edit` and paste the key when it asks.
3. In Dayline, open **Edit project** and paste the address of the project page in Linear.

Each milestone becomes a phase with its name, its target date and a count such as "8 of 12 parts ready". Each issue in the milestone is one part. Issues that are in triage, canceled or duplicates do not count. Dayline reads Linear when you save the project, and then every hour, for up to 20 projects in each hour.

- **Your client sees the names of your milestones**, so write names that they understand. You can also change a name or a date in Dayline, and it then stays, or hide a phase.
- Dayline does not ask Linear for issue titles, people, comments or priorities to make the phases. It reads the titles of finished issues only for the draft of an update, which only you see until you publish it.
- When Linear does not answer, your client keeps the last numbers, and the project page tells you after some hours.
- Without the address, the phases that have features stay as your own, and the others go away.

## Problems in Linear

In a project that names a Linear project, and where your client can report problems, each open report also becomes an issue in Linear. The key then needs the **Write** permission too. Like the phases, this has automated tests only.

- The issue has the text of the report, the name of the person and a link to the report in Dayline. Pictures stay in Dayline.
- Dayline reads the states every hour. An issue that is started shows "In progress" to your client. A completed issue shows "Fixed", and your client gets an email.
- A canceled or duplicate issue changes nothing, because your client needs an answer from you. Write it in Dayline with "Not in the scope".
- "Still a problem" moves the issue back to the first state that is not started.
- Your client sees only what was reported in Dayline. Your other issues, and all comments in Linear, stay in Linear.
- When Linear does not answer, the report is still in Dayline, and Dayline tries again every hour.

## Demo data

The question about demo data comes only at the first installation, and only an empty database gets it. The people in the demo data have addresses that cannot receive email, so Dayline sends them nothing and nobody can sign in as them. To see the page of a customer, add yourself to a demo customer with a second email address.

```sh
npm run deploy -- --remove-demo
```

This removes the demo customers and projects, with everything that you added to them. Your own customers and projects stay.

## Back up and restore

Cloudflare keeps the history of the database for 7 days on the free plan, and for 30 days on the paid plan. This returns the whole database to an earlier time, and everything after that time is lost:

```sh
npx wrangler d1 time-travel restore DB --config wrangler.live.json --timestamp="2027-01-19T12:00:00+00:00"
```

This does not include uploaded files. Keep your own copies of those.

For a copy of the database, run this regularly. The file contains all your customer data, so store it in a safe place and never in Git:

```sh
npx wrangler d1 export DB --remote --config wrangler.live.json --output=backup.sql
```

## Good to know

- **Public link:** each new project has one, and the emails to your customer contain it. Anyone who has the link can read the project. For a confidential project, turn it off on the page of the project before you publish the first update.
- **Email limit:** the free plan of Resend sends 100 emails each day and 3,000 each month. Sign-in codes, invitations, reminders and copies of approvals count too. Customers who choose the weekly summary use fewer.
- **Reminders:** Dayline looks once an hour for projects without a recent update, and writes to you from 9:00 in your time zone. You set the number of days for each project, or turn it off there.
- **Team:** add people under **Team**, and choose their projects. When you remove somebody, they lose access at once.
- **Approvals:** the page **Approval records** keeps every approval, also after you delete the project or the customer. To delete a record for good, for example because a person asks for it, use the database: `DELETE FROM approval_records WHERE id = '...'`.
- **File limit:** one file can have 20 MB. The free plan of Cloudflare stores 1 GB for your whole account. Images in messages count too, with at most 5 MB each. When it is full, uploads fail until you remove files.
- **Payment status:** you set it yourself. Dayline does not ask the payment provider.
- **New owner:** when you change the email address of the owner with `--edit`, the earlier owner loses access at once.
- **Sign everybody out:** run `npx wrangler d1 execute DB --remote --config wrangler.live.json --command "DELETE FROM sessions"`.
