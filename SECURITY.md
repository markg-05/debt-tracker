# Security

## How a tab is protected

The Tab is for two people. Each signs in with their own account; the server decides who may do what.

- **Accounts.** You sign in with a one-time code sent to your email (Supabase Auth). There are no passwords to leak or reuse.
- **Seats.** `tab.members` maps each of the two seats to an email. Only a signed-in account with a confirmed email in that table can read or change the tab; anyone else gets nothing. Removing a row takes effect immediately, even for someone who is signed in. With the **Before User Created** hook on (see README.md), other emails can't create an account at all.
- **The server enforces approvals.** `tab_sync` accepts only the changes the caller's seat may make: you add entries as yourself, only the other person approves them, and an approved entry is deleted only when the other person OKs your request. A modified app can't approve its own entries or act as the other person.
- **The publishable key is public.** It ships to every browser in `config.js`. Without a signed-in account it can call only `tab_ping`, which returns `"ok"`, and Supabase's sign-in endpoints. The `tab` schema and its tables are not exposed through the Data API.
- **Signing out clears the phone.** Sign out (Settings) removes the session and the cached tab from that device, and revokes the session on the server.
- **Nothing is hard-deleted.** Deleted entries are kept as tombstones so the deletion reaches both phones.

What it doesn't protect against: someone who can read your email can sign in as you, and anyone with access to the Supabase project (dashboard or secret key) can change anything.

## Reporting a vulnerability

Please report security problems privately through GitHub's [private vulnerability reporting](../../security/advisories/new) rather than in a public issue. Include steps to reproduce and what an attacker could do. You'll get a reply as soon as possible.
