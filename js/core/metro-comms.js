/* Ajustes, chat y voz de MetroRun. */
"use strict";
const metroSettings = (() => {
  const state={ volume:70, voiceVolume:75, aim:"classic", res:"960x540", effects:false };
  try{
    const saved=JSON.parse(localStorage.getItem("metroSettings")||"null");
    if(saved)Object.assign(state,saved);
  }catch{}
  const save=()=>{try{localStorage.setItem("metroSettings",JSON.stringify(state));}catch{}};
  for(const name of ["volume","voiceVolume"]){
    const input=$(name==="volume"?"metroGameVolume":"metroVoiceVolume");
    const value=input.nextElementSibling;
    if(!Number.isFinite(state[name]))state[name]=70;
    input.value=state[name];
    value.value=input.value+"%";
    input.oninput=()=>{
      state[name]=Number(input.value);value.value=input.value+"%";
      if(name==="voiceVolume")metroVoice.updateVolume();
      save();
    };
  }
  const aim=$("metroAim");
  if(!["classic","dot","cross"].includes(state.aim))state.aim="classic";
  aim.value=state.aim;
  document.body.dataset.aim=state.aim;
  aim.onchange=()=>{document.body.dataset.aim=state.aim=aim.value;save();};
  const resolution=$("res"), effects=$("metroEffects");
  if([...resolution.options].some(option=>option.value===state.res))resolution.value=state.res;
  function applyResolution(){
    const [w,h]=resolution.value.split("x").map(Number);
    setRes(w,h);
  }
  applyResolution();
  if(state.effects===true){
    effects.checked=true;
    effects.dispatchEvent(new Event("change"));
  }
  resolution.addEventListener("change",()=>{state.res=resolution.value;save();});
  effects.addEventListener("change",()=>{state.effects=effects.checked;save();});
  $("metroSettingsBack").onclick=()=>togglePanel();
  $("metroReturn").onclick=()=>location.assign(location.pathname);
  $("metroSettingsTabs").addEventListener("click",event=>{
    const button=event.target.closest("[data-settings]");
    if(!button)return;
    for(const tab of $("metroSettingsTabs").querySelectorAll("button")){
      tab.setAttribute("aria-pressed",String(tab===button));
    }
    for(const section of panel.querySelectorAll("[data-section]"))section.hidden=section.dataset.section!==button.dataset.settings;
  });
  return state;
})();

const metroVoice=(()=>{
  const status=$("metroVoiceStatus"), select=$("metroVoiceMode");
  const playback=new Map();
  let stream,node,source,gain,loading,held=false;
  function setStatus(){
    status.textContent=select.value==="off"?"Micrófono apagado":select.value==="auto"?"Micrófono por detección de voz":held?"Transmitiendo":"Mantén B para hablar";
  }
  function gate(){
    const mode=select.value;
    node?.port.postMessage(mode==="auto"?"auto":mode==="push"&&held?"always":"off");
    setStatus();
  }
  function release(){
    node?.disconnect();source?.disconnect();
    stream?.getTracks().forEach(track=>track.stop());
    node=source=stream=null;
  }
  async function start(){
    if(!coop.connected){status.textContent="Entra a una sala para usar el micrófono.";select.value="off";return;}
    if(!navigator.mediaDevices?.getUserMedia||!isSecureContext){
      status.textContent="Abre MetroRun por HTTPS o 127.0.0.1 para usar el micrófono.";
      select.value="off";return;
    }
    if(loading)return;
    initAudio();
    status.textContent="Esperando permiso del micrófono…";
    loading=true;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(!coop.connected||select.value==="off"){release();return;}
      await AC.audioWorklet.addModule(new URL("js/core/metro-voice-worklet.js",location.href));
      if(!stream||!coop.connected||select.value==="off"){release();return;}
      source=AC.createMediaStreamSource(stream);
      node=new AudioWorkletNode(AC,"metro-voice",{numberOfOutputs:0});
      node.port.onmessage=({data})=>{
        if(!coop.connected||select.value==="off"||select.value==="push"&&!held)return;
        coop.voice(btoa(String.fromCharCode(...new Uint8Array(data))));
      };
      source.connect(node);
      gate();
    }catch{
      release();
      select.value="off";
      status.textContent="No se pudo activar el micrófono. Revisa el permiso del navegador y el dispositivo.";
    }finally{loading=false;}
  }
  select.onchange=()=>{
    held=false;
    if(select.value==="off"){release();setStatus();}
    else if(node)gate();
    else start();
  };
  return {
    push(active){if(held!==active){held=active;gate();}},
    stop(){
      held=false;select.value="off";release();setStatus();
      playback.clear();
      gain?.disconnect();gain=null;
    },
    forget(id){playback.delete(id);},
    updateVolume(){if(gain)gain.gain.value=metroSettings.voiceVolume/100;},
    play(id,data){
      if(!AC||AC.state!=="running"||typeof data!=="string"||data.length!==1280||metroSettings.voiceVolume===0)return;
      let bytes;
      try{bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));}catch{return;}
      if(bytes.length!==960)return;
      if(!gain){gain=AC.createGain();gain.gain.value=metroSettings.voiceVolume/100;gain.connect(AC.destination);}
      const buffer=AC.createBuffer(1,480,12000), out=buffer.getChannelData(0), pcm=new Int16Array(bytes.buffer);
      for(let i=0;i<out.length;i++)out[i]=pcm[i]/32768;
      const now=AC.currentTime, next=playback.get(id);
      if(next>now+.28)return;
      const at=next>now?next:now+.065;
      const audio=AC.createBufferSource();audio.buffer=buffer;audio.connect(gain);audio.start(at);
      playback.set(id,at+buffer.duration);
    }
  };
})();

const metroChat=$("metroChat"), metroChatInput=$("metroChatInput"), metroChatLog=$("metroChatLog");
let chatTimer;
function chatOpen(){return !metroChat.hidden;}
function toggleMetroChat(open){
  if(open&&(!coop.connected||!started||settingsOpen()||paused||BM.on))return;
  metroChat.hidden=!open;
  clearGameInput();
  if(open){
    if(document.pointerLockElement)document.exitPointerLock();
    metroChatInput.focus();
  }else if(started&&!paused&&!settingsOpen())lockPtr();
}
function appendMetroChat(nick,message){
  const entry=document.createElement("li");
  const name=document.createElement("strong");
  name.textContent=nick+" · ";
  entry.append(name,document.createTextNode(message));
  metroChatLog.append(entry);
  while(metroChatLog.children.length>30)metroChatLog.firstChild.remove();
  metroChatLog.scrollTop=metroChatLog.scrollHeight;
  metroChatLog.classList.add("recent");
  clearTimeout(chatTimer);
  chatTimer=setTimeout(()=>metroChatLog.classList.remove("recent"),6500);
}
metroChat.addEventListener("submit",event=>{
  event.preventDefault();
  const text=metroChatInput.value.trim();
  if(text&&coop.chat(text))metroChatInput.value="";
  toggleMetroChat(false);
});
metroChatInput.addEventListener("keydown",event=>{
  if(event.key==="Escape"){event.preventDefault();toggleMetroChat(false);}
  if(event.key==="Enter"&&!event.isComposing){event.preventDefault();metroChat.requestSubmit();}
  event.stopPropagation();
});
