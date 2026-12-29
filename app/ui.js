'use strict'
const el=id=>document.getElementById(id)
function icon(button,d){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24')
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d',d);svg.append(path)
 button.querySelector('svg')?.remove();button.prepend(svg)
}
let state={},lyrics=[],current=-1,position=null,manual=false,period=7,request=0,accent='',cover=''
let passOpen=false,monthOffset=0,passRequest=0
async function drawPass(){
 const generation=++passRequest
 const result=await volna.passport(monthOffset)
 if(!result||generation!==passRequest)return
 el('month').textContent=result.month
 el('older').disabled=monthOffset>=120
 el('newer').disabled=monthOffset===0
 el('played').textContent=time(result.total)
 el('topArtist').textContent=result.artist?.[0]||'Пока нет музыки'
 el('topSong').textContent=result.song?.title||'—'
 el('songArtist').textContent=result.song?.artist||''
 const max=Math.max(1,...result.bars)
 el('days').replaceChildren(...result.bars.map((n,i)=>{
  const bar=document.createElement('i')
  bar.style.height=Math.max(3,78*n/max)+'px'
  bar.title=(i+1)+' · '+time(n)
  if(i+1===result.peak)bar.className='peak'
  return bar
 }))
 el('calendar15').replaceChildren(...['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>textNode('span',d)),...result.bars.map((n,i)=>{
  const cell=textNode('span',i+1)
  if(!i)cell.style.gridColumnStart=result.weekday+1
  cell.style.background='color-mix(in srgb,var(--accent) '+(n?Math.ceil(12+n/max*55):0)+'%,#ffffff08)'
  cell.title=time(n);return cell
 }))
 el('peak').textContent=result.peak?'Самый музыкальный день — '+result.peak+' число · '+time(max):'За этот месяц пока нет данных'
 el('numbers').replaceChildren(...[[result.count,'Треков'],[result.artistCount,'Исполнителей'],[result.active,'Дней с музыкой'],[result.best,'Дней подряд']].map(([n,label])=>{
  const col=document.createElement('div')
  col.append(textNode('b',String(n)),textNode('small',label));return col
 }))
}
function showPass(){
 el('pass').hidden=!passOpen
 for(const x of document.querySelectorAll('#periods,.summary,.lists'))x.hidden=passOpen
 el('passport').textContent=passOpen?'← Статистика':'Паспорт месяца ↗'
 el('historyPage').scrollTop=0
 if(passOpen)drawPass();else stats()
}
document.documentElement.addEventListener('mouseenter',()=>{if(state.island)volna.action('expand')})
document.documentElement.addEventListener('mouseleave',()=>{if(state.island)volna.action('collapse')})
document.addEventListener('contextmenu',e=>{if(state.mini){e.preventDefault();volna.action('menu')}})
document.addEventListener('keydown',e=>{if(e.key==='Tab'&&state.island)document.body.classList.add('tabFocus')})
document.addEventListener('pointerdown',()=>document.body.classList.remove('tabFocus'))
let volumeFrame
el('volume').oninput=e=>{
 const value=+e.target.value
 el('percent').textContent=value+'%'
 cancelAnimationFrame(volumeFrame)
 volumeFrame=requestAnimationFrame(()=>volna.volume(value/100))
}
volna.level(value=>{
 if(value===null){el('percent').textContent='—';el('volume').title='Сначала запустите трек';return}
 el('volume').disabled=!state.playing;el('volume').value=Math.round(value*100)
 el('percent').textContent=el('volume').value+'%'
 el('volume').title='Громкость'
})


const localActions={
 toIsland:()=>volna.action('island'),
 older:()=>{monthOffset=Math.min(120,monthOffset+1);drawPass()},
 newer:()=>{monthOffset=Math.max(0,monthOffset-1);drawPass()},
 passport:()=>{passOpen=!passOpen;showPass()},
 mini:()=>volna.action(state.island?'island':'mini'),
 art:()=>volna.action(state.island?'openMain':state.mini?'mini':'player'),
 openText:()=>volna.action('lyrics'),
 find:()=>findLyrics(false),
 local:()=>el('file').click(),
 sync:()=>{manual=false;highlight(true)}
}
for(const button of document.querySelectorAll('button')){
 if(button.dataset.icon)icon(button,button.dataset.icon)
 if(button.title)button.setAttribute('aria-label',button.title)
 button.onclick=button.dataset.days?()=>{period=+button.dataset.days;stats()}:localActions[button.id]||(()=>volna.action(button.id))
}
function time(ms){
 const sec=Math.floor(ms/1000)
 return sec>=3600?Math.floor(sec/3600)+' ч '+Math.floor(sec/60%60)+' мин':sec>=60?Math.floor(sec/60)+' мин '+sec%60+' с':sec+' с'
}
function textNode(tag,value){
 const n=document.createElement(tag);n.textContent=value;return n
}
async function stats(){
 const days=period
 const data=await volna.stats(days)
 if(!data||period!==days)return
 for(const btn of el('periods').children)btn.classList.toggle('active',+btn.dataset.days===days)
 el('total').textContent=time(data.total)
 el('count').textContent='Разных треков · '+data.count
 const peak=Math.max(1,...data.week.map(d=>d.ms))
 el('chart').replaceChildren(...data.week.map(d=>{
   const bar=document.createElement('i');bar.style.height=Math.max(3,86*d.ms/peak)+'px'
   const col=textNode('div',d.label);col.prepend(bar);col.title=time(d.ms);return col
 }))
 el('chart').hidden=days===1
 el('chart').title='Последние семь дней'
 for(const type of ['artists','tracks']){
  const rows=data[type].map((r,i)=>{
   const row=document.createElement('div');row.className='entry'
   const label=textNode('b',r.title||r.artist);label.title=label.textContent
   if(r.title)label.append(textNode('small',r.artist+(r.plays?' · '+r.plays+' ×':'')))
   row.append(textNode('span',String(i+1).padStart(2,'0')),label,textNode('small',time(r.ms)));return row
  })
  el(type).replaceChildren(...(rows.length?rows:[textNode('small','За этот период прослушиваний пока нет.')]))
 }
}
let lookupTimer,lookupStatus='idle'
function trackKey(){return JSON.stringify([state.artist,state.title])}
function cancelLookup(){
 clearTimeout(lookupTimer)
 request++
 lookupStatus='idle'
 el('find').disabled=!state.title
}
async function findLyrics(automatic){
 clearTimeout(lookupTimer)
 const id=++request
 lookupStatus=automatic?'auto':'manual'
 el('find').disabled=true
 el('lines').textContent='Ищем текст в LRCLIB…'
 el('hint').textContent='В LRCLIB отправлены название песни и исполнитель.'
 try{
  const result=await volna.lyrics(trackKey(),automatic)
  if(id===request)renderLyrics(result)
 }catch{
  if(id===request)renderLyrics({error:'Не удалось получить текст. Попробуйте ещё раз.'})
 }finally{
  if(id===request){lookupStatus='done';el('find').disabled=false}
 }
}
function scheduleLyrics(s){
 const wanted=s.options.autoLyrics&&!s.options.game&&s.artist&&s.title&&(s.islandEnabled||s.page==='lyrics')
 if(!wanted){
  if(lookupStatus==='pending'||lookupStatus==='auto'){
   cancelLookup()
   renderLyrics()
  }
  return
 }
 if(lookupStatus!=='idle'||lyrics.length)return
 lookupStatus='pending'
 lookupTimer=setTimeout(()=>findLyrics(true),650)
}
let repeated=new Set()
function chorusLines(lines){
 const pairs=new Map(),marks=new Set()
 const words=lines.map(l=>l.words.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' '))
 for(let i=1;i<words.length;i++){
  if(!words[i].trim()||!words[i-1].trim())continue
  const pair=words[i-1]+'|'+words[i],prev=pairs.get(pair)
  if(prev===undefined)pairs.set(pair,i)
  else if(i-prev>=3)for(const n of [prev-1,prev,i-1,i])marks.add(n)
 }
 return marks
}
function showVerse(){
 if(!state.island){
  if(lyrics.length)volna.verse(lyrics[current]?.words||'',trackKey(),lyrics[current]?.parts,repeated.has(current))
  return
 }
 const words=state.verse||''
 const verse=el('verse')
 verse.hidden=!words
 verse.textContent=words||''
 verse.title=words||'';if(words){wordRow(verse,state.parts);sing(position??0)}
}
volna.onVerse((words,parts)=>{if(state.island){state.verse=words;state.parts=parts;showVerse()}})
function highlight(force=false){
 if(position===null||!lyrics.length)return
 let lo=0,hi=lyrics.length
 while(lo<hi){const mid=(lo+hi)>>1;if(lyrics[mid].time<=position)lo=mid+1;else hi=mid}
 const next=lo-1
 if(current===next&&!force)return
 const box=el('lines')
 box.children[current]?.classList.remove('current')
 current=next;showVerse()
 const row=box.children[next]
 if(row){
  row.classList.add('current')
  if(!manual&&state.visible&&!state.mini&&state.page==="lyrics")box.scrollTo({top:box.scrollTop+row.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight*.38,behavior:force?'instant':'smooth'})
 }
}
function renderLyrics(result={}){
 lyrics=result.lines||[];repeated=chorusLines(lyrics);current=-1;manual=false
 volna.lines(lyrics.length>0,trackKey());showVerse()
 const box=el('lines')
 box.replaceChildren()
 if(lyrics.length){if(state.visible&&state.page==='lyrics')box.append(...lyrics.map(l=>{const row=textNode('div',l.words);wordRow(row,l.parts);return row}))}
 else box.textContent=result.plain||result.error||'Откройте файл с текстом или найдите слова текущей песни.'
 el('hint').textContent=lyrics.length?(position===null?'Ждём позицию трека от VK.':'Строки подсвечиваются по времени плеера VK.'):(result.plain?'Для этого текста нет временных меток.':'Поиск отправит название песни и исполнителя в LRCLIB.')
 el('sync').disabled=!lyrics.length
 box.scrollTop=0;highlight(true)
}
el('lines').onwheel=()=>{manual=true}
el('lines').onpointerdown=()=>{manual=true}
el('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 cancelLookup();lookupStatus='local'
 const id=++request;el('find').disabled=false
 if(file.size>500000)return renderLyrics({error:'Выберите текстовый файл до 500 КБ.'})
 const text=await file.text()
 if(id===request)renderLyrics(lyricsResult(text.slice(0,100000)))
}
volna.time(t=>{
 if(lyrics.length&&position===null)el('hint').textContent='Строки подсвечиваются по времени плеера VK.'
 el('pos').textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
 position=t;highlight();sing(t)
})
function color(){
 if(!state.options.dynamic||state.options.game||!state.visible||!cover)return
 const img=el('image')
 if(!img.complete||!img.naturalWidth)return
 if(!accent){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=12
  const ctx=canvas.getContext('2d')
  try{
   ctx.drawImage(img,0,0,12,12)
   const p=ctx.getImageData(0,0,12,12).data
   let x=0,y=0
   for(let i=0;i<p.length;i+=4){x+=2*p[i]-p[i+1]-p[i+2];y+=1.732*(p[i+1]-p[i+2])}
   accent=Math.hypot(x,y)<150?'#b9a2ff':'hsl('+Math.round(Math.atan2(y,x)*180/Math.PI)+' 72% 77%)'
  }catch{return}
 }
 document.documentElement.style.setProperty('--art20',accent)
}
async function artwork(s){
 const img=el('image'),large=el('large')
 const url=s.options.game?'':s.cover||''
 if(!s.options.dynamic||s.options.game)document.documentElement.style.removeProperty('--art20')
 if(s.options.game&&s.options.ultra){img.removeAttribute('src');large.removeAttribute('src');img.hidden=large.hidden=true;cover='';return}
 if(!s.visible){large.removeAttribute('src');large.hidden=true;return}
 if(cover!==url){
  cover=url;accent=''
  document.documentElement.style.removeProperty('--art20')
  if(!url){replaceArt(img,'');replaceArt(large,'');return}
  const src=await volna.cover()
  if(cover!==url||!state.visible)return
  replaceArt(img,src||url,()=>{
   color()
   if(state.visible&&['player','lyrics'].includes(state.page)&&!state.mini)replaceArt(large,img.src)
  })
  return
 }
 if(s.options.dynamic&&!s.options.game)color()
 if(cover&&img.getAttribute('src')&&['player','lyrics'].includes(state.page)&&!state.mini&&large.src!==img.src){
  replaceArt(large,img.src)
 }
}
volna.trim(()=>{
 for(const id of ['large','image'])replaceArt(el(id),'')
 cover='';accent=''
 if(lyrics.length)el('lines').replaceChildren()
 if(state.page!=='stats')for(const id of ['artists','tracks','calendar15','days','chart'])el(id).replaceChildren()
})
volna.listen(s=>{
 const last=state;state=s
 const changed=s.title!==last.title||s.artist!==last.artist
 const rpc=el('presence')
 rpc.setAttribute('aria-pressed',String(s.options.discord))
 rpc.title=s.options.discord?'Скрыть трек в Discord':'Показывать трек в Discord'
 const game=s.options.game
 const vinyl=s.options.vinyl&&!game&&s.page==='player'&&!s.mini
 document.body.classList.toggle('vinyl',vinyl)
 document.body.classList.toggle('spin18',vinyl&&s.visible&&s.playing)
 el('vinyl').setAttribute('aria-pressed',String(s.options.vinyl))
 el('vinyl').classList.toggle('active',s.options.vinyl)
 if(changed)el('arm').style.removeProperty('rotate')
 document.body.classList.toggle('sleep17',!s.visible)
 if(!s.visible&&last.visible)for(const anim of document.getAnimations())anim.cancel()
 if(s.cinema!==last.cinema||s.visible!==last.visible)cursor17()
 if(changed&&s.title&&favorites15.some(t=>sameSong(t,s)))syncHeart()
 if(!s.visible&&!last.visible&&last.options&&s.page===last.page&&s.mini===last.mini&&s.islandEnabled===last.islandEnabled&&JSON.stringify(s.options)===JSON.stringify(last.options)){
  if(changed){
   cancelLookup();position=null;el('pos').textContent='';el('find').disabled=false
   renderLyrics();scheduleLyrics(s)
  }
  return
 }
 featureView(s,last,changed)
 if(s.island!==last.island)document.body.classList.remove('tabFocus')
 document.body.classList.toggle('island',s.island)
 document.body.classList.toggle('expanded',s.expanded)
 if(s.pinned!==last.pinned){
  const pin=el('pin')
  pin.title=s.pinned?'Открепить':'Закрепить раскрытым'
  pin.setAttribute('aria-label',pin.title)
  pin.setAttribute('aria-pressed',String(s.pinned))
 }
 document.body.classList.toggle('running',s.playing)
 el('smallStatus').textContent=game?'ИГРОВОЙ РЕЖИМ':s.playing?'ИГРАЕТ':'ПАУЗА'
 el('game').title=s.autoActive?'Автоматический игровой режим включён':'Игровой режим'
 if(s.visible&&s.page==='stats'&&passOpen&&(!last.visible||last.page!==s.page||last.playing!==s.playing||changed))drawPass()
 if(s.mini!==last.mini||s.expanded!==last.expanded||s.playing!==last.playing){
  el('volume').disabled=true
  el('percent').textContent='—'
 }
 if(s.island&&!last.island&&document.body.matches(':hover'))volna.action('expand')
 document.body.classList.toggle('mini',s.mini)
 document.body.classList.toggle('game',game)
 el('bar').hidden=!s.loading||s.page!=='catalog'||!s.visible
 el('back').disabled=!s.back&&s.page==='catalog'
 for(const id of ['catalog','player','lyrics','stats','game','compact','dynamic']){
  const on=id==='game'?game:id==='compact'?s.compact:id==='dynamic'?s.options.dynamic:id===s.page
  el(id).classList.toggle('active',on);el(id).setAttribute('aria-pressed',String(on))
 }
 el('compact').hidden=s.page!=='catalog'
 el('login').hidden=s.signed
 el('lyrics').disabled=game
 if(s.island&&!last.island){
  icon(el('mini'),'M6 6l12 12M6 18L18 6')
  el('art').title='Открыть Волну'
  el('art').setAttribute('aria-label',el('art').title)
 }
 el('mini').title=s.island?'Выключить остров':s.mini?'Развернуть':'Мини-плеер'
 el('mini').setAttribute('aria-label',el('mini').title)
 if(!s.island&&s.islandEnabled!==last.islandEnabled){
  for(const id of ['island','toIsland']){
   const b=el(id)
   b.title=s.islandEnabled?'Выключить остров':'Включить остров'
   b.classList.toggle('active',s.islandEnabled)
   b.setAttribute('aria-pressed',String(s.islandEnabled))
   b.setAttribute('aria-label',b.title)
  }
 }
 el('error').hidden=!s.error||s.page!=='catalog'
 el('error').querySelector('p').textContent=s.error
 el('track').title=s.title||'';el('artist').title=s.artist||''
 el('track').textContent=s.title||'VK Музыка'
 el('artist').textContent=s.artist||'Выберите трек для воспроизведения'
 el('stage').hidden=!['player','lyrics'].includes(s.page)
 el('hero').hidden=s.page==='lyrics'
 el('words').hidden=s.page!=='lyrics'
 el('historyPage').hidden=s.page!=='stats'
 el('history').textContent=s.options.history?'Приостановить учёт':'Включить учёт'
 if(s.visible&&s.page==='stats'&&!passOpen&&(last.page!==s.page||last.playing!==s.playing||changed||last.visible!==s.visible))stats()
 el('status').textContent=(game?'ИГРОВОЙ РЕЖИМ  ·  ':'')+(s.playing?'СЕЙЧАС ИГРАЕТ':s.title?'НА ПАУЗЕ':'ВОЛНА')
 el('song').textContent=s.title||'Выберите трек'
 el('by').textContent=s.artist||'Откройте каталог VK Музыки'
 el('lyricsTitle').textContent=[s.artist,s.title].filter(Boolean).join(' — ')||'Текст песни'
 if(changed&&!s.island){
  cancelLookup();position=null;el('pos').textContent='';el('find').disabled=false;renderLyrics()
 }
 if(!s.island){
  if(lookupStatus==='manual'&&(game||(!s.islandEnabled&&s.page!=='lyrics'))){cancelLookup();renderLyrics()}
  scheduleLyrics(s)
 }
 if(last.page==='lyrics'&&s.page!=='lyrics'&&lyrics.length)el('lines').replaceChildren()
 if(s.page==='lyrics'&&!s.mini&&(last.mini||last.page!=='lyrics'||s.visible&&!last.visible)){
  if(lyrics.length){if(!el('lines').childElementCount)el('lines').replaceChildren(...lyrics.map(l=>{const row=textNode('div',l.words);wordRow(row,l.parts);return row}));highlight(true)}
  else if(!el('lines').textContent)renderLyrics()
 }
 if(!s.title)el('find').disabled=true
 artwork(s)
 if(s.visible&&!last.visible||s.playing!==last.playing)icon(el('toggle'),s.playing?'M6 5h4v14H6z M14 5h4v14h-4z':'M7 4l12 8-12 8z')
 if(s.visible&&!last.visible||s.muted!==last.muted)icon(el('mute'),'M3 9h4l5-4v14l-5-4H3z '+(s.muted?'M16 9l6 6M22 9l-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14'))
 for(const id of ['prev','next'])el(id).disabled=!s.title
})
let libraryData,tab15='recent15',favorites15=[],metricsTimer,sound15,saveTimer,toastTime
try{favorites15=JSON.parse(localStorage.getItem('favorites15')||'[]')}catch{}
const sameSong=(a,b)=>a.title===b.title&&a.artist===b.artist
function showSongs(){
 if(!libraryData)return
 const stats=libraryData
 const sorted=stats.all.sort((a,b)=>(b.plays||0)-(a.plays||0))
 const list=({recent15:stats.recent,likes15:favorites15,plays15:sorted})[tab15]
 for(const b of document.querySelectorAll('#library .tabs15 button'))b.classList.toggle('active',b.id===tab15)
 const rows=list.map((t,i)=>{
  const row=document.createElement('div'),play=textNode('button',''),star=textNode('button','')
  const label=textNode('b',t.title),liked=favorites15.some(x=>sameSong(t,x))
  const extra=tab15==='recent15'?' · '+new Date(t.at).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):tab15==='plays15'?' · '+(t.plays||0)+' запусков':''
  label.append(textNode('small',(t.artist||'VK Музыка')+extra))
  play.append(textNode('span',String(i+1).padStart(2,'0')),label)
  play.title='Воспроизвести или найти в VK'
  play.onclick=()=>volna.feature('listen',t)
  star.textContent=liked?'♥':'♡';star.title=liked?'Убрать из любимых':'В любимые на этом ПК'
  if(liked)star.style.color='var(--accent)'
  star.onclick=()=>{if(liked)favorites15=favorites15.filter(x=>!sameSong(x,t));else favorites15.unshift({title:t.title,artist:t.artist})
   localStorage.setItem('favorites15',JSON.stringify(favorites15));syncHeart();showSongs()}
  row.append(play,star);return row
 })
 el('songs15').replaceChildren(...(rows.length?rows:[textNode('small',tab15==='likes15'?'Отметь трек сердечком в недавних.':'Здесь появятся твои треки.')]))
}
for(const id of ['likes15','recent15','plays15'])el(id).onclick=()=>{tab15=id;showSongs()}
async function library(){
 if(!state.visible||!el('library').open||state.page!=='stats'){libraryData=null;el('songs15').replaceChildren();return}
 const data=await volna.stats(365)
 if(state.visible&&state.page==='stats'&&el('library').open){libraryData=data;showSongs()}
}
el('library').ontoggle=library
const presets={'Ровно':[0,0,0,0,0],'Bass Boost':[6,3,0,0,1],Rock:[4,1,-2,3,4],Electronic:[5,2,-1,2,5]}
function notice(mode){
 el('notice15').textContent=state.options.game?'В игре фильтры отключены.':({active:'Обработка включена',direct:'Оригинальное звучание',idle:'Настройки применятся при воспроизведении.',pending:'Ожидание запуска звука…',restricted:'VK не разрешил обработку этого потока. Звук остаётся исходным.',device:'Выход недоступен. Используется устройство Windows.'})[mode]||'Откройте каталог VK.'
}
function audioSave(){
 clearTimeout(saveTimer)
 const next=structuredClone(sound15)
 saveTimer=setTimeout(async()=>{saveTimer=null;notice(await volna.feature('audio',next))},75)
}
function sliders(){
 const bands=sound15.bands
 for(const b of el('presets15').children)b.classList.toggle('active',String(presets[b.textContent])===String(bands))
 el('bands15').replaceChildren(...bands.map((n,i)=>{
  const label=textNode('label',''),value=textNode('span',n+' дБ'),slider=document.createElement('input')
  slider.type='range';slider.min=-9;slider.max=9;slider.value=n
  slider.oninput=()=>{bands[i]=+slider.value;value.textContent=slider.value+' дБ';audioSave();for(const b of el('presets15').children)b.classList.toggle('active',String(presets[b.textContent])===String(bands))}
  label.append(value,slider,['65 Гц','250 Гц','1 кГц','4 кГц','12 кГц'][i]);return label
 }))
}
async function settings15(){
 const p=await volna.feature('settings')
 if(state.page!=='sound')return
 if(saveTimer&&sound15)p.sound=sound15
 sound15=p.sound;notice(p.mode)
 el('presets15').replaceChildren(...Object.entries(presets).map(([name,values])=>{
  const b=textNode('button',name);b.onclick=()=>{sound15.bands=values.slice();sliders();audioSave()};return b
 }))
 sliders()
 for(const key of ['norm','fade']){
  const box=el(key+'15');box.checked=sound15[key];box.onchange=()=>{sound15[key]=box.checked;audioSave()}
 }
 const device=el('device15')
 device.disabled=true
 device.replaceChildren(new Option('Как в Windows',''))
 volna.feature('outputs').then(result=>{
  if(!result||state.page!=='sound')return
  device.replaceChildren(new Option('Как в Windows',''),...result.devices.map(d=>new Option(d.label,d.id)))
  device.value=result.devices.some(d=>d.id===result.selected)?result.selected:''
  device.disabled=false
  device.onchange=async()=>{
   device.disabled=true
   const ok=await volna.feature('route',device.value)
   el('notice15').textContent=ok?'Выход изменён только для «Волны».':'Не удалось сменить выход. Откройте микшер Windows.'
   if(!ok)device.value=result.selected||''
   else result.selected=device.value
   device.disabled=false
  }
 })
 el('alpha15').value=Math.round(p.alpha*100);el('opacity15').textContent=el('alpha15').value+'%'
}
el('alpha15').oninput=e=>el('opacity15').textContent=e.target.value+'%'
el('alpha15').onchange=e=>volna.feature('alpha',+e.target.value/100)
el('mixer15').onclick=()=>volna.feature('mixer')
async function meter(){
 const n=await volna.feature('metrics')
 el('meter15').textContent='CPU  '+n.cpu.toFixed(1)+'%　 /　 '+Math.round(n.mb)+' МиБ'
}
function featureView(s,last,changed){
 document.body.classList.toggle('oled',s.options.oled)
 document.body.classList.toggle('ultra',s.options.ultra&&s.options.game)
 if(s.options.ultra&&s.options.game&&!s.island&&s.page!=='stats'&&(!last.options?.game||!last.options?.ultra)){
  for(const id of ['artists','tracks','calendar15','days','chart'])el(id).replaceChildren()
  if(lyrics.length){el('lines').replaceChildren();current=-1}
 }
 if(s.page==='lyrics'&&!s.options.game&&last.options?.game&&lyrics.length&&!el('lines').childElementCount){
  el('lines').replaceChildren(...lyrics.map(l=>{const row=textNode('div',l.words);wordRow(row,l.parts);return row}))
  highlight(true)
 }
 document.body.classList.toggle('cinema',!!s.cinema)
 if(changed){
  position=null;el('progress15').hidden=true
  if(s.island&&!s.options.game&&last.title&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   for(const node of document.querySelectorAll('.details,#verse'))node.animate([{opacity:.15,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:190})
 }
 if(s.island)return
 el('sound').classList.toggle('active',s.page==='sound')
 for(const id of ['transfer','ultra','oled'])el(id).classList.toggle('active',s.options[id])
 el('settings15').hidden=s.page!=='sound'
 const active=s.visible&&!s.mini
 if(last.page!==s.page||last.visible!==s.visible||changed&&active&&s.page==='stats')library()
 if(active&&s.page==='sound'){
  if(!metricsTimer){meter();metricsTimer=setInterval(meter,2500);settings15()}
  else if(changed||s.playing!==last.playing||s.options.game!==last.options?.game)volna.feature('settings').then(p=>notice(p.mode))
 }else{clearInterval(metricsTimer);metricsTimer=null}
}
document.addEventListener('wheel',e=>{
 if(!state.island||!e.deltaY||e.ctrlKey)return
 e.preventDefault();volna.wheel(-Math.sign(e.deltaY))
},{passive:false})
volna.wheelLevel(n=>{
 clearTimeout(toastTime);const b=el('bubble15');b.hidden=false;b.textContent='Громкость　'+Math.round(n*100)+'%'
 toastTime=setTimeout(()=>b.hidden=true,700)
})
function wordRow(row,parts){
 if(!parts?.length)return
 row.replaceChildren(...parts.map(p=>{const span=textNode('span',p.text);span.dataset.time=p.time;return span}))
}
function sing(t){
 const row=state.island?el('verse'):el('lines').children[current]
 if(row&&row.childElementCount)for(const span of row.children)span.classList.toggle('sung',+span.dataset.time<=t)
}
volna.progress((t,d)=>{
 if(state.visible&&state.page==='player'&&state.options.vinyl&&!state.options.game)el('arm').style.rotate=(11+17*t/d)+'deg'
 position=t
 if(state.island){
  el('progress15').hidden=false
  el('progress15').firstElementChild.style.transform='scaleX('+t/d+')'
 }else{position=t;highlight();el('pos').textContent=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
 sing(t)
})


function syncHeart(){
 if(state.title)volna.heart(JSON.stringify([state.artist,state.title]),favorites15.some(t=>sameSong(t,state)))
}
volna.onHeart(k=>{
 if(!state.title||k!==JSON.stringify([state.artist,state.title]))return
 if(favorites15.some(t=>sameSong(t,state)))favorites15=favorites15.filter(t=>!sameSong(t,state))
 else favorites15.unshift({title:state.title,artist:state.artist})
 localStorage.setItem('favorites15',JSON.stringify(favorites15))
 syncHeart();if(state.page==='stats')showSongs()
})
let cursorTimer
function cursor17(){
 clearTimeout(cursorTimer)
 document.body.classList.remove('noCursor')
 if(state.cinema&&state.visible)cursorTimer=setTimeout(()=>document.body.classList.add('noCursor'),2200)
}
for(const event of ['pointermove','pointerdown','keydown','wheel'])document.addEventListener(event,()=>{if(state.cinema)cursor17()},{passive:true})
// shell20 signals readiness after both renderers have subscribed.


function replaceArt(img,src,after){
 const ticket=img.ticket=(img.ticket||0)+1
 if(!src){img.hidden=true;img.removeAttribute('src');return}
 const next=new Image()
 next.referrerPolicy='no-referrer'
 next.src=src
 next.decode().then(()=>{
  if(ticket!==img.ticket||!state.visible||state.options.game)return
  const animate=!img.hidden&&img.offsetWidth&&!matchMedia('(prefers-reduced-motion: reduce)').matches
  if(animate){
   const old=img.cloneNode(false)
   old.removeAttribute('id');old.style.pointerEvents='none'
   img.after(old)
   const fade=old.animate([{opacity:1},{opacity:0}],{duration:220,easing:'ease-out'})
   fade.oncancel=fade.onfinish=()=>old.remove()
  }
  img.onload=after||null;img.src=src;img.hidden=false
 }).catch(()=>{if(ticket===img.ticket)img.hidden=true})
}






