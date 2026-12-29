module.exports = function wireMachines(client,graphs,adapter){
 const load=adapter?.load||require,log=adapter?.log||console
 const {SlashCommandBuilder,PermissionFlagsBits:F,ChannelType}=load('discord.js'),fs=load('node:fs')
 const disk=fs.existsSync('globals.json')?JSON.parse(fs.readFileSync('globals.json','utf8')):{}
 const persist=()=>{fs.writeFileSync('globals.tmp',JSON.stringify(disk));fs.renameSync('globals.tmp','globals.json')}
 const invites=new Map()
 const globals=graphs.flatMap(c=>c.tracks.flatMap(t=>(t.variables||[]).filter(d=>d.scope==='Global')))
 const enabled=graphs.flatMap(c=>c.tracks.flatMap(t=>t.states.flatMap(s=>s.actions))).filter(a=>!a.disabled&&a.type==='Set lookout')
 async function inviteSnapshot(g){
  try{
   const snapshot=await g.invites.fetch(),old=invites.get(g.id)
   invites.set(g.id,new Map(snapshot.map(x=>[x.code,x.uses])))
   if(!old)return
   const changes=[...snapshot.values()].filter(x=>old.has(x.code)&&x.uses>old.get(x.code))
   if(changes.length===1&&changes[0].uses-old.get(changes[0].code)===1)return changes[0].inviter
  }catch{}
 }
 if(enabled.some(a=>a.event==='guildMemberAdd'))client.once('clientReady',()=>client.guilds.cache.forEach(g=>inviteSnapshot(g)))
 const commands=graphs.map(c=>{
 const cmd=new SlashCommandBuilder().setName(c.name).setDescription(c.description||c.name).setDMPermission(false)
 const required=c.admin?['Administrator']:c.permissions||[]
 if(required.length)cmd.setDefaultMemberPermissions(required.reduce((bits,k)=>bits|F[k],0n))
 const fields=c.tracks[0].states[0].actions.filter(a=>!a.disabled&&a.type==='Get field')
 for(const a of fields.sort((a,b)=>Number(b.required)-Number(a.required))){
 cmd['add'+a.kind+'Option'](o=>{
 o.setName(a.field).setDescription(a.description||a.variable).setRequired(a.required)
 if(a.kind==='Channel'){
  const kinds={Text:['GuildText','GuildAnnouncement'],Voice:['GuildVoice'],Category:['GuildCategory'],Stage:['GuildStageVoice'],Forum:['GuildForum'],Announcement:['GuildAnnouncement']}
  if(a.channelType!=='Any')o.addChannelTypes(...(kinds[a.channelType]||kinds.Text).map(k=>ChannelType[k]))
 }
 if(a.kind==='String'&&a.choices?.trim())o.addChoices(...a.choices.split('\n').map(v=>v.trim()).filter(Boolean).map(value=>({name:value,value})))
 return o})
 }
 return cmd
 })
 const mention=u=>u?.id?'<@'+u.id+'>':'unknown'
 async function execute(c,t,g,user,channel,i,event={}){
 const data=disk[g.id]??={vars:{},watch:{}},vars=Object.assign(Object.create(null),data.vars,{user:mention(user),username:user?.username||'unknown',userId:user?.id||'',avatar:user?.displayAvatarURL()||'',channel:channel?'<#'+channel.id+'>':'',server:g.name,count:g.memberCount,timestamp:'<t:'+Math.floor(Date.now()/1000)+':F>',...event})
 const fmt=v=>String(v??'').replace(/\{([^{}]+)\}/g,(m,k)=>String(vars[k]??m))
 const lines=v=>(v||'').split('\n').filter(x=>x.trim()).map(x=>x.split('|').map(s=>s.trim()))
 const id=v=>fmt(v).replace(/[<#@!&>]/g,'')
 const store=(a,v)=>{vars[a.variable]=v;if(a.scope==='Global'){data.vars[a.variable]=v;persist()}}
 if(i)store({variable:t.commandVariable||'on command given',scope:t.commandScope},true)
 let state=t.states[0],steps=0
 while(state){
 if(++steps>100)throw Error('Transition limit exceeded')
 let passed=true
 for(const a of state.actions){
 if(adapter?.closed)return
 if(a.disabled)continue
 const target=()=>{const ch=g.channels.cache.get(id(a.channel));if(!ch)throw Error('Channel unavailable: '+a.channel);return ch},member=()=>g.members.fetch(id(a.user)),text=fmt(a.message)
 const payload={content:text,allowedMentions:{parse:[],users:user?[user.id]:[]}}
 const message=()=>target().messages.fetch(id(a.messageId))
 const deliver=async body=>{
  const reply=i&&(a.reply||a.type==='Say')
  if(reply&&i.replied&&c.private)body.flags=(body.flags||0)|64
  const sent=await (reply?(i.replied?i.followUp(body):i.editReply(body)):target().send(body))
  if(sent?.id)vars.lastMessageId=sent.id
 }
 switch(a.type){
 case 'Send components V2':{
  const children=[{type:10,content:(a.title?'## '+fmt(a.title)+'\n':'')+text}]
  const buttons=lines(a.buttons).map(([label,custom_id,style])=>({type:2,label:fmt(label),custom_id,style:({Primary:1,Secondary:2,Success:3,Danger:4})[style]||1}))
  if(a.divider&&(buttons.length||a.menuId))children.push({type:14,divider:true,spacing:1})
  if(buttons.length)children.push({type:1,components:buttons})
  if(a.menuId)children.push({type:1,components:[{type:3,custom_id:a.menuId,options:lines(a.options).map(([label,value])=>({label:fmt(label),value:value||label}))}]})
  await deliver({flags:32768,components:[{type:17,accent_color:parseInt(a.color.slice(1),16),components:children}],allowedMentions:payload.allowedMentions})
  break}
 case 'Edit message':await (await message()).edit(payload);break
 case 'Delete message':await (await message()).delete();break
 case 'Pin message':await (await message()).pin();break
 case 'Unpin message':await (await message()).unpin();break
 case 'React to message':await (await message()).react(fmt(a.reaction));break
 case 'Create thread':await (await message()).startThread({name:fmt(a.name)});break
 case 'Typing indicator':await target().sendTyping();break
 case 'Create voice channel':store(a,'<#'+(await g.channels.create({name:fmt(a.name),type:ChannelType.GuildVoice})).id+'>');break
 case 'Move member':await (await member()).voice.setChannel(target());break
 case 'Disconnect member':await (await member()).voice.disconnect();break
 case 'Server mute':await (await member()).voice.setMute(a.enabled);break
 case 'Server deafen':await (await member()).voice.setDeaf(a.enabled);break
 case 'Rename role':await g.roles.cache.get(id(a.role)).setName(fmt(a.name));break
 case 'Set role color':await g.roles.cache.get(id(a.role)).setColor(a.color);break
 case 'Remove timeout':await (await member()).timeout(null);break
 case 'Reset nickname':await (await member()).setNickname(null);break
 case 'Has permission':if(!(await member()).permissions.has(F[a.permission]))passed=false;break
 case 'In voice':if(!(await member()).voice.channelId)passed=false;break
 case 'Is set':if(!fmt(a.value).trim()||/\{[^{}]+\}/.test(fmt(a.value)))passed=false;break
 case 'Calculate':{
  const l=Number(fmt(a.left)),r=Number(fmt(a.right))
  const result={Add:l+r,Subtract:l-r,Multiply:l*r,Divide:l/r,Remainder:l%r}[a.operation]
  if(!Number.isFinite(result))throw Error('Invalid calculation')
  store(a,result);break}
 case 'Format text':{
  const v=fmt(a.value)
  store(a,{Uppercase:v.toUpperCase(),Lowercase:v.toLowerCase(),Trim:v.trim(),Length:v.length}[a.format]);break}
 case 'Random choice':{
  const choices=fmt(a.items).split('|').map(x=>x.trim())
  store(a,choices[Math.floor(Math.random()*choices.length)]);break}
 case 'Stop':return

 case 'Get field':{
 const opt=i.options.get(a.field)
 store(a,opt?opt.channel?'<#'+opt.value+'>':opt.user?mention(opt.user):opt.role?'<@&'+opt.value+'>':opt.value:fmt(a.fallback));break}
 case 'Set variable':{
 const def=(a.scope==='Global'?globals:t.variables||[]).find(d=>d.name===a.variable&&d.scope===a.scope)
 let v=fmt(a.value)
 if(def?.kind==='Number'){
  if(!v.trim()||!Number.isFinite(Number(v)))throw Error('Expected a number for '+a.variable)
  v=Number(v)
 }else if(def?.kind==='Boolean'){
  if(!/^(true|false)$/i.test(v))throw Error('Expected true or false for '+a.variable)
  v=v.toLowerCase()==='true'
 }else if(['User','Role','Channel'].includes(def?.kind)){
  const ref=id(a.value)
  if(!/^[0-9]+$/.test(ref))throw Error('Expected a Discord ID for '+a.variable)
  v=({User:'<@',Role:'<@&',Channel:'<#'})[def.kind]+ref+'>'
 }
 store(a,v);break}
 case 'Increment':store(a,Number(vars[a.variable]||0)+Number(fmt(a.value)));break
 case 'Random number':store(a,Math.floor(Math.random()*Number(a.max))+1);break
 case 'Set lookout':data.watch[a.lookout]=a.event;data.filters??={};data.filters[a.lookout]=fmt(a.filterId);persist();break
 case 'Disable lookout':delete data.watch[a.lookout];persist();break
 case 'Get lookout':{const source={...vars};for(const k of Object.keys(a).filter(k=>!['type','lookout','outputs','disabled','collapsed'].includes(k)))if(a[k])store({variable:a[k],scope:a.outputs?.[k]},source[k]??'unknown');break}
 case 'Say':case 'Send message':await deliver(payload);break
 case 'Send embed':{
 const e={description:text,color:parseInt(a.color.slice(1),16)}
 if(a.title)e.title=fmt(a.title)
 if(a.footer)e.footer={text:fmt(a.footer)}
 if(a.image)e.image={url:fmt(a.image)}
 if(a.thumbnail)e.thumbnail={url:fmt(a.thumbnail)}
 if(a.author)e.author={name:fmt(a.author)}
 if(a.url)e.url=fmt(a.url)
 if(a.timestamp)e.timestamp=new Date().toISOString()
 if(a.fields?.trim())e.fields=lines(a.fields).map(([name,value,style])=>({name:fmt(name),value:fmt(value),inline:style==='inline'}))
 await deliver({embeds:[e],allowedMentions:{parse:[]}});break}
 case 'Direct message':await (await member()).send(payload);break
 case 'Rename channel':await target().setName(fmt(a.name));break
 case 'Set topic':await target().setTopic(text);break
 case 'Slowmode':await target().setRateLimitPerUser(Number(a.seconds));break
 case 'Create channel':store(a,'<#'+(await g.channels.create({name:fmt(a.name),type:ChannelType.GuildText})).id+'>');break
 case 'Create role':store(a,'<@&'+(await g.roles.create({name:fmt(a.name),permissions:[]})).id+'>');break
 case 'Add role':case 'Remove role':{
 const role=g.roles.cache.get(id(a.role))
 if(!role?.editable||role.permissions.has(F.Administrator))throw Error('Invalid role')
 await (await member()).roles[a.type==='Add role'?'add':'remove'](role);break}
 case 'Set nickname':await (await member()).setNickname(fmt(a.name));break
 case 'Timeout':await (await member()).timeout(Number(a.seconds)*1000);break
 case 'Wait':await new Promise(r=>setTimeout(r,Math.min(300,Number(a.seconds))*1000));break
 case 'Compare':{
 const l=fmt(a.left),r=fmt(a.right)
 if(!({'equals':l===r,'differs':l!==r,'contains':l.includes(r),'greater':+l>+r,'less':+l<+r}[a.operator]))passed=false
 break}
 case 'Has role':if(!(await member()).roles.cache.has(id(a.role)))passed=false;break
 }
 }
 const next=state.ports?.find(p=>{
 if(!p.target)return false
 if(p.key==='finished')return true
 if(p.key==='true'||p.key==='false')return passed===(p.key==='true')
 if(i&&p.key===(t.commandVariable||'on command given'))return !!i&&state===t.states[0]
 return !!vars[p.key]&&vars[p.key]!=='false'
 })?.target
 state=t.states.find(s=>s.id===next)
 }
 }
 client.on('interactionCreate',async i=>{
 if(!i.isChatInputCommand()||!i.inCachedGuild())return
 const c=graphs.find(c=>c.name===i.commandName);if(!c)return
 try{
 if(!c.admin&&c.permissions?.some(name=>!i.memberPermissions.has(F[name])))return i.reply({content:'Missing required permissions: '+c.permissions.join(', '),flags:64})
 if(c.admin&&!i.memberPermissions.has(F.Administrator))return i.reply({content:'Administrator required.',flags:64})
 await i.deferReply(c.private?{flags:64}:{})
 await execute(c,c.tracks[0],i.guild,i.user,i.channel,i)
 if(!i.replied)await i.editReply('Done.')
 }catch(e){log.error(e.message);if(i.deferred&&!i.replied)await i.editReply('Check variables and bot permissions.').catch(()=>{})}
 })
 const voiceTests={
  voiceJoin:(a,b)=>!a.channelId&&b.channelId,voiceLeave:(a,b)=>a.channelId&&!b.channelId,
  voiceMove:(a,b)=>a.channelId&&b.channelId&&a.channelId!==b.channelId
 }
 for(const [flag,start,end] of [['mute','voiceMute','voiceUnmute'],['deaf','voiceDeafen','voiceUndeafen'],['streaming','voiceStreamStart','voiceStreamEnd'],['selfVideo','voiceVideoStart','voiceVideoEnd']]){
  voiceTests[start]=(a,b)=>!a[flag]&&b[flag]
  voiceTests[end]=(a,b)=>a[flag]&&!b[flag]
 }
 const memberTests={memberNickname:(a,b)=>a.nickname!==b.nickname,memberRoleAdd:(a,b)=>b.roles.cache.find(r=>!a.roles.cache.has(r.id)),memberRoleRemove:(a,b)=>a.roles.cache.find(r=>!b.roles.cache.has(r.id))}
 for(const name of new Set(enabled.map(a=>a.event))){
  const voice=!!voiceTests[name]||name==='voiceStateUpdate',component=name==='buttonClick'||name==='menuSelect'
  const voiceChannel=name.startsWith('voiceChannel')
  const gateway=voiceChannel?name.replace('voiceChannel','channel'):voice?'voiceStateUpdate':memberTests[name]?'guildMemberUpdate':component?'interactionCreate':name
  client.on(gateway,async(...args)=>{
   try{
    const [old,after]=args
    if(component&&!(name==='buttonClick'?old.isButton?.():old.isStringSelectMenu?.()))return
    if(voiceTests[name]&&!voiceTests[name](old,after))return
    const changed=memberTests[name]?.(old,after)
    if(memberTests[name]&&!changed)return
    const update=gateway.endsWith('Update')&&!['channelPinsUpdate','threadMembersUpdate'].includes(gateway)
    const obj=update?after:old
    if(voiceChannel&&!obj.isVoiceBased?.())return
    const reaction=name==='messageReactionAdd'||name==='messageReactionRemove'||name==='messageReactionRemoveEmoji'
    const msg=reaction?obj.message:component?obj.message:name==='messageDeleteBulk'?old.first?.():name.startsWith('message')?obj:null
    const thread=name==='threadMembersUpdate'?args[2]:name.startsWith('thread')?obj:null
    const g=name==='guildUpdate'?obj:msg?.guild||thread?.guild||obj.guild||after?.guild
    if(!g)return
    const u=reaction?after:obj.user||obj.author||obj.member?.user||obj.inviter||(name.startsWith('guildScheduledEventUser')?after:null)
    if(u?.bot)return
    const ch=voice?(obj.channel||old.channel):thread||msg?.channel||(gateway.startsWith('channel')?obj:obj.channel)||after?.channel
    const r=name.startsWith('role')?obj:changed?.id?changed:null
    const channelRef=c=>c?'<#'+c.id+'>':''
    const invite=name==='guildMemberAdd'?await inviteSnapshot(g):obj.inviter
    const event={event:name,objectId:obj.id||'',inviter:mention(invite),inviteCode:obj.code||'',message:msg?.content||'',messageId:msg?.id||'',messageUrl:msg?.url||'',author:mention(msg?.author),oldMessage:update?old.content||'':'',deletedCount:name==='messageDeleteBulk'?old.size:0,
     channelId:ch?.id||'',channelName:ch?.name||'',parentChannel:channelRef(ch?.parent),oldTopic:old.topic||'',topic:ch?.topic||'',oldName:update?old.name||old.displayName||'':'',newName:obj.name||obj.displayName||'',role:r?'<@&'+r.id+'>':'',roleId:r?.id||'',roleName:r?.name||'',color:r?.hexColor||'',emoji:obj.emoji?.name||(name.startsWith('emoji')?obj.name:''),
     customId:obj.customId||'',selection:Array.isArray(obj.values)?obj.values.join(', '):'',oldChannel:channelRef(old.channel),newChannel:channelRef(obj.channel),muted:!!obj.mute,deafened:!!obj.deaf,streaming:!!obj.streaming,camera:!!obj.selfVideo}
    if(name==='guildMemberAdd'&&obj.joinedTimestamp)event.timestamp='<t:'+Math.floor(obj.joinedTimestamp/1000)+':F>'
    let acknowledged=false
    for(const c of graphs)for(const t of c.tracks.slice(1)){
     const gate=t.states[0].actions[0]
     if(!gate||gate.disabled||gate.type!=='Get lookout'||disk[g.id]?.watch[gate.lookout]!==name)continue
     if(component){
      const filter=disk[g.id]?.filters?.[gate.lookout]
      if(filter&&filter!==obj.customId)continue
      if(!acknowledged){await obj.deferUpdate();acknowledged=true}
     }
     await execute(c,t,g,u,ch,null,event).catch(e=>log.error(e.message))
    }
   }catch(e){log.error(e.message)}
  })
 }
 return commands
}