exports.allowed = value => {
  try {
    const u=new URL(value)
    return u.protocol==='https:' && !u.port && !u.username && !u.password &&
      /(^|\.)(vk\.ru|vk\.com|vk\.id)$/.test(u.hostname)
  } catch {return false}
}

exports.isMusicPage = value => {
  if (!exports.allowed(value)) return false
  const {hostname, pathname} = new URL(value)
  if (!/^(www\.)?vk\.(ru|com)$/.test(hostname)) return false
  return /^\/(?:audios?(?:-?\d+(?:_\d+)?)?|artist\/[^/]+|music)(?:\/|$)/i.test(pathname)
}
