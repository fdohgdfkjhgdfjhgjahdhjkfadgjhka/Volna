'use strict'
const fs=require('node:fs')
function day(d){
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
module.exports=function history(file,enabled=true){
 let db={},current=null,since=0,timer=null,dirty=false
 try{db=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
 const recentFile=file+'.recent.json'
 let recent=[],pausedAt=0
 try{recent=JSON.parse(fs.readFileSync(recentFile,'utf8')).slice(0,100)}catch{}
 function save(){
  if(!dirty)return
  try{
   fs.writeFileSync(file+'.tmp',JSON.stringify(db))
   fs.renameSync(file+'.tmp',file)
   fs.writeFileSync(recentFile+".tmp",JSON.stringify(recent));fs.renameSync(recentFile+".tmp",recentFile)
   dirty=false
  }catch{console.warn('History write failed')}
 }
 function tick(now=Date.now()){
  if(!current)return
  let start=Math.max(since,now-90000)
  since=now
  while(start<now){
   const date=new Date(start),k=day(date)
   const end=Math.min(now,new Date(date.getFullYear(),date.getMonth(),date.getDate()+1).getTime())
   const items=db[k]??={}
   const entry=items[current.key]??={title:current.title,artist:current.artist,ms:0}
   entry.ms+=end-start;dirty=true;start=end
  }
 }
 function change(track,playing,now=Date.now()){
  const key=enabled&&playing&&track.title?JSON.stringify([track.artist,track.title]):null
  if(key===(current?.key??null))return
  tick(now)
  clearInterval(timer)
  current=key?{key,artist:track.artist,title:track.title}:null
  since=now
  if(!current)pausedAt=now
  if(current&&!(recent[0]?.key===key&&pausedAt&&now-pausedAt<1800000)){
   const items=db[day(new Date(now))]??={}
   const entry=items[key]??={title:track.title,artist:track.artist,ms:0}
   entry.plays=(entry.plays||0)+1
   recent.unshift({...current,at:now});recent.length=Math.min(100,recent.length)
   dirty=true
  }
  if(current)timer=setInterval(()=>{tick();save()},60000)
  else save()
 }
 function summary(days){
  tick()
  const date=new Date(),start=day(new Date(date.getFullYear(),date.getMonth(),date.getDate()-days+1))
  let total=0
  const tracks=new Map(),artists=new Map(),daily={}
  for(const [k,items] of Object.entries(db)){
   if(k<start)continue
   for(const [key,t] of Object.entries(items)){
    const row=tracks.get(key)||{...t,ms:0,plays:0};row.plays+=t.plays||0
    row.ms+=t.ms;tracks.set(key,row)
    const a=t.artist||'Без исполнителя'
    artists.set(a,(artists.get(a)||0)+t.ms)
    total+=t.ms;daily[k]=(daily[k]||0)+t.ms
   }
  }
  const top=arr=>arr.sort((a,b)=>b.ms-a.ms).slice(0,10)
  const week=Array.from({length:7},(_,i)=>{const d=new Date(date.getFullYear(),date.getMonth(),date.getDate()-6+i);return {label:d.toLocaleDateString('ru',{weekday:'short'}),ms:daily[day(d)]||0}})
  return {total,all:[...tracks.values()],recent,count:tracks.size,week,tracks:top([...tracks.values()]),artists:top([...artists].map(([artist,ms])=>({artist,ms})))}
 }
 function passport(offset=0){
  tick()
  const date=new Date(),first=new Date(date.getFullYear(),date.getMonth()-offset,1),prefix=day(first).slice(0,7)
  const days=new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
  const bars=Array(days).fill(0),songs=new Map(),artists=new Map()
  let total=0,best=0,streak=0
  for(const [k,items] of Object.entries(db)){
   if(k.slice(0,7)!==prefix)continue
   const i=Number(k.slice(-2))-1
   for(const [id,t] of Object.entries(items)){
    const row=songs.get(id)||{...t,ms:0}
    row.ms+=t.ms;songs.set(id,row)
    const name=t.artist||'Без исполнителя'
    artists.set(name,(artists.get(name)||0)+t.ms)
    total+=t.ms;bars[i]+=t.ms
   }
  }
  for(const ms of bars){streak=ms?streak+1:0;best=Math.max(best,streak)}
  const peak=Math.max(...bars)
  return {weekday:(first.getDay()+6)%7,month:first.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}),total,bars,best,active:bars.filter(Boolean).length,peak:peak?bars.indexOf(peak)+1:0,count:songs.size,artistCount:artists.size,artist:[...artists].sort((a,b)=>b[1]-a[1])[0],song:[...songs.values()].sort((a,b)=>b.ms-a.ms)[0]}
 }

 return {passport,change,summary,setEnabled(value){enabled=value;if(!enabled)change({},false)},stop(){change({},false);save()}}
}

