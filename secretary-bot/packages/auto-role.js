module.exports = async function run({i,member,reason,p,payload,send,role}) {
    await role(p.target)
  }
