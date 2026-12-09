# The Tab

A running tab between two friends. Log who owes whom, record payments, and see at a glance who's up.

Poker nights, dinners, rides, concert tickets: instead of settling every little thing on the spot, keep one shared tab and square up when it suits you. Every entry needs both people's OK, so the balance is always something you both agreed to.

<p align="center">
  <img src="docs/screenshot.jpg" alt="The Tab on a phone: the balance card, the new-entry form and the history" width="360">
</p>

- **No build step, no server code.** Plain HTML, CSS and JavaScript. Host it anywhere static (GitHub Pages works great).
- **Installable.** Add it to your home screen for an app-like feel. Light and dark follow your device.
- **Optional sync.** Point it at a free [Supabase](https://supabase.com) project and both phones share the same tab. Without that, it works on a single device.
- **Both people approve.** New entries and deletions count only once the other person OKs them.

## Features

- **Owes / Paid back.** Pick the entry type, tap the names to flip direction, and enter an amount (or tap the quick-add buttons).
- **Tags and notes.** Tag debts (Food, Drinks, Ride, … all configurable) and add an optional note.
- **Payment methods.** Payments record how they were made (Cash, Transfer, … also configurable).
- **Settle up.** Fills in a payment for the full balance in one tap.
- **History.** Grouped by day and filterable by tag or payments. A small rail on each row shows where the balance stood after that entry, and a filter summary tells you, say, who's down overall on Food.
- **Approvals.** Adding an entry is your OK; it counts once the other person approves it on their phone. Deleting an approved entry needs their OK too, and it keeps counting until then.
- **Offline first.** Everything is saved on the phone. Changes made offline sync next time it's online.
- **Invite links.** Set up the second phone in one tap.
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
3. Set your shared passcode (pick something long; this is the only lock on your data):
   ```sql
   insert into tab.config (key_hash)
   values (encode(sha256(convert_to('your-long-passcode', 'UTF8')), 'hex'));
   ```
4. Under **Project Settings → API**, copy the project URL and the **publishable** key (or the legacy `anon` key) into `config.js`. Never use the secret / `service_role` key.

### 3. Deploy

Any static host works. For GitHub Pages: **Settings → Pages → Deploy from a branch → `main` / root**. Or with the GitHub CLI:

```bash
gh api -X POST repos/<you>/the-tab/pages -f "source[branch]=main" -f "source[path]=/"
```

### 4. Set up both phones

Open the site on your phone, enter the passcode in **Settings → Passcode**, and pick whose phone it is. Then use **Settings → Share invite link** to send the other phone a link that sets it up in one tap.

On iPhone, a Home Screen app keeps its own storage separate from Safari, so enter the passcode (or open the invite link) after adding it to the Home Screen.

### 5. Keep the project awake (optional)

Supabase pauses Free projects after about a week without database activity. The included [keep-alive workflow](.github/workflows/keepalive.yml) pings the database every two days. To turn it on, add two repository **variables** (Settings → Secrets and variables → Actions → Variables):

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | Your project URL, e.g. `https://abcdefghijklmnop.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | The same publishable key as in `config.js` |

GitHub turns off scheduled workflows in forks by default, and in any repo after 60 days without activity. Enable it under the **Actions** tab if needed.

## How sync works

The shared tab lives in a `tab` schema that Supabase's Data API doesn't expose. The app reaches it only through one Postgres function, `public.tab_sync(p_key, p_entries)`, which:

1. checks the passcode against the stored hash,
2. merges in the entries the phone sends (new ones are added, approvals and deletions only ever get set, nothing is hard-deleted), and
3. returns every entry.

The app syncs when it opens, when it comes back to the foreground, and a few seconds after each change. The server merges atomically, so both phones saving at once is fine.

**About the key in `config.js`:** the publishable key is meant to be public. On its own it can call only `tab_sync` (which rejects a wrong passcode) and `tab_ping` (which returns `"ok"`). See [SECURITY.md](SECURITY.md) for the full picture.

### Change the passcode

Run this in the SQL editor, then enter the new passcode on both phones:

```sql
update tab.config set key_hash = encode(sha256(convert_to('new-passcode', 'UTF8')), 'hex');
```

### Troubleshooting

- **"Wrong passcode"**: the passcode on this phone doesn't match the database. Re-enter it in Settings.
- **"Offline" when you're online**: the Supabase project may be paused. Resume it from the Supabase dashboard; a failed keep-alive run is usually the first sign.
- **"On this device"**: `config.js` has no Supabase project, so sync is off.

## Project layout

| File | What it is |
| --- | --- |
| `index.html` | The page and its dialogs |
| `app.js` | All app logic: state, rendering, approvals, sync, backups |
| `config.js` | Your settings: Supabase project, names, currency, tags, methods |
| `styles.css` | Styles, light and dark |
| `schema.sql` | Supabase schema and the `tab_sync` / `tab_ping` functions |
| `manifest.webmanifest`, `icon.svg` | Home Screen install |

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
