module.exports = async function run({i,member,reason,p,payload,send,role}) {
    await send(p.target,p.message)
  }
