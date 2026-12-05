# PlayNest development

Use Node.js 24 LTS and npm workspaces. Keep all work on feature branches; never merge automatically. Run `npm run typecheck`, `npm test`, `npm run build` and the browser suite before publishing. The server owns rooms, movement, game clocks and scoring. Never send drawing secrets to guessers. Validate and authorize every socket action. Use procedural original assets. Do not deploy to a VPS without explicit permission. Document unfinished features honestly in ROADMAP.md.
