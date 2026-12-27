'use strict'
const {net}=require('electron')
const {lyricsResult}=require('./lyrics')
const cache=new Map()
let request
function cancel(){request?.abort();request=null}
async function search({artist,title}){
 cancel()
 if(!title||!artist)return {error:'Сначала выберите трек в каталоге.'}
 const key=JSON.stringify([artist,title])
 if(cache.has(key))return cache.get(key)
 const ctrl=new AbortController()
 request=ctrl
 const timeout=setTimeout(()=>ctrl.abort(),11000)
 try{
   const url=new URL('https://lrclib.net/api/search')
   url.searchParams.set('track_name',title)
   url.searchParams.set('artist_name',artist.split(/,| feat\.? /i)[0].trim())
   const r=await net.fetch(url.href,{signal:ctrl.signal,credentials:'omit',redirect:'error',headers:{'User-Agent':'Volna/2.0.1 (Windows desktop music player)'}})
   if(!r.ok)throw Error('offline')
   const data=await r.json()
   const norm=s=>String(s).normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase().replaceAll('ё','е')
   const matches=data.filter(x=>norm(x.trackName)===norm(title)&&norm(x.artistName).includes(norm(url.searchParams.get('artist_name'))))
   const hit=matches.find(x=>x.syncedLyrics)||matches.find(x=>x.plainLyrics)
   if(!hit)return {error:'Текст не найден. Можно открыть свой файл LRC.'}
   const result=lyricsResult((hit.syncedLyrics||hit.plainLyrics).slice(0,100000))
   if(cache.size>=12)cache.delete(cache.keys().next().value)
   cache.set(key,result)
   return result
 }catch{return {error:'Не удалось получить текст. Проверьте соединение или откройте LRC.'}}
 finally{clearTimeout(timeout);if(request===ctrl)request=null}
}
module.exports={search,cancel}

