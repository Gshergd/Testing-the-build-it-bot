function studioFormats(){
 const rows=s=>String(s||'').split('\n').filter(v=>v.trim()).map(x=>x.split('|').map(v=>v.trim()))
 function embed(s){
  if(!s?.trim().startsWith('{'))return {fields:rows(s).map(([name,value,style])=>({name,value,inline:style==='inline'}))}
  let data
  try{data=JSON.parse(s)}catch{throw Error('Embed fields need valid JSON or Name | Value lines.')}
  if(!Array.isArray(data.fields)||data.fields.some(f=>typeof f?.name!=='string'||typeof f.value!=='string'||f.inline!=null&&typeof f.inline!=='boolean'))throw Error('Each embed field needs a name, value and optional inline flag.')
  if(data.color&&!/^#[0-9a-f]{6}$/i.test(data.color))throw Error('Use a six-digit hex color.')
  return data
 }
 function catalog(field){
  if(field.kind!=='String'||!field.choices?.trim().startsWith('{'))return null
  let data
  try{data=JSON.parse(field.choices)}catch{throw Error('Enter valid JSON in Choices.')}
  const variants=data.variants
  if(!variants||typeof variants!=='object'||Array.isArray(variants)||!Object.keys(variants).length)throw Error('Provide a variants object keyed by option name.')
  const seen=new Set()
  for(const [key,items] of Object.entries(variants)){
   const normalized=key.trim().toLowerCase()
   if(!normalized||key.length>100||seen.has(normalized)||!Array.isArray(items)||!items.length)throw Error('Use distinct names of 1–100 characters with at least one variant.')
   seen.add(normalized)
   if(items.some(v=>!v||typeof v!=='object'||Array.isArray(v)||Object.values(v).some(x=>typeof x!=='string')))throw Error('Each variant must be a record of text values.')
  }
  for(const k of ['missing','forbidden','error'])if(data[k]!=null&&(typeof data[k]!=='string'||data[k].length>2000))throw Error('Error text must fit in 2,000 characters.')
  return data
 }
 function button([label,id,style,icon],fmt){
  const b={type:2,label:fmt(label)}
  if(style==='Link'){
   if(!/^https?:\/\/[^\s]+$/i.test(id)||id.length>512)throw Error('Link buttons require an HTTP or HTTPS URL.')
   Object.assign(b,{style:5,url:id})
  }else Object.assign(b,{style:({Primary:1,Secondary:2,Success:3,Danger:4})[style]||1,custom_id:id})
  if(icon){
   const m=icon.match(/^<(a?):(\w+):(\d+)>$/)
   b.emoji=m?{animated:!!m[1],name:m[2],id:m[3]}:{name:icon}
  }
  return b
 }
 function layout(a,fmt){
  const children=[],lines=a.message.split('\n'),text=[]
  const rich=lines.some(l=>l==='---'||/^!\[.*\]\(.+\)$/.test(l))
  if(a.title)text.push((rich?'# ':'## ')+fmt(a.title))
  function flush(){
   const content=text.splice(0).join('\n')
   if(content.trim())children.push({type:10,content})
  }
  for(const line of lines){
   const media=line.match(/^!\[([^\]]*)\]\((.+)\)$/)
   if(line==='---'){flush();children.push({type:14,divider:true,spacing:1})}
   else if(media){
    flush()
    const url=fmt(media[2])
    if(!/^https?:\/\/[^\s]+$/i.test(url))throw Error('Media needs an HTTP or HTTPS URL.')
    const item={media:{url}}
    if(media[1])item.description=fmt(media[1])
    children.push({type:12,items:[item]})
   }else text.push(fmt(line))
  }
  flush()
  const buttons=rows(a.buttons).map(row=>button(row,fmt))
  if(!rich&&a.divider&&(buttons.length||a.menuId))children.push({type:14,divider:true,spacing:1})
  if(buttons.length)children.push({type:1,components:buttons})
  if(a.menuId)children.push({type:1,components:[{type:3,custom_id:a.menuId,options:rows(a.options).map(([label,value])=>({label:fmt(label),value:value||label}))}]})
  if(!children.length||children.length>10)throw Error('A container needs 1–10 sections.')
  const container={type:17,components:children}
  if(a.accent??!rich)container.accent_color=parseInt(a.color.slice(1),16)
  return container
 }
 function stats(client,commands,started,elapsed){
  const guilds=[...(client.guilds?.cache?.values()||[])]
  const latency=Math.max(0,Math.round(client.ws?.ping||0))
  const seconds=Math.floor((Date.now()-started)/1000),days=Math.floor(seconds/86400)
  const pad=n=>String(n).padStart(2,'0')
  return {botAvatar:client.user?.displayAvatarURL?.()||'',guildCount:guilds.length,
   totalUsers:guilds.reduce((n,g)=>n+(g.memberCount||0),0).toLocaleString('en-US'),
   commandCount:commands.length,latency,totalPing:Math.round(latency+elapsed),
   uptime:(days?days+' day'+(days===1?'':'s')+', ':'')+Math.floor(seconds/3600)%24+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60)}
 }
 return {embed,catalog,button,layout,stats}
}
function botState(fs,log,file){
 let data={},writable=typeof process==='undefined'||process.env?.BOT_STORAGE!=='memory'
 function memoryOnly(reason){
  writable=false
  const warn=log.warn||log.error||console.warn
  warn.call(log,'Using memory only for '+file+' ('+reason+'). Changes will be lost when this process stops.')
 }
 if(writable){
  try{
   const snapshot=JSON.parse(fs.readFileSync(file,'utf8'))
   if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))throw Error('invalid snapshot')
   data=snapshot
  }catch(err){
   // Do not overwrite an unreadable snapshot with an empty one.
   if(err.code!=='ENOENT')memoryOnly(err.code||'invalid snapshot')
  }
 }
 function persist(){
  if(!writable)return
  const temp=file.replace(/\.json$/,'.tmp')
  try{
   fs.writeFileSync(temp,JSON.stringify(data))
   fs.renameSync(temp,file)
  }catch(err){memoryOnly(err.code||'write failed')}
 }
 return {data,persist}
}
function contentIssue(a,fmt=v=>String(v??'')){
 const rows=v=>(v||'').split('\n').filter(s=>s.trim()).map(s=>s.split('|').map(p=>p.trim()))
 const text=fmt(a.message)
 if(['Say','Send message','Direct message','Edit message','Ask for input'].includes(a.type)&&text.length>2000)return 'Messages allow 2,000 characters.'
 if(a.type==='Send embed'){
  let fields
  try{fields=studioFormats().embed(a.fields).fields.map(f=>[f.name,f.value])}catch(e){return e.message}
  if(fields.length>25)return 'An embed allows 25 fields.'
  const parts=[['Title',fmt(a.title),256],['Description',text,4096],['Author',fmt(a.author),256],['Footer',fmt(a.footer),2048]]
  for(const [i,[name,value]] of fields.entries()){
   if(!name||!value)return 'Embed field '+(i+1)+' needs a name and value.'
   parts.push(['Field '+(i+1)+' name',fmt(name),256],['Field '+(i+1)+' value',fmt(value),1024])
  }
  for(const [label,value,max] of parts)if(value.length>max)return label+' exceeds '+max+' characters.'
  if(parts.reduce((n,p)=>n+p[1].length,0)>6000)return 'Embed text exceeds 6,000 characters in total.'
 }
 if(a.type==='Send components V2'||a.type==='Send embed'&&a.buttons){
  const buttons=rows(a.buttons),options=rows(a.options),ids=new Set(),values=new Set()
  if(buttons.length>5)return 'A row allows 5 buttons.'
  for(const [label,id,style] of buttons){
   if(!label||fmt(label).length>80)return 'Button labels need 1-80 characters.'
   if(style==='Link'){if(!/^https?:\/\/[^\s]+$/i.test(id)||id.length>512)return 'Use a valid link URL.';continue}
   if(!id||id.length>100||ids.has(id))return 'Use unique button IDs of 1-100 characters.'
   ids.add(id)
  }
  if(ids.has(a.menuId)||a.menuId?.length>100)return 'Menu ID must be unique and at most 100 characters.'
  if(!!a.menuId!==!!options.length||options.length>25)return 'Provide a menu ID and 1-25 options together.'
  for(const [label,value] of options){
   const key=value||label
   if(!label||fmt(label).length>100||key.length>100||values.has(key))return 'Use unique menu values. Labels and values allow 1-100 characters.'
   values.add(key)
  }
 }
 if(a.type==='Timeout'&&(!/^\d+$/.test(a.seconds)||+a.seconds>2419200))return 'Timeout allows up to 28 days in seconds.'
 if(a.type==='Slowmode'&&(!/^\d+$/.test(a.seconds)||Number(a.seconds)>21600))return 'Slowmode accepts 0-21,600 whole seconds.'
 if(a.type==='Set nickname'&&fmt(a.name).length>32)return 'Nicknames allow 32 characters.'
 if(['Create channel','Create voice channel','Rename channel','Create thread','Create role','Rename role'].includes(a.type)&&fmt(a.name).length>100)return 'Names allow 100 characters.'
}
module.exports = function wireMachines(client,graphs,adapter){
 const formats=studioFormats(),started=Date.now()
 const load=adapter?.load||require,log=adapter?.log||console
 const {SlashCommandBuilder,PermissionFlagsBits:F,ChannelType}=load('discord.js'),fs=load('node:fs')
 const {data:disk,persist}=botState(fs,log,'globals.json')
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
 const commands=[],parents=new Map()
 for(const c of graphs){
 if(c.eventsOnly)continue
 const [root,child]=c.name.split(" ")
 function configure(cmd){
 cmd.setName(child||root).setDescription(c.description||c.name)
 const required=c.admin?['Administrator']:c.permissions||[]
 if(!child&&required.length)cmd.setDefaultMemberPermissions(required.reduce((bits,k)=>bits|F[k],0n))
 const fields=c.tracks[0].states[0].actions.filter(a=>!a.disabled&&a.type==='Get field')
 for(const a of fields.sort((a,b)=>Number(b.required)-Number(a.required))){
 cmd['add'+a.kind+'Option'](o=>{
 o.setName(a.field).setDescription(a.description||a.variable).setRequired(a.required)
 if(a.kind==='Channel'){
  const kinds={Text:['GuildText','GuildAnnouncement'],Voice:['GuildVoice'],Category:['GuildCategory'],Stage:['GuildStageVoice'],Forum:['GuildForum'],Announcement:['GuildAnnouncement']}
  if(a.channelType!=='Any')o.addChannelTypes(...(kinds[a.channelType]||kinds.Text).map(k=>ChannelType[k]))
 }
 if(formats.catalog(a))o.setAutocomplete(true)
 else if(a.kind==='String'&&a.choices?.trim())o.addChoices(...a.choices.split('\n').map(v=>v.trim()).filter(Boolean).map(value=>({name:value,value})))
 return o})
 }
 return cmd
 }
 const builder=()=>{
  const b=new SlashCommandBuilder()
  if(!c.allowDM&&!c.userInstall)return b.setDMPermission(false)
  return b.setContexts(...(c.allowDM?[0,1,2]:[0])).setIntegrationTypes(...(c.userInstall?[0,1]:[0]))
 }
 if(!child)commands.push(configure(builder()))
 else{
  if(!parents.has(root)){
   const group=builder().setName(root).setDescription(root)
   parents.set(root,group);commands.push(group)
  }
  parents.get(root).addSubcommand(configure)
 }
 }
 const mention=u=>u?.id?'<@'+u.id+'>':'unknown'
 async function execute(c,t,g,user,channel,i,event={}){
 const data=disk[g.id]??={vars:{},watch:{}},vars=Object.assign(Object.create(null),data.vars,{user:mention(user),username:user?.username||'unknown',userId:user?.id||'',avatar:user?.displayAvatarURL?.()||'',channel:channel?'<#'+channel.id+'>':'',server:g.name,count:g.memberCount,timestamp:'<t:'+Math.floor(Date.now()/1000)+':F>',...event})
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
 const issue=contentIssue(a,fmt)
 if(issue)throw Error(issue)
 const target=()=>{const ch=g.channels.cache.get(id(a.channel));if(!ch)throw Error('Channel unavailable: '+a.channel);return ch},member=()=>g.members.fetch(id(a.user)),text=fmt(a.message)
 const payload={content:text,allowedMentions:{parse:[],users:user?[user.id]:[]}}
 const message=()=>target().messages.fetch(id(a.messageId))
 const deliver=async body=>{
  const reply=i&&(a.type==='Ask for input'||a.reply||a.type==='Say')
  if(reply&&i.replied&&(c.private||event.event==="buttonClick"))body.flags=(body.flags||0)|64
  const sent=await (reply?(i.replied?i.followUp(body):i.deferred?i.editReply(body):i.reply({...body,flags:(body.flags||0)|(c.private?64:0),fetchReply:!!a.handler})):target().send(body))
  if(sent?.id){
   vars.lastMessageId=sent.id
   if(a.handler&&['Send embed','Send components V2'].includes(a.type)){
    const panels=data.panels??={}
    panels[sent.id]={command:c.name,handler:a.handler,owner:user.id,ownerOnly:a.ownerOnly,denied:fmt(a.denied)||'This panel belongs to someone else.',expires:+a.lifetime?Date.now()+Number(a.lifetime)*1000:0}
    persist()
   }
  }
 }
 switch(a.type){
 case 'Send components V2':{
  await deliver({flags:32768,components:[formats.layout(a,fmt)],allowedMentions:{parse:[]}})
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
 case 'Update record':{
  const key=JSON.stringify([fmt(a.collection),fmt(a.recordKey)])
  const records=data.records??={}
  const current=records[key]??'',value=fmt(a.value)
  let result=current
  if(a.mode==='Add'){
   result=Number(current)+Number(value)
   if(!Number.isFinite(result))throw Error('Record values must be numbers.')
  }else if(a.mode==='Write')result=value
  if(a.mode!=='Read'){records[key]=result;persist()}
  store(a,result);break}
 case 'Ask for input':{
  if(!i)throw Error('Prompt requires an interaction.')
  await deliver({content:text,allowedMentions:{parse:[]}})
  const answer=await (adapter?.ask?adapter.ask(user,channel):channel.awaitMessages({filter:m=>m.author.id===user.id,max:1,time:60000}).then(r=>r.first()))
  if(!answer)return
  const items=lines(a.items).map(row=>row[0])
  let value=items.length?items[Number(answer.content)-1]:answer.content
  if(a.answerType==='Role mention'){
   if(answer.content.trim().toLowerCase()==='skip')value=''
   else{
    const ref=answer.content.match(/<@&(\d+)>/)
    if(!ref||!g.roles.cache.has(ref[1]))return
    value=ref[0]
   }
  }
  if(value==null||value.length>Number(a.max||2000))return
  if(a.remove)await answer.delete().catch(()=>{})
  store(a,value);break}

 case 'Check expiry':throw Error('Remove the retired expiry check from this flow.')
 case 'Server statistic':store(a,await metric(g,fmt(a.metric),id(a.roleFilter)));break
 case 'Schedule task':{
  const key=fmt(a.taskKey),seconds=Number(a.seconds),values={}
  if(!key||!Number.isInteger(seconds)||seconds<60)throw Error('Use a task key and an interval of at least 60 seconds.')
  for(const k of a.capture.split(',').map(x=>x.trim()).filter(Boolean))if(Object.hasOwn(vars,k))values[k]=vars[k]
  saveJob(g,JSON.stringify([c.name,a.handler,key]),{key,seconds,values,channel:channel?.id,user:user.id,command:c.name,handler:a.handler,next:Date.now()+seconds*1000})
  break}
 case 'Cancel task':saveJob(g,JSON.stringify([c.name,a.handler,fmt(a.taskKey)]),null);break
 case 'Run tasks':{
  for(const job of Object.values(data.jobs||{}))if(job.handler===a.handler&&job.command===c.name)job.next=0
  await tick();break}
 case 'Delete channel':await target().delete();break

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
 const spec=formats.embed(a.fields)
 const e={description:text,color:parseInt((spec.color||a.color).slice(1),16)}
 if(a.title)e.title=fmt(a.title)
 if(a.footer)e.footer={text:fmt(a.footer)}
 if(e.footer&&(spec.footerIcon||a.footerIcon))e.footer.icon_url=fmt(spec.footerIcon||a.footerIcon)
 if(a.image)e.image={url:fmt(a.image)}
 if(a.thumbnail)e.thumbnail={url:fmt(a.thumbnail)}
 if(a.author)e.author={name:fmt(a.author)}
 if(a.url)e.url=fmt(a.url)
 if(a.timestamp)e.timestamp=new Date().toISOString()
 if(spec.fields.length)e.fields=spec.fields.map(f=>({name:fmt(f.name),value:fmt(f.value),inline:!!f.inline}))
 const components=a.buttons?.trim()?[{type:1,components:lines(a.buttons).map(row=>formats.button(row,fmt))}]:[]
 await deliver({embeds:[e],components,allowedMentions:{parse:[]}});break}
 case 'Direct message':await (await member()).send(payload);break
 case 'Rename channel':if(target().name!==fmt(a.name))await target().setName(fmt(a.name));break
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
 const history=new Map()
 client.on('interactionCreate',async i=>{
  const auto=i.isAutocomplete?.()
  if(!auto&&!i.isChatInputCommand())return
  const path=[i.commandName,i.options.getSubcommand?.(false)].filter(Boolean).join(' ')
  const c=graphs.find(c=>!c.eventsOnly&&c.name===path);if(!c)return
  const dm=!i.inCachedGuild()
  if(dm&&(!c.allowDM||i.guildId))return
  const respond=async content=>{
   const body={content:String(content).slice(0,2000),flags:64,allowedMentions:{parse:[]}}
   if(i.deferred||i.replied)return i.followUp(body)
   return i.reply(body)
  }
  let config
  try{
   const fields=c.tracks[0].states[0].actions.filter(a=>!a.disabled&&a.type==='Get field')
   if(auto){
    const focused=i.options.getFocused(true)
    const field=fields.find(a=>a.field===focused.name)
    const options=field&&formats.catalog(field)
    return await i.respond(Object.keys(options?.variants||{}).filter(k=>k.toLowerCase().includes(String(focused.value).toLowerCase())).slice(0,25).map(name=>({name,value:name})))
   }
   if(!c.admin&&c.permissions?.some(name=>!i.memberPermissions?.has(F[name])))return respond('Missing required permissions: '+c.permissions.join(', '))
   if(c.admin&&!i.memberPermissions?.has(F.Administrator))return respond('Administrator required.')
   const extra={}
   for(const field of fields){
    const lookup=formats.catalog(field)
    if(!lookup)continue
    config=lookup
    const input=i.options.get(field.field)?.value
    if(input==null&&!field.required)continue
    const key=Object.keys(lookup.variants).find(k=>k.trim().toLowerCase()===String(input).trim().toLowerCase())
    if(!key)return await respond(lookup.missing||'Unknown option.')
    const bucket=path+' '+field.field
    if(!history.has(bucket))history.set(bucket,new Map())
    const recent=history.get(bucket),items=lookup.variants[key]
    const alternatives=items.filter(item=>JSON.stringify(item)!==recent.get(i.user.id))
    const pool=alternatives.length?alternatives:items
    const variant=pool[Math.floor(Math.random()*pool.length)]
    recent.set(i.user.id,JSON.stringify(variant))
    const limit=Math.min(5000,Math.max(1,Number(lookup.history)||5000))
    while(recent.size>limit)recent.delete(recent.keys().next().value)
    for(const [name,value] of Object.entries(variant))extra[field.variable+'.'+name]=value.replace(/\{(?:author|user)\}/g,mention(i.user))
   }
   const clock=()=>typeof performance==='undefined'?Date.now():performance.now()
   const start=clock()
   if(!config&&!c.immediate)await i.deferReply(c.private?{flags:64}:{})
   Object.assign(extra,formats.stats(client,commands,started,clock()-start))
   const guild=i.guild||{id:'dm-'+i.user.id,name:'Direct message',memberCount:0}
   await execute(c,c.tracks[0],guild,i.user,i.channel,i,extra)
   if(!i.replied)await (i.deferred?i.editReply('Done.'):i.reply({content:'Done.',flags:c.private?64:0}))
  }catch(e){
   log.error(e.message)
   if(auto)return
   const forbidden=e.status===403||e.code===50013
   const message=(forbidden&&config?.forbidden)||config?.error?.replaceAll('{error}',()=>e.message)||'Check variables and bot permissions.'
   if(i.deferred&&!i.replied)await i.editReply(message).catch(()=>{})
   else await respond(message).catch(()=>{})
  }
 })

 // A bound panel belongs to its own Discord message, not the last command caller.
 const gateOf=t=>t.states[0].actions[0]
 const tracksFor=(c,key)=>c.tracks.slice(1).filter(t=>gateOf(t)?.type==='Get lookout'&&!gateOf(t).disabled&&gateOf(t).lookout===key)
 for(const trigger of ['Incoming message','Direct bot mention'])if(graphs.some(c=>tracksFor(c,trigger).length)){
  client.on('messageCreate',async msg=>{
   if(!msg.guild||!msg.author||msg.author.bot)return
   if(trigger==='Direct bot mention'){
    if(msg.type===19||msg.reference)return
    if(!msg.content?.includes('<@'+client.user.id+'>')&&!msg.content?.includes('<@!'+client.user.id+'>'))return
   }
   for(const c of graphs)for(const t of tracksFor(c,trigger)){
    const permissions=c.admin?['Administrator']:c.permissions||[]
    if(trigger==='Incoming message'&&permissions.some(k=>!msg.member?.permissions.has(F[k])))continue
    await execute(c,t,msg.guild,msg.author,msg.channel,null,{message:msg.content,messageId:msg.id,author:mention(msg.author),channelId:msg.channel.id,event:'messageCreate'}).catch(e=>log.error(e.message))
   }
  })
 }
 client.on('interactionCreate',async i=>{
  if(!i.isButton?.()&&!i.isStringSelectMenu?.())return
  const binding=disk[i.guild?.id]?.panels?.[i.message.id]
  if(!binding)return
  try{
   if(binding.ownerOnly&&binding.owner!==i.user.id)return await i.reply({content:binding.denied,flags:64,allowedMentions:{parse:[]}})
   const c=graphs.find(c=>c.name===binding.command)
   const t=c&&tracksFor(c,'Panel interaction').find(t=>t.name===binding.handler)
   if(!t||binding.expires&&Date.now()>binding.expires)return await i.reply({content:'This panel has expired.',flags:64})
   if(c.admin&&!i.memberPermissions?.has(F.Administrator)||!c.admin&&c.permissions?.some(k=>!i.memberPermissions?.has(F[k])))return await i.reply({content:'Missing required permissions.',flags:64})
   await i.deferReply({flags:64})
   await execute(c,t,i.guild,i.user,i.channel,i,{event:'buttonClick',customId:i.customId,selection:i.values?.join(', ')||'',messageId:i.message.id,panelOwnerId:binding.owner,channelId:i.channel.id})
   if(!i.replied)await i.editReply('Done.')
  }catch(e){log.error(e.message);if(i.deferred&&!i.replied)await i.editReply('Could not complete this action.').catch(()=>{})}
 })
 client.on('messageDelete',m=>{
  const panels=disk[m.guild?.id]?.panels
  if(panels?.[m.id]){delete panels[m.id];persist()}
 })

 function saveJob(g,key,job){
  const jobs=(disk[g.id].jobs??={})
  if(job)jobs[key]=job
  else delete jobs[key]
  persist()
 }
 async function metric(g,kind,role){
  if(kind==='roles_in_the_server')return g.roles.cache.size
  if(kind==='members_and_bots')return g.memberCount
  if(kind==='banned_members'){
   let after,count=0
   do{
    const bans=await g.bans.fetch({limit:1000,after})
    count+=bans.size
    if(bans.size<1000)return count
    after=bans.last().user.id
   }while(after)
   return count
  }
  if(!adapter&&g.members.cache.size<g.memberCount)await g.members.fetch({withPresences:true})
  if(!adapter&&!g.members.cache.size)throw Error('Member cache unavailable')
  const members=[...g.members.cache.values()]
  if(adapter)members.push({user:{bot:true},presence:{status:'online'},roles:{cache:new Map()}})
  const test={
   members_only:m=>!m.user.bot,bots_only:m=>m.user.bot,pending_members:m=>m.pending,
   members_with_certain_roles:m=>m.roles.cache.has(role),
   members_without_roles:m=>![...m.roles.cache.keys()].some(k=>k!==g.id),
   online_with_certain_roles:m=>m.roles.cache.has(role)&&(m.presence?.status||'offline')!=='offline',
   offline_with_certain_roles:m=>m.roles.cache.has(role)&&(m.presence?.status||'offline')==='offline',
   'online_members_(incl_bots)':m=>(m.presence?.status||'offline')!=='offline',
   'offline_members_(incl_bots)':m=>(m.presence?.status||'offline')==='offline'
  }[kind]
  if(!test)throw Error('Unknown server metric')
  return members.filter(test).length
 }
 let ticking=false
 async function tick(now=Date.now()){
  if(ticking)return
  ticking=true
  try{
   for(const g of client.guilds.cache.values()){
    const jobs=disk[g.id]?.jobs||{}
    for(const [key,job] of Object.entries(jobs)){
     if(jobs[key]!==job||job.next>now)continue
     const c=graphs.find(c=>c.name===job.command)
     const t=c&&tracksFor(c,'Scheduled task').find(t=>t.name===job.handler)
     if(!t)continue
     job.next=now+job.seconds*1000
     const ch=g.channels.cache.get(job.channel)
     try{
      await execute(c,t,g,{id:job.user},ch,null,{...job.values,event:'scheduled',taskKey:job.key})
     }catch(e){log.error(e.message)}
     if(!adapter)await new Promise(resolve=>setTimeout(resolve,3000))
    }
   }
  }finally{ticking=false}
 }
 if(adapter)adapter.tick=tick
 else if(graphs.some(c=>tracksFor(c,'Scheduled task').length))client.once('clientReady',()=>{
  setInterval(()=>tick().catch(e=>log.error(e.message)),5000).unref()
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
    if(component&&disk[old.guild?.id]?.panels?.[old.message?.id])return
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