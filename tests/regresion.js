// Pruebas de regresión: abren el juego en un Chromium invisible y revisan que lo básico siga funcionando.
// Uso: npm test   (o node tests/regresion.js archivo exploracion campana hud para correr solo algunas)
// Levanta su propio servidor (server.js) en el puerto 3107, así que no hace falta tener nada abierto.
// Fotos en tests/out/regresion/. Sale con código 1 si alguna prueba falla (para que cualquier IA lo note).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs');
const PORT = Number(process.env.METRO_TEST_PORT) || 3107, URL = `http://127.0.0.1:${PORT}/`, ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out', 'regresion'); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

async function abrir(b, url = URL) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(url); await p.waitForFunction(() => window.__cv, null, { timeout: 90000 }); await p.waitForTimeout(1500);
  return { p, errs };
}

async function completarRescate(p) {
  return p.evaluate(() => {
    const {campaign:C,enemies}=__cv;
    const point = id => C.points.find(p=>p.shared===id);
    if(C.worldSnapshot().rescue.phase==="find")point("templeContact").fn();
    for(const e of enemies.slice())removeEnemy(e);
    C.update(.05);
    if(C.worldSnapshot().rescue.phase==="clear")point("templeEscort").fn();
    for(let i=0;i<24;i++){
      const progress=C.worldSnapshot().rescue.progress;
      respawnAt(-844+21*progress,.42,15);
      C.update(.3);
    }
    const returned=C.worldSnapshot().rescue.phase==="return";
    respawnAt(44,.02,-39);
    C.update(.05);
    return returned&&C.worldSnapshot().rescue.phase==="done";
  });
}

const PRUEBAS = {
  // abrir index.html con doble clic (file://), sin servidor
  async archivo(b) {
    const { p, errs } = await abrir(b, 'file:///' + path.join(ROOT, 'index.html').replace(/\\/g, '/'));
    await p.close(); return { ok: !errs.length, errores: errs };
  },
  // modo exploración: caminar, saltar, mapa grande (M) y panel de ajustes (T)
  async exploracion(b) {
    const { p, errs } = await abrir(b);
    await p.click('#start .go'); await p.waitForTimeout(800);
    const s0 = await p.evaluate(() => [__cv.st.x, __cv.st.z]);
    await p.keyboard.down('KeyW');
    await p.waitForFunction(([x,z]) => Math.hypot(__cv.st.x-x,__cv.st.z-z) > 1,s0,{timeout:30000});
    await p.keyboard.up('KeyW');
    const s1 = await p.evaluate(() => [__cv.st.x, __cv.st.z]);
    await p.keyboard.down('Space'); await p.waitForFunction(() => __cv.st.y > .3); const salto = await p.evaluate(() => __cv.st.y); await p.keyboard.up('Space'); await p.waitForTimeout(1200);
    await p.keyboard.press('KeyM'); await p.waitForTimeout(300); const mapa = await p.evaluate(() => getComputedStyle(document.getElementById('bm')).display); await p.keyboard.press('KeyM');
    await p.keyboard.press('KeyT'); await p.waitForTimeout(300); const panel = await p.evaluate(() => document.getElementById('panel').classList.contains('on')); await p.keyboard.press('KeyT');
    await p.screenshot({ path: path.join(OUT, 'exploracion.png') }); await p.close();
    const camino = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]);
    return { ok: !errs.length && camino > 1 && salto > 0.3 && mapa === 'block' && panel, camino: +camino.toFixed(1), salto: +salto.toFixed(2), mapa, panel, errores: errs };
  },
  // campaña: recoger todo en Plaza de Maipú, equipar la pistola, cumplir y viajar a la estación 2
  async campana(b) {
    const { p, errs } = await abrir(b);
    await p.evaluate(() => { CONFIG.oleadas.lista = []; CONFIG.oleadas.prueba = false; }); await p.click('[data-character=medic]'); await p.waitForTimeout(1500);
    const rescue=await completarRescate(p);
    const r=await p.evaluate(()=>{
      const {campaign:C,backpack:B}=__cv;
      C.points.find(p=>/armario de emergencia/i.test(p.txt)).fn();
      B.use("pistol");
      C.points.find(p=>/viajar/i.test(p.txt)).fn();
      return {armado:B.armed,arena:C.arena(),estacion:document.getElementById("campaignStation").textContent};
    });
    await p.screenshot({ path: path.join(OUT, 'campana-estacion2.png') }); await p.close();
    return Object.assign({ ok: rescue && !errs.length && r.armado && r.arena && /^2\//.test(r.estacion), errores: errs }, r);
  },
  async clases(b) {
    const { p, errs } = await abrir(b);
    await p.click('[data-character=athlete]');
    const r = await p.evaluate(() => {
      const { campaign:C, backpack:B, st, renderer } = __cv;
      const roof = C.points.find(pt => /alijo del atleta/i.test(pt.txt));
      st.y = roof.y; st.onGround = true; roof.fn();
      st.sta = 8; st.airJumps = 0;
      const boost = B.use("boost") && st.sta === 100 && st.airJumps === 1;
      B.add("carbine"); B.add("cells", 20); B.use("carbine");
      const reserve = B.quantity("cells");
      const loaded = B.shot() === null && B.reload() && B.shot()?.damage === 41 && B.quantity("cells") === reserve - 15;
      C.points.find(pt => /armería interior/i.test(pt.txt)).fn();
      return { boost, loaded, saber: !!B.quantity("saber"), light: renderer.domElement.width === 960 && !fullEffects,
        interior: C.points.some(pt => /depósito del búnker/i.test(pt.txt)) };
    });
    await p.close();
    return { ok: !errs.length && Object.values(r).every(Boolean), ...r, errores: errs };
  },
  async mochilaRescate(b) {
    const athlete=await abrir(b), singer=await abrir(b);
    try{
      const a=athlete.p, c=singer.p;
      await a.click('[data-character=athlete]');
      const access=await a.evaluate(()=>{
        const points=__cv.campaign.points;
        const start=__cv.st;
        const blocked=(x,z)=>!!pointInBox(x,.75,z,.3);
        const entry=Array.from({length:24},(_,i)=>-850+i).every(x=>!blocked(x,15));
        const loot=points.filter(p=>/armería interior|reserva interior|insumos del equipo|chatarra y circuitos/i.test(p.txt));
        return {entry,spawn:Math.abs(start.x-44)<3&&start.z<-30&&!blocked(start.x,start.z),loot:loot.every(p=>!blocked(p.x,p.z))};
      });
      await a.evaluate(()=>__cv.campaign.points.find(p=>/insumos del equipo/i.test(p.txt)).fn());
      await a.keyboard.press('F3');
      await a.locator('#backpackRecipes').getByRole('button',{name:'Fabricar'}).click();
      await a.locator('[data-item=jumpShot]').click();
      await a.keyboard.press('Digit4');
      await a.screenshot({path:path.join(OUT,'mochila-accesos.png')});
      await a.keyboard.press('F3');
      await a.keyboard.press('Digit4');
      const shot=await a.evaluate(()=>__cv.backpack.canJumpHigh&&__cv.backpack.quantity("jumpShot")===0);
      await a.evaluate(()=>{
        respawnAt(-835,.42,15,Math.PI/2);
        Object.assign(cam,{fx:-835,fy:1.72,fz:15,pitch:.24,dist:4.5});
      });
      await a.waitForFunction(()=>Math.abs(player.position.x+835)<.2);
      await a.screenshot({path:path.join(OUT,'templo-refugio.png')});
      await a.evaluate(()=>respawnAt(-844,.42,15,Math.PI/2));
      await a.waitForFunction(()=>useCur?.shared==="templeContact");
      await a.keyboard.press('KeyE');
      const defended=await a.evaluate(()=>__cv.campaign.worldSnapshot().rescue.phase==="defend"&&__cv.enemies.length===CONFIG.metro.rescate.guardia);
      await c.click('[data-character=singer]');
      await c.evaluate(()=>{
        const B=__cv.backpack;
        B.add("powder");B.add("rounds",6);B.add("workshopPistol");
        openBackpack();
      });
      await c.locator('#backpackRecipes li').filter({hasText:'Cartuchos'}).getByRole('button').click();
      const enhanced=await c.evaluate(()=>{
        const B=__cv.backpack;
        B.use("workshopPistol");B.reload();
        B.add("jumpShot");
        const allyJump=B.use("jumpShot")&&B.canJumpHigh;
        return allyJump&&Math.abs(B.shot().damage-32*CONFIG.metro.cantanteMultiplicador*CONFIG.metro.municionPotente)<.001;
      });
      const errors=[...athlete.errs,...singer.errs];
      return {ok:!errors.length&&shot&&enhanced&&defended&&Object.values(access).every(Boolean),access,shot,enhanced,defended,errors};
    } finally {
      await athlete.p.close();await singer.p.close();
    }
  },
  async limiteSala() {
    const { WebSocket } = require('ws');
    const connections = [];
    async function roomRequest(message) {
      const socket = new WebSocket(`ws://127.0.0.1:${PORT}/metro-room`);
      connections.push(socket);
      return new Promise((resolve,reject) => {
        const timer = setTimeout(() => reject(new Error('Sin respuesta de sala')),3000);
        socket.once('open',() => socket.send(JSON.stringify(message)));
        socket.once('message',data => { clearTimeout(timer); resolve(JSON.parse(data)); });
        socket.once('error',reject);
      });
    }
    try {
      const base = await roomRequest({type:'create'});
      const joined = [];
      for (let i = 0; i < 4; i++) joined.push(await roomRequest({type:'join',code:base.code}));
      const extra = await roomRequest({type:'join',code:base.code});
      return { ok: joined.every(r => r.type === 'room' && r.code === base.code) && extra.type === 'error',
        invitados: joined.length, sexto: extra.error };
    } finally { for (const socket of connections) socket.close(); }
  },
  async cooperativo(b) {
    const host = await abrir(b), guest = await abrir(b);
    const h = host.p, g = guest.p;
    try {
      await h.evaluate(() => { CONFIG.oleadas.lista = []; CONFIG.oleadas.prueba = false; });
      await h.click('#metroCreate');
      await h.waitForFunction(() => coop.connected);
      const code = await h.locator('#metroRoomInfo').textContent();
      await g.fill('#metroCode', code.match(/[0-9A-F]{10}/)[0]);
      await g.click('#metroJoin');
      await g.waitForFunction(() => coop.connected);
      await h.fill('#metroNick','Benz');
      await g.fill('#metroNick','Diego');
      await h.click('[data-character=medic]');
      await g.click('[data-character=engineer]');
      await h.waitForFunction(() => coop.peers.length === 1);
      const loot=async p=>p.evaluate(()=>{
        const C=__cv.campaign;
        C.points.find(p=>/chatarra y circuitos/i.test(p.txt)).fn();
        C.points.find(p=>/insumos del equipo/i.test(p.txt)).fn();
        return [__cv.backpack.quantity("scrap"),__cv.backpack.quantity("medical"),__cv.backpack.hasWeapon];
      });
      const [hostLoot,guestLoot]=await Promise.all([loot(h),loot(g)]);
      const equalLoot=JSON.stringify(hostLoot)===JSON.stringify(guestLoot)&&hostLoot[2]===false;
      await h.evaluate(() => openBackpack());
      await h.click('#backpackRecipes button');
      const crafted = await h.evaluate(() => __cv.backpack.quantity("medkit") === 1);
      await h.locator('[data-item=medkit]').click();
      await h.getByRole('button',{name:'Entregar',exact:true}).click();
      await g.waitForFunction(() => __cv.backpack.quantity("medkit") === 1);
      await h.locator('#backpackClose').click();
      await g.evaluate(()=>__cv.campaign.points.find(p=>/banco de trabajo/i.test(p.txt)).fn());
      await g.locator('#backpackRecipes li').filter({hasText:'Pistola de taller'}).getByRole('button').click();
      await g.locator('#backpackRecipes li').filter({hasText:'Cartuchos'}).getByRole('button').click();
      await g.locator('#backpackClose').click();
      await g.evaluate(()=>{
        const receiver=coop.nearby()[0].id;
        __cv.backpack.give("workshopPistol",receiver);
        __cv.backpack.give("rounds",receiver,12);
      });
      await h.waitForFunction(()=>__cv.backpack.quantity("workshopPistol")===1&&__cv.backpack.quantity("rounds")===12);
      await h.evaluate(()=>{__cv.backpack.use("workshopPistol");__cv.backpack.reload();});
      await Promise.all([h,g].map(p=>p.evaluate(()=>respawnAt(-844,.42,15))));
      await h.waitForFunction(()=>coop.peers[0]?.x < -840);
      await g.evaluate(()=>__cv.campaign.points.find(p=>p.shared==="templeContact").fn());
      await g.waitForFunction(()=>__cv.enemies.some(e=>e.replica));
      await h.evaluate(()=>ZA.onda(-830,15,{max:9}));
      await g.waitForFunction(()=>ZA.count>0);
      await g.evaluate(()=>{for(const e of __cv.enemies)coop.hit(e,e.hp,false);});
      await h.waitForFunction(()=>__cv.campaign.worldSnapshot().rescue.phase==="clear");
      const rescue=await completarRescate(h);
      await g.evaluate(()=>respawnAt(44,.02,-39));
      await h.waitForFunction(() => coop.readyAt({x:44,y:0,z:-40}));
      await h.evaluate(() => __cv.campaign.points.find(p => /viajar/i.test(p.txt)).fn());
      await g.waitForFunction(() => __cv.campaign.index === 1);
      await g.screenshot({path:path.join(OUT,'cooperativo.png')});
      return { ok: equalLoot && crafted && rescue && !host.errs.length && !guest.errs.length, equalLoot, crafted, rescue, errores: [...host.errs,...guest.errs] };
    } finally {
      await g.close(); await h.close();
    }
  },
  async comunicacion(b) {
    const host = await abrir(b), guest = await abrir(b);
    const h=host.p, g=guest.p;
    let stage="inicio";
    try {
      await h.context().grantPermissions(['microphone'],{origin:new (require("node:url").URL)(URL).origin});
      await h.click('#metroCreate');
      await h.waitForFunction(() => coop.connected);
      const join=await h.locator('#metroInviteField').inputValue();
      stage='unirse';
      await g.goto(join);
      await g.click('#metroJoin');
      await g.waitForFunction(() => coop.connected);
      stage='personajes';
      await h.fill('#metroNick','Benz');
      await g.fill('#metroNick','Monse');
      await h.click('[data-character=medic]');
      await g.click('[data-character=athlete]');
      await g.waitForFunction(() => coop.peers.some(peer => peer.body.children.length && peer.label.isSprite && peer.motion));
      stage='chat';
      await g.keyboard.press('Enter');
      await g.fill('#metroChatInput','Vamos al metro');
      await g.locator('#metroChatInput').press('Enter');
      await h.waitForFunction(() => document.querySelector('#metroChatLog').textContent.includes('Monse · Vamos al metro'));
      stage='voz';
      await h.keyboard.press('KeyT');
      await h.locator('#metroVoiceMode').selectOption('push');
      await h.waitForFunction(() => document.querySelector('#metroVoiceStatus').textContent.includes('Mantén B'));
      await g.evaluate(() => {
        window.receivedVoice=0;
        const original=AudioContext.prototype.createBuffer;
        AudioContext.prototype.createBuffer=function(...args){
          if(args[2]===12000)window.receivedVoice++;
          return original.apply(this,args);
        };
      });
      stage='transmisión';
      await h.click('#metroSettingsBack');
      await h.keyboard.down('KeyB');
      await g.waitForFunction(() => window.receivedVoice>1,null,{timeout:12000});
      stage='mira';
      await h.keyboard.up('KeyB');
      await h.keyboard.press('KeyT');
      await h.locator('[data-settings=aim]').click();
      await h.locator('#metroAim').selectOption('dot');
      await h.waitForFunction(() => document.body.dataset.aim==="dot" && !paused);
      await h.screenshot({path:path.join(OUT,'ajustes-en-sala.png')});
      await g.screenshot({path:path.join(OUT,'chat-y-companero.png')});
      const errors=[...host.errs,...guest.errs].filter(message=>!message.includes('Failed to load resource: the server responded with a status of 404'));
      return { ok: !errors.length, voz: await g.evaluate(()=>window.receivedVoice), errores: errors };
    } catch(error) {
      const status=await h.locator('#metroVoiceStatus').textContent().catch(()=>null);
            const chat=await g.evaluate(()=>({log:metroChatLog.textContent,draft:metroChatInput.value,open:chatOpen()})).catch(()=>null);
      return {ok:false,stage,status,chat,error:error.message,errors:[...host.errs,...guest.errs]};
    } finally {
      await g.close(); await h.close();
    }
  },
  // HUD en combate: oleada de prueba con jefes, barra del jefe, aviso, retrato, mochila (I) y ajustes (T)
  async hud(b) {
    const { p, errs } = await abrir(b);
    await p.evaluate(() => { CONFIG.oleadas.primeraEspera = 1; CONFIG.oleadas.prueba = true; }); await p.click('[data-character=medic]'); await p.waitForTimeout(1500);
    await completarRescate(p);
    await p.evaluate(()=>{__cv.backpack.add("pistol");__cv.backpack.use("pistol");});
    await p.waitForFunction(()=>__cv.enemies.some(e=>e.boss||e.abom));
    await p.evaluate(() => { __cv.st.hp *= 0.62; const e = __cv.enemies.find(e => e.boss) || __cv.enemies.find(e => e.abom); if (e) e.hp = e.max * 0.55; });
    await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, 'hud-campana.png') });
    const r = await p.evaluate(() => ({ zombis: __cv.enemies.length, barraJefe: !document.getElementById('bossbar').hidden, jefe: document.getElementById('bbn').textContent, rol: document.getElementById('pwrap').dataset.role }));
    await p.keyboard.press('KeyI'); await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, 'hud-mochila.png') }); await p.keyboard.press('KeyI');
    await p.keyboard.press('KeyT'); await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, 'hud-ajustes.png') }); await p.keyboard.press('KeyT');
    await p.close();
    return Object.assign({ ok: !errs.length && r.zombis > 0 && r.barraJefe && !!r.jefe && r.rol === 'medic', errores: errs }, r);
  }
};

(async () => {
  const pedidas = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PRUEBAS);
  const srv = spawn(process.execPath, [path.join(ROOT, 'server.js')], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: 'ignore' });
  let fallas = 0, b;
  try {
    for (let i = 0; i < 50; i++) { try { if ((await fetch(URL)).ok) break; } catch (e) {} await wait(200); }
    b = await chromium.launch({ executablePath: process.env.METRO_CHROMIUM || undefined, args: [process.platform === 'win32' ? '--use-angle=d3d11' : '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-gpu', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    for (const n of pedidas) {
      if (!PRUEBAS[n]) { console.log(`✘ ${n}: no existe (hay: ${Object.keys(PRUEBAS).join(', ')})`); fallas++; continue; }
      let r; try { r = await PRUEBAS[n](b); } catch (e) { r = { ok: false, error: e.message }; }
      if (!r.ok) fallas++;
      const { ok, ...det } = r; console.log(`${ok ? '✔' : '✘'} ${n} ${JSON.stringify(det)}`);
    }
  } finally { if (b) await b.close(); srv.kill(); }
  console.log(fallas ? `${fallas} prueba(s) fallaron` : `todas las pruebas pasaron · fotos en ${path.relative(ROOT, OUT)}`);
  process.exit(fallas ? 1 : 0);
})();
