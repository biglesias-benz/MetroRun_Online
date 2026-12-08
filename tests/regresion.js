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
    const r = await p.evaluate(async () => { const C = __cv.campaign, B = __cv.backpack, w = ms => new Promise(r => setTimeout(r, ms));
      for (const pt of C.points.slice()) if (!pt.used && !/viajar|salir/i.test(pt.txt)) { try { pt.fn(); } catch (e) {} }
      if (B.quantity('pistol')) B.use('pistol');
      for (const e of __cv.enemies.slice()) __cv.scene.remove(e.g); __cv.enemies.length = 0; await w(300);
      for (const pt of C.points.slice()) if (!pt.used && !/viajar|salir/i.test(pt.txt)) { try { pt.fn(); } catch (e) {} }
      const g = C.points.find(pt => /viajar/i.test(pt.txt)); if (g) g.fn(); await w(2500);
      return { armado: B.armed, arena: C.arena(), estacion: document.getElementById('campaignStation').textContent }; });
    await p.screenshot({ path: path.join(OUT, 'campana-estacion2.png') }); await p.close();
    return Object.assign({ ok: !errs.length && r.armado && r.arena && /^2\//.test(r.estacion), errores: errs }, r);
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
      C.points.find(pt => /armero del cruce/i.test(pt.txt)).fn();
      return { boost, loaded, saber: !!B.quantity("saber"), light: renderer.domElement.width === 960 && !fullEffects,
        interior: C.points.some(pt => /depósito del búnker/i.test(pt.txt)) };
    });
    await p.close();
    return { ok: !errs.length && Object.values(r).every(Boolean), ...r, errores: errs };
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
      await g.waitForFunction(() => __cv.enemies.some(e => e.replica));
      await h.waitForFunction(() => coop.peers.length === 1);
      await h.evaluate(() => openBackpack());
      await h.click('#backpackRecipes button');
      const crafted = await h.evaluate(() => __cv.backpack.quantity("medkit") === 2);
      await h.getByRole('button',{name:'Entregar',exact:true}).click();
      await g.waitForFunction(() => __cv.backpack.quantity("medkit") === 2);
      await h.locator('#backpackClose').click();
      await g.evaluate(() => {
        const { campaign:C } = __cv;
        C.points.find(p => /caja eléctrica/i.test(p.txt)).fn();
        C.points.find(p => /banco de trabajo/i.test(p.txt)).fn();
      });
      await g.locator('#backpackRecipes li').filter({hasText:'Clavadora de taller'}).getByRole('button').click();
      await g.locator('#backpackClose').click();
      await g.evaluate(() => __cv.backpack.give("nailer"));
      await h.waitForFunction(() => __cv.backpack.quantity("nailer") === 1);
      await h.evaluate(() => ZA.onda(36,10,{max:9}));
      await g.waitForFunction(() => ZA.count > 0);
      const first = await g.evaluate(() => __cv.enemies[0].netId);
      await g.evaluate(() => {
        for (const e of __cv.enemies) coop.hit(e,e.hp,false);
      });
      await h.waitForFunction(() => __cv.enemies.length === 0);
      await g.waitForFunction(id => !__cv.enemies.some(e => e.netId === id),first);
      await Promise.all([h,g].map(p => p.evaluate(() => {
        const {campaign:C,backpack:B}=__cv;
        C.points.find(p => /armero de emergencia/i.test(p.txt)).fn();
        B.use("pistol");
        respawnAt(44,.02,-39);
      })));
      await h.waitForFunction(() => coop.readyAt({x:44,y:0,z:-40}));
      await h.evaluate(() => __cv.campaign.points.find(p => /viajar/i.test(p.txt)).fn());
      await g.waitForFunction(() => __cv.campaign.index === 1);
      await g.screenshot({path:path.join(OUT,'cooperativo.png')});
      return { ok: crafted && !host.errs.length && !guest.errs.length, crafted, errores: [...host.errs,...guest.errs] };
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
    await p.evaluate(() => { const C = __cv.campaign, B = __cv.backpack;
      for (const pt of C.points.slice()) if (!pt.used && /armer|pistol/i.test(pt.txt)) { try { pt.fn(); } catch (e) {} }
      if (B.quantity('pistol')) B.use('pistol'); });
    await p.waitForTimeout(4000);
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
