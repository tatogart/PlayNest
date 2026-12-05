# Architecture

`client` serves React and lazily imports the 3D scene only after entering a room. `shared` defines safe wire views. `games` owns deterministic phase/scoring rules and server-only word/question content. `server` hosts Fastify, Socket.IO and SQLite. `assets`, `deploy`, `docs` keep original asset policy, deployment templates and operational notes.

HTTP authentication sets a 256-bit opaque HttpOnly SameSite=Strict cookie. Only SHA-256 token hashes are persisted. Socket.IO validates the cookie on connection and each action; identity is never accepted from an event payload. The `Origin` allowlist applies to HTTP mutations and socket handshakes. All state events are sent through an acknowledged action wrapper with per-event limits and Zod schemas.

One account has one active socket. Reconnecting replaces the prior connection and reattaches to the in-memory room. Disconnect stops movement immediately, transfers ownership to a connected participant and keeps the seat 30 seconds. After grace expiration the participant is removed and game rules handle the departure. Rooms disappear when empty. Kicking removes membership; subsequent actions recheck membership.

The server integrates normalized input every 100 ms at 3.2 units/sec. Input expires after 500 ms. Clients interpolate visible transforms. Collision checks cover outer bounds, sofa and table; this is a small social scene, not a physics engine. WebGL is not required for the drawing/quiz/chat interfaces.

PlayDraw has 2 rotations (max 8 rounds). Only the drawer receives the secret. Successful guesses are never broadcast as chat. A correct guess earns 100 plus remaining seconds, and the drawer earns 40; when everyone guesses the round ends after 2.5 seconds. Drawers rotate on the server. Quiz takes 5 shuffled questions (or fewer if the custom set has only 3–4), one answer per user and 100 plus 5×remaining seconds for a correct answer. Everyone answering shortens the remaining round to 2 seconds. Scores are committed once in a SQLite transaction. Owner returns the room from results to the house.

Only completed game results, users, settings, sessions, friendships, blocks, reports and DMs persist. Draw strokes, positions, room chat, membership and active game clocks do not survive restart. Browser clients receive personalized state (secret words removed), and position-only messages at 10 Hz. Strokes travel incrementally; full snapshots resynchronize on state changes/reconnect.

Limits: 20 rooms / 80 occupied seats by default, configurable; 8 players per room; 60 recent room messages; 400 characters per message; 16 KB socket payloads; 32 KB HTTP body; bounded canvas strokes/points; 100 relationship rows per account. Authentication endpoints have tighter IP request limits and scrypt uses Node's worker pool. Production should start with conservative lower capacity until a VPS load test establishes headroom.
