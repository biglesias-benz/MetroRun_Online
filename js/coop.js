/* Salas cooperativas. El anfitrión controla zombis, objetivos y viajes. */
"use strict";
const coop = (() => {
  const peers = new Map(), pendingGifts = new Map(), empty = [];
  const shareable = new Set(["medkit","energy","jumpShot","kit","workshopPistol","suppressed","guardPistol","templeBlade","pistol","saber","carbine","nailer","coil","cells","rounds","amplified","plates","vest","medical","concentrate","powder","scrap","circuit"]);
  const info = $("metroRoomInfo"), startInfo = $("metroLobbyInfo"), invite = $("metroInvite");
  const inviteField = $("metroInviteField");
  let socket, room, latest, role, nick, nextSend = 0, count = 1, giftRef = 0;

  const tell = message => {
    startInfo.textContent = message;
    info.textContent = message;
  };
  function send(data) {
    if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 128 * 1024) return false;
    socket.send(JSON.stringify(data));
    return true;
  }
  function showRoom() {
    tell(`Sala ${room.code} · ${count}/${CONFIG.metro.salaMax}${started ? "" : " · Elige personaje"}`);
  }
  function connect(type) {
    if (room || socket?.readyState === WebSocket.CONNECTING || socket?.readyState === WebSocket.OPEN) return;
    if (!/^https?:$/.test(location.protocol)) { tell("Para jugar en sala, abre la dirección del servidor de MetroRun."); return; }
    const code = $("metroCode").value.trim().toUpperCase();
    if (type === "join" && !/^[0-9A-F]{10}$/.test(code)) { tell("Ingresa el código de 10 caracteres."); return; }
    tell("Conectando…");
    const url = new URL("metro-room", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    socket = new WebSocket(url);
    socket.onopen = () => send({ type, code });
    socket.onmessage = event => receive(JSON.parse(event.data));
    socket.onclose = () => {
      for (const id of peers.keys()) removePeer(id);
      if (room) {
        tell("Sala desconectada · vuelve a abrir la página para jugar en equipo");
        if (started) {
          paused = true;
          if (document.pointerLockElement) document.exitPointerLock();
        }
        metroVoice.stop();
      } else if (startInfo.textContent === "Conectando…") tell("Servidor de salas no disponible. Puedes jugar solo.");
    };
  }
  $("metroCreate").onclick = () => connect("create");
  $("metroJoin").onclick = () => connect("join");
  $("metroLobby").addEventListener("keydown", event => event.stopPropagation());
  try{$("metroNick").value=localStorage.getItem("metroNick")||"";}catch{}
  inviteField.onclick = () => inviteField.select();
  const fromLink = new URLSearchParams(location.search).get("sala");
  if (fromLink) $("metroCode").value = fromLink;
  function offerLink() {
    const link = new URL(".", location.href);
    link.searchParams.set("sala", room.code);
    invite.href = link.href;
    invite.hidden = false;
    inviteField.value = link.href;
    inviteField.hidden = false;
  }

  function removePeer(id) {
    const peer = peers.get(id);
    if (!peer) return;
    scene.remove(peer.model);
    peer.label.material.map.dispose();
    peer.label.material.dispose();
    peers.delete(id);
    metroVoice.forget(id);
  }
  const remoteJoints=new WeakMap();
  function remoteMotion(root){
    if(!remoteJoints.has(root)){
      const mapping=new Map();
      function pair(local,other){
        mapping.set(local,other);
        local.children.forEach((child,i)=>{if(other.children[i])pair(child,other.children[i]);});
      }
      pair(flipG,root);
      remoteJoints.set(root,localMotion.map(([node,key,axis])=>[mapping.get(node),key,axis]));
    }
    return remoteJoints.get(root);
  }
  const localMotion=[
    [flipG,"rotation","x"],[flipG,"rotation","z"],[hips,"position","y"],
    [legL.th,"rotation","x"],[legR.th,"rotation","x"],[legL.kn,"rotation","x"],[legR.kn,"rotation","x"],
    [armL.sh,"rotation","x"],[armR.sh,"rotation","x"],[armR.el,"rotation","x"],[spine,"rotation","x"],
    [armL.sh,"rotation","z"],[armR.sh,"rotation","z"],[armL.el,"rotation","x"],
    [legL.th,"rotation","z"],[legR.th,"rotation","z"]
  ];
  function avatar(profession,nick){
    const model=new THREE.Group(), role=campaign.characters[profession];
    const body=remoteCampaignAvatar(profession,role);
    model.add(body);
    const canvas=document.createElement("canvas");
    canvas.width=384;canvas.height=96;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#101824ee";ctx.fillRect(4,4,376,88);
    ctx.strokeStyle="#"+role.color.toString(16).padStart(6,"0");
    ctx.lineWidth=4;ctx.strokeRect(4,4,376,88);
    ctx.textAlign="center";
    ctx.font="bold 35px system-ui";ctx.fillStyle="#effbff";ctx.fillText(nick,192,43,350);
    ctx.font="24px system-ui";ctx.fillStyle=ctx.strokeStyle;ctx.fillText(role.name,192,75);
    const label=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(canvas),depthWrite:false}));
    label.position.y=2.24;label.scale.set(1.9,.48,1);model.add(label);
    return {model,label,body};
  }

  function receive(msg) {
    switch (msg.type) {
      case "error":
        tell(msg.error);
        socket.close();
        break;
      case "room":
        room = msg;
        latest = msg.world;
        $("metroRoomHud").hidden = false;
        $("metroNickRow").hidden=false;
        $("metroCreate").disabled = $("metroJoin").disabled = true;
        offerLink();
        showRoom();
        break;
      case "count":
        count = msg.count;
        showRoom();
        break;
      case "left":
        removePeer(msg.id);
        break;
      case "world":
        latest = msg.world;
        if (role) campaign.applyWorld(latest);
        break;
      case "pose": {
        const p = msg.pose;
        if (!p || !Object.hasOwn(campaign.characters, p.role) ||
            ![p.x, p.y, p.z, p.face, p.hp, p.station].every(Number.isFinite)) break;
        let peer = peers.get(msg.id);
        if (!peer) {
          const name=typeof p.nick==="string"&&p.nick.trim()?p.nick.slice(0,18):campaign.characters[p.role].name;
          peer={id:msg.id,name,role:p.role,...avatar(p.role,name)};
          peer.model.position.set(p.x,p.y,p.z);
          scene.add(peer.model);
          peers.set(msg.id, peer);
        }
        const { x, y, z, face, hp, station } = p;
        if(Array.isArray(p.motion)&&p.motion.length===localMotion.length&&p.motion.every(Number.isFinite))peer.motion=p.motion;
        Object.assign(peer, { x, y, z, face, hp, station });
        break;
      }
      case "chat":
        appendMetroChat(msg.nick,msg.message);
        break;
      case "voice":
        if(role)metroVoice.play(msg.id,msg.audio);
        break;
      case "hit": {
        const peer = peers.get(msg.id), enemy = enemies.find(e => e.netId === msg.enemy);
        if (!peer || !enemy || peer.station !== campaign.index || msg.station !== campaign.index ||
            !Number.isFinite(msg.damage) || msg.damage <= 0 || msg.damage > 10000) break;
        const dx = enemy.x - peer.x, dz = enemy.z - peer.z;
        if (dx*dx + dz*dz <= 80**2) hitEnemy(enemy, msg.damage, dx, dz, 5, .2, !!msg.quiet);
        break;
      }
      case "interact":
        if (peers.has(msg.id) && msg.station === campaign.index) campaign.remoteInteract(msg.target, peers.get(msg.id));
        break;
      case "hazard":
        if (role && msg.station === campaign.index) ZA.replay(msg.kind,msg.source,msg.args);
        break;
      case "hurt":
        if (role && msg.station === campaign.index && Number.isFinite(msg.damage)) {
          hurt(Math.max(3, msg.damage - backpack.armor));
        }
        break;
      case "gift": {
        const source = peers.get(msg.id);
        const accepted = role && source && source.station === campaign.index &&
          shareable.has(msg.item) && Number.isInteger(msg.amount) && msg.amount>0 &&
          backpack.canReceive(msg.item) && backpack.room(msg.item)>=msg.amount &&
          Math.hypot(source.x-st.x,source.y-st.y,source.z-st.z) <= CONFIG.metro.alcanceEntrega + 1;
        if (accepted) {
          backpack.add(msg.item,msg.amount);
          backpack.refresh();
          toast("RECIBISTE · " + backpack.items[msg.item].name);
        }
        send({ type: "giftResult", to: msg.id, ref: msg.ref, accepted: !!accepted });
        break;
      }
      case "giftResult": {
        const gift = pendingGifts.get(msg.ref);
        if (!gift || (msg.id && gift.to !== msg.id)) break;
        pendingGifts.delete(msg.ref);
        backpack.finishGift(gift.item,gift.amount,msg.accepted===true);
        break;
      }
    }
  }
  return {
    get guest() { return !!room && !room.host; },
    get connected() { return !!room && socket.readyState === WebSocket.OPEN; },
    get active() { return !!room; },
    get spawnOffset() { return [0,-1.2,1.2,-2.4,2.4][room?.slot || 0]; },
    get peers() { return peers.size ? [...peers.values()].filter(p => p.station === campaign.index) : empty; },
    checkNick(){
      nick=$("metroNick").value.trim().slice(0,18);
      if(!nick){
        tell("Escribe tu nick antes de elegir personaje.");
        $("metroNick").focus();
        return false;
      }
      try{localStorage.setItem("metroNick",nick);}catch{}
      return true;
    },
    chat(message){return send({type:"chat",message});},
    voice(audio){
      if(socket?.bufferedAmount<16*1024) send({type:"voice",audio});
    },
    begin(id) {
      role = id;
      send({type:"profile",nick});
      $("metroCommsHint").hidden=false;
      if (latest) {
        campaign.applyWorld(latest);
        if (latest.index > 0) {
          backpack.add("pistol");
          backpack.use("pistol");
        }
      }
      showRoom();
    },
    tick(now, dt) {
      if (!room || !role) return;
      for (const peer of peers.values()) {
        peer.model.visible = peer.station === campaign.index;
        if (!peer.model.visible) continue;
        if (peer.model.parent !== scene) scene.add(peer.model);
        const pos = peer.model.position, alpha = Math.min(1, dt * 15);
        pos.set(lerp(pos.x,peer.x,alpha),lerp(pos.y,peer.y,alpha),lerp(pos.z,peer.z,alpha));
        peer.model.rotation.y = peer.face;
        peer.label.visible=Math.hypot(st.x-peer.x,st.y-peer.y,st.z-peer.z)<30;
        if(peer.motion){
          const joints=remoteMotion(peer.body);
          joints.forEach(([node,key,axis],i)=>{node[key][axis]=lerp(node[key][axis],peer.motion[i],alpha);});
        }
      }
      if (now < nextSend) return;
      nextSend = now + 80;
      const { x, y, z, face, hp } = st;
      const round = value => Math.round(value * 100) / 100;
      send({ type: "pose", pose: { x: round(x), y: round(y), z: round(z), face: round(face), hp, role, nick, motion: localMotion.map(([node,key,axis])=>round(node[key][axis])), station: campaign.index } });
      if (room.host) send({ type: "world", world: campaign.worldSnapshot() });
    },
    hit(e, damage, quiet) {
      send({ type: "hit", station: campaign.index, enemy: e.netId, damage, quiet });
    },
    hazard(kind,source,args) {
      send({ type: "hazard", station: campaign.index, kind,source,args });
    },
    hurt(peer, damage) {
      send({ type: "hurt", to: peer.id, station: campaign.index, damage });
    },
    interact(target) {
      send({ type: "interact", station: campaign.index, target });
    },
    readyAt(gate) {
      return this.peers.length === count - 1 && this.peers.every(p =>
        Math.hypot(p.x-gate.x,p.y-gate.y,p.z-gate.z) < 10);
    },
    canShare(item){return shareable.has(item);},
    nearby(){
      return this.peers.filter(p=>Math.hypot(p.x-st.x,p.y-st.y,p.z-st.z)<=CONFIG.metro.alcanceEntrega)
        .sort((a,b)=>Math.hypot(a.x-st.x,a.y-st.y,a.z-st.z)-Math.hypot(b.x-st.x,b.y-st.y,b.z-st.z));
    },
    give(item,recipient,amount){
      if(!this.connected||!shareable.has(item)||backpack.quantity(item)<amount)return false;
      const nearby=this.nearby();
      const target=recipient?nearby.find(peer=>peer.id===recipient):nearby.length===1?nearby[0]:null;
      if(!target){toast(nearby.length?"ELIGE UN COMPAÑERO":"ACÉRCATE A UN COMPAÑERO PARA COMPARTIR");return false;}
      const ref=++giftRef;
      if(!send({type:"gift",item,amount,ref,to:target.id}))return false;
      pendingGifts.set(ref,{item,amount,to:target.id});
      return true;
    }
  };
})();
