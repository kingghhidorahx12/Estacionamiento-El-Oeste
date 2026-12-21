/* Account and application controls. No credentials or photos are persisted here. */
function managementForm(id,run){
 const form=document.getElementById(id);
 form.addEventListener('submit',async event=>{
  event.preventDefault();event.stopImmediatePropagation();if(form.dataset.sending||!form.reportValidity())return;
  form.dataset.sending='1';const button=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');button.disabled=true;
  try{await run(form);}catch(e){if(error)error.textContent=e.message;else toast(e.message);}finally{delete form.dataset.sending;button.disabled=document.documentElement.classList.contains('cloud-offline')&&['entry-form','catalog-checkout-form','catalog-adjustment-form','catalog-counter','catalog-abono'].includes(form.id);}
 });
}
function managementActions(label,body,cancelTab=''){return '<div class="modal-actions"><button class="secondary" type="button" '+(cancelTab?'data-tab="'+cancelTab+'"':'data-action="close-modal"')+'>Cancelar</button><button class="'+(body?'danger':'primary')+'" type="submit">'+label+'</button></div><p class="error gap-top" role="alert"></p>';}
function cloudDeleteUser(id){
 const u=state.users.find(u=>u.id===id);if(!u||u.name===state.login)return;
 openModal('Eliminar acceso',`<form class="management-form" id="delete-user-form"><p>¿Eliminar el acceso de <b>${esc(u.display_name||u.name)}</b> (${esc(u.login_name||u.name)})?</p><p class="note gap-top">Ya no podrá entrar y se cerrarán sus sesiones. Sus movimientos y pagos conservarán su historial.</p>${managementActions('Eliminar acceso',true)}</form>`);
 managementForm('delete-user-form',async()=>{await request('user-delete',{id,confirmed:true});closeModal();await refresh();toast('Acceso eliminado. Historial conservado.');});
}
async function cloudApplication(){
 const preview=await request('delivery-status');
 $('#main').innerHTML=heading('APLICACIÓN','El Oeste','Actualiza la aplicación o reinicia sus datos.')+`<div class="application-grid"><section class="panel"><h2>Actualizar aplicación</h2><p class="gap-top">Recarga para obtener la versión más reciente. Tus registros se conservan.</p><button class="primary gap-top" data-action="reload-cloud">${icon('refresh')} Recargar aplicación</button><button class="ghost gap-top" data-catalog="device-info">Comprobar dispositivo</button></section><section class="panel"><h2>Reiniciar datos</h2><p class="gap-top">Elimina visitas, cobros de estacionamiento y baños, y pensiones. Conserva configuración, usuarios, accesos y códigos QR.</p><button class="danger gap-top" data-management="reset-data" ${preview.allowed?'':'disabled'}>Reiniciar datos</button>${preview.allowed?'':`<p class="note gap-top">${esc(preview.reason)}</p>`}</section></div>`;
}
async function cloudResetDataDialog(){
 const preview=await request('delivery-status');if(!preview.allowed){toast(preview.reason);return;}const c=preview.counts;
 openModal('Reiniciar datos',`<form class="management-form" id="reset-data-form"><div class="delivery-counts"><span>Visitas<b>${c.visits}</b></span><span>Activas<b>${c.active}</b></span><span>Cobros<b>${c.payments}</b></span><span>Cobros de baños<b>${c.bathrooms}</b></span><span>Pensiones<b>${c.monthly}</b></span><span>Total registrado<b>${money(c.total)}</b></span></div><p class="note gap-top">Se eliminarán estos registros y su historial. Se conservan configuración, usuarios, accesos y códigos QR. Las tarjetas ocupadas quedan disponibles y conservan sus bloqueos. Esta acción no se puede deshacer.</p><label class="gap-top">Escribe LIMPIAR para confirmar<input name="confirmation" required pattern="LIMPIAR" autocomplete="off" autocapitalize="characters" maxlength="7"></label><label class="gap-top">Tu PIN de administrador<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6,12}" required autocomplete="current-password" maxlength="12"></label>${managementActions('Reiniciar datos',true)}</form>`);
 managementForm('reset-data-form',async f=>{
  await request('delivery-reset',{snapshot:preview.snapshot,confirmed:true,confirmation:f.elements.confirmation.value,pin:f.elements.pin.value});
  closeModal();await refresh(false);await cloudApplication();toast('Datos reiniciados. Configuración y accesos conservados.');
 });
}
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-management],[data-user-delete]');if(!button)return;
 event.preventDefault();event.stopImmediatePropagation();button.disabled=true;
 try{
  if(button.dataset.userDelete){cloudDeleteUser(button.dataset.userDelete);return;}
  const action=button.dataset.management;
  if(action==='reset-data'||action==='delivery-open'){await cloudResetDataDialog();return;}
 }catch(e){toast(e.message);}finally{button.disabled=false;}
});
