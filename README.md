# Glitter and Polish
Nail Salon located in Paoli, Pennsylvania — https://glitterpolishnails.com

## Develop

```bash
npm ci
npm run dev       # http://localhost:5173
npm run check     # link/asset/id checks (no dependencies)
npm run build     # -> dist/
npm run preview   # test the production build
```

## AI agents (Codex, Claude)

- Rules: [AGENTS.md](AGENTS.md) (Claude also reads [CLAUDE.md](CLAUDE.md))
- Context, workflow and task specs: [docs/ai/](docs/ai/TASKS.md)
- Task board: GitHub Project "Glitter & Polish — Website Tasks". First-time setup:
  `gh auth login && gh auth refresh -s project && scripts/setup-github-board.sh`
- Say **"resume tasks under github todos"** to have an agent work through the board.
- Every change arrives as a PR with CI and a live preview. A developer reviews and merges it.

## Cloud Run booking demo

Use `npm run build:demo` and `npm run start:demo` to run the demo locally. Set `SALON_STUDIO_BOOKING_URL` and `SALON_STUDIO_BOOKING_TOKEN` for a local or fictional-data Salon Studio booking service. The demo defaults to `127.0.0.1:8080`. The demo build keeps the contact form disabled and routes booking through the demo server.

Cloud Run builds this branch with the Dockerfile. Set the booking token from Secret Manager. Set `SALON_STUDIO_GOOGLE_AUDIENCE` to the booking preview's Cloud Run service URL and give the demo runtime service account permission to invoke that preview. Keep demo data, credentials, and deployment settings with the development project. Changes for the demo deployment stay on this branch.
