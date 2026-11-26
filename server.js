// Run: node --env-file=.env server.js  (.env holds GMAIL_USER and GMAIL_PASS)
const http = require('http');
const fs = require('fs');
const nodemailer = require('nodemailer');

const mailer = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_PASS },
});

let players = [], targets = [];

// Shuffle, then each player gives to the next one in the circle:
// nobody gets themselves and every name is taken exactly once.
function assign(list) {
  const order = list.map((_, i) => i).sort(() => Math.random() - 0.5);
  const t = [];
  order.forEach((p, k) => (t[p] = order[(k + 1) % order.length]));
  return t;
}

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Email clients strip CSS animations, so the mail is a static festive card.
const mailHtml = (from, to) => `
<div style="background:#0b2a4a;padding:24px;font-family:Georgia,serif;text-align:center">
  <div style="max-width:480px;margin:auto;background:#fffaf0;border:6px dashed #c8102e;border-radius:20px;padding:24px">
    <div style="font-size:28px">❄️ 🎄 ❄️</div>
    <h1 style="color:#c8102e;margin:8px 0">HO HO HOLD UP, ${from}!</h1>
    <img src="cid:santa" alt="Santa" width="220" style="display:block;margin:12px auto">
    <p style="font-size:16px;color:#333">Santa checked his list twice (his reading glasses are broken, so maybe thrice) and has a TOP SECRET mission for you...</p>
    <p style="font-size:15px;color:#555;margin-bottom:4px">You are the Secret Santa for</p>
    <div style="font-size:30px;font-weight:bold;color:#fff;background:#1f6f3a;border-radius:12px;padding:14px;margin:8px 0">🎁 ${to} 🎁</div>
    <p style="font-size:14px;color:#777">🤫 Tell nobody. Not even the reindeer. Rudolph gossips.<br>Merry Christmas! 🦌🛷</p>
  </div>
</div>`;

function body(req) {
  return new Promise(r => { let d = ''; req.on('data', c => (d += c)); req.on('end', () => r(JSON.parse(d || '{}'))); });
}

function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(__dirname + '/index.html').pipe(res);
    }
    const asset = { '/santa.jpeg': 'image/jpeg', '/jingle.mp3': 'audio/mpeg', '/hohoho.mp3': 'audio/mpeg' }[req.url];
    if (req.method === 'GET' && asset) {
      res.writeHead(200, { 'Content-Type': asset });
      return fs.createReadStream(__dirname + req.url).pipe(res);
    }
    if (req.method === 'POST' && req.url === '/start') {
      const { list } = await body(req);
      const ok = Array.isArray(list) && list.length >= 2 &&
        list.every(p => p.name?.trim() && /^\S+@\S+\.\S+$/.test(p.email));
      if (!ok) return send(res, 400, { error: 'Need at least 2 players with valid name and email' });
      players = list.map(p => ({ name: p.name.trim(), email: p.email.trim() }));
      targets = assign(players);
      return send(res, 200, { names: players.map(p => p.name) });
    }
    if (req.method === 'POST' && req.url === '/spin') {
      const { i } = await body(req);
      const p = players[i];
      if (!p) return send(res, 400, { error: 'Bad player' });
      const to = players[targets[i]].name;
      await mailer.sendMail({
        from: `"Secret Santa 🎅" <${process.env.GMAIL_USER}>`,
        to: p.email,
        subject: '🎅 Psst... your Secret Santa mission',
        text: `Hi ${p.name}, you are Secret Santa for: ${to}. Keep it secret!`,
        html: mailHtml(esc(p.name), esc(to)),
        attachments: [{ filename: 'santa.jpeg', path: __dirname + '/santa.jpeg', cid: 'santa' }],
      });
      return send(res, 200, { sent: true });
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
}).listen(3000, () => console.log('Open http://localhost:3000'));

module.exports = { assign };
