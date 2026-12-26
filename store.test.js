const test = require('node:test'), assert = require('node:assert/strict');
const open = require('./store');
const job = {action:'create',tag:'demo-1',concern:'Noise'};
const item = {action:'item',id:1,stage:0,label:'Parts',qty:3,price:'10.21'};
function setup(t) {
  const db = open(':memory:');
  t.after(db.close);
  db.change(job);
  return db;
}
test('exact total', t => {
  const db = setup(t);
  db.change(item);
  assert.equal(db.list()[0].total,3063);
});
test('reject duplicate active vehicle', t => {
  const db = setup(t);
  assert.throws(()=>db.change({...job,tag:'DEMO-1'}));
});
test('invalid inputs leave no rows', t => {
  const db = setup(t);
  for(const patch of [{qty:-1},{price:'NaN'},{price:'1.001'},{price:'0'},{id:2},{stage:1}])
    assert.throws(()=>db.change({...item,...patch}));
  assert.equal(db.list()[0].items.length,0);
});
test('closed order remains immutable on repeat visit', t => {
  const db = setup(t);
  const next = stage=>db.change({action:'advance',id:1,stage});
  assert.throws(()=>next(0));
  db.change(item);
  next(0);
  assert.throws(()=>next(0));
  next(1); next(2);
  assert.throws(()=>db.change({...item,stage:3}));
  db.change(job);
  assert.deepEqual(db.list().map(j=>j.total),[0,3063]);
});

test('ready order cannot accrue extra charges',t=>{
  const db=setup(t);
  db.change(item);
  for (const stage of [0,1]) db.change({action:'advance',id:1,stage});
  assert.throws(()=>db.change({...item,stage:2}));
  assert.equal(db.list()[0].total,3063);
});

test('quantity and unit-price boundaries', t => {
  const db = setup(t);
  for (const patch of [{qty:0},{qty:101},{qty:1.5},{price:'1000000'},{price:'-1'},{price:'1e2'},{label:'   '}])
    assert.throws(()=>db.change({...item,...patch}));
  db.change({...item,qty:1,price:'0.01'});
  db.change({...item,qty:100,price:'999999.99'});
  assert.equal(db.list()[0].total,9999999901);
});

test('malformed action and vehicle input cannot change orders', t => {
  const db = setup(t);
  for(const data of [null,[],{}, {...job,tag:'DEMO @'}, {...job,tag:'     '},
    {...job,concern:' '}, {...job,tag:'A'.repeat(21)}, {...job,concern:'A'.repeat(121)},
    {...item,action:'unknown'}]) assert.throws(()=>db.change(data));
  assert.equal(db.list().length,1);
  assert.equal(db.list()[0].items.length,0);
});


test('normalized tags and SQL-like text are stored as data', t => {
  const db = open(':memory:');
  t.after(db.close);
  const note = "O'Brien; DROP TABLE jobs; --";
  const label = "Filter's <replacement>";
  db.change({...job,tag:'  demo-1  ',concern:note});
  assert.throws(()=>db.change({...job,tag:'DEMO-1'}));
  db.change({...item,label});
  const [saved] = db.list();
  assert.equal(saved.tag,'DEMO-1');
  assert.equal(saved.concern,note);
  assert.equal(saved.items[0].label,label);
  assert.equal(saved.total,3063);
  db.change({...job,tag:'DEMO-2'});
  assert.equal(db.list().length,2);
});
