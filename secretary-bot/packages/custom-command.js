module.exports = async function run({i,member,reason,p,payload,send,role}) {
    return i.editReply(payload(p.message))
  }
