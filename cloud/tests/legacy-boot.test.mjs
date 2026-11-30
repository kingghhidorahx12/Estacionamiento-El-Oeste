import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const built=name=>readFile(new URL('../../build/cloud-assets/'+name,import.meta.url),'utf8');

test('cloud output includes versioned boot script and a legacy-safe startup path',async()=>{
 const html=await built('index.html'),compat=await built('compat.js');
 assert.match(html,/src="\/compat\.js\?v=[a-f0-9]{16}"/);
 assert.match(compat,/MutationObserver/);
 assert.match(compat,/installLegacyDialog/);
 assert.match(html,/href="\/legacy-dialog\.css\?v=[a-f0-9]{16}"/);
 assert.match(await built('legacy-dialog.css'),/legacy-dialog-backdrop/);
 assert.match(compat,/loading\.hidden=true/);
 assert.match(compat,/No se pudo iniciar El Oeste/);
 assert.match(compat,/Reintentar carga/);
});

test('browser scripts are transpiled to avoid optional chaining and nullish coalescing',async()=>{
 for(const name of ['cloud-client.js','app.js','ocr.js','cards.js','peripherals.js','vehicle.js','options.js','icons.js']){
  const source=await built(name);
  assert.ok(source.length>0,name+' must not be empty');
  assert.doesNotMatch(source,/\?\.(?=[a-zA-Z_$\[(])|\?\?/,name+' still contains modern syntax');
 }
});

test('cloud login and team UI no longer request or list device approvals',async()=>{
 const html=await built('index.html'),app=await built('app.js'),client=await built('cloud-client.js');
 assert.match(html,/name="password"/);
 assert.doesNotMatch(html,/cloud-device-approval|name="deviceLabel"/);
 assert.doesNotMatch(app,/data-action="cloud-devices"/);
 assert.doesNotMatch(client,/needsApproval|cloudDeviceManager|cloudDevices\(/);
});
