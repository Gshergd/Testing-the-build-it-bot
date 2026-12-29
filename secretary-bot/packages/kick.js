module.exports = async function run({i,member,reason,p,payload,send,role}) {
    await member.kick(reason)
    await i.editReply('Done.')
  }
