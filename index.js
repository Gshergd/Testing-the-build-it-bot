(function runtime(adapter,installPackages){
  const load=adapter?.load||require,log=adapter?.log||console
  const {Client,GatewayIntentBits:G}=load('discord.js')
  const flows=installPackages?load('./flows.json'):[]
  const graphs=load('./machines.json')
  const events=graphs.flatMap(c=>c.tracks.flatMap(t=>t.states.flatMap(s=>s.actions.filter(a=>!a.disabled&&a.type==='Set lookout').map(a=>a.event))))
  const extra=[]
  const used=graphs.flatMap(c=>c.tracks.flatMap(t=>t.states.flatMap(s=>s.actions.filter(a=>!a.disabled))))
  if(used.some(a=>a.type==='Get lookout'&&a.lookout==='Direct bot mention'))extra.push(G.GuildMessages)
  if(used.some(a=>a.type==='Ask for input'||a.type==='Get lookout'&&a.lookout==='Incoming message'))extra.push(G.GuildMessages,G.MessageContent)
  if(used.some(a=>a.type==='Server statistic'))extra.push(G.GuildMembers,G.GuildPresences,G.GuildModeration)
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
  let registered=false
  client.once('clientReady',async()=>{
    await client.application.commands.set(custom)
    registered=true
    log.log('Ready as '+client.user.tag)
  })
  if(adapter)return client
  if(!process.env.DISCORD_TOKEN)throw Error('Add DISCORD_TOKEN to .env')
  // Hosts such as Render supply PORT. A standalone worker needs no HTTP listener.
  const port=process.env.PORT?.trim()||(process.env.RENDER_SERVICE_TYPE==='web'?'10000':'')
  if(port){
    if(!/^[0-9]+$/.test(port)||Number(port)<1||Number(port)>65535)throw Error('PORT must be between 1 and 65535')
    const server=load('node:http').createServer((req,res)=>{
      res.setHeader('Cache-Control','no-store')
      if(req.method!=='GET'&&req.method!=='HEAD'){
        res.writeHead(405,{Allow:'GET, HEAD'});res.end();return
      }
      const path=req.url.split('?')[0]
      if(!['/','/health','/healthz'].includes(path)){
        res.writeHead(404);res.end();return
      }
      const ready=registered&&client.isReady()
      res.writeHead(ready?200:503,{'Content-Type':'application/json'})
      res.end(JSON.stringify({ready}))
    })
    server.listen(Number(port),'0.0.0.0',()=>log.log('Health endpoint listening on 0.0.0.0:'+port))
  }
  client.login(process.env.DISCORD_TOKEN)
})()
