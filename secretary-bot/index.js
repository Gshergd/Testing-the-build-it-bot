(function runtime(adapter){
  const load=adapter?.load||require,log=adapter?.log||console
  const {Client,GatewayIntentBits:G,PermissionFlagsBits:F,ChannelType,SlashCommandBuilder}=load('discord.js')
  const fs=load('node:fs')
  const flows=load('./flows.json')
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
  const state=fs.existsSync('settings.json')?JSON.parse(fs.readFileSync('settings.json','utf8')):{}
  function commands(p){
    const c=new SlashCommandBuilder().setName(p.cmd).setDescription(p.event?'Set up '+p.name:p.action).setDMPermission(false)
    if(p.permission)c.setDefaultMemberPermissions(F[p.permission])
    const required=(name,desc)=>o=>o.setName(name).setDescription(desc).setRequired(true)
    if(p.event){
      if(p.key==='auto-role')c.addRoleOption(required('role','Role for new members'))
      else c.addChannelOption(o=>required('channel','Destination')(o).addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement))
    }else if(['kick','ban','timeout'].includes(p.key)){
      c.addUserOption(required('member','Target member'))
      if(p.key==='timeout')c.addIntegerOption(o=>required('minutes','Timeout duration')(o).setMinValue(1).setMaxValue(40320))
      c.addStringOption(o=>o.setName('reason').setDescription('Reason'))
    }else if(p.key==='clear-messages')c.addIntegerOption(o=>required('amount','Messages to delete')(o).setMinValue(1).setMaxValue(100))
    else if(p.key==='poll')c.addStringOption(o=>required('question','Question')(o).setMaxLength(1900))
    return c
  }
  async function execute(p,guild,member,i){
    const user=member?.user||i?.user
    const format=s=>s.replace(/\{(username|user|server|count)\}/g,(_,k)=>({user:'<@'+user.id+'>',username:user.username,server:guild.name,count:guild.memberCount})[k]).slice(0,2000)
    const payload=s=>({...p.embed?{embeds:[{description:format(s),title:p.title||undefined,color:parseInt((p.color||'#f2eb16').slice(1),16)}]}:{content:format(s)},allowedMentions:{users:[user.id]}})
    const find=(cache,t)=>cache.get(t)||cache.find(x=>x.name===t)
    const send=(target,s)=>find(guild.channels.cache,target).send(payload(s))
    const role=async t=>{
      const r=find(guild.roles.cache,t)
      if(!r?.editable||r.permissions.has(F.Administrator))throw Error('Invalid role')
      await member.roles.add(r)
    }
    const run=load('./packages/'+p.key+'.js')
    await run({i,member,p,payload,send,role,reason:i?.options.getString('reason')||'Moderator action'})
    for(const step of p.extras){
      if(step.kind==='role')await role(step.target)
      else if(step.kind==='dm')await user.send(payload(step.message))
      else await send(step.target,step.message)
    }
  }
  for(const p of flows)if(p.event)client.on(p.event,m=>{
    if(p.skip&&m.user.bot)return
    return execute({...p,target:state[m.guild.id+':'+p.key]||p.target},m.guild,m).catch(log.error)
  })
  client.on('interactionCreate',async i=>{
    if(!i.isChatInputCommand()||!i.inCachedGuild())return
    const p=flows.find(x=>x.cmd===i.commandName)
    if(!p)return
    try{
      if(p.permission&&!i.memberPermissions.has(F[p.permission]))return i.reply({content:'Permission required.',flags:64})
      await i.deferReply(p.private||p.event||['kick','ban','timeout','clear-messages'].includes(p.key)?{flags:64}:{})
      if(p.event){
        const r=i.options.getRole('role'),ch=i.options.getChannel('channel')
        if(r&&(!r.editable||r.permissions.has(F.Administrator)||i.guild.ownerId!==i.user.id&&i.member.roles.highest.comparePositionTo(r)<=0))return i.editReply('Choose a lower, non-admin role.')
        if(ch&&!ch.permissionsFor(i.member).has([F.ViewChannel,F.SendMessages]))return i.editReply('Choose a channel where you can post.')
        state[i.guildId+':'+p.key]=(r||ch).id
        fs.writeFileSync('settings.json',JSON.stringify(state))
        return i.editReply('Saved '+p.name+' destination.')
      }
      let m=i.member
      const u=i.options.getUser('member')
      if(u){
        m=await i.guild.members.fetch(u.id)
        if(m.id===i.user.id||m.id===i.guild.ownerId||i.user.id!==i.guild.ownerId&&i.member.roles.highest.comparePositionTo(m)<=0)return i.editReply('Cannot moderate this member.')
      }
      await execute(p,i.guild,m,i)
    }catch(e){log.error(e);if(i.deferred&&!i.replied)await i.editReply('Action failed. Check permissions and settings.').catch(log.error)}
  })
  client.once('clientReady',async()=>{
    await client.application.commands.set([...custom,...flows.map(commands)])
    log.log('Ready as '+client.user.tag)
  })
  if(adapter)return client
  if(!process.env.DISCORD_TOKEN)throw Error('Add DISCORD_TOKEN to .env')
  client.login(process.env.DISCORD_TOKEN)
})()
