module.exports = async function run({i,member,reason,p,payload,send,role}) {
    await member.timeout(i.options.getInteger('minutes')*60000,reason)
    await i.editReply('Done.')
  }
