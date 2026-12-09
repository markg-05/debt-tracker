# Security

## How a tab is protected

The Tab is meant for two people who trust each other with a shared passcode. It is not a multi-user service with accounts.

- **The publishable key is public.** It ships to every browser in `config.js`. By itself it can call only two functions: `tab_sync`, which rejects any request without the right passcode, and `tab_ping`, which returns `"ok"`. The `tab` schema and its tables are not exposed through the Data API.
- **The passcode is the lock.** Anyone with the passcode can read and add to the tab. The database stores only its SHA-256 hash. Use a long passcode, since the publishable key lets anyone try guesses against `tab_sync`.
- **Invite links carry the passcode** in the URL fragment (`#join=…`), which browsers don't send to the server. The app removes it from the address bar right after reading it. Still, treat an invite link like the passcode itself.
- **Approvals are a fairness feature, not access control.** Both phones hold the same passcode, so the server can't tell them apart. The approval flow keeps honest people in sync; it doesn't stop someone with the passcode from writing directly to `tab_sync`.
- **Nothing is hard-deleted.** Deleted entries are kept as tombstones so the deletion reaches both phones.

If you need real per-person authentication, that would be a substantial change (Supabase Auth plus row-level security), and a welcome discussion in an issue.

## Reporting a vulnerability

Please report security problems privately through GitHub's [private vulnerability reporting](../../security/advisories/new) rather than in a public issue. Include steps to reproduce and what an attacker could do. You'll get a reply as soon as possible.
