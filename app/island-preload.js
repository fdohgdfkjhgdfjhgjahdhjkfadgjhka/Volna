const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('volna',{
 heart:key=>ipcRenderer.send('heart17',key),
 move:(phase,offset)=>ipcRenderer.send('move17',phase,offset),
 wheel:delta=>ipcRenderer.send('wheel15',delta),
 wheelLevel:fn=>ipcRenderer.on('wheelLevel',(_,n)=>fn(n)),
 progress:fn=>ipcRenderer.on('progress',(_,t,d,b)=>fn(t,d,b)),
 seek:(fraction,key)=>ipcRenderer.send('seek16',fraction,key),
 action:name=>ipcRenderer.send('command',name),
 listen:callback=>ipcRenderer.on('state',(_,state)=>callback(state)),
 onVerse:fn=>ipcRenderer.on('verse',(_,words,parts)=>fn(words,parts)),
 volume:n=>ipcRenderer.send('volume',n),
 level:fn=>ipcRenderer.on('level',(_,n)=>fn(n)),
 cover:()=>ipcRenderer.invoke('cover'),
})
