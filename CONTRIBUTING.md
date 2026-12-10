# Contributing

Thanks for helping out. The Tab is deliberately small: one page, no framework, no build step. Changes that keep it that way are the easiest to merge.

## Running it locally

```bash
python3 -m http.server 8080
```

Open <http://localhost:8080>. Any static file server works.

- With `config.js` left empty, the app runs in single-device mode, which covers most UI work.
- To work on sync, create a throwaway Supabase project (or a local one with `supabase start`), run `schema.sql`, add yourself to `tab.members`, and put its URL and publishable key in `config.js`. Don't commit your own project's values in a pull request.
- To test approvals, open the app in two browser profiles (or a normal and a private window): each one keeps its own "whose phone is this".

## Guidelines

- **Keep it dependency-free.** No npm packages, bundlers or frameworks in the app itself.
- **Keep data compatible.** Entries are synced and exported as JSON. If you change their shape, older backups and the other phone (which may be on an older version) still need to work. Schema changes go in `schema.sql` as statements that also upgrade an existing database.
- **Mind the approval model.** Anything that changes the balance should need both people's OK.
- **Check both themes and a narrow screen.** The app is used mostly on phones, in light and dark mode.
- **Run the checks** before opening a pull request:
  ```bash
  node --check config.js && node --check app.js
  ```

## Reporting bugs and ideas

Open an issue using one of the templates. For security problems, see [SECURITY.md](SECURITY.md) instead of opening a public issue.
