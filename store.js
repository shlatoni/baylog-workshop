const {DatabaseSync} = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function check(ok, message) {
  if (!ok) throw Error(message);
}
function clean(value, max) {
  check(typeof value === 'string' && value.trim() && value.length <= max, 'Invalid text field');
  return value.trim();
}
function open(file) {
  const db = new DatabaseSync(file);
  db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));
  const rows = db.prepare('SELECT * FROM board ORDER BY stage, id DESC');
  const lines = db.prepare('SELECT * FROM items WHERE job=? ORDER BY id');
  function list() {
    return rows.all().map(job => ({...job, items:lines.all(job.id)}));
  }
  function change(data) {
    check(data && typeof data === 'object' && !Array.isArray(data), 'Invalid request');
    check(['create', 'item', 'advance'].includes(data.action), 'Invalid action');
    if (data.action === 'create') {
      const tag = clean(data.tag,20).toUpperCase();
      check(/^[A-Z0-9-]+$/.test(tag), 'Use letters, digits and hyphens');
      check(!db.prepare('SELECT 1 FROM jobs WHERE tag=? AND stage<3').get(tag), 'Vehicle already checked in');
      db.prepare('INSERT INTO jobs(tag,concern) VALUES (?,?)').run(tag,clean(data.concern,120));
      return;
    }
    check(Number.isSafeInteger(data.id), 'Invalid job');
    const job = db.prepare('SELECT stage FROM jobs WHERE id=?').get(data.id);
    check(job && job.stage < 3 && job.stage === data.stage, 'Closed or changed order. Refresh first.');
    if (data.action === 'advance') {
      check(lines.get(data.id), 'Add parts or labour first');
      db.prepare('UPDATE jobs SET stage=stage+1 WHERE id=?').run(data.id);
    } else {
      check(data.action === 'item' && job.stage < 2, 'Line items lock when the vehicle is ready');
      check(Number.isInteger(data.qty) && data.qty >= 1 && data.qty <= 100, 'Quantity must be 1–100');
      check(typeof data.price === 'string' && /^[0-9]{1,6}([.][0-9]{1,2})?$/.test(data.price), 'Invalid price');
      const [whole, decimal = ''] = data.price.split('.');
      const fils = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
      check(fils>0, 'Enter a positive price');
      db.prepare('INSERT INTO items(job,label,qty,fils) VALUES (?,?,?,?)')
        .run(data.id,clean(data.label,60),data.qty,fils);
    }
  }
  return {change,list,close:()=>db.close()};
}
module.exports = open;
