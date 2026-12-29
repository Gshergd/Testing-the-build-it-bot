module.exports = async function run({i,member,reason,p,payload,send,role}) {
    await member.ban({reason})
    await i.editReply('Done.')
  }
