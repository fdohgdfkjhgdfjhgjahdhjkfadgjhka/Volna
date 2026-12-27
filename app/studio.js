'use strict'
const fs=require('fs'),path=require('path')
const color=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x)
const safeBg=x=>color(x)&&x.slice(1).match(/../g).every(c=>parseInt(c,16)<96)
function sourceURL(s){if(!s)return '';if(typeof s!=='string'||!/^https:\/\//i.test(s)||s.length>2048)throw Error();const u=new URL(s);if(u.username||u.password||u.search||u.hash||u.pathname.endsWith('/'))throw Error();return u.href}
const validTheme=x=>x&&color(x.tint)&&safeBg(x.bg)&&Number.isInteger(x.radius)&&x.radius>=0&&x.radius<=26
module.exports=(app,refresh,pause)=>{
 const file=path.join(app.getPath('userData'),'studio20.json')
 let config={tint:'#a7eac8',bg:'#101618',radius:16,auto:true,source:'',custom:null},deadline=0,timer,status='Версия '+app.getVersion()
 try{const x=JSON.parse(fs.readFileSync(file));if(validTheme(x))Object.assign(config,{tint:x.tint,bg:x.bg,radius:x.radius});config.auto=x.auto!==false;config.custom=validTheme(x.custom)?x.custom:null;config.source=sourceURL(x.source)}catch{}
 const updater=require('./updates')(app,()=>config,msg=>{status=msg;refresh()})
 const state=()=>({...config,deadline,status,folder:updater.folder})
 async function apply(p){
  if(!p||typeof p!=='object')return {error:'Проверьте параметры'}
  if(p.check){await updater.check();return state()}
  if(p.tint){
   if(!color(p.tint)||!safeBg(p.bg)||!Number.isInteger(p.radius)||p.radius<0||p.radius>26)return {error:'Выберите тёмный фон. Каждый канал RGB должен быть ниже 96.'}
   const [r,g,b]=p.tint.slice(1).match(/../g).map(x=>parseInt(x,16))
   if(.21*r+.72*g+.07*b<120)return {error:'Выберите более светлый акцент для читаемости.'}
   const theme={tint:p.tint,bg:p.bg,radius:p.radius}
   Object.assign(config,theme);if(p.custom)config.custom=theme
  }
  if(typeof p.auto==='boolean'){config.auto=p.auto;updater.reset();status=p.auto?'Автообновления включены':'Автообновления выключены'}
  if(typeof p.source==='string'){
   try{p.source=sourceURL(p.source)}catch{return {error:'Укажите HTTPS-адрес манифеста без параметров или очистите поле.'}}
   config.source=p.source;updater.reset();status='Источник сохранён'
  }
  if(Number.isInteger(p.minutes)&&p.minutes>=0&&p.minutes<=120){
   clearTimeout(timer);deadline=p.minutes?Date.now()+p.minutes*60000:0
   if(deadline)timer=setTimeout(()=>{deadline=0;pause();refresh()},p.minutes*60000)
  }
  try{fs.writeFileSync(file+'.tmp',JSON.stringify(config));fs.renameSync(file+'.tmp',file)}catch{refresh();return {error:'Не удалось сохранить настройки на диск'}}
  refresh();return state()
 }
 function css(){
  const {bg,tint,radius}=config
  return 'html,body,#page_wrap,#layout_wrapper_root,#spa_root{--volna-catalog-bg:'+bg+';background:'+bg+'!important}#spa_layout_content section,#spa_layout_content>div[style*="fixed"]>div>section{border-radius:'+radius+'px!important;background:color-mix(in srgb,'+bg+' 94%,'+tint+')!important;box-shadow:none!important}#spa_layout_content [role=tab][aria-selected=true]{color:'+tint+'!important;background:color-mix(in srgb,'+bg+' 82%,'+tint+')!important}#spa_layout_content .vkuiSearch__field{background:'+bg+'!important}html{scrollbar-color:color-mix(in srgb,'+tint+' 32%,'+bg+') '+bg+'}'
 }
 return {state,apply,css,start:updater.start}
}
