# Security

Please do not open a public issue for a security problem.

Use **Report a vulnerability** on the [Security page](https://github.com/arpanmkjee/dayline/security) of this repository. Only the maintainer can read the report. Tell us what you did, what happened, and what somebody could reach with it.

Fixes go into the `main` branch, and only the newest version gets them.

## What Dayline protects

- A customer can read only the projects of their own companies, and can only add comments and problem reports, with images.
- Only the address in `OWNER_EMAIL` has access to everything: all projects, the customers, the payments and the team.
- A team member can read and change only the projects that the owner assigns to them. They cannot open the customer list, or see payments.
- The people of an archived customer cannot sign in.
- Images are accepted only as PNG, JPEG, GIF or WebP, by their contents and not by their name. Only people who can see the project can open them.
- Sign-in codes and session tokens are stored only as hashes.

## What it depends on

- The person who installs Dayline controls the Cloudflare and Resend accounts. Protect both with two-factor authentication.
- Whoever can read a person's email can sign in as that person.
- `EMAIL_MODE="log"` prints sign-in codes. It is for your own computer only.
