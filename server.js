const express = require('express');
const path = require('path');
const net = require('net');
const os = require('os');
const Database = require('better-sqlite3');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const db = new Database(path.join(__dirname, 'network-monitor.db'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  ip TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Server',
  location TEXT NOT NULL DEFAULT 'Unassigned',
  port INTEGER NOT NULL DEFAULT 80,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id INTEGER,
  device_name TEXT,
  ip TEXT,
  status TEXT,
  latency_ms REAL,
  message TEXT,
  checked_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(device_id) REFERENCES devices(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id INTEGER,
  device_name TEXT,
  ip TEXT,
  severity TEXT,
  message TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  acknowledged INTEGER NOT NULL DEFAULT 0
);
`);
app.use(express.json({limit:'1mb'}));
app.use(express.static(path.join(__dirname, 'public')));

const seedCount = db.prepare('SELECT COUNT(*) AS n FROM devices').get().n;
if (!seedCount) {
  const insert = db.prepare('INSERT INTO devices (name, ip, type, location, port, notes) VALUES (?, ?, ?, ?, ?, ?)');
  insert.run('Local Web Service', '127.0.0.1', 'Server', 'Local Lab', 3000, 'Sample target: this dashboard itself');
  insert.run('DNS Resolver', '1.1.1.1', 'DNS Server', 'Internet', 53, 'Example public resolver (connectivity test only)');
  insert.run('Demo Router', '192.168.1.1', 'Router', 'Demo Branch', 80, 'Demo entry; replace with an authorized device');
}

function validIPv4(ip) {
  const parts = String(ip).trim().split('.');
  return parts.length === 4 && parts.every(p => /^\d+$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}
function tcpCheck(device, timeout=2500) {
  return new Promise(resolve => {
    const start = Date.now();
    const socket = new net.Socket();
    let finished = false;
    const done = (status, message) => {
      if (finished) return;
      finished = true;
      socket.destroy();
      resolve({status, latency_ms: status === 'ONLINE' ? Date.now()-start : null, message});
    };
    socket.setTimeout(timeout);
    socket.once('connect', () => done('ONLINE', `TCP connection to port ${device.port} succeeded`));
    socket.once('timeout', () => done('OFFLINE', `Connection timed out after ${timeout} ms`));
    socket.once('error', err => done('OFFLINE', err.code || err.message));
    socket.connect(Number(device.port), device.ip);
  });
}
function writeCheck(device, result) {
  db.prepare(`INSERT INTO checks (device_id, device_name, ip, status, latency_ms, message)
    VALUES (?, ?, ?, ?, ?, ?)`).run(device.id, device.name, device.ip, result.status, result.latency_ms, result.message);
  if (result.status === 'OFFLINE') {
    const last = db.prepare(`SELECT status FROM checks WHERE device_id=? ORDER BY id DESC LIMIT 1 OFFSET 1`).get(device.id);
    if (!last || last.status !== 'OFFLINE') {
      db.prepare(`INSERT INTO alerts (device_id, device_name, ip, severity, message)
        VALUES (?, ?, ?, 'HIGH', ?)`).run(device.id, device.name, device.ip, result.message);
    }
  }
}
app.get('/api/health', (req,res)=>res.json({ok:true, app:'Bank Network Monitor', uptime:process.uptime()}));
app.get('/api/devices', (req,res)=>{
  const rows = db.prepare(`SELECT d.*, c.status AS current_status, c.latency_ms AS current_latency,
    c.checked_at AS last_checked, c.message AS last_message
    FROM devices d LEFT JOIN checks c ON c.id=(SELECT id FROM checks WHERE device_id=d.id ORDER BY id DESC LIMIT 1)
    ORDER BY d.id DESC`).all();
  res.json(rows);
});
app.post('/api/devices', (req,res)=>{
  const {name,ip,type='Server',location='Unassigned',port=80,notes=''}=req.body || {};
  if (!name || !validIPv4(ip)) return res.status(400).json({error:'Device name and valid IPv4 address are required.'});
  if (!Number.isInteger(Number(port)) || Number(port)<1 || Number(port)>65535) return res.status(400).json({error:'Port must be 1–65535.'});
  const result = db.prepare('INSERT INTO devices (name,ip,type,location,port,notes) VALUES (?,?,?,?,?,?)')
    .run(name.trim(),ip.trim(),type,location,Number(port),notes);
  res.status(201).json({id:result.lastInsertRowid});
});
app.put('/api/devices/:id', (req,res)=>{
  const {name,ip,type,location,port,notes}=req.body || {};
  if (!name || !validIPv4(ip)) return res.status(400).json({error:'Device name and valid IPv4 address are required.'});
  if (!Number.isInteger(Number(port)) || Number(port)<1 || Number(port)>65535) return res.status(400).json({error:'Port must be 1–65535.'});
  const result=db.prepare('UPDATE devices SET name=?,ip=?,type=?,location=?,port=?,notes=? WHERE id=?')
    .run(name.trim(),ip.trim(),type,location,Number(port),notes || '',req.params.id);
  if (!result.changes) return res.status(404).json({error:'Device not found'});
  res.json({ok:true});
});
app.delete('/api/devices/:id', (req,res)=>{
  db.prepare('DELETE FROM devices WHERE id=?').run(req.params.id);
  res.json({ok:true});
});
app.post('/api/check/:id', async (req,res)=>{
  const device=db.prepare('SELECT * FROM devices WHERE id=?').get(req.params.id);
  if (!device) return res.status(404).json({error:'Device not found'});
  const result=await tcpCheck(device);
  writeCheck(device,result);
  res.json({...result, device});
});
app.post('/api/check-all', async (req,res)=>{
  const devices=db.prepare('SELECT * FROM devices').all();
  const results=await Promise.all(devices.map(async d=>{
    const result=await tcpCheck(d);
    writeCheck(d,result);
    return {device:d,...result};
  }));
  res.json(results);
});
app.get('/api/stats', (req,res)=>{
  const devices=db.prepare('SELECT COUNT(*) n FROM devices').get().n;
  const latest=db.prepare(`SELECT status,COUNT(*) n FROM checks c WHERE id IN
    (SELECT MAX(id) FROM checks GROUP BY device_id) GROUP BY status`).all();
  const online=latest.find(x=>x.status==='ONLINE')?.n || 0;
  const offline=latest.find(x=>x.status==='OFFLINE')?.n || 0;
  const alerts=db.prepare('SELECT COUNT(*) n FROM alerts WHERE acknowledged=0').get().n;
  const avg=db.prepare('SELECT AVG(latency_ms) n FROM checks WHERE status="ONLINE" AND id IN (SELECT MAX(id) FROM checks GROUP BY device_id)').get().n;
  res.json({devices,online,offline,alerts,avgLatency:avg ? Math.round(avg*10)/10 : 0});
});
app.get('/api/checks', (req,res)=>{
  const limit=Math.min(200,Math.max(1,Number(req.query.limit)||60));
  res.json(db.prepare('SELECT * FROM checks ORDER BY id DESC LIMIT ?').all(limit));
});
app.get('/api/alerts', (req,res)=>res.json(db.prepare('SELECT * FROM alerts ORDER BY id DESC LIMIT 100').all()));
app.post('/api/alerts/:id/ack', (req,res)=>{
  db.prepare('UPDATE alerts SET acknowledged=1 WHERE id=?').run(req.params.id);
  res.json({ok:true});
});
app.delete('/api/alerts', (req,res)=>{
  db.prepare('DELETE FROM alerts WHERE acknowledged=1').run();
  res.json({ok:true});
});
app.get('/api/host', (req,res)=>res.json({hostname:os.hostname(),platform:os.platform(),interfaces:os.networkInterfaces()}));
app.listen(PORT, ()=>console.log(`Bank Network Monitor running: http://localhost:${PORT}`));
