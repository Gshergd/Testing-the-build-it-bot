# Orbit Bot

A Discord bot with 1 slash command. It connects to the Discord Gateway and runs as a continuous background process.

## Deployment settings

| Setting | Value |
| --- | --- |
| Language | JavaScript (CommonJS) |
| Runtime | Node.js 24 LTS recommended, minimum 22.14 |
| Library | discord.js v14 |
| Working directory | Repository root (`.`) |
| Entry point | `index.js` |
| Build / install command | `npm install --omit=dev` |
| Start command | `npm start` |
| Environment secret | `DISCORD_TOKEN` |

## Slash commands

| Command | Description and inputs | Required permissions | Reply |
| --- | --- | --- | --- |
| `/slap_individual <user>` | `user` · User | Administrator | Public |

Angle brackets mark required inputs. Square brackets mark optional inputs. Select values in Discord’s slash-command picker. Members need all permissions listed for a command. Reply visibility applies to interaction responses. Separate channel posts remain visible to the channel.

## Connect Discord

1. Create a dedicated bot application in the [Discord Developer Portal](https://discord.com/developers/applications). Startup replaces this application’s global command list.
2. The configured events require no privileged gateway intents.
3. Install the bot on your server with the `bot` and `applications.commands` scopes. Grant the permissions needed for the configured actions. For role changes, place the bot’s role above the roles it manages.
4. Set `DISCORD_TOKEN` as a secret on your host. For local use, copy `.env.example` to `.env` and enter the token there. Never commit the token or share a ZIP containing it.

## Run locally

From the folder containing `package.json`, run:

```sh
npm install --omit=dev
npm start
```

Keep the process running. When the log shows `Ready as`, open Discord and type `/` to find the commands.

## Hosting options

Choose a host that keeps a Node.js process online. This bot does not listen on an HTTP port. Run a single instance and enable automatic restarts.

| Host | Cost model | Setup |
| --- | --- | --- |
| [Oracle Cloud Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) | Free within eligible limits | Use an eligible Linux VM and a process manager. Capacity varies and idle instances may be reclaimed. |
| [Google Cloud Compute Engine](https://docs.cloud.google.com/free/docs/free-cloud-features) | Free-tier VM allowance | Choose an eligible e2-micro region. Review disk, network and public IP charges before provisioning. |
| [Render Background Worker](https://render.com/docs/background-workers) | [Paid compute](https://render.com/pricing) | Connect your repo, choose Background Worker, then use the build and start commands above. |
| [Railway](https://docs.railway.com/pricing) | Paid Hobby plan with usage billing | Deploy the GitHub repo as a persistent service. Set the secret and start command, and keep sleeping disabled. |

Check current limits and pricing before deploying. On a VM, install Node.js and use a supervisor such as systemd to restart the bot after reboot.

## Persistent data

Keep `globals.json` on persistent storage in the working directory. Back up these files before redeploying. Ephemeral disks can erase saved configuration. Keep runtime data out of Git.
