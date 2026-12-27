'use strict'
function parseLyrics(text){
 const lines=[]
 const offset=Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)
 for(const line of text.split(/\r?\n/)){
   const words=line.replace(/\[\d+:\d+(?:[.:]\d+)?\]/g,'').trim()
   if(!words)continue
   const parts=Array.from(words.matchAll(/<(\d+):(\d+(?:\.\d+)?)>([^<]*)/g),m=>({time:+m[1]*60+Number(m[2])-offset/1000,text:m[3]}))
   const clean=words.replace(/<\d+:\d+(?:\.\d+)?>/g,'')
   for(const t of line.matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)){
     lines.push({time:Math.max(0,60*Number(t[1])+Number(t[2])+Number('0.'+(t[3]||0))-offset/1000),words:clean.slice(0,500),parts:parts.length?parts.slice(0,100):undefined})
     if(lines.length>=2500)return lines
   }
 }
 return lines.sort((a,b)=>a.time-b.time)
}
function lyricsResult(text){
 const lines=parseLyrics(text)
 return lines.length?{lines}:{plain:text.trim().slice(0,80000)}
}
if(typeof module!=='undefined')module.exports={parseLyrics,lyricsResult}

