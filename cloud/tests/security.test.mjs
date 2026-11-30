import test from 'node:test';import assert from 'node:assert/strict';import {createWorker} from '../worker.mjs';import {SqliteD1,seed} from './helpers.mjs';import {totp,b64,random,hash,open} from '../lib/crypto.mjs';
async function fixture(){
 const db=new SqliteD1(),f=await seed(db),env={...f.env,ASSETS:{fetch:async()=>new Response('<html>public shell only</html>',{headers:{'Content-Type':'text/html'}})}};let at=f.at;const worker=createWorker({clock:()=>at});
 async function call(path,{body,token='',csrf='',identity='employee@example.test',device,key=crypto.randomUUID(),origin='https://oeste.invalid'}={}){const headers={'CF-Connecting-IP':'192.0.2.1'},known=f.users.find(u=>u.identity===identity),deviceToken=device===undefined?known?.deviceToken:device;headers.Cookie=[token,deviceToken?'__Host-oeste-device='+deviceToken:''].filter(Boolean).join('; ');if(body!==undefined)Object.assign(headers,{'Content-Type':'application/json',Origin:origin,'X-CSRF':csrf,'Idempotency-Key':key});const response=await worker.fetch(new Request('https://oeste.invalid/api/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)}),env);return {status:response.status,data:await response.json(),cookie:response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),headers:response.headers};}
 async function login(name='EmpleadoUno',identity='employee@example.test',extra={},options={}){return call('login',{body:{name,password:'65432198',...extra},identity,...options});}
 return {...f,env,db,call,login,advance:n=>at+=n,clock:()=>at,cleanup(){db.db.close();}};
}

test('PIN-only login from any browser retains secure cookies, role checks and CSRF',async()=>{const f=await fixture();try{
 assert.equal((await f.call('state',{token:'__Host-oeste='+ '0'.repeat(64)})).status,401);
 const login=await f.login('EmpleadoUno','employee@example.test',{}, {device:null});
 assert.equal(login.status,200);
 assert.equal(login.data.needsApproval,undefined);
 assert.match(login.headers.get('Set-Cookie'),/__Host-oeste=.*HttpOnly; Secure; SameSite=Strict/);
 const auth={token:login.cookie,csrf:login.data.csrf,device:null};
 assert.equal((await f.call('state',auth)).data.role,'employee');
 const body={card:1,vehicle:{plate:'SYNTHETIC123'},service:{mode:'hourly'}};
 assert.equal((await f.call('entry',{...auth,body,csrf:'forged'})).status,403);
 assert.equal((await f.call('entry',{...auth,body,origin:'https://evil.invalid'})).status,403);
 assert.equal((await f.call('cards',auth)).status,403);
 assert.equal((await f.call('entry',{...auth,body:{...body,photo:'not accepted'}})).status,400);
 assert.equal((await f.call('entry',{...auth,body})).status,200);
 f.advance(43200001);
 assert.equal((await f.call('state',auth)).status,401);
 }finally{f.cleanup();}});

test('every phone can log in with a valid PIN; retired device endpoints remain unavailable',async()=>{const f=await fixture();try{
 const employee=await f.login('EmpleadoUno','employee@example.test',{}, {device:null});
 const owner=await f.login('OwnerCase','owner@example.test',{}, {device:null});
 assert.equal(employee.status,200);assert.equal(owner.status,200);
 assert.equal((await f.call('state',{token:employee.cookie,device:null})).status,200);
 const admin={token:owner.cookie,csrf:owner.data.csrf,identity:'owner@example.test',device:null};
 assert.equal((await f.call('state',admin)).status,200);
 assert.equal((await f.call('devices',admin)).status,404);
 assert.equal((await f.call('device-approve',{...admin,body:{id:crypto.randomUUID(),confirmed:true}})).status,404);
 assert.equal(f.db.db.prepare('SELECT count(*) n FROM device_requests').get().n,0);
 for(let i=0;i<5;i++)await f.call('login',{body:{name:'EmpleadoDos',password:'000000'},identity:'employee2@example.test',device:null});
 assert.equal((await f.login('EmpleadoDos','employee2@example.test')).status,429);
 }finally{f.cleanup();}});

test('opaque result lookup recovers committed payments after response loss and scopes results to actor',async()=>{const f=await fixture();try{
 const login=await f.login(),auth={token:login.cookie,csrf:login.data.csrf},stay=(await f.call('entry',{...auth,body:{card:1,vehicle:{plate:'PRIVATE123'},service:{mode:'hourly',rates:{ordinary:1}}}})).data;const key=crypto.randomUUID(),body={id:stay.id,paymentConfirmed:true,vehicleConfirmed:true,expectedTotal:1000};f.db.failAfterCommit=true;const paid=await f.call('checkout',{...auth,key,body});assert.equal(paid.status,200);assert.equal(paid.data.total,1000);assert.equal((await f.call('operation?key='+key,auth)).data.result.id,paid.data.id);assert.equal((await f.call('checkout',{...auth,key,body})).data.id,paid.data.id);
 const other=await f.login('EmpleadoDos','employee2@example.test'),theirs=await f.call('operation?key='+key,{token:other.cookie,csrf:other.data.csrf,identity:'employee2@example.test'});assert.equal(theirs.data.found,false);assert.equal(f.db.db.prepare('SELECT count(*) n FROM payments').get().n,1);
 const ops=f.db.db.prepare('SELECT * FROM operations').all();assert.ok(!JSON.stringify(ops).includes('PRIVATE123'));assert.ok(!JSON.stringify(ops).includes('65432198'));assert.equal((await f.call('receipt?id='+paid.data.id,{token:other.cookie,identity:'employee2@example.test'})).status,403);
 }finally{f.cleanup();}});
test('transient D1 failures return uncertain status without exposing SQL, private data or a false payment',async()=>{const f=await fixture();try{
 const l=await f.login(),auth={token:l.cookie,csrf:l.data.csrf},key=crypto.randomUUID();f.db.failAt=3;const body={card:1,vehicle:{plate:'PRIVATE123'},service:{mode:'hourly'}},failed=await f.call('entry',{...auth,key,body});assert.equal(failed.status,503);assert.equal(failed.data.code,'RESULT_UNCERTAIN');assert.ok(!JSON.stringify(failed.data).includes('PRIVATE123'));assert.equal((await f.call('operation?key='+key,auth)).data.found,false);assert.equal((await f.call('entry',{...auth,key,body})).status,200);
 }finally{f.cleanup();}});

test('user creation, last-administrator protection and encrypted backup use the protected HTTP flow',async()=>{const f=await fixture();try{
 const l=await f.login('OwnerCase','owner@example.test',{otp:await f.otp()}),auth={token:l.cookie,csrf:l.data.csrf,identity:'owner@example.test'};assert.equal(l.status,200);
 const added=await f.call('users',{...auth,body:{name:'NewCase',password:'98765432',role:'employee',identity:'new@example.test'}});assert.equal(added.status,200);const row=f.db.db.prepare("SELECT * FROM users WHERE name='newcase'").get();assert.equal(row.display_name,'NewCase');assert.notEqual(row.hash,'98765432');
 const last=await f.call('user-update',{...auth,body:{id:f.users[0].id,role:'employee',active:true,displayName:'OwnerCase',identity:'owner@example.test'}});assert.equal(last.status,409);assert.equal(f.db.db.prepare("SELECT role FROM users WHERE id='owner'").get().role,'admin');
 const backup=await f.call('backup',{...auth,body:{password:'synthetic-independent-backup'}});assert.equal(backup.status,200);assert.equal(backup.data.backup.format,'el-oeste-cloud-v1');assert.ok(!JSON.stringify(backup.data).includes(f.cards[0].token));assert.ok(!JSON.stringify(backup.data).includes(f.users[0].secret));
 const denied=await f.call('restore',{...auth,body:{}});assert.equal(denied.data.code,'CONTROLLED_RESTORE');
 f.db.db.exec("UPDATE meta SET value='inactive' WHERE id='authority'");assert.equal((await f.call('entry',{...auth,body:{card:1,vehicle:{plate:'INACTIVE123'},service:{mode:'hourly'}}})).status,409);assert.equal(f.db.db.prepare('SELECT count(*) n FROM stays').get().n,0);
 }finally{f.cleanup();}});
