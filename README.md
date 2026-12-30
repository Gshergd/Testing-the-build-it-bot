# The Secretary™ Build it

A Discord bot with 3 slash commands. It connects to the Discord Gateway and runs as a continuous background process.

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
| `/about` | Learn more about The Secretary™  bot. | Everyone | Public |
| `/ping` | Check the bot's latency and response times. | Everyone | Public |
| `/act <option>` | Perform an action on yourself with a GIF.<br>`option` · String — Choose an action | Everyone | Public |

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

## Deploy on Render

1. Connect the bot repository and choose a Web Service with the Node runtime or a paid Background Worker. Leave the root directory blank when package.json is at the repository root.
2. Set the build command to `npm install --omit=dev`, start command to `npm start`, and add `DISCORD_TOKEN` as a secret.
3. For a [Web Service](https://render.com/docs/web-services#port-binding), leave `PORT` at its platform default and set Health Check Path to `/health`. A Background Worker needs no health check.
4. Deploy and look for `Ready as` in the logs. On a web service, GET or HEAD requests to `/`, `/health` and `/healthz` return 200 after Discord connects and commands register, or 503 while unavailable.

A [free Render web service](https://render.com/docs/free#spinning-down-on-idle) can sleep after 15 minutes without inbound traffic. Discord commands do not wake a sleeping bot. Choose always-on compute for continuous availability.

## Hosting options

Choose a host that keeps a Node.js process online. On web services the bot listens on `0.0.0.0` using the host-provided `PORT`. On workers and local machines without `PORT`, the bot runs without an HTTP server. Run a single instance and enable automatic restarts.

| Host | Cost model | Setup |
| --- | --- | --- |
| [Oracle Cloud Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) | Free within eligible limits | Use an eligible Linux VM and a process manager. Capacity varies and idle instances may be reclaimed. |
| [Google Cloud Compute Engine](https://docs.cloud.google.com/free/docs/free-cloud-features) | Free-tier VM allowance | Choose an eligible e2-micro region. Review disk, network and public IP charges before provisioning. |
| [Render Background Worker](https://render.com/docs/background-workers) | [Paid compute](https://render.com/pricing) | Connect your repo, choose Background Worker, then use the build and start commands above. |
| [Railway](https://docs.railway.com/pricing) | Paid Hobby plan with usage billing | Deploy the GitHub repo as a persistent service. Set the secret and start command, and keep sleeping disabled. |

Check current limits and pricing before deploying. On a VM, install Node.js and use a supervisor such as systemd to restart the bot after reboot.

## Storage and restarts

No database or database credentials are required. Server settings (including welcome channels and greetings), records, panel bindings and schedules stay in memory while the process runs. Use one running instance.

By default the bot also writes local JSON snapshots. Set BOT_STORAGE=memory to disable file reads and writes. If a snapshot cannot be read or saved, the bot logs a warning and keeps using memory for that file. An unreadable file is left untouched. Memory-only changes disappear on restart.

Keep `globals.json` on persistent storage in the working directory. Back up these files before redeploying. Ephemeral disks can erase saved configuration. Keep runtime data out of Git.
