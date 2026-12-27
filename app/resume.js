'use strict'
const fs=require('node:fs')
module.exports=function makeResume(file){
 let saved=null,active=false,restoring=false,timer,delayed,attempts=0
 const key=t=>JSON.stringify([t.artist,t.title])
 try{const item=JSON.parse(fs.readFileSync(file,'utf8'));if(typeof item.title==='string'&&typeof item.artist==='string'&&Number.isFinite(item.at)&&item.at>=3)saved=item}catch{}
 let previous='',live=false,applied=false
 function save(t,at){
  if(!t.title||!Number.isFinite(at)||at<0||at>86400)return
  const next={title:t.title,artist:t.artist,at:Math.floor(at)}
  if(JSON.stringify(saved)===JSON.stringify(next))return
  try{
   fs.writeFileSync(file+'.tmp',JSON.stringify(next))
   fs.renameSync(file+'.tmp',file)
   saved=next
  }catch{}
 }
 function attach(wc,read){
   function access(action,n=0){
    if(wc.isDestroyed())return Promise.resolve(null)
    return wc.executeJavaScript(`window.__volnaAudio13?.("${action}",${Number(n)})??null`).catch(()=>null)
   }
   async function checkpoint(){
    const t=read()
    if(!live||restoring||!t.title||wc.isDestroyed())return
    const at=await access('position')
    if(!restoring&&key(t)===key(read()))save(t,at)
   }
   async function restore(){
    const t=read()
    if(!saved||key(saved)!==key(t)||!active||applied){restoring=false;return}
    const at=await access('position')
    if(!active||!saved||key(read())!==key(saved))return
    if(at!==null&&at>3){applied=true;restoring=false;return}
    if(at!==null&&await access('seek',saved.at)){applied=true;restoring=false;return}
    if(++attempts<7)delayed=setTimeout(restore,350)
    else restoring=false
   }
   function sync(t,playing){
    const changed=previous!==key(t)
    if(!changed&&playing===active)return
    if(changed){
     previous=key(t);live=false;restoring=false;clearTimeout(delayed)
    }
    active=playing
    clearInterval(timer)
    if(!t.title)return
    if(active){
      live=true
      if(!applied&&saved&&key(saved)===previous&&saved.at>=3){
       attempts=0;restoring=true;clearTimeout(delayed);delayed=setTimeout(restore,180)
      }else if(!changed||!saved||key(saved)!==previous)applied=true
      timer=setInterval(checkpoint,30000)
    }else if(live&&!restoring)checkpoint()
   }
   return {sync,checkpoint,volume:n=>access('volume',n),level:()=>access('level'),stop(){clearInterval(timer);clearTimeout(delayed);live=false;active=false;restoring=false;previous=''}}
 }
 return {attach}
}
