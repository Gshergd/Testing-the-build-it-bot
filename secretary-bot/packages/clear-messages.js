module.exports = async function run({i,member,reason,p,payload,send,role}) {
    const deleted=await i.channel.bulkDelete(i.options.getInteger('amount'),true)
return i.editReply('Deleted '+deleted.size+' messages.')
  }
