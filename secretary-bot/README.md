# Orbit Bot

Preserve globals.json between runs. For member lookouts turn on Server Members Intent. For message lookouts turn on Message Content Intent. Invite attribution needs Manage Server and is approximate. Unknown inviters may occur. Deleted messages and reactions depend on cache. Use a dedicated Discord application. Startup replaces its global slash commands. Invite with bot and applications.commands scopes. Enable Server Members Intent for member events. Give only permissions needed for your actions (send messages, embed links, add reactions, manage roles or specific moderation permissions). Put the bot role above roles it manages. Only auto-assign safe roles.

Install Node 24 LTS. If .env is absent, copy .env.example to .env and set DISCORD_TOKEN. Run npm install then npm start in this directory. Keep this process running on your own machine or host. Preserve settings.json for server-specific destinations. Never share .env.

- /setup-welcome — Welcome setup (overrides the default channel or role)
- /setup-goodbye — Goodbye setup (overrides the default channel or role)
- /setup-role — Auto Role setup (overrides the default channel or role)
- /kick — Kick
- /ban — Ban
- /timeout — Timeout
- /clear — Clear Messages
- /hello — Custom Command