'use strict'
const net=require('node:net')
const {randomUUID}=require('node:crypto')
// Public VK Music application used by D3rise/discord-vkmusic.
const client_id='543726720289734656'
// VK Music store artwork for tracks without a cover.
const musicIcon='https://play-lh.googleusercontent.com/WLutS1BYg12BUmB34-r0uoSKyRX-LyLif9snMRSXxrI-7MP6hgwI2_zm9C1kBF4XpsCUzEpquOWEdFAvJ7gyOQ=s512'
function artwork(src){
 if(!src||src.length>1024)return musicIcon
 try{
  const url=new URL(src)
  if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
     /\.(?:vkuserphoto\.ru|userapi\.com|vkuseraudio\.net|vk-cdn\.net)$/i.test(url.hostname)&&
     !/\.(?:mp3|m3u8|aac|ogg|flac)$/i.test(url.pathname))return url.href
 }catch{}
 return musicIcon
}
function compactArt(src,hd=true){
 const initial=artwork(src)
 if(initial===musicIcon)return ''
 const u=new URL(initial)
 u.hash=''
 if(u.href.length<=300)return u.href
 // VK accepts literal commas in the list of sizes. Leave all other parameters intact.
 if(!/^sun\d+-\d+\.(vkuserphoto\.ru|userapi\.com)$/.test(u.hostname)||
    !/^\/s\/v1\/ig2\/[\w-]+\.jpg$/.test(u.pathname))return ''
 const sizes=u.searchParams.get('as')||''
 if(!/^\d+x\d+(,\d+x\d+)+$/.test(sizes))return ''
 let link=u.href.replace(/([?&]as=)[^&]+/,(_,prefix)=>prefix+sizes)
 if(hd&&sizes.split(',').includes('640x640')){
  link=link.replace(/([?&]cs=)(\d+)x0(?=&|$)/,(all,prefix,width)=>Number(width)<640?prefix+'640x0':all)
 }
 return link.length<=300?link:''
}
function frame(op,obj){
 const body=Buffer.from(JSON.stringify(obj)),header=Buffer.alloc(8)
 header.writeUInt32LE(op)
 header.writeUInt32LE(body.length,4)
 return Buffer.concat([header,body])
}
function field(value){
 const s=Array.from((value||'').trim()).slice(0,64).join('')
 return s.length===1?s+'\u200b':s
}
module.exports=function discord(connect=i=>net.createConnection('\\\\.\\pipe\\discord-ipc-'+i),report=()=>{},verify=async()=>true){
 let selected='',artGeneration=0
 const verified=new Map()
 function updateArt(src){
  const gen=++artGeneration
  selected=src
  const url=compactArt(src)
  if(!url)return musicIcon
  if(url===src)return url
  if(verified.has(url))return verified.get(url)
  async function check(){
   for(let attempt=0;attempt<2;attempt++){
    if(gen!==artGeneration||!current)return
    try{
     const candidate=attempt===0?url:compactArt(src,false)
     if(candidate&&await verify(candidate)){
      if(gen!==artGeneration||!current)return
      if(verified.size>=32)verified.delete(verified.keys().next().value)
      verified.set(url,candidate)
      current.assets.large_image=candidate
      level=0;lastError=0
      resetTimers();schedule()
      return
     }
    }catch{}
   }
  }
  queueMicrotask(check)
  return musicIcon
 }
 let signature,socket,ready=false,retry,flush,current,key='',sent=false
 let nonce,deadline,heartbeat,level=0,lastError=0
 function resetTimers(){
  clearTimeout(deadline);clearTimeout(heartbeat);nonce=null
 }
 function send(){
  if(!ready||!current||flush||socket.destroyed)return
  resetTimers()
  const activity={...current,assets:{...current.assets}}
  if(level>=1)activity.assets.large_image=musicIcon
  if(level>=2){delete activity.buttons;delete activity.status_display_type}
  if(level>=3)activity.assets={large_image:'vk',large_text:'VK Музыка'}
  if(level>=4)delete activity.assets
  nonce=randomUUID()
  socket.write(frame(1,{cmd:'SET_ACTIVITY',args:{pid:process.pid,activity},nonce}))
  sent=true
  deadline=setTimeout(()=>{report('timeout');socket?.destroy()},9000)
 }
 function reply(data){
  if(!nonce||nonce!==data.nonce)return
  resetTimers()
  if(data.evt==='ERROR'){
   lastError=Number(data.data?.code)||-1
   report('rejected',level,lastError)
   if(level<4){
    level++
    if(level===1&&current.assets.large_image===musicIcon)level++
    schedule()
   }else heartbeat=setTimeout(()=>{level=0;send()},60000)
   return
  }
  report('accepted',level,lastError,level===0&&current.assets.large_image!==musicIcon)
  heartbeat=setTimeout(send,45000)
 }
 function schedule(){
  if(!flush)flush=setTimeout(()=>{flush=null;send()},450)
 }
 function open(i=0){
  if(!current)return
  if(i>=10){report('offline');retry=setTimeout(open,15000);return}
  const s=socket=connect(i)
  let buf=Buffer.alloc(0)
  s.setTimeout(4000,()=>s.destroy())
  s.once('connect',()=>s.write(frame(0,{v:1,client_id})))
  s.on('error',()=>s.destroy())
  s.on('close',()=>{
   if(socket!==s)return
   socket=null
   resetTimers()
   const established=ready
   ready=sent=false
   if(established)retry=setTimeout(open,5000)
   else open(i+1)
  })
  s.on('data',chunk=>{
   if(socket!==s)return
   buf=Buffer.concat([buf,chunk])
   while(buf.length>=8){
    const op=buf.readUInt32LE(),len=buf.readUInt32LE(4)
    if(len>1048576||op===2)return s.destroy()
    if(buf.length<8+len)return
    let data
    try{data=JSON.parse(buf.subarray(8,8+len))}catch{return s.destroy()}
    buf=buf.subarray(8+len)
    if(op===1&&data?.cmd==='SET_ACTIVITY')reply(data)
    if(op===3)s.write(frame(4,data))
    if(op===1&&data?.evt==='READY'){
     s.setTimeout(0)
     ready=true
     send()
    }
   }
  })
 }
 function stop(){
  resetTimers();report('idle')
  clearTimeout(retry);clearTimeout(flush);flush=null
  artGeneration++;selected=''
  current=null;key=''
  const s=socket
  socket=null
  if(s&&sent&&!s.destroyed){
   s.end(frame(1,{cmd:'SET_ACTIVITY',args:{pid:process.pid,activity:null},nonce:randomUUID()}))
   s.setTimeout(1200,()=>s.destroy())
  }else s?.destroy()
  ready=sent=false
 }
 function sync(track,enabled,prefs=preferences()){
  if(!enabled||!track.title?.trim()){if(current)stop();return}
  const next=JSON.stringify([track.title,track.artist])
  const same=next===key
  const stamp=JSON.stringify([next,track.cover,track.album,track.audioId,prefs])
  if(same&&stamp===signature)return
  const newArt=!same||selected!==track.cover
  if(newArt){level=0;lastError=0;report('connecting')}
  resetTimers()
  key=next
  signature=stamp
  const album=prefs.album&&track.album?.trim()
  const caption=[prefs.caption,album].filter(Boolean).join(' · ')||'VK Музыка'
  current={type:2,details:field(track.title),state:field(track.artist)||undefined,
   status_display_type:prefs.display,
   assets:{large_image:newArt?updateArt(track.cover):current.assets.large_image,large_text:field(caption)},
   timestamps:same?current.timestamps:{start:Math.floor(Date.now()/1000)}}
  if(prefs.button)current.buttons=[musicButton(track)]
  schedule()
  if(!socket){clearTimeout(retry);open()}
  return !same
 }
 function progress(t,d){
  if(!current||!Number.isFinite(t)||!Number.isFinite(d)||t<0||t>=d||d>86400)return
  const start=Math.floor(Date.now()/1000-t),end=start+Math.ceil(d)
  if(current.timestamps.end&&Math.abs(start-current.timestamps.start)<3&&Math.abs(end-current.timestamps.end)<3)return
  current.timestamps={start,end}
  schedule()
 }
 return {sync,progress,stop}
}
function preferences(p){
 return {display:[0,1,2].includes(p?.display)?p.display:0,
  caption:typeof p?.caption==='string'?p.caption.replace(/[\x00-\x1f]/g,' ').trim().slice(0,48):'',
  album:p?.album!==false,button:p?.button!==false}
}
function bestCover(images){
 let best='',score=-1
 for(const item of images){
  if(!Array.isArray(item)||typeof item[0]!=='string'||artwork(item[0])===musicIcon)continue
  const size=Math.max(0,...String(item[1]).split(/\s+/).map(s=>{
   const match=/^(\d+)x(\d+)$/i.exec(s)
   return match?Math.min(+match[1],+match[2]):0
  }))
  if(size>=score){score=size;best=item[0]}
 }
 return best
}
function musicButton(track){
 if(/^-?\d{1,20}_\d{1,20}$/.test(track.audioId))return {label:'Слушать в VK',url:'https://vk.ru/audio'+track.audioId}
 const q=Array.from([track.artist,track.title].filter(Boolean).join(' ').toWellFormed())
 while(q.length&&encodeURIComponent(q.join('')).length>480)q.pop()
 return {label:'Найти в VK',url:'https://vk.ru/audio?q='+encodeURIComponent(q.join(''))}
}
module.exports.compactArt=compactArt
module.exports.preferences=preferences
module.exports.bestCover=bestCover
module.exports.musicButton=musicButton
