# mFilterIt ABM Agent

The app lives in this `app/` folder: an Express server (`server.ts`) with a React + Vite front end (`src/`).

- **Database:** MySQL only (settings `MYSQL_URL`, or `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`).
- **Files:** Google Drive (connect it in Settings → Integrations).
- Secrets go in `app/.env` locally or in the hosting settings. Never commit them.

## Run it (from the repository root)

```
npm install               # first time on a computer only
npm run dev               # every time: open port 3000
```

`npm run dev` is the only command you need. It:
- gets the latest main from GitHub (your own edits are kept with `git stash`, never deleted),
- installs packages only when they changed and clears Vite's cache after an update,
- starts MySQL if it can (otherwise it tells you to run `sudo service mysql start`),
- stops the old copy of the app, then starts the new one,
- keeps checking GitHub every minute and, when main changes, updates and restarts by itself.

An open page reloads itself, or shows a yellow "A new version of the app is ready" bar with a button.
The version is shown under the logo at the top left. To turn off automatic updates: `ABM_NO_AUTO_UPDATE=1 npm run dev`.

## Checks

```
cd app
npx tsc --noEmit
npm run build
npm test                  # the MySQL test needs the MYSQL_* settings
```

## Cold emails (how each email is written)

- **Different email per job title.** CEO, CMO, CFO, CTO, CISO, risk/fraud, payments, growth, ecommerce, digital, product and COO each get their own angle and ask. The LinkedIn headline and the company About are used for the first line.
- **Short.** "Hi First," then paragraphs of at most 2 sentences (about two lines), 60 to 110 words.
- **Paragraph 1** quotes one number for the pitched product from the product numbers list.
- **Paragraph 2**, for a bank or other BFSI prospect, names one live client (company name only, a bank first, never the prospect itself).
- **Links.** One solution link and one button (default "Contact us" page), both with UTM tags and shortened with TinyURL. Change the button per campaign with a prompt in AI ABM Manager, or per email in the editor.
- **Lists.** Knowledge Base → "Email numbers and live clients". Both lists are stored in MySQL (`abm_email_data_points`, `abm_live_clients`). Upload a new .xlsx/.csv there to replace one.
- **Change a campaign with a prompt.** AI ABM Manager → open a campaign → "Change this campaign with a prompt" (button text/link, writing style, products, countries and other plan fields). Unsent emails get a new button at once; "Rewrite them now" rewrites them for style or product changes.
- Writing rules are distilled from the humanizer (github.com/blader/humanizer) and cold-email (github.com/borghei/Claude-Skills) skills, both MIT.

## Banner and logo in every email

- **Banner.** Every email gets its own 600 × 200 px banner in the brand colours (purple → magenta gradient, yellow accent): the email's title, a small vector for the product on the right, and the white mFilterIt logo. It sits at the top of the email and is kept in the Image Library (folder "Banners (automatic)"). A banner picked for the campaign in Email Designer is used instead.
- **Logo.** When an email is sent from Outlook, the logo and banner are put inside the email (inline pictures), so they show even when the app runs on a private address (Codespaces, localhost) and without "Download pictures" in Outlook.

## Mail Chain (ABM Workflow → Mail Chain)

AI ABM Manager campaigns send up to 3 emails per person, each written for the person's job title in the same style as email 1:

1. **Email 1**: the first email (one OK on the email brief, then sent).
2. **Email 2**, 3 days later. Opened email 1 → goes deeper: how the product works (from the deck), a case study and the presentation link. Not opened → pitches the product again with a new problem statement and a new number.
3. **Email 3**, 3 days after email 2, same rule based on email 2.

Opens come from the app's Outlook open tracking (security-scanner opens are not counted). The chain stops when the person replies, bounces or unsubscribes. Follow-ups are checked every 10 minutes and use the OK given on email 1 (turn "Send follow-ups by themselves" off to approve each one). Case studies and decks come from Knowledge Base: import your Google Drive folder there, or upload the files (put "case study" in a case study's file name).
