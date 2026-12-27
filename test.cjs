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
