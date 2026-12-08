const express = require('express');
const path = require('path');
const { randomBytes } = require('node:crypto');
const { WebSocketServer } = require('ws');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.get(['/', '/index.html'], (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.sendFile(path.join(__dirname,'index.html'));
});
for (const folder of ['css','js','img','vendor']) {
  app.use('/'+folder,express.static(path.join(__dirname,folder),{
    setHeaders(res){res.setHeader('Cache-Control','no-store');}
  }));
}
app.get('/favicon.ico', (req,res) => res.status(204).end());

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Cyber-Vet listening on http://0.0.0.0:${PORT}`);
});

// El servidor mantiene salas privadas, y el navegador anfitrión simula la campaña.
const rooms = new Map(), maxPlayers = 5;
const sockets = new WebSocketServer({ server, path: '/metro-room', maxPayload: 48 * 1024 });
const send = (peer, msg) => {
  if (peer.readyState === 1 && peer.bufferedAmount < 256 * 1024) peer.send(JSON.stringify(msg));
};
const fail = (peer, error) => send(peer, { type: 'error', error });

sockets.on('connection', peer => {
  const id = randomBytes(8).toString('hex');
  let room;
  let windowStart = Date.now(), requests = 0;
  const alive = setInterval(() => {
    if (!peer.alive) { peer.terminate(); return; }
    peer.alive = false;
    peer.ping();
  }, 20000);
  peer.alive = true;
  peer.on('error', () => peer.terminate());
  peer.on('pong', () => { peer.alive = true; });
  peer.on('message', raw => {
    if (Date.now() - windowStart > 1000) { windowStart = Date.now(); requests = 0; }
    if (++requests > 70) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (peer.readyState !== 1) return;
    if (!room) {
      if (msg.type === 'create') {
        let code;
        do { code = randomBytes(5).toString('hex').toUpperCase(); } while (rooms.has(code));
        room = { code, host: peer, peers: new Map(), world: null };
        rooms.set(code, room);
      } else if (msg.type === 'join') {
        room = rooms.get(msg.code);
        if (!room) return fail(peer, 'Sala no encontrada.');
        if (room.peers.size >= maxPlayers) { room = null; return fail(peer, 'Sala llena (5/5).'); }
      } else return;
      const usedSlots = new Set([...room.peers.values()].map(other => other.slot));
      peer.slot = Array.from({ length: maxPlayers }, (_, slot) => slot).find(slot => !usedSlots.has(slot));
      room.peers.set(id, peer);
      send(peer, { type: 'room', code: room.code, id, slot: peer.slot, host: peer === room.host, world: room.world });
      for (const other of room.peers.values()) send(other, { type: 'count', count: room.peers.size });
      return;
    }
    if (msg.type === 'world' && peer === room.host && msg.world) {
      room.world = msg.world;
      for (const other of room.peers.values()) if (other !== peer) send(other, msg);
    } else if (msg.type === 'hazard' && peer === room.host) {
      for (const other of room.peers.values()) if (other !== peer) send(other, msg);
    } else if (msg.type === 'profile' && !peer.nick && typeof msg.nick === 'string') {
      peer.nick = msg.nick.trim().slice(0,18);
    } else if (msg.type === 'chat' && peer.nick && typeof msg.message === 'string') {
      const message = msg.message.trim().slice(0,180);
      if (!message || Date.now() - (peer.lastChat || 0) < 350) return;
      peer.lastChat = Date.now();
      for (const other of room.peers.values()) send(other,{type:'chat',nick:peer.nick,message});
    } else if (msg.type === 'voice' && peer.nick && typeof msg.audio === 'string' &&
        msg.audio.length === 1280 && /^[A-Za-z0-9+/]+$/.test(msg.audio)) {
      for (const other of room.peers.values()) if (other !== peer && other.bufferedAmount < 16 * 1024) {
        send(other,{type:'voice',id,audio:msg.audio});
      }
    } else if (msg.type === 'pose' && msg.pose && typeof msg.pose === 'object') {
      if (!peer.nick && typeof msg.pose.nick === 'string') peer.nick = msg.pose.nick.trim().slice(0,18);
      msg.pose.nick = peer.nick;
      for (const other of room.peers.values()) if (other !== peer) send(other, { type: 'pose', id, pose: msg.pose });
    } else if (msg.type === 'hit' || msg.type === 'interact') {
      if (peer !== room.host) send(room.host, { ...msg, id });
    } else if (msg.type === 'gift' || msg.type === 'giftResult' || (msg.type === 'hurt' && peer === room.host)) {
      const recipient = room.peers.get(msg.to);
      if (recipient && recipient !== peer) send(recipient, { ...msg, id });
      else if (msg.type === 'gift') send(peer, { type: 'giftResult', ref: msg.ref, accepted: false });
    }
  });
  peer.on('close', () => {
    clearInterval(alive);
    if (!room) return;
    room.peers.delete(id);
    if (peer === room.host) {
      rooms.delete(room.code);
      for (const other of room.peers.values()) {
        send(other, { type: 'ended' });
        other.close(1000);
      }
    } else {
      for (const other of room.peers.values()) {
        send(other, { type: 'left', id });
        send(other, { type: 'count', count: room.peers.size });
      }
    }
  });
});
