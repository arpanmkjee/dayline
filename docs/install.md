# Install Dayline

This guide puts Dayline on your own Cloudflare account and your own domain. One installation serves one agency. The free plans of Cloudflare and Resend are enough for a small agency.

> [!NOTE]
> Dayline has no release yet. The steps follow the current Cloudflare and Resend documentation, but nobody has tried the complete guide on a new account yet.

## What you need

- [Node.js](https://nodejs.org/) 22.12 or later, and Git
- A [Cloudflare](https://dash.cloudflare.com/sign-up) account, with your domain [active on it](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)
- A [Resend](https://resend.com/signup) account

The examples use `portal.example.com` for Dayline and `updates.example.com` for its emails. Use names on your own domain.

## 1. Let Resend send your emails

1. In Resend, open **Domains** and add `updates.example.com`. A separate name for these emails protects the reputation of your main domain.
2. Add the DNS records that Resend shows. With a domain on Cloudflare, Resend can add them for you. Wait until the domain is verified. This usually takes minutes, but it can take up to 72 hours.
3. Open **API Keys** and create a key with **Sending access** only. Keep it for step 5.

## 2. Get the code

```sh
git clone https://github.com/arpanmkjee/dayline.git
cd dayline
npm ci
npx wrangler login
```

## 3. Create the database and the file storage

```sh
npx wrangler d1 create dayline
```

If you must store the data in the European Union, add `--jurisdiction eu` to this command and to the next one. You cannot change this later. Cloudflare can still keep short-lived copies of uploaded files [in other places](https://developers.cloudflare.com/kv/reference/data-location/).

The command prints a `database_id`. If it offers to change your configuration, answer no. Add the id to the line that is already in `wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "dayline",
    "database_id": "the id from the command",
    "migrations_dir": "migrations"
  }
],
```

Create the storage for uploaded files in the same way:

```sh
npx wrangler kv namespace create FILES
```

Add its id to `wrangler.jsonc` too:

```jsonc
"kv_namespaces": [{ "binding": "FILES", "id": "the id from the command" }],
```

Then create the tables:

```sh
npx wrangler d1 migrations apply DB --remote
```

## 4. Enter your details

Change these lines in `wrangler.jsonc`, and add the `routes` line:

```jsonc
"routes": [{ "pattern": "portal.example.com", "custom_domain": true }],
"vars": {
  "AGENCY_NAME": "Northlight Studio",
  "OWNER_NAME": "Maya Rao",
  "OWNER_EMAIL": "maya@example.com",
  "TIME_ZONE": "Europe/Berlin",
  "EMAIL_MODE": "resend",
  "EMAIL_FROM": "Northlight Studio <hello@updates.example.com>",
  "PUBLIC_PAGES": "off"
},
```

| Setting | Meaning |
| --- | --- |
| `OWNER_EMAIL` | The only address with agency access. Do not add this address as a customer. |
| `TIME_ZONE` | Decides when a new project day starts. Use a [time zone name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones). |
| `EMAIL_MODE` | Keep `resend`. The value `log` prints sign-in codes and is for local work only. |
| `EMAIL_FROM` | The sender. It must use the domain that you verified in step 1. |
| `PUBLIC_PAGES` | `on` shows the page about Dayline and a sample project to everyone. Agencies usually want `off`. |

The name `portal.example.com` must not have a DNS record yet. Cloudflare creates it.

## 5. Put it online

```sh
npx wrangler deploy
```

Nobody can sign in until you add the two secrets. Make the first one with `openssl rand -hex 32`. The commands ask for the values, so they do not stay in your terminal history.

```sh
npx wrangler secret put AUTH_SECRET
npx wrangler secret put RESEND_API_KEY
```

## 6. Check it

1. Open your address and sign in with `OWNER_EMAIL`. The code arrives by email.
2. Add a customer with a second email address of your own, and a project for that customer.
3. Publish an update. The second address gets an email.
4. Sign in with the second address in a private window. You see only that one project.
5. Remove the test customer.

If no code arrives, look at **Emails** in Resend first, and then run `npx wrangler tail` while you ask for a new code.

## Update

Commit your changes to `wrangler.jsonc`, so that Git keeps them. Then, for each update:

```sh
git pull
npm ci
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

## Back up and restore

Cloudflare keeps the history of the database for 7 days on the free plan, and for 30 days on the paid plan. This returns the whole database to an earlier time, and everything after that time is lost:

```sh
npx wrangler d1 time-travel restore dayline --timestamp="2027-01-19T12:00:00+00:00"
```

This does not include uploaded files. Keep your own copies of those.

For a copy of the database, run this regularly. The file contains all your customer data, so store it in a safe place and never in Git:

```sh
npx wrangler d1 export dayline --remote --output=backup.sql
```

## Good to know

- **Email limit:** the free plan of Resend sends 100 emails each day and 3,000 each month. Sign-in codes count too.
- **File limit:** one file can have 20 MB. The free plan of Cloudflare stores 1 GB for your whole account. When it is full, uploads fail until you remove files.
- **Payment status:** you set it yourself. Dayline does not ask the payment provider.
- **New owner:** when you change `OWNER_EMAIL` and deploy, the earlier owner loses access at once.
- **Sign everybody out:** run `npx wrangler d1 execute dayline --remote --command "DELETE FROM sessions"`.
