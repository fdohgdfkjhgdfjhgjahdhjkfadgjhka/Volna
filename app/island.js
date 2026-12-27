'use strict'
const el=id=>document.getElementById(id)
function icon(button,d){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24')
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d',d);svg.append(path)
 button.querySelector('svg')?.remove();button.prepend(svg)
}
let state={},position=0,accent='',cover='',toastTime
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
 document.documentElement.style.setProperty('--accent',accent)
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
function textNode(tag,value){const n=document.createElement(tag);n.textContent=value;return n}
for(const b of document.querySelectorAll('button')){
 if(b.dataset.icon)icon(b,b.dataset.icon)
 b.onclick=()=>volna.action(({art:'openMain',mini:'island'})[b.id]||b.id)
 if(b.title)b.setAttribute('aria-label',b.title)
}
function clock20(t,d){const fmt=v=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');let box=el('times20');box.firstElementChild.textContent=fmt(t);box.lastElementChild.textContent=fmt(d)}
const bar=el('progress15')
let dragging=false,duration=0,key='',lastPixel=-1
function draw(fraction){
 const pixel=Math.round(fraction*(bar.clientWidth||232))
 if(pixel===lastPixel)return
 lastPixel=pixel
 bar.firstElementChild.style.transform='scaleX('+fraction+')'
 bar.setAttribute('aria-valuenow',Math.round(fraction*100))
}
function fraction(e){
 const r=bar.getBoundingClientRect()
 return Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))
}
bar.onpointerdown=e=>{
 if(e.button!==0||!duration)return
 bar.setPointerCapture(e.pointerId);dragging=true;draw(fraction(e))
}
bar.onpointermove=e=>{
 const f=fraction(e)
 if(dragging)draw(f)
 if(!duration||!state.expanded||state.options.game)return
 const p=el('peek20'),sec=Math.floor(f*duration)
 p.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
 p.style.left=(bar.offsetLeft+bar.clientWidth*f)+'px';p.hidden=false
}
bar.onpointerleave=()=>el('peek20').hidden=true
bar.onpointerup=e=>{
 if(!dragging)return
 dragging=false
 const f=fraction(e);draw(f);volna.seek(f,key)
}
bar.onlostpointercapture=()=>{dragging=false}
bar.onkeydown=e=>{
 if(!duration||!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
 e.preventDefault()
 const t=e.key==='Home'?0:e.key==='End'?duration:position+(e.key==='ArrowRight'?5:-5)
 volna.seek(Math.min(1,Math.max(0,t/duration)),key)
}
function live(){return state.options?.live&&!state.options.game}
volna.progress((t,d,beat)=>{
 if(beat&&state.playing&&live())el('art').animate([{scale:1},{scale:1.085,offset:.24},{scale:1}],{duration:270})
 if(state.options?.game)return
 duration=d;position=t;clock20(t,d)
 if(bar.hidden)bar.hidden=false
 if(!dragging)draw(t/d)
 if(state.parts?.length)sing(t)
})
function verse(words,parts){
 state.verse=words;state.parts=parts
 const node=el('verse')
 node.hidden=!words;node.textContent=words||'';node.title=words||''
 if(words&&parts?.length){wordRow(node,parts);sing(position)}
}
volna.onVerse(verse)
async function picture(){
 const url=state.options.game?'':state.cover||''
 if(!state.options.dynamic||!url)document.documentElement.style.removeProperty('--accent')
 if(cover===url){if(url)color();return}
 cover=url;accent=''
 const img=el('image')
 if(!url)replaceArt(img,'')
 document.documentElement.style.removeProperty('--accent')
 if(!url)return
 const src=await volna.cover()
 if(url!==cover)return
 replaceArt(img,src||url,color)
}
volna.listen(s=>{
 const before=state;state=s
 document.documentElement.style.setProperty("--orb",s.studio.tint);document.documentElement.style.setProperty("--ink",s.studio.bg);if(s.title!==before.title||s.artist!==before.artist)clock20(0,0)
 document.body.classList.toggle('live18',!!s.title&&live())
 if(!live()&&(before.options?.live!==s.options.live||before.options?.game!==s.options.game))for(const a of document.getAnimations())a.cancel()
 if(s.liked&&!before.liked&&before.title===s.title&&s.expanded&&live())
  el('heart').animate([{scale:1},{scale:1.35,offset:.38},{scale:.92,offset:.8},{scale:1}],{duration:340})
 if(s.scale!==before.scale){document.body.dataset.size=s.scale;lastPixel=-1}
 if(s.glass!==before.glass)document.body.classList.toggle('glass',s.glass)
 if(s.liked!==before.liked||s.title!==before.title){
  const btn=el('heart')
  btn.disabled=!s.title
  btn.setAttribute('aria-pressed',String(s.liked))
  btn.title=s.liked?'Убрать из любимых':'В любимые на этом ПК'
  btn.setAttribute('aria-label',btn.title)
 }
 const old=before.options||{},opt=s.options
 const next=JSON.stringify([s.artist,s.title])
 if(next!==key){
  el('peek20').hidden=true;key=next;dragging=false;duration=position=0;lastPixel=-1;bar.hidden=true
  el('track').textContent=el('track').title=s.title||'VK Музыка'
  el('artist').textContent=el('artist').title=s.artist||'Выберите трек для воспроизведения'
  el('prev').disabled=el('next').disabled=!s.title
  if(before.title&&!opt.game&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   for(const node of document.querySelectorAll('.info,#verse:not([hidden])')){node.getAnimations().forEach(a=>a.cancel());node.animate([{opacity:.15,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:190})}
 }
 if(s.playing!==before.playing){
  icon(el('toggle'),s.playing?'M6 5h4v14H6z M14 5h4v14h-4z':'M7 4l12 8-12 8z')
  document.body.classList.toggle('running',s.playing)
 }
 if(s.expanded!==before.expanded||s.playing!==before.playing)el('volume').disabled=true
 if(s.expanded!==before.expanded){
  dragging=false
  el('peek20').hidden=true
  lastPixel=-1
  document.body.classList.toggle('expanded',s.expanded)
  if(s.expanded&&!opt.game&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   document.querySelector('footer').animate([{clipPath:'inset(0 13% 60% round 26px)'},{clipPath:'inset(0 0 0 round 22px)'}],{duration:185,easing:'cubic-bezier(.2,.8,.2,1)'})
  }
 }
 if(s.pinned!==before.pinned){
  const pin=el('pin')
  pin.title=s.pinned?'Открепить':'Закрепить раскрытым'
  pin.setAttribute('aria-label',pin.title);pin.setAttribute('aria-pressed',String(s.pinned))
 }
 if(s.verse!==before.verse||JSON.stringify(s.parts)!==JSON.stringify(before.parts))verse(s.verse,s.parts)
 if(opt.game!==old.game||opt.ultra!==old.ultra||opt.oled!==old.oled){
  document.body.classList.toggle('game',opt.game)
  document.body.classList.toggle('oled',opt.oled)
  document.body.classList.toggle('ultra',opt.ultra&&opt.game)
 }
 if(s.cover!==before.cover||old.game!==opt.game||old.dynamic!==opt.dynamic)picture()
 if(!before.island&&document.body.matches(':hover'))volna.action('expand')
})
volna.action('ready')



function replaceArt(img,src,after){
 const ticket=img.ticket=(img.ticket||0)+1
 if(!src){img.hidden=true;img.removeAttribute('src');return}
 const next=new Image()
 next.referrerPolicy='no-referrer'
 next.src=src
 next.decode().then(()=>{
  if(ticket!==img.ticket||!state.visible||state.options.game)return
  const animate=!img.hidden&&img.offsetWidth&&live()
  if(animate){
   const old=img.cloneNode(false)
   old.removeAttribute('id');old.style.pointerEvents='none'
   img.after(old)
   if(live())img.animate([{transform:'translateX(100%)'},{transform:'none'}],{duration:220,easing:'ease-out'})
   const fade=old.animate(live()?[{transform:'none'},{transform:'translateX(-100%)'}]:[{opacity:1},{opacity:0}],{duration:220,easing:'ease-out'})
   fade.oncancel=fade.onfinish=()=>old.remove()
  }
  img.onload=after||null;img.src=src;img.hidden=false
 }).catch(()=>{if(ticket===img.ticket)img.hidden=true})
}

el('heart').onclick=()=>volna.heart(key)
let moveId=null,frame=0,didMove=false
document.addEventListener('pointerdown',e=>{
 if(e.button!==0||moveId!==null||e.target.closest('button,input,#progress15,#level'))return
 moveId=e.pointerId;didMove=false
 document.body.setPointerCapture(moveId)
 document.body.classList.add('moving')
 volna.move('start',[e.clientX,e.clientY])
})
document.addEventListener('pointermove',e=>{
 if(e.pointerId!==moveId||frame)return
 didMove=true;frame=requestAnimationFrame(()=>{frame=0;if(moveId!==null)volna.move('move')})
})
function endMove(e){
 if(e.pointerId!==moveId)return
 moveId=null;document.body.classList.remove('moving')
 volna.move(didMove&&e.type==='pointerup'?'end':'cancel')
}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(ev,endMove)
function tip(){
 const v=el('volume'),t=el('volTip')
 t.hidden=v.disabled||!v.matches(':hover')
 if(!t.hidden){
  t.textContent=v.value+'%'
  t.style.left=(8+(v.clientWidth-16)*v.value/100)+'px'
 }
}
for(const ev of ['pointerenter','pointerleave','input','change'])el('volume').addEventListener(ev,tip)
volna.level(()=>tip())



