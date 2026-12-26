const test = require('node:test');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {once} = require('node:events');

test('HTTP workflow and storage after restart', {timeout:30000}, async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'baylog-test-'));
  const url='http://127.0.0.1:3040';
  let server;
  async function stop(){
    if(server && server.exitCode===null && !server.killed){
      const exit=once(server,'exit');
      server.kill();
      await exit;
    }
  }
  t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
  for(const file of ['server.js','store.js','schema.sql','index.html'])
    fs.copyFileSync(path.join(__dirname,file),path.join(dir,file));
  async function start(){
    server=spawn(process.execPath,['server.js'],{cwd:dir});
    const line=await Promise.race([once(server.stdout,'data'),once(server,'exit')]);
    assert.equal(String(line[0]).trim(),url,'Stop any other instance on port 3040 before testing');
  }
  async function call(data,expected=200,origin=url){
    const response=await fetch(url+'/jobs',data?{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)}:{});
    assert.equal(response.status,expected);
    if(expected===200) return response.json();
    assert.equal(typeof (await response.json()).error,'string');
  }
  await start();
  assert.match(await (await fetch(url)).text(),/Workshop orders/);
  const create={action:'create',tag:'DEMO-17',concern:'Oil change'};
  await call(create,403,'https://example.org');
  const wrongType = await fetch(url+'/jobs', {
    method:'POST', headers:{origin:url,'content-type':'text/plain'},
    body:JSON.stringify(create)
  });
  assert.equal(wrongType.status,403);
  assert.equal(typeof (await wrongType.json()).error,'string');
  assert.deepEqual(await call(),[]);
  await call(create);
  await call(create,400);
  await call({action:'unknown'},400);
  const invalidHeaders={origin:url,'content-type':'application/json'};
  for(const [body,status] of [['not-json',400],['null',400],['"'+ 'a'.repeat(4100)+'"',413]]){
    const res=await fetch(url+'/jobs',{method:'POST',headers:invalidHeaders,body});
    assert.equal(res.status,status);
    assert.equal(typeof (await res.json()).error,'string');
  }
  assert.equal((await fetch(url+'/missing')).status,404);
  assert.equal((await fetch(url+'/jobs',{method:'PUT'})).status,405);
  const move={action:'advance',id:1,stage:0};
  await call(move,400);
  const order=await call({action:'item',id:1,stage:0,qty:2,label:'Filter',price:'25.50'});
  assert.equal(order[0].total,5100);
  await call(move);
  await call(move,400);
  await call({...move,stage:1});
  await call({action:'item',id:1,stage:2,qty:1,label:'Extra',price:'1.00'},400);
  await call({...move,stage:2});
  await stop();
  await start();
  const saved=await call();
  assert.equal(saved[0].stage,3);
  assert.equal(saved[0].total,5100);
  assert.equal(saved[0].items.length,1);
  assert.equal((await call(create)).length,2);
});
