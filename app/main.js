'use strict'
const {app,BrowserWindow,BaseWindow,WebContentsView,Menu,Tray,ipcMain,session,dialog,nativeTheme}=require('electron')
const path=require('path')
const fs=require('fs')
const {allowed}=require('./policy')
const music='https://vk.ru/audio', login='https://vk.ru/'
const icon=path.join(__dirname,'Volna.ico')
const test=process.argv.includes('--volna-check')
app.setPath('userData',path.join(process.env.LOCALAPPDATA || app.getPath('appData'),test?'VolnaTest-'+process.pid:'VolnaDesktop'))
app.setAppUserModelId('Volna.Desktop')
app.enableSandbox()
app.commandLine.appendSwitch('js-flags','--optimize-for-size')
app.commandLine.appendSwitch('disable-features','BackForwardCache')
const compactCSS=fs.readFileSync(path.join(__dirname,'compact.css'),'utf8')
const rpc=require('./discord'),discord=rpc(undefined,(status,fallback=0,code=0,cover=false)=>{
 if(test)return
 try{fs.writeFileSync(path.join(app.getPath('userData'),'discord-status.json'),JSON.stringify({status,fallback,code,cover,time:Date.now()}))}catch{}
},async url=>{
 const res=await net.fetch(url,{method:'HEAD',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(4500)})
 return res.ok&&res.headers.get('content-type')?.startsWith('image/')
})
function readMusic(){
 const m=navigator.mediaSession.metadata
 const header=document.querySelector('#page_header')
 const label=header?.querySelector('[aria-label="Аудиоплеер"]')?.textContent?.split(' — ')||[]
 const title=m?.title?.slice(0,200)||label[1]?.slice(0,120)||''
 const artist=m?.artist?.slice(0,200)||(label.length>1?label[0].slice(0,120):'')
 const actions=Array.from(document.querySelectorAll('#page_header button'),b=>b.textContent.trim())
 let album=m?.album?.trim().slice(0,120)||'',audioId=''
 const audioLink=root=>Array.from(root?.querySelectorAll('a[href*="/audio"]')||[]).find(a=>/^\/audio-?\d+_\d+\/?$/.test(a.pathname)&&a.textContent.trim()===title)
 let link=audioLink(header),row
 if(!link&&title){
  const active=document.querySelector('#spa_layout_content [aria-label="Приостановить"], #page_body [aria-label="Приостановить"]')
  for(let n=0,r=active?.parentElement;r&&n<7;n++,r=r.parentElement){
   if(r.querySelectorAll('[aria-label="Начать прослушивание"]').length>1)break
   link=audioLink(r)
   if(link){row=r;break}
  }
 }
 if(!link&&title&&artist){
  const base=document.querySelector('#spa_layout_content')||document.getElementById('page_body')
  for(const a of base?.querySelectorAll('a[href*="/audio"]')||[]){
   if(!/^\/audio-?\d+_\d+\/?$/.test(a.pathname)||a.textContent.trim()!==title)continue
   for(let n=0,r=a.parentElement;r&&n<7;n++,r=r.parentElement){
    if(r.querySelectorAll('a[href^="/audio"]').length>2)break
    const names=Array.from(r.querySelectorAll('a[href*="/artist/"],a[href*="performer="]'),el=>el.textContent.trim()).join(', ')
    if(names&&names.toLowerCase()===artist.toLowerCase()){link=a;row=r;break}
   }
   if(link)break
  }
 }
 if(link)audioId=link.pathname.slice(6).replace(/\/$/,'')
 if(/^(популярное|популярные треки|моя музыка|мои треки|мои аудиозаписи|рекомендации|новинки|для вас|музыка|vk music|vk музыка|vk микс|мой микс|поиск|результаты поиска|чарт|недавно прослушанные|мои плейлисты|избранное|все треки|подборки|плейлисты)$/i.test(album))album=''
 const linkedAlbum=(row||header)?.querySelector('a[href*="/music/album/"],a[href*="/album/"]')?.textContent.trim().slice(0,120)||''
 if(linkedAlbum)album=linkedAlbum
 return {title,artist,album,audioId,images:Array.from(m?.artwork||[]).slice(0,24).map(a=>[a.src?.slice(0,2048),a.sizes?.slice(0,100)]),
 playing:actions.includes('Приостановить'),signed:!!document.querySelector('#layout_sidebar a[href="/im"],#page_body [role=tab],#page_header [aria-label="Аудиоплеер"]')}
}
let mini=false,normalBounds,maximized=false,signed=false,track={},playing=false,idle,asleep=false,resize,refresh
let win,view,c,tray,quitting=false,error='',target=music,ready=false,compact=true
const prefs=path.join(app.getPath('userData'),'display-v2.json')
try {compact=JSON.parse(fs.readFileSync(prefs)).compact===true} catch {}
const settingsFile=path.join(app.getPath('userData'),'options-12.json')
let options={discord:false,vinyl:true,live:true,bass:false,dynamic:true,history:true,game:false,auto:true,autoLyrics:true,oled:false,transfer:true,ultra:false}
let discordPrefs=rpc.preferences()
try{const old=JSON.parse(fs.readFileSync(settingsFile));discordPrefs=rpc.preferences(old.discordPrefs);for(const key of Object.keys(options))if(typeof old[key]==='boolean')options[key]=old[key]}catch{}
const history=require('./history')(path.join(app.getPath('userData'),'history-v1.json'),options.history)
let volumeRefresh

async function imageData(url,thumb){
 if(!url)return ''
 try{
  const {net,nativeImage}=require('electron')
  const response=await net.fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(7000)})
  if(!response.ok||!response.headers.get('content-type')?.startsWith('image/')||Number(response.headers.get('content-length'))>3000000)return ''
  let size=0,chunks=[]
  for await(const chunk of response.body){
   size+=chunk.length
   if(size>3000000)return ''
   chunks.push(chunk)
  }
  if(thumb&&(!island||options.game)||url!==track.cover)return ''
  const bitmap=nativeImage.createFromBuffer(Buffer.concat(chunks))
  if(bitmap.isEmpty())return ''
  const w=Math.min(bitmap.getSize().width,thumb?112:640)
  return 'data:image/jpeg;base64,'+bitmap.resize({width:w}).toJPEG(90).toString('base64')
 }catch{return ''}
}
const tabFile=path.join(app.getPath('userData'),'tab17.txt')
const tabs=['sound','catalog','player','lyrics','stats']
let lastTab='catalog'
try{const t=fs.readFileSync(tabFile,'utf8');if(tabs.includes(t))lastTab=t}catch{}
let page='catalog',watching=false,service=null,lastKey='',lastPlaying=false
let shell,ui,overlay,hasLines=false
let chorus=false,lastBass=false
function disc(){return options.vinyl&&page==='player'&&visible()&&!mini&&!options.game}
function bass(){return options.live&&options.bass&&island&&!options.game}
const studio=require('./studio')(app,()=>{if(asleep){lastShell='';sendIsland();return}if(musicPage())layout();else update()},()=>{if(!asleep&&musicPage())c.executeJavaScript("window.__volnaAudio13?.('sleep')").catch(()=>{})})
let lastRate=-1,lastProgress=-1
function syncProgress(force=false){
 const rate=options.game?0:island||watching?(wordParts?.length||bass()?4:1):visible()?1:0
 if(lastBass!==bass()){lastBass=bass();configure()}
 if(!c||c.isDestroyed()||c.isLoadingMainFrame()){lastRate=-1;return}
 if(force||rate!==lastRate){lastRate=rate;if(musicPage())c.executeJavaScript('window.__volnaRate15?.('+rate+')').catch(()=>{})}
}
let cinema=false,oldPage='player'
let wordParts=null
let overlayReady=false,verse="",restoreIsland=true
function visible(){return win.isVisible()&&!win.isMinimized()}
function fitShell(){
 const [width,height]=win.getContentSize()
 shell.setBounds({x:0,y:0,width,height})
}
function watchWindow(w){
 w.on('resize',()=>{if(w===win){fitShell();if(!mini)resize()}})
 for(const event of ['hide','minimize','show','restore'])w.on(event,()=>{
  if(quitting||w!==win)return
  if(event==='hide'||event==='minimize'){rest();if(ready)ui.send('trim16')}else wake()
  setImmediate(()=>{if(!quitting)update()})
 })
 w.on('close',e=>{if(!quitting){e.preventDefault();w.hide()}})
}
const volumeFile=path.join(app.getPath('userData'),'volume16.json')
let savedVolume=null,volumeTimer=null,volumeDirty=false
const validVolume=n=>typeof n==='number'&&n>=0&&n<=1
try{
 const n=JSON.parse(fs.readFileSync(volumeFile,'utf8')).volume
 if(validVolume(n))savedVolume=n
}catch{}
function flushVolume(){
 clearTimeout(volumeTimer)
 if(!volumeDirty)return
 try{
  fs.writeFileSync(volumeFile+'.tmp',JSON.stringify({volume:savedVolume}))
  fs.renameSync(volumeFile+'.tmp',volumeFile)
  volumeDirty=false
 }catch{}
}
function rememberVolume(n){
 if(!validVolume(n)||n===savedVolume)return
 savedVolume=n;volumeDirty=true
 clearTimeout(volumeTimer);volumeTimer=setTimeout(flushVolume,450)
}
let lastShell='',lastIsland='',lastView=null,quietTimer
function setCatalogVisible(on){
 if(on===lastView)return
 lastView=on
 clearTimeout(quietTimer)
 view.setVisible(on)
 if(on){
  c.send('quiet16',false)
 }else if(!asleep){
  quietTimer=setTimeout(()=>{
   if(quitting||asleep||lastView||c.isDestroyed()||!musicPage())return
   c.send('quiet16',true)
   coverCache.clear()
 
  },1500)
 }
}
function sendShell(data){
 data.studio=studio.state();const stamp=JSON.stringify(data)
 if(lastShell===stamp)return
 lastShell=stamp
 ui.send('state',data)
}
function sendIsland(){
 if(!overlayReady||!overlay||quitting)return
 const {game,dynamic,ultra,oled}=options
 const data={...track,liked:likedKey===JSON.stringify([track.artist,track.title]),scale,glass,options:{game,dynamic,ultra,oled,live:options.live},island:true,mini:true,expanded,pinned,playing,
  parts:withLine()?wordParts:null,verse:withLine()?verse:'',visible:true}
 data.studio=studio.state();const stamp=JSON.stringify(data)
 if(stamp===lastIsland)return
 lastIsland=stamp
 overlay.webContents.send('state',data)
}


function setIsland(enabled=!island){
 if(enabled===island||quitting)return
 clearTimeout(hoverDelay)
 popupOpen=false
 moving=null;island=enabled
 expanded=enabled&&pinned
 overlayReady=false;lastIsland=''
 if(!enabled){
  if(page!=='lyrics')service?.cancel()
  const old=overlay
  overlay=null
  old?.destroy()
 }else{
  const w=overlay=new BrowserWindow({title:'Волна · Остров',icon,width:302,height:58,show:false,frame:false,transparent:true,
   backgroundColor:'#00000000',hasShadow:false,thickFrame:false,roundedCorners:false,resizable:false,maximizable:false,
   minimizable:false,skipTaskbar:true,fullscreenable:false,webPreferences:{spellcheck:false,v8CacheOptions:'none',preload:path.join(__dirname,'island-preload.js'),sandbox:true,contextIsolation:true}})
  w.webContents.on('will-navigate',e=>e.preventDefault())
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  w.on('page-title-updated',e=>e.preventDefault())
  w.setOpacity(alpha);w.setAlwaysOnTop(true,'screen-saver')
  w.on('close',e=>{if(!quitting){e.preventDefault();setImmediate(()=>{if(w===overlay)setIsland(false)})}})
  w.once('ready-to-show',()=>{
   if(w!==overlay||quitting)return
   w.showInactive();syncProgress(true)
   if(expanded)readVolume()
  })
  w.loadFile(path.join(__dirname,'island.html'))
 }
 savePlacement()
 update()
}
function withLine(){return hasLines&&!options.game}

function syncClock(force=false){
 const on=((page==='lyrics'&&!mini&&visible())||(island&&hasLines))&&!options.game&&!asleep&&musicPage()
 if(on!==watching||force){
   if(on){force=true;progressAt=0}
   watching=on
   if(!c.isDestroyed()&&allowed(c.getURL()))c.send('clock',on)
 }
 syncProgress(force)
}
function switchPage(value){
 if(!tabs.includes(value))return
 if(!cinema&&lastTab!==value){
  lastTab=value
  try{fs.writeFileSync(tabFile,value)}catch{}
 }
 if(page==='lyrics'&&value!=='lyrics'&&!island)service?.cancel()

 const wasDisc=disc();page=value
 if(asleep&&page==='catalog')wake();if(!wasDisc&&disc()){progressAt=0;syncProgress(true)}
 update()
}
function option(key){
 if(!(key in options))return
 if(key==='game'){
  if(autoActive){options.auto=false;autoActive=false;gameScreen=null;manualGame=true}
  manualGame=!options.game
  options.game=manualGame;sizeIsland(false)
 }else options[key]=!options[key]
 if(key==='auto'){if(!options.auto)setAuto(false);watchGame()}
 try{fs.writeFileSync(settingsFile,JSON.stringify({...options,game:manualGame,discordPrefs}))}catch{}
 if(key==='autoLyrics'&&!options.autoLyrics)service?.cancel()
 if(key==='oled')layout();if(key==='vinyl')syncProgress(true)
 if(key==='transfer'||key==='live')sizeIsland()
 if(key==='ultra'){sizeIsland(false);layout()}
 if(key==='history')history.setEnabled(options.history)
 if(key==='game'){
  service?.cancel();configure()
  page=options.game?'player':'catalog';layout()
 }
 update()
}
function wake(){
 clearTimeout(idle)
 if(asleep){asleep=false;go(music)}
}
function rest(){
 clearTimeout(idle)
 if(test||asleep||playing||track.title||c.getURL()!==music||!signed)return
 idle=setTimeout(()=>{
   if(!playing&&!track.title&&c.getURL()===music&&!c.isCurrentlyAudible()&&(!win.isVisible()||win.isMinimized())){
    release()
   }
 },options.ultra?30000:120000)
}
function show(){
  wake()
  if(!win)return

  const active=win
  if(active.isMinimized())active.restore()
  active.show()
  active.focus()
}
function update(){
  if(!ready||quitting||win.isDestroyed())return
  syncProgress()
  if(discord.sync(track,!test&&options.discord&&playing&&!asleep,discordPrefs)){
   const activeTrack=track
   c.executeJavaScript('window.__volnaAudio13?.("timeline")').then(pair=>{
    if(track===activeTrack&&Array.isArray(pair))discord.progress(pair[0],pair[1])
   }).catch(()=>{})
  }
  if(asleep){sendIsland();return}
  const url=c.getURL()
  const changed=lastKey!==JSON.stringify([track.artist,track.title])
  if(changed||lastPlaying!==playing){
   lastKey=JSON.stringify([track.artist,track.title]);lastPlaying=playing
   clearTimeout(volumeRefresh)
   if(chorus&&island)sizeIsland(false)
   if(playing&&(mini||expanded))volumeRefresh=setTimeout(()=>{if(!quitting&&playing&&(mini||expanded))readVolume()},1250)
   if(changed){chorus=false;likedKey="";progressAt=0;service?.cancel();hasLines=false;wordParts=null;verse="";if(island)sizeIsland(false)}
  }
  history.change(track,playing)
  playback?.sync(track,playing)
  trimGame();watchGame()
  syncClock(changed)
  sendIsland()
  sendShell({...track,options,discordPrefs,cinema,island:false,islandEnabled:island,expanded:false,autoActive,page,visible:visible(),playing,muted:c.isAudioMuted(),signed,mini,compact,host:allowed(url)?new URL(url).hostname:'',back:c.navigationHistory.canGoBack(),loading:c.isLoadingMainFrame(),error})
  setCatalogVisible(!error&&!mini&&!asleep&&page==='catalog'&&visible())
}
function go(url){
  if(!allowed(url))return
  asleep=false
  page=url===music&&!ready?(options.game?'player':lastTab):'catalog'
  target=url
  error=''
  c.loadURL(url).catch(()=>{})
  update()
}
function secure(w){
  for(const event of ['will-navigate','will-redirect'])w.on(event,(e,url)=>{
    if(!allowed(url))e.preventDefault()
  })
  w.setWindowOpenHandler(({url})=>allowed(url)?
    {action:'allow',overrideBrowserWindowOptions:{icon,autoHideMenuBar:true,webPreferences:remote}}:{action:'deny'})
  w.on('did-create-window',popup=>{popup.setMenu(null);secure(popup.webContents)})
}
const remote={sandbox:true,contextIsolation:true,nodeIntegration:false,partition:'persist:vk'}
function musicPage(){
 return require('./policy').isMusicPage(c.getURL())
}
function layout(){
 if(asleep||!allowed(c.getURL()))return
 const css=(compact&&musicPage()?compactCSS+studio.css():'')+(options.oled&&musicPage()?'html{--volna-catalog-bg:#000}html,body,#page_wrap,#layout_wrapper_root,#spa_root,#spa_layout_content section,#spa_layout_content>div>.vkui-position-relative{background:#000!important}':'')+(options.game&&musicPage()?'\n*,*::after,*::before{animation:none!important;transition:none!important;scroll-behavior:auto!important}':'')
 c.send('layout',css)
 update()
}
function setCompact(){
 compact=!compact
 fs.writeFileSync(prefs,JSON.stringify({compact}))
 layout()
}
const {screen}=require('electron')
const resume=require('./resume')(path.join(app.getPath('userData'),'resume-v1.json'))
let playback,island=false,expanded=false,keepTop=false,autoActive=false,previousPage='catalog',monitor=null,stopDelay,hoverDelay
let manualGame=options.game
function setAuto(active,id=null){
 if(gameScreen!==id){gameScreen=id;sizeIsland(false)}
 if(autoActive===active)return
 autoActive=active
 if(manualGame||quitting)return
 if(active){previousPage=page;page='player';service?.cancel()}
 else if(page==='player')page=previousPage
 options.game=active;configure();sizeIsland(false)
 layout()
 update()
}
let trimmed=false
function trimGame(){
 const on=options.ultra&&options.game
 if(on===trimmed)return
 trimmed=on
 if(on){
  coverCache.clear()
  if(!asleep&&!c.isDestroyed())c.send('trim15')
  win.setBackgroundColor('#000000')
 }else win.setBackgroundColor('#11141c')
}
function watchGame(){
 if(quitting)return
 
 const needMonitor=()=>options.auto&&!asleep&&(playing||island&&options.transfer&&screen.getAllDisplays().length>1)
 if(!needMonitor()){
  if(!monitor)return
  if(!stopDelay)stopDelay=setTimeout(()=>{
   stopDelay=null
   if(needMonitor()||quitting)return
   const old=monitor;monitor=null
   old?.stdin.end()
   setAuto(false)
  },options.auto?3500:0)
  return
 }
 clearTimeout(stopDelay);stopDelay=null
 if(monitor||test)return
 const child=require('child_process').spawn(path.join(__dirname,'GameMode.exe'),[String(process.pid)],{windowsHide:true,stdio:['pipe','pipe','ignore']})
 monitor=child
 child.stdin.on('error',()=>{})
 child.stdout.setEncoding('utf8')
 child.stdout.on('data',data=>{
   if(child!==monitor||!options.auto||quitting)return
   const [active,x,y]=data.trim().split('\n').pop().split(',').map(Number)
   const point=active&&Number.isFinite(x)&&Number.isFinite(y)?screen.screenToDipPoint({x,y}):null
   setAuto(!!active,point?screen.getDisplayNearestPoint(point).id:null)
 })
 function disconnected(){
   if(child!==monitor)return
   monitor=null;options.auto=false;setAuto(false)
 }
 child.once('error',disconnected)
 child.once('exit',disconnected)
}
function shape(w,h,r){
 const rects=[{x:0,y:r,width:w,height:h-2*r}].filter(a=>a.height>0)
 for(let y=0;y<r;y++){
  const x=Math.ceil(r-Math.sqrt(r*r-(r-y-.5)**2))
  for(const z of [y,h-y-1])rects.push({x,y:z,width:w-2*x,height:1})
 }
 // The native Windows resize frame extends beyond the client area on both sides.
 return rects.map(rect=>({...rect,x:rect.x+8}))
}
const placementFile=path.join(app.getPath('userData'),'island-v14.json')
const anchors={top:'Сверху по центру',left:'Слева сверху',right:'Справа сверху',bottom:'Снизу по центру'}
let free=null,glass=false,scale='normal',moving=null,likedKey=''
const sizes={small:[254,380,'Маленький'],normal:[302,438,'Стандартный'],wide:[382,514,'Широкий']}
let displayId=null,anchor='top',pinned=false,popupOpen=false
try{
 const data=JSON.parse(fs.readFileSync(placementFile,'utf8'))
 if(Number.isInteger(data.displayId))displayId=data.displayId
 if(Object.hasOwn(anchors,data.anchor))anchor=data.anchor
 if(Object.hasOwn(sizes,data.scale))scale=data.scale
 glass=data.glass===true
 if([data.free?.x,data.free?.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))free=data.free
 pinned=data.pinned===true;restoreIsland=data.enabled!==false
}catch{}
function savePlacement(){
 try{fs.writeFileSync(placementFile,JSON.stringify({displayId,anchor,pinned,enabled:island,scale,glass,free}))}
 catch(e){console.warn('Настройки острова не сохранены',e.code)}
 sizeIsland()
}
function setPin(value){
 clearTimeout(hoverDelay)
 pinned=value
 if(island&&pinned){expanded=true;readVolume()}
 savePlacement()
 if(!value)checkPointer()
}
function checkPointer(){
 if(!island||quitting)return
 const p=screen.getCursorScreenPoint(),b=overlay.getBounds()
 if(p.x<b.x||p.y<b.y||p.x>=b.x+b.width||p.y>=b.y+b.height)hover(false)
}
function popupIsland(menu){
 clearTimeout(hoverDelay)
 popupOpen=true
 menu.popup({window:overlay,callback:()=>{popupOpen=false;checkPointer()}})
}
function islandMenu(){
 const primary=screen.getPrimaryDisplay()
 const displays=screen.getAllDisplays().sort((a,b)=>a.bounds.x-b.bounds.x||a.bounds.y-b.bounds.y)
 const missing=displayId!==null&&!displays.some(d=>d.id===displayId)
 return [
 {label:'Следовать за основным монитором',type:'radio',checked:displayId===null,click:()=>{displayId=null;savePlacement()}},
 ...displays.map((d,i)=>({label:(i+1)+' · '+(d.label||'Монитор')+'  '+Math.round(d.size.width*d.scaleFactor)+' × '+Math.round(d.size.height*d.scaleFactor)+(d.id===primary.id?'  (основной)':''),type:'radio',checked:displayId===d.id,click:()=>{displayId=d.id;savePlacement()}})),
 ...(missing?[{label:'Экран отключён · временно на основном',enabled:false}]:[]),
 {type:'separator'},
 ...Object.entries(anchors).map(([key,label])=>({label,type:'radio',checked:!free&&anchor===key,click:()=>{free=null;anchor=key;savePlacement()}})),
 {type:'separator'},
 {label:'Живой остров',type:'checkbox',checked:options.live,click:()=>option('live')},
 {label:'Пульс баса · обработка звука',type:'checkbox',checked:options.bass,enabled:options.live,click:()=>option('bass')},
 {label:'Размер острова',submenu:Object.entries(sizes).map(([k,v])=>({label:v[2],type:'radio',checked:scale===k,click:()=>{scale=k;savePlacement()}}))},
 {label:'Стекло',type:'checkbox',checked:glass,click:item=>{glass=item.checked;savePlacement()}},
 {label:'Оставлять остров раскрытым',type:'checkbox',checked:pinned,click:item=>setPin(item.checked)}
 ]
}
function sizeIsland(send=true){
 if(!island||!overlay||quitting)return
 const screens=screen.getAllDisplays()
 let display=screens.find(d=>d.id===displayId)||screen.getPrimaryDisplay()
 if(options.transfer&&display.id===gameScreen)display=screens.find(d=>d.id!==gameScreen)||display
 const {x,y,width,height}=display.workArea
 const w=sizes[scale][+expanded]+(chorus&&options.live&&playing&&!expanded&&withLine()?24:0),h=expanded?(withLine()?214:168):58
 const dx=anchor==='left'?14:anchor==='right'?width-w-14:Math.floor((width-w)/2)
 const dy=anchor==='bottom'?height-h-14:14
 if(!moving){
  const left=free?Math.max(0,Math.min(width-w,Math.round(free.x*width-w/2))):dx
  const top=free?Math.max(0,Math.min(height-h,Math.round(free.y*height-29))):dy
  overlay.setBounds({x:x+left,y:y+top,width:w,height:h})
 }
 if(send)sendIsland()
}
function hover(inside){
 clearTimeout(hoverDelay)
 if(moving||!island||pinned||popupOpen||expanded===inside)return
 hoverDelay=setTimeout(()=>{
  if(!island||quitting||pinned||popupOpen)return
  expanded=inside
  sizeIsland()
  if(inside)setTimeout(()=>{if(island&&expanded&&!quitting)readVolume()},60)
 },inside?90:400)
}
function sendLevel(value){
 if(mini)ui.send("level",value)
 if(overlayReady&&expanded)overlay.webContents.send("level",value)
}
function readVolume(){
 if(!playing||(!mini&&!expanded))return
 playback?.level().then(n=>{
   if(!quitting&&(mini||expanded)&&typeof n==='number'&&n>=0&&n<=1)sendLevel(n)
 })
}
function setMode(mode){
 if(win.isFullScreen()){win.once('leave-full-screen',()=>setMode(mode));win.setFullScreen(false);return}
 if(!mini&&mode!=='normal'){
  normalBounds=win.getNormalBounds();maximized=win.isMaximized();keepTop=win.isAlwaysOnTop()
  if(maximized)win.unmaximize()
 }
 if(mini)win.setShape([])
 mini=mode==='mini'
 win.setResizable(true)
 win.setMinimumSize(120,40)
 if(mini){
  win.setMaximizable(false)
  win.setAlwaysOnTop(keepTop,'floating')
   const {x,y,width,height}=screen.getDisplayMatching(normalBounds).workArea
   win.setBounds({x:Math.max(x,Math.min(x+width-490,normalBounds.x)),y:Math.max(y,Math.min(y+height-136,normalBounds.y)),width:490,height:136})
   win.setShape(shape(490,136,18));setTimeout(()=>{if(mini&&!quitting)readVolume()},60)
  win.setResizable(false)
 }else{
  win.setAlwaysOnTop(false);if(keepTop)win.setAlwaysOnTop(true,'floating');win.setMaximizable(true);win.setMinimumSize(860,560)
  if(normalBounds)win.setBounds(normalBounds)
  if(maximized)win.maximize()
 }
 fitShell();resize();update()
}
function setMini(){setMode(mini?'normal':'mini')}


async function inspect(){
 if(quitting||c.isDestroyed()||c.isLoadingMainFrame()||!allowed(c.getURL()))return
 const source=c,url=c.getURL()
 const data=await c.executeJavaScript('('+readMusic.toString()+')()').catch(()=>null)
 if(!data||quitting||asleep||source!==c||c.isDestroyed()||c.getURL()!==url)return
 if(typeof data.title!=='string'||typeof data.artist!=='string'||!Array.isArray(data.images))return
 signed=data.signed
 playing=data.playing
 const same=track.title===data.title&&track.artist===data.artist
 track={title:data.title,artist:data.artist,cover:rpc.bestCover(data.images)||(same&&track.cover)||'',
  album:typeof data.album==='string'&&data.album||(same&&track.album)||'',
  audioId:/^-?\d+_\d+$/.test(data.audioId)?data.audioId:(same&&track.audioId)||''}
 tray.setToolTip((track.title?track.artist+' — '+track.title:'Волна • VK Музыка').slice(0,120))
 update()
}
function schedule(){
 clearTimeout(refresh)
 refresh=setTimeout(inspect,450)
}
function player(key){
 if(asleep){show();return}
 if(!allowed(c.getURL()))return
 const label={toggle:['Приостановить','Воспроизвести'],prev:['Предыдущая аудиозапись'],next:['Следующая аудиозапись']}[key]
 c.executeJavaScriptInIsolatedWorld(101,[{code:`(()=>{
 const labels=${JSON.stringify(label)}
 const btn=Array.from(document.querySelectorAll('#page_header button')).find(e=>labels.includes(e.textContent.trim()))
 if(btn)btn.click()
 else if(${key==='toggle'&&musicPage()})document.querySelector('#page_body [aria-label="Начать прослушивание"]')?.click()
 })()`}]).then(schedule).catch(()=>{})
}
// Only switch the public sign-in selector. VK handles all form fields and verification.
function chooseLogin(){
  if(target!==login||c.getURL()!==login)return
  c.executeJavaScriptInIsolatedWorld(102,[{code:`(()=>{
    let attempts=0
    const timer=setInterval(()=>{
      const button=Array.from(document.querySelectorAll('button,a,[role=button]'))
        .find(el=>el.innerText?.trim()==='Войти другим способом' && el.getClientRects().length)
      if(button||++attempts>=40||location.pathname!=='/')clearInterval(timer)
      if(button&&location.pathname==='/')button.click()
    },250)
  })()`}]).catch(()=>{})
}
function menu(){
 return Menu.buildFromTemplate([
  {label:'Открыть Волну',click:show},
  {label:'Музыка',click:()=>{show();go(music)}},
  {label:'Вход по телефону или почте',click:()=>{show();go(login)}},
  {type:'separator'},
  {label:'Звук и оформление',click:()=>{show();if(mini)setMini();switchPage('sound')}},
  {label:'Показывать остров',type:'checkbox',checked:island,click:()=>setIsland()},
  {label:'Показывать трек в Discord',type:'checkbox',checked:options.discord,click:()=>option('discord')},
  {label:'Автопоиск текста в LRCLIB',type:'checkbox',checked:options.autoLyrics,click:()=>option('autoLyrics')},
  {label:'Остров · монитор и положение',submenu:islandMenu()},
  {label:'Переносить остров с игрового экрана',type:'checkbox',checked:options.transfer,enabled:options.auto,click:()=>option('transfer')},
  {label:'Авто • полноэкранные игры',type:'checkbox',checked:options.auto,click:()=>option('auto')},
  {label:'Игровой режим',type:'checkbox',checked:options.game,click:()=>option('game')},
  {label:'Фон в цвет обложки',type:'checkbox',checked:options.dynamic,click:()=>option('dynamic')},
  {label:'Сохранять статистику на этом ПК',type:'checkbox',checked:options.history,click:()=>option('history')},
  {label:'Во весь экран · F11',enabled:!mini,click:()=>command('fullscreen')},
  {label:'Компактный вид музыки',type:'checkbox',checked:compact,click:setCompact},
  {label:mini?'Развернуть':'Мини-плеер',click:()=>{show();setMini()}},
  {label:playing?'Пауза':'Воспроизвести',click:()=>player('toggle')},
  {label:'Следующий трек',click:()=>player('next')},
  {label:'Предыдущий трек',click:()=>player('prev')},
  {label:'Поверх других окон',type:'checkbox',checked:win.isAlwaysOnTop(),click:item=>{keepTop=item.checked;win.setAlwaysOnTop(keepTop)}},
  {label:'Масштаб',submenu:[80,90,100,110,125].map(n=>({label:n+'%',click:()=>c.setZoomFactor(n/100)}))},
  {label:'Освободить память и свернуть',enabled:musicPage()&&!playing,click:async()=>{
    if(playing||c.isCurrentlyAudible())return
    const answer=await dialog.showMessageBox(win,{message:'Выгрузить каталог из памяти?',detail:'При следующем открытии VK загрузится заново. Очередь и позиция могут сброситься.',buttons:['Выгрузить','Отмена'],cancelId:1,defaultId:1})
    if(answer.response||playing||c.isCurrentlyAudible())return
    if(mini)setMini()
    win.hide()
    clearTimeout(idle)
    release()
  }},
  {label:'Свернуть в трей',click:()=>win.hide()},
  {label:'О программе',click:()=>dialog.showMessageBox(win,{title:'Волна',message:'Волна 2.2.2',detail:'Неофициальное приложение для сайта VK Музыки. Вход и воспроизведение обеспечивает VK. После входа нажмите «Музыка». Крестик скрывает окно в трее. Для завершения выберите «Выход».'})},
  {type:'separator'},{label:'Выход',click:()=>app.quit()}
 ])
}
function command(name){
 switch(name){
 case 'sound':case 'catalog':case 'player':case 'lyrics':case 'stats':switchPage(name);break
 case 'vinyl':case 'transfer':case 'oled':case 'ultra':case 'dynamic':case 'history':case 'game':option(name);break
 case 'fullscreen':
 if(!mini){
  if(!win.isFullScreen()&&!options.game){
   oldPage=page;cinema=true;switchPage('lyrics')
  }
  win.setFullScreen(!win.isFullScreen())
 }
 break
 case 'presence':option('discord');break
 case 'toggle':case 'prev':case 'next':player(name);break
 case 'compact':setCompact();break
 case 'mute':c.setAudioMuted(!c.isAudioMuted());update();break
 case 'island':setIsland();break
 case 'expand':hover(true);break
 case 'collapse':hover(false);break
 case 'minimize':win.minimize();break
 case 'zoom':if(!mini){if(win.isMaximized())win.unmaximize();else win.maximize()}break
 case 'hide':win.hide();break
 case 'mini':setMini();break
 case 'ready':lastShell='';ready=true;update();break
 case 'music':go(music);break
 case 'login':go(login);break
 case 'retry':go(target);break
 case 'reload':if(error)go(target);else c.reload();break
 case 'back':if(page!=='catalog'){switchPage('catalog');break}if(c.navigationHistory.canGoBack()){error='';c.navigationHistory.goBack();update()}break
 case 'menu':menu().popup({window:win});break
 case 'openMain':if(mini)setMini();show();break
 case 'display':if(island)popupIsland(Menu.buildFromTemplate(islandMenu()));break
 case 'islandLyrics':if(island&&!options.game){if(mini)setMini();show();switchPage('lyrics')}break
 case 'pin':if(island)setPin(!pinned);break
 }
}
 function bindKeys(wc){wc.on('before-input-event',(e,k)=>{
  if(k.type!=='keyDown')return
  if(k.key==='Escape'&&win.isFullScreen()){win.setFullScreen(false);return}
  if(k.key==='F11'&&!mini){e.preventDefault();command('fullscreen');return}
  if(k.key==='F5'||(k.alt&&k.key==='ArrowLeft')){e.preventDefault();command(k.key==='F5'?'reload':'back')}
 })
 }
function mount(){
 clearTimeout(quietTimer);lastView=null
 view=new WebContentsView({webPreferences:{...remote,spellcheck:false,v8CacheOptions:'none',preload:path.join(__dirname,'catalog.js')}})
 view.setBackgroundColor('#101117')
 c=view.webContents
 playback=resume.attach(c,()=>track)
 secure(c)
 win.contentView.addChildView(view)
 resize=()=>{
  const [width,height]=win.getContentSize()
  const rail=width<1080?76:196
  view.setBounds({x:rail,y:70,width:width-rail,height:Math.max(0,height-170)})
 }
 resize()
 for(const event of ['media-started-playing','media-paused','audio-state-changed','page-title-updated'])c.on(event,schedule)
 let inspectLater
 c.on('media-started-playing',()=>{playing=true;clearTimeout(idle);update();clearTimeout(inspectLater);inspectLater=setTimeout(inspect,1800)})
 c.on('media-paused',()=>{playing=false;update()})
 c.on('dom-ready',()=>{lastView=null;chooseLogin();layout();syncClock(true);schedule();setTimeout(inspect,3500)})
 c.on('did-navigate-in-page',(_,url,main)=>{if(main){layout();syncClock(true);schedule();update()}})
 c.on('did-navigate',()=>{error='';track={};playing=false;update()})
 c.on('did-start-loading',update)
 c.on('did-stop-loading',()=>{if(quitting||asleep||c.isDestroyed())return;if(musicPage()){c.send('trim15');configure();syncProgress(true)}schedule();update()})
 c.on('did-fail-load',(_,code,description,url,main)=>{
   if(main&&code!==-3){error='Проверьте подключение к интернету. '+description;update()}
 })
 c.on('render-process-gone',()=>{playing=false;track={};error='Страница закрылась. Откройте её заново.';update()})
 bindKeys(c)
}
function release(){
 clearTimeout(refresh)
 clearTimeout(idle)
 asleep=true
 history.stop()
 playback.stop();watchGame()
 watching=false
 track={}
 playing=false
 const old=c,previous=view
 const muted=old.isAudioMuted()
 win.contentView.removeChildView(previous)
 mount()
 c.setAudioMuted(muted)
 view.setVisible(false)
 old.close()
 verse='';hasLines=false;sizeIsland()
 tray.setToolTip('Волна • Каталог выгружен')
}
const soundFile=path.join(app.getPath('userData'),'sound15.json')
let sound={bands:[0,0,0,0,0],norm:false,fade:false,sink:''},gameScreen=null,progressAt=0
let alpha=1
function outputDevice(choice){
 const args=[String(process.pid)]
 if(choice!==undefined)args.push(choice||'default')
 return new Promise(resolve=>require('child_process').execFile(path.join(__dirname,'Output.exe'),args,{windowsHide:true,timeout:4500},(err,out)=>{
  if(err)return resolve(null)
  if(choice!==undefined)return resolve(true)
  try{resolve(JSON.parse(out))}catch{resolve(null)}
 }))
}
try{const p=JSON.parse(fs.readFileSync(soundFile));sound=p.sound;if(p.alpha>=.4&&p.alpha<=1)alpha=p.alpha}catch{}
function saveSound(){fs.writeFileSync(soundFile,JSON.stringify({sound,alpha}))}
async function configure(){
 if(!c||c.isDestroyed()||c.isLoadingMainFrame()||!musicPage())return 'idle'
 return c.executeJavaScript('window.__volnaVolume16?.('+JSON.stringify(savedVolume)+');window.__volnaSound15?.('+JSON.stringify({...sound,bass:bass(),game:options.game})+')').catch(()=>'restricted')
}
function scanSongs(action){
 const base=document.querySelector('#spa_layout_content')||document.getElementById('page_body')
 if(!base)return false
 for(const link of base.querySelectorAll('a[href*="/audio"]')){
  if(!/^\/audio-?\d+_\d+/.test(link.pathname)||!link.textContent.trim())continue
  let row=link.parentElement,play
  for(let n=0;row&&n<7;n++,row=row.parentElement){
   const controls=row.querySelectorAll('[aria-label="Начать прослушивание"],[aria-label="Приостановить"]')
   if(controls.length>2)break
   if(controls.length){play=controls[0];break}
  }
  if(!play||!row)continue
  const title=link.textContent.trim().slice(0,200)
  const artist=Array.from(row.querySelectorAll('a[href*="/artist/"],a[href*="performer="]'),a=>a.textContent.trim()).join(', ').slice(0,200)
  if(action&&action.title===title&&action.artist===artist){if(play.ariaLabel!=='Приостановить')play.click();return true}

 }
 return false
}
const coverCache=new Map()
function loadCover(url,thumb){
 const id=thumb?url+"#thumb":url
 if(!coverCache.has(id)){
  while(coverCache.size>=(thumb?2:4))coverCache.delete(coverCache.keys().next().value)
  coverCache.set(id,imageData(url,thumb))
 }
 return coverCache.get(id)
}
function featureIPC(){
 ipcMain.on('storedVolume16',(e,n)=>{
  if(e.sender!==c||!musicPage()||!validVolume(n)||n===savedVolume)return
  const source=c
  playback.level().then(actual=>{if(!quitting&&c===source&&actual===n){rememberVolume(n);sendLevel(n)}})
 })
 ipcMain.on('seek16',async(e,fraction,key)=>{
  if((e.sender!==ui&&(e.sender!==overlay?.webContents||!overlayReady))||key!==lastKey||options.game||asleep||!musicPage()||!validVolume(fraction))return
  const pair=await c.executeJavaScript('window.__volnaAudio13?.("jump",'+fraction+')').catch(()=>null)
  if(!Array.isArray(pair)||key!==lastKey||quitting)return
  const [t,d]=pair
  if(!Number.isFinite(t)||!Number.isFinite(d)||t<0||t>d||d<=0)return
  if(overlayReady)overlay.webContents.send('progress',t,d)
  if(watching||visible())ui.send('progress',t,d)
 })

 ipcMain.handle('feature15',async(e,name,p)=>{
  if(e.sender!==ui)return
  if(name==='discordPrefs'&&p&&typeof p==='object'){
   const next=rpc.preferences(p)
   try{fs.writeFileSync(settingsFile,JSON.stringify({...options,game:manualGame,discordPrefs:next}))}catch{return false}
   discordPrefs=next
   update()
   return true
  }
  if(name==='studio')return studio.apply(p)
  if(name==='listen'&&typeof p?.title==='string'&&typeof p.artist==='string'){
   const song={artist:p.artist.slice(0,200),title:p.title.slice(0,200)}
   if(musicPage()&&await c.executeJavaScript('('+scanSongs.toString()+')('+JSON.stringify(song)+')',true).catch(()=>false))return true
   switchPage('catalog')
   go('https://vk.ru/audio?q='+encodeURIComponent(song.artist+' '+song.title))
   return false
  }
  if(name==='settings'){
   return {sound,alpha,mode:await configure()}
  }
  if(name==='outputs')return outputDevice()
  if(name==='route'&&typeof p==='string'&&p.length<512)return outputDevice(p)
  if(name==='audio'&&Array.isArray(p?.bands)&&p.bands.length===5&&p.bands.every(x=>Number.isFinite(x)&&Math.abs(x)<=9)&&typeof p.sink==='string'){
   sound={bands:p.bands,sink:p.sink.slice(0,256),norm:!!p.norm,fade:!!p.fade}
   saveSound()
   return configure()
  }
  if(name==='alpha'&&Number.isFinite(p)){alpha=Math.min(1,Math.max(.4,p));overlay?.setOpacity(alpha);saveSound()}
  if(name==='mixer')require('electron').shell.openExternal('ms-settings:apps-volume')
  if(name==='metrics'){
   const list=app.getAppMetrics()
   return {cpu:list.reduce((n,x)=>n+x.cpu.percentCPUUsage,0),mb:list.reduce((n,x)=>n+(x.memory.privateBytes||x.memory.workingSetSize),0)/1024}
  }
 })
 ipcMain.on('wheel15',async(e,delta)=>{
  if(e.sender!==overlay?.webContents||!Number.isFinite(delta)||!musicPage())return
  const n=await c.executeJavaScript('window.__volnaAudio13?.("wheel",'+Math.sign(delta)*0.03+')').catch(()=>null)
  if(typeof n==='number'&&overlayReady){rememberVolume(n);if(n>0)c.setAudioMuted(false);sendLevel(n);overlay.webContents.send('wheelLevel',n)}
 })
 ipcMain.on('progress',(e,t,d,beat)=>{
  if(e.sender===c&&playing&&options.discord)discord.progress(t,d)
  if(e.sender!==c||options.game||!Number.isFinite(t)||!Number.isFinite(d)||t<0||t>d||d<=0||d>86400)return
  const now=Date.now()
  if(now-progressAt<125&&Math.abs(t-lastProgress)<.12)return
  lastProgress=t
  progressAt=now
  if(overlayReady)overlay.webContents.send('progress',t,d,beat===true&&bass())
  if(watching||visible())ui.send('progress',t,d)
 })
}


function start(){
 if(!test)studio.start()
 featureIPC()
 nativeTheme.themeSource='dark'
 Menu.setApplicationMenu(null)
 const profile=session.fromPartition(remote.partition)
 profile.setPermissionRequestHandler((wc,p,cb)=>cb(false))
 profile.setPermissionCheckHandler(()=>false)
 profile.on('will-download',event=>event.preventDefault())
 win=new BaseWindow({title:'Волна',icon,width:1260,height:840,minWidth:860,minHeight:560,frame:false,show:false,backgroundColor:'#11141c',})
 shell=new WebContentsView({webPreferences:{spellcheck:false,v8CacheOptions:'none',preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true}})
 shell.setBackgroundColor('#00000000')
 ui=shell.webContents
 win.contentView.addChildView(shell)
 fitShell()
 ui.on('will-navigate',e=>e.preventDefault())
 ui.setWindowOpenHandler(()=>({action:'deny'}))
 mount()
 bindKeys(ui)
 watchWindow(win)
 win.on('leave-full-screen',()=>{if(cinema){cinema=false;if(page==='lyrics')switchPage(oldPage);else update()}})
 ipcMain.on('lines', (e,value,key)=>{
  if(e.sender!==ui||key!==lastKey||typeof value!=='boolean'||value===hasLines)return
  hasLines=value
  if(!value){chorus=false;verse='';wordParts=null}
  if(island)sizeIsland()
  syncClock()
 })
 ipcMain.on('elapsed',(e,t)=>{
   if(e.sender===c&&watching&&Date.now()-progressAt>1400&&Number.isFinite(t)&&t>=0&&t<86400)ui.send('position',t)
 })
 ipcMain.handle('cover',e=>{
   if((e.sender!==overlay?.webContents&&(e.sender!==ui||!visible()))||!track.cover||options.game)return ''
   return loadCover(track.cover,!visible())
 })
 for(const event of ['display-added','display-removed','display-metrics-changed'])screen.on(event,()=>{sizeIsland();watchGame()})
 ipcMain.handle('passport',(e,n)=>{
   if(e.sender===ui&&Number.isInteger(n)&&n>=0&&n<=120)return history.passport(n)
 })
 ipcMain.on('volume',(e,n)=>{
   if(!(e.sender===ui&&mini||e.sender===overlay?.webContents&&expanded)||!playing||!Number.isFinite(n)||n<0||n>1)return
   playback.volume(n).then(level=>{
    if(quitting)return
    if(typeof level==='number'){rememberVolume(level);if(n>0)c.setAudioMuted(false);sendLevel(level);update()}
    else sendLevel(null)
   })
 })
 ipcMain.handle('summary',(e,days)=>{
   if(e.sender===ui&&[1,7,30,365].includes(days))return history.summary(days)
 })
 ipcMain.handle('lyrics',(e,key,automatic)=>{
   const allowedSearch=automatic===true?options.autoLyrics&&(island||page==='lyrics'):page==='lyrics'
   if(e.sender!==ui||key!==lastKey||!allowedSearch||options.game||asleep||!musicPage())return {error:'Поиск отключён'}
   service??=require('./service')
   return service.search(track)
 })
 win.on('closed',()=>{if(!c.isDestroyed())c.close();if(!ui.isDestroyed())ui.close()})
 ipcMain.on('verse',(e,words,key,parts,repeated)=>{
  if(e.sender!==ui||key!==lastKey||typeof words!=='string'||!hasLines)return
  wordParts=Array.isArray(parts)?parts.slice(0,100):null
  syncProgress()
  if(chorus!==(repeated===true)){chorus=repeated===true;sizeIsland(false)}
  verse=words.slice(0,500)
  if(overlayReady&&withLine())overlay.webContents.send('verse',verse,wordParts)
 })
 ipcMain.on('move17',(e,phase,offset)=>{
  if(e.sender!==overlay?.webContents||!island||quitting)return
  if(phase==='start'){
   if(!Array.isArray(offset)||offset.length!==2||!offset.every(n=>Number.isFinite(n)&&n>=0&&n<=514))return
   clearTimeout(hoverDelay);moving=offset
   return
  }
  if(!moving)return
  if(phase==='cancel'){moving=null;sizeIsland();checkPointer();return}
  const p=screen.getCursorScreenPoint()
  const left=Math.round(p.x-moving[0]),top=Math.round(p.y-moving[1])
  if(phase==='move'){overlay.setPosition(left,top);return}
  moving=null
  const d=screen.getDisplayNearestPoint(p),a=d.workArea
  displayId=d.id
  const ratio=n=>Math.min(1,Math.max(0,n))
  free={x:ratio((left+overlay.getBounds().width/2-a.x)/a.width),y:ratio((top+29-a.y)/a.height)}
  savePlacement();checkPointer()
 })
 ipcMain.on('heart17',(e,key,on)=>{
  if(key!==lastKey||!track.title||quitting)return
  if(e.sender===ui&&typeof on==='boolean'){likedKey=on?key:'';sendIsland()}
  else if(e.sender===overlay?.webContents)ui.send('heart17',key)
 })
 ipcMain.on('command',(e,name)=>{
  if(e.sender===ui)return command(name)
  if(e.sender!==overlay?.webContents||quitting)return
  if(name==='ready'){lastIsland='';overlayReady=true;sendIsland();progressAt=0;syncProgress(true);return}
  if(name==='menu'){popupIsland(menu());return}
  if(['island','openMain','toggle','prev','next','expand','collapse','display','pin','islandLyrics'].includes(name))command(name)
 })
 tray=new Tray(icon)
 tray.setToolTip('Волна • VK Музыка')
 tray.on('click',show)
 tray.on('right-click',()=>tray.popUpContextMenu(menu()))
 ui.loadFile(path.join(__dirname,'index.html'))
 if(!test)ui.once('did-finish-load',()=>{
   if(process.argv.includes('--secondary')){
     const {screen}=require('electron')
     const other=screen.getAllDisplays().find(d=>d.id!==screen.getPrimaryDisplay().id)
     if(other){
       const {x,y,width,height}=other.workArea
       win.setBounds({x:x+20,y:y+20,width:Math.min(1260,width-40),height:Math.min(840,height-40)})
       win.maximize()
     }
   }
   show()
   if(restoreIsland)setIsland(true)
 })
 go(music)
 if(test){win.setOpacity(0);win.showInactive();check()}
}
async function check(){
 const result={music:false,toolbar:false,loginPage:false,loginOptions:false}
 const pause=ms=>new Promise(r=>setTimeout(r,ms))
 const end=Date.now()+50000
 const poll=async (key,ms)=>{
  const limit=Math.min(end,Date.now()+ms)
  while(!result[key]&&Date.now()<limit){
   if(!c.isDestroyed()&&allowed(c.getURL()))c.send('probe201')
   await pause(500)
  }
 }
 ipcMain.on('probe201',(e,page,options)=>{
  if(e.sender!==c)return
  if(page==='music'&&musicPage())result.music=true
  if(page==='login'&&target===login){result.loginPage=true;if(options===true)result.loginOptions=true}
 })
 try{
  await poll('music',25000)
  result.toolbar=ready
  if(ready)result.discordSettings=await ui.executeJavaScript(`(async()=>{
   document.getElementById('prefs20').click()
   await new Promise(resolve=>setTimeout(resolve,300))
   const field=document.getElementById('rpcCaption')
   field.value='Test'
   field.dispatchEvent(new Event('input'))
   await new Promise(resolve=>setTimeout(resolve,700))
   return field.offsetWidth>0&&field.value==='Test'
  })()`).catch(()=>false)&&discordPrefs.caption==='Test'
  if(ready)await Promise.race([ui.executeJavaScript("document.getElementById('login').click()").catch(()=>false),pause(2000)])
  await poll('loginOptions',24000)
  result.menu=menu().items.length
 }finally{console.log(JSON.stringify(result));app.quit()}
}
app.on('before-quit',e=>{
 if(quitting)return
 quitting=true
 discord.stop()
 flushVolume();clearTimeout(quietTimer)
 clearTimeout(stopDelay);clearTimeout(hoverDelay)
 monitor?.stdin.end()
 history.stop();service?.cancel()
 if(playback&&!asleep&&track.title){
   e.preventDefault()
   Promise.race([playback.checkpoint(),new Promise(r=>setTimeout(r,550))]).finally(()=>{playback.stop();app.quit()})
 }
})
if(!app.requestSingleInstanceLock())app.quit()
else {app.on('second-instance',show);app.whenReady().then(start)}











