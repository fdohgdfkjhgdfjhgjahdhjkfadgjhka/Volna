'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const policy=require('./app/policy'),updates=require('./app/updates')
test('VK navigation policy',()=>{
 for(const s of ['https://vk.ru/audio','https://www.vk.com/artist/demo'])assert(policy.isMusicPage(s))
 for(const s of ['https://vk.ru.example.org/audio','https://vk.ru@invalid.example/audio','http://vk.ru/audio','file:///test','https://vk.ru:444/audio'])assert(!policy.allowed(s))
 assert(!policy.isMusicPage('https://vk.ru/im'))
})
test('version ordering',()=>{
 assert(updates.newer('2.10.0','2.9.9'))
 for(const s of ['2.0.1','1.9.9','2.0.2-dev','a.b.c'])assert(!updates.newer(s,'2.0.1'))
})
test('redirect rules',async t=>{
 const start='https://github.com/example/project/releases/latest/download/latest.json'
 let next='https://release-assets.githubusercontent.com/download'
 t.mock.method(global,'fetch',async u=>u.href===start?Response.redirect(next):new Response('ok'))
 assert.equal(await (await updates.download(start)).text(),'ok')
 for(next of ['https://example.com/asset','http://github.com/unsafe','https://user@github.com/demo',start])await assert.rejects(updates.download(start))
})
test('settings persistence, timer and source validation',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'volna-settings-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const load=()=>require('./app/studio')({getPath:()=>dir,getVersion:()=>require('./app/package.json').version},()=>{},()=>{})
 const s=load()
 assert((await s.apply({source:'file:///tmp/manifest'})).error)
 assert((await s.apply({source:'https://example.com/latest.json'})).source)
 await s.apply({bg:'#121212',tint:'#aaffdd',radius:8,custom:true})
 assert.equal(load().state().custom.radius,8)
 assert((await s.apply({minutes:1})).deadline>Date.now())
 assert.equal((await s.apply({minutes:0})).deadline,0)
 fs.writeFileSync(path.join(dir,'studio20.json'),JSON.stringify({auto:false,source:'file:///test',custom:{bg:'bad'}}))
 const restored=load().state()
 assert.equal(restored.auto,false);assert.equal(restored.source,'');assert.equal(restored.custom,null)
})

test('Discord IPC playback lifecycle',async t=>{
 const {EventEmitter}=require('node:events')
 const wait=()=>new Promise(r=>setTimeout(r,550))
 const packets=[]
 let pipe
 const rpc=require('./app/discord')(()=>{
  pipe=new EventEmitter()
  pipe.setTimeout=()=>{}
  pipe.destroy=()=>pipe.emit('close')
  pipe.write=pipe.end=b=>packets.push([b.readUInt32LE(),JSON.parse(b.subarray(8))])
  return pipe
 })
 t.after(rpc.stop)
 const track={title:'Песня',artist:'Группа'}
 rpc.sync(track,false)
 assert.equal(pipe,undefined)
 rpc.sync(track,true)
 pipe.emit('connect')
 assert.equal(packets[0][0],0)
 function receive(op,data){
  const payload=Buffer.from(JSON.stringify(data)),header=Buffer.alloc(8)
  header.writeUInt32LE(op);header.writeUInt32LE(payload.length,4)
  pipe.emit('data',header.subarray(0,5))
  pipe.emit('data',Buffer.concat([header.subarray(5),payload]))
 }
 receive(1,{evt:'READY'})
 receive(3,{ping:1})
 assert.equal(packets.at(-1)[0],4)
 rpc.progress(10,180)
 await wait()
 const activity=()=>packets.at(-1)[1].args.activity
 assert.equal(activity().type,2)
 assert.equal(activity().assets.large_text,'VK Музыка')
 assert.equal(new URL(activity().assets.large_image).hostname,'play-lh.googleusercontent.com')
 assert.equal(activity().details,track.title)
 assert.equal(activity().state,track.artist)
 assert.equal(activity().timestamps.end-activity().timestamps.start,180)
 const start=activity().timestamps.start
 rpc.sync(track,true)
 rpc.progress(11,180)
 await wait()
 assert.equal(packets.length,3)
 rpc.progress(90,180)
 await wait()
 assert.ok(activity().timestamps.start<start-70)
 const timeline=activity().timestamps
 const cover='https://sun9-1.userapi.com/demo.jpg?size=500'
 rpc.sync({...track,cover},true)
 await wait()
 assert.equal(activity().assets.large_image,cover)
 assert.deepEqual(activity().timestamps,timeline)
 const prefs={display:2,caption:'В пути',album:true,button:true}
 const full={...track,cover,album:'Альбом',audioId:'-123_456'}
 rpc.sync(full,true,prefs)
 await wait()
 assert.deepEqual(activity().buttons,[{label:'Слушать в VK',url:'https://vk.ru/audio-123_456'}])
 assert.equal(activity().status_display_type,2)
 assert.equal(activity().assets.large_text,'В пути · Альбом')
 assert.deepEqual(activity().timestamps,timeline)
 rpc.sync(full,true,{...prefs,button:false,album:false})
 await wait()
 assert.equal(activity().buttons,undefined)
 assert.equal(activity().assets.large_text,'В пути')
 assert.deepEqual(activity().timestamps,timeline)
 rpc.sync({...track,title:'Следующая',cover:'https://userapi.com.example.org/test.jpg'},true)
 await wait()
 assert.equal(activity().details,'Следующая')
 assert.equal(new URL(activity().assets.large_image).hostname,'play-lh.googleusercontent.com')
 rpc.sync(track,false)
 assert.equal(activity(),null)
 rpc.sync(track,true)
 pipe.emit('connect')
 receive(1,{evt:'READY'})
 await wait()
 assert.equal(activity().details,track.title)
 rpc.stop()
 assert.equal(activity(),null)
})
test('Discord cover selection and public VK links',()=>{
 const rpc=require('./app/discord')
 const src='https://sun9-1.userapi.com/'
 assert.equal(rpc.bestCover([[src+'a.jpg','600x600'],[src+'b.jpg','64x64'],['https://example.org/c.jpg','900x900']]),src+'a.jpg')
 assert.equal(rpc.bestCover([[src+'a.mp3','500x500']]),'')
 const b=rpc.musicButton({audioId:'1_2?private=x',title:'Ночь & День',artist:'Группа'})
 assert.equal(b.label,'Найти в VK')
 assert.equal(new URL(b.url).searchParams.get('q'),'Группа Ночь & День')
 assert.deepEqual(rpc.preferences({display:7,caption:'  test\n ',button:false}),{display:0,caption:'test',album:true,button:false})
})
test('VK section names do not appear as albums',()=>{
 const source=fs.readFileSync(path.join(__dirname,'app/main.js'),'utf8')
 const read=source.match(/function readMusic\(\)\{[\s\S]*?\n\}/)[0]
 const doc={querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null}
 const run=album=>require('node:vm').runInNewContext('('+read+')()',{document:doc,navigator:{mediaSession:{metadata:{album,title:'Song',artist:'Artist'}}}})
 assert.equal(run('Популярное').album,'')
 assert.equal(run('Альбом').album,'Альбом')
})
test('Discord retries rejected artwork and confirms the status',async t=>{
 const pipe=new (require('node:events').EventEmitter)()
 const sent=[],states=[]
 pipe.setTimeout=pipe.destroy=pipe.end=()=>{}
 pipe.write=b=>sent.push(JSON.parse(b.subarray(8)))
 const receive=obj=>{
  const buf=Buffer.from(JSON.stringify(obj)),header=Buffer.alloc(8)
  header.writeUInt32LE(1);header.writeUInt32LE(buf.length,4)
  pipe.emit('data',Buffer.concat([header,buf]))
 }
 const rpc=require('./app/discord')(()=>pipe,(...s)=>states.push(s))
 t.after(rpc.stop)
 rpc.sync({title:'Track',artist:'Artist',cover:'https://sun.userapi.com/test.jpg'},true)
 receive({evt:'READY'})
 await new Promise(r=>setTimeout(r,550))
 const first=sent.at(-1)
 receive({cmd:'SET_ACTIVITY',nonce:first.nonce,evt:'ERROR',data:{code:4000}})
 await new Promise(r=>setTimeout(r,550))
 const second=sent.at(-1)
 assert.notEqual(first.nonce,second.nonce)
 assert.equal(new URL(second.args.activity.assets.large_image).hostname,'play-lh.googleusercontent.com')
 assert.deepEqual(first.args.activity.buttons,second.args.activity.buttons)
 receive({cmd:'SET_ACTIVITY',nonce:second.nonce,evt:null})
 assert.deepEqual(states.at(-1),['accepted',1,4000,false])
 rpc.stop()
 assert.equal(states.at(-1)[0],'idle')
})
const longVKCover='https://sun9-69.vkuserphoto.ru/s/v1/ig2/'+'a'.repeat(94)+'.jpg?as='+[32,48,72,108,160,240,360,480,540,640,720,1080,1280,1440,1500].map(n=>n+'x'+n).join('%2C')+'&cs=240x0&from=bu&quality=95'
test('Discord VK image URL fits 300 characters without stripping parameters',()=>{
 const {compactArt}=require('./app/discord')
 const src=longVKCover,url=compactArt(src)
 assert.equal(src.length,319)
 assert.equal(url.length,291)
 assert.equal(url,src.replaceAll('%2C',',').replace('240x0','640x0'))
 assert.equal(compactArt(src,false),src.replaceAll('%2C',','))
 assert.equal(compactArt(src.replace('vkuserphoto.ru','invalid.example')),'')
 assert.equal(compactArt(src+'&tooLong=123456789'),'')
 const small='https://sun9-1.userapi.com/test.jpg?sign=abc%2Cxyz'
 assert.equal(compactArt(small),small)
})
test('Discord covers survive slow responses, track changes and failed HD request',async t=>{
 const pipe=new (require('node:events').EventEmitter)(),packets=[]
 pipe.setTimeout=pipe.destroy=pipe.end=()=>{}
 pipe.write=b=>packets.push(JSON.parse(b.subarray(8)))
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 const mod=require('./app/discord')
 let done
 const rpc=mod(()=>pipe,()=>{},url=>url.includes('sun9-69')?new Promise(r=>done=r):!url.includes('cs=640x0'))
 t.after(rpc.stop)
 rpc.sync({title:'One',cover:longVKCover},true)
 const ready=Buffer.from('{"evt":"READY"}'),head=Buffer.alloc(8)
 head.writeUInt32LE(1);head.writeUInt32LE(ready.length,4)
 pipe.emit('data',Buffer.concat([head,ready]))
 await wait(5)
 const cover=longVKCover.replace('sun9-69','sun9-58')
 rpc.sync({title:'Two',cover},true)
 rpc.progress(50,120)
 await wait(550)
 done(true)
 await wait(550)
 const a=packets.at(-1).args.activity
 assert.equal(a.details,'Two')
 assert.equal(a.assets.large_image,mod.compactArt(cover,false))
 assert.equal(a.timestamps.end-a.timestamps.start,120)
 assert.equal(a.buttons.length,1)
})
