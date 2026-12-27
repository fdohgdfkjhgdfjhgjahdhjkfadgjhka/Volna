'use strict'
const $=s=>document.querySelector(s)
const colors=[['Мята','#a7eac8','#126453'],['Сирень','#c8aeff','#594593'],['Персик','#ffb393','#983f29'],['Океан','#92dafa','#075779'],['Вишня','#ff9eae','#8e2c47']]
const tracks=['Северный свет','Ночной поезд','В тихой бухте']
let track=0,t=27,playing=false,interval
function print(){
 $('.line i').style.width=t+'%'
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches) $('.disc').style.transform='rotate('+((t-27)*4)+'deg)'
}
function change(n){
 track=(track+n+tracks.length)%tracks.length
 t=n?0:t;print()
 $('#track').textContent=tracks[track]
 $('.sleeve span').textContent='СТЕРЕО　 /　 0'+(track+1)
 const paths=[]
 for(let i=0;i<42;i++){
  const y=212+i*5.2
  const p=document.createElementNS('http://www.w3.org/2000/svg','path')
  let d='M-5 410'
  for(let x=-5;x<411;x+=2){
   const h=Math.sin(x*.019+i*.089+track*2)*38+Math.sin(x*.028-i*.072+track)*13+Math.cos(x*.054+i*.04)*5
   d+=' L'+x+' '+(y+h).toFixed(1)
  }
  p.setAttribute('d',d+' L410 440Z');p.setAttribute('fill','#111d20');p.setAttribute('stroke','var(--accent)');p.setAttribute('stroke-width',1.8-i*.035);paths.push(p)
 }
 $('#waves').replaceChildren(...paths)
}
change(0)
$('#prev').onclick=()=>change(-1);$('#next').onclick=()=>change(1)
$('#play').onclick=()=>{
 playing=!playing;clearInterval(interval)
 $('#play').setAttribute('aria-label',playing?'Остановить анимацию':'Запустить анимацию')
 $('#play path').setAttribute('d',playing?'M6 4h4v16H6zM14 4h4v16h-4z':'M7 4v16l13-8z')
 if(playing)interval=setInterval(()=>{t+=.16;if(t>=100)change(1);print()},50)
}
for(const [i,[name,color,deep]] of colors.entries()){
 const b=document.createElement('button');b.style.background=color;b.title=name
 b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',String(i===0))
 b.onclick=()=>{document.documentElement.style.setProperty('--accent',color);document.documentElement.style.setProperty('--deep',deep);$('#theme').textContent=name;for(const c of $('#colors').children)c.setAttribute('aria-pressed',String(b===c))}
 $('#colors').append(b)
}
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText($('code').textContent);$('#copy').textContent='Скопировано'}catch{const r=document.createRange();r.selectNodeContents($('code'));getSelection().removeAllRanges();getSelection().addRange(r);$('#copy').textContent='Нажми Ctrl+C'}}
