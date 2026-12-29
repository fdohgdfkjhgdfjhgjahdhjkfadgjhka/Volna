(()=>{
 const icons={catalog:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',player:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M10 8l6 4-6 4z',lyrics:'M4 5h16M4 10h10M4 15h15M4 20h8',stats:'M4 20V10m5 10V4m6 16v-7m5 7V7',theme20:'M12 3a9 9 0 1 0 0 18c4 0-1-6 4-6 8 0 5-12-4-12 M7 12h.2M10 8h.2M15 8h.2',prefs20:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0'}
 for(const [id,d] of Object.entries(icons)){let b=el(id);b.title=b.textContent;icon(b,d)}
 const themes=[['Мята','#a7eac8','#101618'],['Сирень','#c8aeff','#171422'],['Персик','#ffb393','#201619'],['Океан','#92dafa','#0c1826'],['Вишня','#ff9eae','#21121c'],['Своя']]
 let editingSource=false,studio,clock,themePage=false,lastKey='',duration=0,drag=false
 const narrow=matchMedia('(max-width:1079px)');function timerTitle(){el('sleep20').options[0].textContent=narrow.matches?'Сон':'Выключен'}timerTitle();narrow.onchange=timerTitle
 const seek=el('seek20')
 const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
 async function call(p){
  const res=await volna.feature('studio',p)
  if(res?.error){el('status20').textContent=res.error;return}
  if(res){if(typeof p.source==='string')editingSource=false;paint(res)}
 }
 function pick(t){call(t)}
 for(const [name,tint,bg] of themes){
  const b=document.createElement('button');b.textContent=name;b.dataset.tint=tint||''
  b.style.setProperty('--sw',tint||'#eee');b.style.backgroundColor=bg||'#ffffff09'
  b.onclick=()=>pick(tint?{tint,bg,radius:16}:studio.custom)
  el('pal20').append(b)
 }
 function remaining(){
  const n=Math.max(0,Math.ceil((studio.deadline-Date.now())/1000))
  el('sleep20').hidden=!!n;el('stop20').hidden=!n;el('stop20').textContent=fmt(n)+'  ×';el('stop20').title='Отменить таймер сна'
  if(!n){el('sleep20').value='0';clearInterval(clock);clock=null}
 }
 function paint(x){
  const changed=!studio||x.tint!==studio.tint||x.bg!==studio.bg||x.radius!==studio.radius
  studio=x
  if(changed){
   const root=document.documentElement.style
   root.setProperty('--mint',x.tint);root.setProperty('--base',x.bg);root.setProperty('--curve',x.radius+'px')
   el('tint20').value=x.tint;el('bg20').value=x.bg;el('round20').value=x.radius
  }
  for(const b of el('pal20').children){
   if(!b.dataset.tint){b.disabled=!x.custom;b.style.setProperty('--sw',x.custom?.tint||'#999');b.style.backgroundColor=x.custom?.bg||'#ffffff09'}
   b.classList.toggle('chosen',b.dataset.tint===x.tint||!b.dataset.tint&&x.custom?.tint===x.tint&&!themes.some(t=>t[1]===x.tint))
  }
  el('auto20').checked=x.auto;el('status20').textContent=x.status
  if(!editingSource&&document.activeElement!==el('feed20'))el('feed20').value=x.source
  el('location20').textContent='Если поле пустое, релизы берутся из '+x.folder
  remaining();if(x.deadline&&!clock)clock=setInterval(remaining,1000)
 }
 el('sleep20').onchange=e=>call({minutes:+e.target.value})
 el('stop20').onclick=()=>call({minutes:0})
 el('save20').onclick=()=>call({custom:true,tint:el('tint20').value,bg:el('bg20').value,radius:+el('round20').value})
 el('auto20').onchange=e=>call({auto:e.target.checked})
 el('feed20').oninput=()=>{editingSource=true}
 el('source20').onclick=()=>call({source:el('feed20').value.trim()})
 el('check20').onclick=()=>call({check:true})
 function page(s){
  const sound=s.page==='sound'
  el('studio20').hidden=!themePage;document.querySelector('.grid15').hidden=themePage
  el('theme20').classList.toggle('active',sound&&themePage)
  el('prefs20').classList.toggle('active',sound&&!themePage)
  el('title20').textContent=sound?themePage?'Оформление':'Настройки':el(s.page)?.title||'Волна'
  document.querySelector('#settings15 h2').textContent=themePage?'Стиль и обновления':'Звук и режимы'
 }
 for(const id of ['theme20','prefs20','sound'])el(id).onclick=()=>{themePage=id==='theme20';el('settings15').scrollTop=0;page({page:'sound'});volna.action('sound')}
 function draw(t,d){
  duration=d;seek.disabled=!d;seek.parentElement.classList.toggle('empty',!d);seek.value=d?t/d*1000:0
  seek.style.setProperty('--at',seek.value/10+'%')
  seek.previousElementSibling.textContent=fmt(t);seek.nextElementSibling.textContent=fmt(d)
 }
 volna.listen(s=>{
  paint(s.studio);page(s)
  const k=JSON.stringify([s.artist,s.title])
  if(k!==lastKey||s.options.game){drag=false;draw(0,0);lastKey=k}
 })
 volna.progress((t,d)=>{if(!drag)draw(t,d)})
 seek.oninput=()=>{drag=true;draw(seek.value/1000*duration,duration)}
 seek.onchange=()=>{drag=false;volna.seek(seek.value/1000,lastKey)}
 seek.onpointerup=seek.onpointercancel=seek.onblur=()=>{drag=false}
 volna.action('ready')
})()
;(()=>{
 const enabled=el('rpcEnabled'),album=el('rpcAlbum'),button=el('rpcButton')
 const display=el('rpcDisplay'),caption=el('rpcCaption'),summary=el('rpcSummary')
 let latest,pending,seq=0
 function preview(){
  const info=[caption.value.trim(),album.checked&&latest?.album].filter(Boolean).join(' · ')||'VK Музыка'
  summary.textContent=enabled.checked?'Подпись в профиле — '+info:'Показ трека выключен'
 }
 function save(){
  clearTimeout(pending)
  pending=null
  const n=++seq
  volna.feature('discordPrefs',{display:+display.value,album:album.checked,button:button.checked,caption:caption.value}).then(ok=>{
   if(n===seq&&!ok)summary.textContent='Не удалось сохранить настройки Discord'
  })
  preview()
 }
 enabled.onchange=()=>volna.action('presence')
 album.onchange=button.onchange=display.onchange=save
 caption.oninput=()=>{preview();clearTimeout(pending);pending=setTimeout(save,450)}
 caption.onblur=()=>{if(pending)save()}
 caption.onkeydown=e=>{if(e.key==='Enter')caption.blur()}
 volna.listen(s=>{
  if(!s.discordPrefs)return
  latest=s
  enabled.checked=s.options.discord
  const p=s.discordPrefs
  display.value=String(p.display)
  album.checked=p.album
  button.checked=p.button
  if(!pending&&document.activeElement!==caption)caption.value=p.caption
  preview()
 })
})()
