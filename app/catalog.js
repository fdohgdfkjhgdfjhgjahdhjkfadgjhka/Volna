// Keep only a weak reference to the media element. No access to Node in the page.
if(process.isMainFrame&&/^https:\/\/(www\.)?vk\.(ru|com)\//.test(location.href)){
 require('electron').contextBridge.executeInMainWorld({func:()=>{
   let current=null
   // VK fades the underlying element to zero on pause. Only commit settled levels.
   let preferred=null,settle,starting=false,manualUntil=0
   function restoreVolume(a){
    if(preferred!==null&&a.volume!==preferred)a.volume=preferred
   }
   function observeLevel(a){
    if(a!==current?.deref())return
    clearTimeout(settle)
    settle=setTimeout(()=>{
     if(a!==current?.deref()||a.paused||a.ended||a.muted)return
     if(starting&&preferred!==null&&Date.now()>manualUntil)restoreVolume(a)
     starting=false
     if(a.volume===preferred||a.volume===0&&Date.now()>manualUntil)return
     preferred=a.volume
     window.postMessage({volna15:'volume',value:preferred},location.origin)
    },400)
   }
   function userVolume(e){
    if(!e.isTrusted||!(e.target instanceof Element))return
    const slider=e.target.closest('[role="slider"],input[type="range"],[aria-label*="громко" i]')
    if(slider&&!/Прогресс|перемот/i.test(slider.getAttribute('aria-label')||''))manualUntil=Date.now()+1400
   }
   for(const event of ['pointerdown','pointerup','wheel','keydown'])document.addEventListener(event,userVolume,{capture:true,passive:true})
   Object.defineProperty(window,'__volnaVolume16',{value:n=>{
    if(typeof n==='number'&&n>=0&&n<=1){
     preferred=n
     const a=current?.deref()
     if(a&&!a.paused)restoreVolume(a)
    }
   }})


   const proto=HTMLMediaElement.prototype,play=proto.play
   let config={bands:[0,0,0,0,0],sink:'',fade:false,norm:false,game:false},context
   const chains=new WeakMap(),seen=new WeakSet()
   let lastTick=-1,rate=0
   Object.defineProperty(window,'__volnaRate15',{value:n=>{rate=n===4?4:n===1?1:0;lastTick=-1;const a=current?.deref();if(a&&rate)publish(a,true)}})
   function publish(a,force=false){
    if(a!==current?.deref()||!Number.isFinite(a.duration)||a.duration<=0)return
    const t=a.currentTime,d=a.duration
    if(force){
     try{navigator.mediaSession.setPositionState({duration:d,position:Math.min(t,d),playbackRate:a.playbackRate})}catch{}
    }
    const graph=chains.get(a)
    if(graph?.active&&config.norm&&!a.paused&&a.volume>.01&&graph.lastSample!==Math.floor(t*3)){
     graph.lastSample=Math.floor(t*3)
     graph.meter.getFloatTimeDomainData(graph.samples)
     let sum=0
     for(const sample of graph.samples)sum+=sample*sample
     const power=sum/graph.samples.length/(a.volume*a.volume)
     if(power>.0001){
      graph.power+=(power-graph.power)/Math.min(++graph.count,75)
      const gain=Math.max(.5,Math.min(1.7,.135/Math.sqrt(graph.power)))
      graph.makeup.gain.setTargetAtTime(gain,context.currentTime,.6)
     }
    }
    if(graph?.active&&config.fade){
     const gain=Math.max(0,Math.min(1,t/1.2,(d-t)/1.6))
     if(gain!==graph.last){graph.fade.gain.setTargetAtTime(gain,context.currentTime,.075);graph.last=gain}
    }
    if((config.game||!rate)&&!force)return
    const tick=Math.floor(t*rate)
    if(!force&&lastTick===tick)return
    lastTick=tick
    let beat=false
    if(rate&&!config.game&&config.bass&&graph?.active&&!a.paused&&!a.muted&&a.volume>0){
     graph.low??=new Float32Array(9)
     graph.meter.smoothingTimeConstant=.22
     graph.meter.getFloatFrequencyData(graph.low)
     let db=-100
     for(let i=1;i<graph.low.length&&i*context.sampleRate/2048<170;i++)db=Math.max(db,graph.low[i])
     beat=db>-53&&db>(graph.mean??-65)+3
     graph.mean=(graph.mean??db)*.72+Math.max(-80,db)*.28
    }
    window.postMessage({volna15:'time',t,d,beat},location.origin)
   }
   function route(a){
    const fx=!config.game&&(config.bass||config.norm||config.fade||config.bands.some(Boolean))
    let g=chains.get(a)
    const src=a.currentSrc||a.src
    if(fx&&!g){
     if(!src||!(src.startsWith('blob:'+location.origin+'/')||src.startsWith(location.origin+'/')||src.startsWith('data:audio/')||a.crossOrigin!==null))return 'restricted'
     try{
      context??=new AudioContext()
      if(context.state!=='running'){context.resume().then(()=>{if(context.state==='running'&&a===current?.deref()&&!chains.has(a))route(a)}).catch(()=>{});return 'pending'}
      const filters=[65,250,1000,4000,12000].map((hz,i)=>{
       const b=context.createBiquadFilter();b.type=i===0?'lowshelf':i===4?'highshelf':'peaking';b.frequency.value=hz;b.Q.value=.85;return b
      })
      const comp=context.createDynamicsCompressor()
      comp.threshold.value=-21;comp.knee.value=16;comp.ratio.value=3;comp.attack.value=.012;comp.release.value=.35
      const fade=context.createGain(),trim=context.createGain(),makeup=context.createGain()
      const meter=context.createAnalyser();meter.fftSize=2048
      makeup.gain.value=1
      const input=context.createMediaElementSource(a)
      g={input,filters,comp,fade,trim,makeup,meter,samples:new Float32Array(2048),power:0,count:0}
      chains.set(a,g)
     }catch{return 'restricted'}
    }
    if(g){
     for(const node of [g.input,g.meter,...g.filters,g.comp,g.trim,g.fade,g.makeup])node.disconnect()
     g.active=fx
     let tail=g.input
     if(fx){
      g.trim.gain.value=10**(-Math.max(0,...config.bands)/20)
      if(config.norm||config.bass)tail=tail.connect(g.meter)
      tail=tail.connect(g.trim)
      g.filters.forEach((f,i)=>{f.gain.value=config.bands[i];if(config.bands[i])tail=tail.connect(f)})
      if(config.norm)tail=tail.connect(g.makeup).connect(g.comp)
      if(config.fade){g.last=-1;g.fade.gain.value=a.currentTime<.1?0:1;tail=tail.connect(g.fade)}
     }
     tail.connect(context.destination)
     if(context.state==='suspended')context.resume().catch(()=>{})
    }
    return fx?'active':'direct'
   }
   async function apply(a){
    let mode;try{mode=route(a)}catch{return 'restricted'}
    const out=chains.has(a)?context:a
    try{
     if((out.sinkId||'')!==config.sink)await out.setSinkId(config.sink)
    }catch{try{await out.setSinkId('')}catch{};return 'device'}
    publish(a,true)
    return mode
   }
   function attach(a){
    if(!seen.has(a)){
     seen.add(a)
     a.addEventListener('volumechange',()=>observeLevel(a))
     a.addEventListener('playing',()=>observeLevel(a))
     a.addEventListener('pause',()=>{if(current?.deref()===a)clearTimeout(settle)})
     a.addEventListener('timeupdate',()=>publish(a))
     for(const event of ['playing','seeked','durationchange','ratechange','pause'])a.addEventListener(event,()=>publish(a,true))
     a.addEventListener('loadedmetadata',()=>{const g=chains.get(a);if(g){g.power=0;g.count=0;g.makeup.gain.cancelScheduledValues(0);g.makeup.gain.value=1}if(current?.deref()===a){restoreVolume(a);apply(a)}})
    }
    apply(a)
   }
   Object.defineProperty(window,'__volnaSound15',{value:async next=>{
    if(next){
     if(!Array.isArray(next.bands)||next.bands.length!==5||!next.bands.every(x=>Number.isFinite(x)&&Math.abs(x)<=9))return
     config=next
    }
    const a=current?.deref()
    if(!a)return 'idle'
    return apply(a)
   }})


   proto.play=function(...args){
    if(this instanceof HTMLAudioElement){starting=true;clearTimeout(settle);if(Date.now()>manualUntil)restoreVolume(this)}
    const result=Reflect.apply(play,this,args)
    if(this instanceof HTMLAudioElement){current=new WeakRef(this);attach(this)}
    return result
   }
   Object.defineProperty(window,'__volnaAudio13',{value:(action,n)=>{
    const audio=current?.deref()
    if(!audio)return null
    if(action==='wheel'&&Number.isFinite(n))return preferred=audio.volume=Math.max(0,Math.min(1,(audio.paused?(preferred??audio.volume):audio.volume)+n))
    if(action==='sleep'){if(!audio.paused)audio.pause();return true}
    if(action==='level')return audio.paused?(preferred??audio.volume):audio.volume
    if(action==='volume'&&Number.isFinite(n)){
     preferred=audio.volume=Math.min(1,Math.max(0,n))
     return audio.volume
    }
    if(!Number.isFinite(audio.duration)||audio.duration<2)return null
    if(action==='jump'&&Number.isFinite(n)&&n>=0&&n<=1){
     const t=Math.min(audio.duration-.01,n*audio.duration)
     audio.currentTime=t
     lastTick=-1
     publish(audio,true)
     return [audio.currentTime,audio.duration]
    }
    if(action==='timeline')return [audio.currentTime,audio.duration]
    if(action==='position')return audio.currentTime
    if(action==='seek'&&Number.isFinite(n)&&n>=3&&n<audio.duration-3&&audio.currentTime<4){
     audio.currentTime=n
     return true
    }
    return null
   }})
 }})
}

const {ipcRenderer}=require('electron')
if(process.isMainFrame)window.addEventListener('message',e=>{
 if(e.source!==window||e.origin!==location.origin)return
 if(e.data?.volna15==='volume'){
  if(Number.isFinite(e.data.value))ipcRenderer.send('storedVolume16',e.data.value)
  return
 }
 if(e.data?.volna15!=='time')return
 const {t,d}=e.data
 if(Number.isFinite(t)&&Number.isFinite(d)&&d>0&&d<=86400&&t>=0&&t<=d)ipcRenderer.send('progress',t,d,e.data.beat===true)
})
ipcRenderer.on('trim15',()=>{
 if(!/^(?:\/audio|\/artist|\/music)/.test(location.pathname))return
 for(const image of document.querySelectorAll('#spa_layout_content section:nth-child(n+3) img:not([loading])')){image.loading='lazy';image.decoding='async'}
})
// Keep VK transport and audio alive while skipping rendering of the hidden catalogue.
let quietStyle
ipcRenderer.on('quiet16',(_,on)=>{
 if(!on){quietStyle?.remove();quietStyle=null;return}
 if(!document.head||quietStyle?.isConnected)return
 quietStyle=document.createElement('style')
 quietStyle.textContent='#spa_layout_content section:nth-child(n+2):not(:has([aria-label="Прогресс воспроизведения"])){content-visibility:hidden!important;contain-intrinsic-size:auto 350px} #spa_layout_content *,#spa_layout_content *::after,#spa_layout_content *::before{animation-play-state:paused!important;transition:none!important}'
 document.head.append(quietStyle)
})
let style,watch,findTimer,last=-1,rootWatch
ipcRenderer.on('layout',(_,css)=>{
 if(style?.isConnected&&style.textContent===css)return
 style?.remove()
 if(!css||!document.head)return
 style=document.createElement('style')
 style.textContent=css
 document.head.append(style)
})
// The timer is in the VK transport panel. Only observe it on the lyrics page.
ipcRenderer.on('clock',(_,on)=>{
 watch?.disconnect()
 rootWatch?.disconnect()
 clearTimeout(findTimer)
 last=-1
 if(!on)return
 let tries=0
 const time=/^\d{1,3}:\d\d(?::\d\d)?$/
 function value(node){
   for(const v of [node?.textContent,node?.ariaLabel,node?.title]){
     const text=v?.trim().replace('−','-')
     if(text&&time.test(text))return text
   }
 }
 function bind(){
  watch?.disconnect()
  rootWatch?.disconnect()
  const base=document.querySelector('#spa_layout_content')||document.getElementById('page_body')
  let panel=base?.querySelector(':scope > div > .vkui-position-relative > section')||
    base?.querySelector('[aria-label="Прогресс воспроизведения"]')?.closest('section')
  const node=panel&&Array.from(panel.querySelectorAll('button,[role=button],span,div')).find(value)
  if(!node){if(++tries<14)findTimer=setTimeout(bind,500);return}
  function send(){
   if(!node.isConnected){bind();return}
   const text=value(node)
   if(!text)return
   const sec=text.split(':').reduce((a,b)=>a*60+Number(b),0)
   if(sec!==last){last=sec;ipcRenderer.send('elapsed',sec)}
  }
  watch=new MutationObserver(send)
  watch.observe(node.parentElement,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['aria-label']})
  rootWatch=new MutationObserver(()=>{if(!node.isConnected)bind()})
  rootWatch.observe(base,{childList:true})
  send()
 }
 bind()
})

// Test mode requests only coarse page readiness. No form values leave the page.
ipcRenderer.on('probe201',()=>{
 if(!process.isMainFrame||!document.body)return
 const content=document.body.innerText
 if(location.pathname==='/audio'&&content.length>15&&/Музыка/i.test(document.title+' '+content))ipcRenderer.send('probe201','music',false)
 if(location.pathname==='/'&&/Войти|Вход|ВКонтакте/i.test(content))ipcRenderer.send('probe201','login',/телефон/i.test(content)&&/почт/i.test(content))
})
