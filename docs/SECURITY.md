# Security and moderation

Production refuses a non-HTTPS PUBLIC_ORIGIN and uses Secure, HttpOnly, SameSite=Strict cookies. Nginx terminates TLS. Keep one exact allowed browser origin. Never add wildcard origins or log cookies/passwords. The app deliberately does not trust incoming proxy headers by default; configure a known Nginx loopback proxy explicitly if real-IP limits are required. Without that configuration, Nginx requests share one conservative IP rate bucket.

Passwords use asynchronous scrypt with a random 128-bit salt and 64-byte derived key, timing-safe comparison and a dummy hash for missing users. Account names are Unicode letters/numbers/underscore/hyphen only, normalized to lowercase for uniqueness. Database queries use placeholders; React renders all messages as text. No raw HTML, third-party user URLs or media embeds are allowed. Secure deployment sets CSP, HSTS, nosniff, frame and feature restrictions.

Authorization is evaluated for every room/game/socket event. Movement accepts bounded input, never another player's coordinates. Scores and deadlines are server-owned. Quiz answer indexes and Draw words are omitted from unauthorized snapshots. A session is looked up on every action; revocation disconnects its live socket. There is no password reset workflow yet.

Blocks prevent either direction of friends/DM and co-membership. A non-owner blocking someone leaves the room; the owner blocking someone removes the target. Reporting stores reporter, target, reason and timestamp. Operators must review reports manually using a local trusted SQLite client against the DB. Do not expose the database file, health resource metrics or a database viewer through the public web root. An operator can revoke a reported account's sessions with a parameterized local SQLite operation; automated bans/admin roles are not yet implemented. Report text is private operational data, not application logs.

DMs are removed after 90 days by hourly cleanup. Session records expire after 30 days and are cleaned hourly. History, guest accounts and report retention need an explicit release policy. Back up the DB using SQLite's online backup API (or stop the service before copying); copying only the `.db` while WAL is active is unsafe.

No voice/media chat is enabled. No real names, birth dates, passport data or payments are requested. Restrict server filesystem access and keep dependencies current with `npm audit`; do not commit runtime databases or `.env`.
