# G2G Helper Bot — Render deployment

This folder is a standalone Node.js/TypeScript Discord bot. It has no Replit-specific imports, workflows, secrets, or workspace configuration.

## Local setup

```bash
npm install
cp .env.example .env
# Put the Discord bot token in .env
npm run build
npm start
```

Node.js 20 or newer is required.

## Render setup

1. Push the contents of this folder to a GitHub repository, or use this folder as the repository root.
2. Create a Render Web Service from that repository.
3. Render can use the included `render.yaml`, or use these commands manually:
   - Build command: `npm ci && npm run build`
   - Start command: `npm start`
   - Health check path: `/healthz`
4. Add `TOKEN` as a Render secret environment variable.
5. Add `GUILD_ID` if commands should be registered only in one server. Leave it empty to register commands in every server the bot can access.
6. In the Discord Developer Portal, enable the **Server Members Intent** because `/massdm` and role checks need member access.
7. Invite the bot with the `bot` and `applications.commands` scopes and permissions for:
   - View Channels
   - Send Messages
   - Embed Links
   - Use Application Commands
   - Manage Roles
   - Send Messages in DMs

The bot registers `/embed`, `/massdm`, and `/footerset` when it connects.

## Commands

- `/embed`: owner/staff role-gated custom embed sender with optional banner, link, button name, and emoji.
- `/massdm`: server-owner-only role-based DM sender.
- `/footerset`: staff role-gated persistent footer text and icon configuration.

`DATA_DIR` stores the footer settings. On Render, use a persistent disk if footer changes must survive redeploys; otherwise the bot falls back to its default footer after a fresh instance.

## Environment variables

See `.env.example`. The only required secret is `TOKEN`. No token or credential is included in this package.