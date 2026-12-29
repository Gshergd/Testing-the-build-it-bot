(function runtime(adapter,installPackages){
  const load=adapter?.load||require,log=adapter?.log||console
  const {Client,GatewayIntentBits:G}=load('discord.js')
  const flows=installPackages?load('./flows.json'):[]
  const graphs=load('./machines.json')
  const events=graphs.flatMap(c=>c.tracks.flatMap(t=>t.states.flatMap(s=>s.actions.filter(a=>!a.disabled&&a.type==='Set lookout').map(a=>a.event))))
  const extra=[]
  if(events.some(e=>e.startsWith('guildMember')||e.startsWith('member')))extra.push(G.GuildMembers)
  if(events.some(e=>e.startsWith('message')))extra.push(G.GuildMessages,G.MessageContent,G.GuildMessageReactions)
  if(events.some(e=>e.startsWith('voice')&&!e.startsWith('voiceChannel')))extra.push(G.GuildVoiceStates)
  if(events.some(e=>e.startsWith('guildBan')))extra.push(G.GuildModeration)
  if(events.some(e=>e.startsWith('invite')||e==='guildMemberAdd'))extra.push(G.GuildInvites)
  if(events.some(e=>/^(emoji|sticker)/.test(e)))extra.push(G.GuildExpressions)
  if(events.some(e=>e.startsWith('guildScheduledEvent')))extra.push(G.GuildScheduledEvents)
  const client=new Client({intents:[G.Guilds,...extra,...(flows.some(p=>p.event)?[G.GuildMembers]:[])]})
  const custom=load("./machine.js")(client,graphs)
  if(installPackages)custom.push(...installPackages(client,flows,load,log))
  client.once('clientReady',async()=>{
    await client.application.commands.set(custom)
    log.log('Ready as '+client.user.tag)
  })
  if(adapter)return client
  if(!process.env.DISCORD_TOKEN)throw Error('Add DISCORD_TOKEN to .env')
  client.login(process.env.DISCORD_TOKEN)
})()
