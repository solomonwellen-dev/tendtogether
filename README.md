# TendTogether

One shared list of rides, errands, medicines and notes for a family caring for a parent.

## Run it
Needs Node 22+ and Postgres 14+.
1. `npm install`
2. Copy `.env.example` to `.env`, set `DATABASE_URL`, then run `npm run alert-keys` and paste in both keys. Set `VAPID_CONTACT` to a real `mailto:` address you own.
3. `npm run db:migrate`, then `npm run dev` and open http://localhost:3000

## Put it online
Any host that runs Node and Postgres. Set the variables in `.env.example`, with `APP_URL` as the public `https://` address, then
`npm run build`, `npm start` (which also sets up the database). Notes:
- Keep the server running all the time. It checks for unclaimed tasks once a minute, so hosts that sleep will miss alerts.
- Phone alerts need `https`. On iPhone and iPad, people must first add the site to their Home Screen.
- Keep the same alert keys forever. Changing them turns alerts off on every phone.
- Rate limits read the last address in `X-Forwarded-For`, so run it behind the host's proxy.
- Turn on database backups.

## Payments (Stripe test mode)
While the Stripe keys are blank, nobody is asked to pay and no trial runs. Once a test key is set, every circle (existing ones too) gets 30 free
days from the next time it is opened, then costs $8 a month (`TRIAL_DAYS` and `PRICE_CENTS` in `lib/util.ts`). When a trial ends, the family can still see
everything, check off medicines and finish claimed tasks. Adding, claiming and inviting are paused until someone pays. Point a webhook at `/api/stripe/webhook` for `checkout.session.completed`,
`customer.subscription.updated` and `customer.subscription.deleted`, and turn on the customer portal. Live keys are refused by `lib/stripe.ts`.

## Password reset emails
Make a [Resend](https://resend.com) account, verify a domain you own there, and set `RESEND_API_KEY` and `EMAIL_FROM`
(for example `TendTogether <hello@yourdomain.com>`). The "Forgot your password?" link appears once both are set.

## iPhone app
`mobile/` holds the App Store app. `mobile/STORE.md` lists what's left to do and the text for the listing.

## Stats
Set `STATS_PASSWORD` and open `/stats`: who is on now, visitors, sign-ups and return visits, as totals only.

## Reports
People can report notes and each other. `npm run reports` lists what's waiting and shows how to remove a note or lock someone out. The terms promise a review within 24 hours.

## Looking after it
- `npm run reset-password -- person@example.com`: new password for someone locked out
- **Nightly backups** run inside the app once the `BACKUP_` values are set: one locked copy a day, soon after 09:00 UTC, kept for 14 days. Each is read back after saving. `/stats` shows when the last one was made.
  `npm run backups` lists them, `npm run backups -- check` opens the newest and counts what's inside, and `npm run backups -- restore <name>` puts one into a new, empty database.
  Keep a copy of `BACKUP_KEY` somewhere safe: nothing can open a backup without it. After a restore, delete again any account or circle erased since that backup was made. Logins aren't saved, so everyone logs in again.
- `npm run metrics`: signups, circles with two or more people, people back after 7 days, paying circles
- `npm test`: alert timing. `npm run build && npm run test:e2e`: whole-family flows in a browser. Both wipe databases whose names end in `_test`.

## Before inviting people you don't know
It stores health details, so have a privacy policy and get advice on the rules where you operate. Email verification
is not built.
