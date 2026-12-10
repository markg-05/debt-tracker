# The Tab

A running tab between two friends. Log who owes whom, record payments, and see at a glance who's up.

Poker nights, dinners, rides, concert tickets: instead of settling every little thing on the spot, keep one shared tab and square up when it suits you. Every entry needs both people's OK, so the balance is always something you both agreed to.

<p align="center">
  <img src="docs/screenshot.jpg" alt="The Tab on a phone: the balance card, the new-entry form and the history" width="360">
</p>

- **No build step, no server code.** Plain HTML, CSS and JavaScript. Host it anywhere static (GitHub Pages works great).
- **Installable.** Add it to your home screen for an app-like feel. Light and dark follow your device.
- **Optional sync.** Point it at a free [Supabase](https://supabase.com) project and both phones share the same tab. Without that, it works on a single device.
- **Email sign-in.** You each sign in with a one-time code sent to your email. No passwords, and only the two people you list can get in.
- **Both people approve.** New entries and deletions count only once the other person OKs them, and the server enforces it.

## Features

- **Owes / Paid back.** Pick the entry type, tap the names to flip direction, and enter an amount (or tap the quick-add buttons).
- **Tags and notes.** Tag debts (Food, Drinks, Ride, … all configurable) and add an optional note.
- **Payment methods.** Payments record how they were made (Cash, Transfer, … also configurable).
- **Settle up.** Fills in a payment for the full balance in one tap.
- **History.** Grouped by day and filterable by tag or payments. A small rail on each row shows where the balance stood after that entry, and a filter summary tells you, say, who's down overall on Food.
- **Approvals.** Adding an entry is your OK; it counts once the other person approves it on their phone. Deleting an approved entry needs their OK too, and it keeps counting until then.
- **Offline first.** Everything is saved on the phone. Changes made offline sync next time it's online.
- **Accounts.** Each person has their own sign-in, so the tab always knows who added or approved what. Sign out from Settings to remove the tab from a phone.
- **Backups.** Export to and merge from a `.json` file.

## Quick start

Try it on one device, no setup:

```bash
git clone https://github.com/<you>/the-tab.git
cd the-tab
python3 -m http.server 8080
```

Open <http://localhost:8080>. With no Supabase project in `config.js`, the app runs in **single-device mode**: entries count right away and nothing leaves the browser.

## Set up your own tab

### 1. Fork and configure

Fork this repo and edit [`config.js`](config.js): your names, currency, tags and payment methods.

```js
window.TAB_CONFIG = {
  supabaseUrl: '',             // filled in at step 2
  supabaseKey: '',
  names: { a: 'Alex', b: 'Sam' },
  currency: 'EUR',
  locale: 'de-DE',
  tags: [ /* … */ ],
  methods: [ /* … */ ],
  bumps: [5, 10, 20, 50, 100],
};
```

Tag and method icons come from a small built-in set, listed in `config.js`. Changing tags later is safe: old entries keep their tag id and show it as-is.

### 2. Create the database (for sync between two phones)

1. Create a project at [supabase.com](https://supabase.com). The Free plan is plenty.
2. Open the **SQL editor** and run [`schema.sql`](schema.sql).
3. Give each of you a seat, using the emails you'll sign in with (`a` is the first name in `config.js`, `b` the second):
   ```sql
   insert into tab.members (seat, email)
   values ('a', 'you@example.com'), ('b', 'friend@example.com');
   ```
4. Under **Project Settings → API**, copy the project URL and the **publishable** key (or the legacy `anon` key) into `config.js`. Never use the secret / `service_role` key.

### 3. Set up sign-in

The app signs you in with a code sent by email, so Supabase has to send codes rather than links, and be able to email both of you.

1. **Send a code.** In **Authentication → Emails → Templates**, edit both **Confirm sign up** (used the first time someone signs in) and **Magic link** so they show `{{ .Token }}`, for example:
   ```html
   <h2>Your sign-in code</h2>
   <p>Enter this code in The Tab to sign in:</p>
   <p style="font-size:28px;font-weight:600;letter-spacing:4px">{{ .Token }}</p>
   <p>It expires in an hour. If you didn't ask for it, you can ignore this email.</p>
   ```
2. **Email both of you.** Supabase's built-in email only reaches members of your Supabase organization, a couple of times an hour. Set up custom SMTP under **Authentication → Emails → SMTP Settings**; [Resend](https://resend.com/docs/send-with-supabase-smtp)'s free plan works.
3. **Only let the two of you sign up (recommended).** In **Authentication → Auth Hooks**, add a **Before User Created** hook of type **Postgres**, schema `tab`, function `allow_signup`. Then only emails in `tab.members` can create an account. Without it, anyone can create an account, but it can't see or change the tab.

The Site URL and redirect settings don't matter: nothing in the app uses links.

### 4. Deploy

Any static host works. For GitHub Pages: **Settings → Pages → Deploy from a branch → `main` / root**. Or with the GitHub CLI:

```bash
gh api -X POST repos/<you>/the-tab/pages -f "source[branch]=main" -f "source[path]=/"
```

### 5. Sign in on both phones

Open the site, enter your email, and type in the code you get. Each of you does this once per phone; your seat comes with your account, so there's nothing else to set up. **Settings → Share link to the app** sends the other person the address.

On iPhone, a Home Screen app keeps its own storage separate from Safari, so sign in again after adding it to the Home Screen. If the app reloads while you're fetching the code from Mail, it comes back to the code step.

### 6. Keep the project awake (optional)

Supabase pauses Free projects after about a week without database activity. The included [keep-alive workflow](.github/workflows/keepalive.yml) pings the database every two days. To turn it on, add two repository **variables** (Settings → Secrets and variables → Actions → Variables):

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | Your project URL, e.g. `https://abcdefghijklmnop.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | The same publishable key as in `config.js` |

GitHub turns off scheduled workflows in forks by default, and in any repo after 60 days without activity. Enable it under the **Actions** tab if needed.

## How sync works

The shared tab lives in a `tab` schema that Supabase's Data API doesn't expose. The app reaches it only through one Postgres function, `public.tab_sync(p_entries)`, which:

1. checks that the caller is signed in and holds a seat (`tab.members`),
2. merges in the entries the phone sends, accepting only the changes that seat may make: you add entries as yourself, only the other person approves them, and an approved entry is deleted only when the other person OKs your request, and
3. returns every entry, plus the caller's seat.

The app syncs when it opens, when it comes back to the foreground, and a few seconds after each change. The server merges atomically, so both phones saving at once is fine. If the server turns a change down (say, you deleted an entry offline that the other person had already approved), the phone takes the server's version back.

**About the key in `config.js`:** the publishable key is meant to be public. Without a signed-in account it can call only `tab_ping` (which returns `"ok"`) and Supabase's sign-in endpoints. See [SECURITY.md](SECURITY.md) for the full picture.

### Manage who's on the tab

Seats live in `tab.members`. Run these in the SQL editor:

```sql
-- change the email for a seat (takes effect on the next sync)
update tab.members set email = 'new@example.com' where seat = 'b';

-- take someone off the tab: they lose access at once, even if signed in
delete from tab.members where seat = 'b';
```

To also end their sessions, delete or ban the user under **Authentication → Users**.

### Upgrading from the passcode version

Older copies of The Tab were locked with a shared passcode. To switch an existing project to accounts without losing entries, run [`migrations/001-accounts.sql`](migrations/001-accounts.sql) in the SQL editor, add both of you to `tab.members`, do step 3 above, and deploy this version of the app at the same time. The passcode stops working as soon as the migration runs.

### Troubleshooting

- **"That email isn't on the tab"**: the email isn't in `tab.members` (with the sign-up hook on), or has a typo.
- **"The tab can't send email to this address yet"**: custom SMTP isn't set up, so Supabase only emails members of your organization.
- **No code arrives, or the email has a link instead**: check spam, and that both templates show `{{ .Token }}`.
- **"Almost there" / "No access"**: you're signed in, but your email isn't in `tab.members`.
- **"Offline" when you're online**: the Supabase project may be paused. Resume it from the Supabase dashboard; a failed keep-alive run is usually the first sign.
- **"On this device"**: `config.js` has no Supabase project, so sync is off.

## Project layout

| File | What it is |
| --- | --- |
| `index.html` | The page and its dialogs |
| `app.js` | All app logic: state, rendering, approvals, sign-in, sync, backups |
| `config.js` | Your settings: Supabase project, names, currency, tags, methods |
| `styles.css` | Styles, light and dark |
| `schema.sql` | Supabase schema, the `tab_sync` / `tab_ping` functions and the sign-up hook |
| `migrations/` | Upgrades for projects set up with an older `schema.sql` |
| `manifest.webmanifest`, `icon.svg` | Home Screen install |

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
