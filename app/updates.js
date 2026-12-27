'use strict'
const fs=require('fs'),fsp=fs.promises,path=require('path'),crypto=require('crypto')
const {Readable,Transform}=require('stream'),{pipeline}=require('stream/promises')
const limit=350*1024*1024
const valid=v=>typeof v==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v)
function newer(v,old){
 if(!valid(v)||!valid(old))return false
 const a=v.split('.').map(Number),b=old.split('.').map(Number)
 for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i]
 return false
}
function verify(m){
 if(!valid(m.version)||!Number.isInteger(m.bytes)||m.bytes<=0||m.bytes>limit||!/^[a-f0-9]{64}$/.test(m.sha256))throw Error('Неверные данные релиза')
 const msg=Buffer.from([m.version,m.bytes,m.sha256].join('\n'))
 if(!crypto.verify(null,msg,fs.readFileSync(path.join(__dirname,'public.pem')),Buffer.from(m.signature||'','base64')))throw Error('Подпись релиза не подтверждена')
}
async function download(src){
 const initial=new URL(src),signal=AbortSignal.timeout(180000)
 let u=initial
 for(let i=0;i<6;i++){
  const github=initial.hostname==='github.com'&&['release-assets.githubusercontent.com','objects.githubusercontent.com','github-releases.githubusercontent.com'].includes(u.hostname)&&!u.port
  if(u.protocol!=='https:'||u.username||u.password||(!github&&u.origin!==initial.origin))throw Error('Недопустимый адрес перенаправления')
  const r=await fetch(u,{redirect:'manual',signal,credentials:'omit'})
  if(r.ok&&r.body)return r
  await r.body?.cancel()
  const next=r.headers.get('location')
  if(![301,302,303,307,308].includes(r.status)||!next)throw Error('Сервер обновлений недоступен')
  u=new URL(next,u)
 }
 throw Error('Слишком много перенаправлений')
}
module.exports=(app,settings,notify)=>{
 const folder=path.join(process.env.LOCALAPPDATA,'VolnaReleases')
 let again=false,busy=false,ready=null,generation=0
 const reset=()=>{generation++;if(ready)fsp.unlink(ready.dest).then(()=>fsp.rmdir(path.dirname(ready.dest))).catch(()=>{});ready=null}
 async function read(src,max){
  let stream
  if(/^https:\/\//i.test(src)){
   const r=await download(src)
   if(!r.ok||!r.body)throw Error('Сервер обновлений недоступен')
   stream=Readable.fromWeb(r.body)
  }else stream=fs.createReadStream(src)
  let n=0
  return stream.compose(new Transform({transform(chunk,_,cb){n+=chunk.length;cb(n>max?Error('Превышен размер файла'):null,chunk)}}))
 }
 async function check(){
  if(ready)return
  if(busy){again=true;return}
  busy=true
  const gen=generation,{source}=settings()
  let tmp
  try{
   notify('Проверяю обновления…')
   const parts=[]
   for await(const b of await read(source||path.join(folder,'latest.json'),16384))parts.push(b)
   const m=JSON.parse(Buffer.concat(parts));verify(m)
   if(gen!==generation)return
   if(!newer(m.version,app.getVersion()))return notify('Установлена актуальная версия '+app.getVersion())
   if(!settings().auto)return notify('Доступна '+m.version+'. Включите автообновления и повторите проверку.')
   const name='Volna-'+m.version+'-Setup-x64.exe'
   tmp=await fsp.mkdtemp(path.join(app.getPath('temp'),'volna-'))
   const dest=path.join(tmp,name),hash=crypto.createHash('sha256')
   const stream=await read(source?new URL(name,source).href:path.join(folder,name),m.bytes)
   await pipeline(stream,new Transform({transform(b,_,cb){hash.update(b);cb(null,b)}}),fs.createWriteStream(dest,{flags:'wx'}))
   if(gen!==generation||!settings().auto)return
   if((await fsp.stat(dest)).size!==m.bytes||hash.digest('hex')!==m.sha256)throw Error('Повреждён файл обновления')
   ready={dest,m};tmp=null;notify('Версия '+m.version+' установится при выходе через меню')
  }catch(e){if(gen===generation)notify(e.code==='ENOENT'?'В папке пока нет релизов':/^[А-Я]/.test(e.message)?e.message:'Не удалось проверить обновления')}
  finally{if(tmp)await fsp.rm(tmp,{recursive:true,force:true}).catch(()=>{});busy=false;if(again){again=false;await check()}}
 }
 function start(){
  const auto=()=>{if(settings().auto&&!ready)check()}
  setTimeout(auto,5000).unref();setInterval(auto,6*3600000).unref()
  app.once('will-quit',()=>{
   if(!ready||!settings().auto||process.defaultApp)return
   try{
    const {dest,m}=ready;verify(m)
    const fd=fs.openSync(dest,'r'),h=crypto.createHash('sha256'),buf=Buffer.alloc(1048576)
    try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null)))h.update(buf.subarray(0,n))}finally{fs.closeSync(fd)}
    if(h.digest('hex')!==m.sha256)return
    const child=require('child_process').spawn(dest,['/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/NOICONS','/SP-','/DIR='+path.dirname(process.execPath)],{detached:true,stdio:'ignore',windowsHide:true})
    child.on('error',()=>{});child.unref()
   }catch{}
  })
 }
 return {check,reset,start,folder}
}
module.exports.download=download;module.exports.verify=verify;module.exports.newer=newer
