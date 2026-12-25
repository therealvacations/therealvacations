import { supabase } from './supabase-client.js';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast = (message, error = false) => { const box = $('#adminMessage'); box.textContent = message; box.className = 'admin-message ' + (error ? 'error' : 'success'); };
let currentRequest = null;
let requests = [];
async function loadRequests() {
  const { data, error } = await supabase.from('travel_requests').select('*').order('submitted_at', { ascending: false });
  const list = $('#requestQuoteList');
  if (error) { list.textContent = 'Inquiries could not be loaded.'; return; }
  requests = data || [];
  list.innerHTML = requests.map(r => '<div class="admin-record"><h3>' + esc([r.primary_first_name, r.primary_last_name].filter(Boolean).join(' ') || r.requester_email) + '</h3><p>' + esc(r.destination || 'Travel inquiry') + ' · ' + esc(r.status) + '</p><button type="button" class="secondary-button open-request" data-id="' + esc(r.request_id) + '">Open Inquiry</button></div>').join('') || '<p>No inquiries yet.</p>';
  list.querySelectorAll('.open-request').forEach(button => button.addEventListener('click', () => openRequest(requests.find(r => r.request_id === button.dataset.id))));
}
function openRequest(request) {
  currentRequest = request;
  clearTravelerForm();
  $('#quoteClient').value = [request.primary_first_name, request.primary_last_name, request.destination].filter(Boolean).join(' · ');
  $('#quoteRequesterEmail').value = request.requester_email || '';
  $('#memberAccountNewEmail').value = '';
  $('#sendMemberEmailChangeButton').disabled = !request.user_id;
  $('#memberEmailChangeHint').textContent = request.user_id ? 'This inquiry is linked to a member account.' : 'No linked member account.';
  // Exclude historical payment authorization/card summaries from inquiry details.
  const { payment_method_summary, payment_authorization_acknowledged, supplier_confirmation_acknowledged, authorization_signer_name, ...details } = request.answers || {};
  $('#requestDetails').textContent = JSON.stringify(details, null, 2);
  loadTravelers(request.request_id);
  window.dispatchEvent(new CustomEvent('trv:request-opened', { detail: request }));
}
async function loadTravelers(requestId){
  const list=$('#travelerList'); if(!list) return;
  if(!requestId){ list.innerHTML='<div class="empty-state">Select a request to manage travelers.</div>'; return; }
  const {data,error}=await supabase.from('request_travelers').select('*').eq('request_id',requestId).order('date_of_birth',{ascending:true});
  if(error){ list.innerHTML='<p class="hint">Travelers could not be loaded.</p>'; return; }
  list.innerHTML=(data||[]).map(t=>{
    const full=[t.first_name,t.middle_name,t.last_name].filter(Boolean).join(' ');
    const dob=t.date_of_birth?new Date(t.date_of_birth+'T00:00:00').toLocaleDateString():'DOB not entered';
    return '<div class="admin-record compact"><div><h3>'+esc(full)+'</h3><p>'+esc(dob)+(t.traveler_type?' · '+esc(t.traveler_type):'')+'</p></div><div class="record-actions"><button class="secondary-button edit-traveler" data-id="'+t.traveler_id+'">Edit</button><button class="danger-button delete-traveler" data-id="'+t.traveler_id+'">Delete</button></div></div>';
  }).join('')||'<div class="empty-state">No travelers added yet.</div>';
  document.querySelectorAll('.edit-traveler').forEach(btn=>btn.onclick=()=>{
    const t=(data||[]).find(x=>x.traveler_id===btn.dataset.id); if(!t)return;
    $('#travelerId').value=t.traveler_id||''; $('#travelerFirstName').value=t.first_name||''; $('#travelerMiddleName').value=t.middle_name||'';
    $('#travelerLastName').value=t.last_name||''; $('#travelerDob').value=t.date_of_birth||''; $('#travelerType').value=t.traveler_type||'';
    $('#travelerGender').value=t.gender||''; $('#travelerNotes').value=t.notes||'';
  });
  document.querySelectorAll('.delete-traveler').forEach(btn=>btn.onclick=async()=>{
    if(!confirm('Remove this traveler from the request?')) return;
    const {error}=await supabase.from('request_travelers').delete().eq('traveler_id',btn.dataset.id);
    if(error) return toast(error.message,true); toast('Traveler removed.'); await loadTravelers(requestId);
  });
}
function clearTravelerForm(){
  ['travelerId','travelerFirstName','travelerMiddleName','travelerLastName','travelerDob','travelerGender','travelerNotes'].forEach(id=>{const e=$('#'+id);if(e)e.value='';});
  if($('#travelerType')) $('#travelerType').value='';
}
async function saveTraveler(){
  if(!currentRequest) return toast('Select a travel request first.',true);
  const first=$('#travelerFirstName')?.value.trim(), last=$('#travelerLastName')?.value.trim();
  if(!first||!last) return toast('Traveler first and last name are required.',true);
  const payload={request_id:currentRequest.request_id,first_name:first,middle_name:$('#travelerMiddleName')?.value.trim()||null,last_name:last,date_of_birth:$('#travelerDob')?.value||null,traveler_type:$('#travelerType')?.value||null,gender:$('#travelerGender')?.value.trim()||null,notes:$('#travelerNotes')?.value.trim()||null,updated_at:new Date().toISOString()};
  const id=$('#travelerId')?.value;
  const q=id?supabase.from('request_travelers').update(payload).eq('traveler_id',id):supabase.from('request_travelers').insert(payload);
  const {error}=await q; if(error) return toast(error.message,true);
  toast(id?'Traveler updated.':'Traveler added.'); clearTravelerForm(); await loadTravelers(currentRequest.request_id);
}
$('#saveTravelerButton')?.addEventListener('click',saveTraveler);
$('#clearTravelerButton')?.addEventListener('click',clearTravelerForm);

async function saveRequesterEmail(showMessage=true){
  if(!currentRequest){
    if(showMessage) toast('Select a travel request first.',true);
    return false;
  }
  const input=$('#quoteRequesterEmail');
  const email=(input?.value||'').trim().toLowerCase();
  if(!email || !input?.checkValidity()){
    if(showMessage) toast('Enter a valid requester email address.',true);
    return false;
  }
  const {error}=await supabase.from('travel_requests')
    .update({requester_email:email,updated_at:new Date().toISOString()})
    .eq('request_id',currentRequest.request_id);
  if(error){
    if(showMessage) toast(error.message,true);
    return false;
  }
  currentRequest.requester_email=email;
  if(showMessage) toast('Requester email saved.');
  await loadRequests();
  return true;
}
$('#saveRequesterEmailButton')?.addEventListener('click',()=>saveRequesterEmail(true));

async function sendMemberEmailChange(){
  if(!currentRequest) return toast('Select a travel request first.',true);
  if(!currentRequest.user_id) return toast('This request is not linked to a member account.',true);
  const input=$('#memberAccountNewEmail');
  const newEmail=(input?.value||'').trim().toLowerCase();
  if(!newEmail || !input?.checkValidity()) return toast('Enter a valid new member login email.',true);
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.access_token) return toast('Your admin session expired. Sign in again.',true);
  const button=$('#sendMemberEmailChangeButton');
  button.disabled=true; button.textContent='Sending secure instructions…';
  try{
    const resp=await fetch('/api/admin-request-email-change',{
      method:'POST',
      headers:{'content-type':'application/json','authorization':'Bearer '+session.access_token},
      body:JSON.stringify({request_id:currentRequest.request_id,new_email:newEmail})
    });
    const result=await resp.json().catch(()=>({}));
    if(!resp.ok) throw new Error(result.error||'Unable to start member email change.');
    toast('Secure email-change instructions sent to the member’s current login email.');
    if($('#memberEmailChangeHint')) $('#memberEmailChangeHint').textContent='Instructions sent to '+result.current_email+'. Requested new login email: '+result.new_email+'.';
  }catch(error){
    toast(error.message||'Unable to start member email change.',true);
  }finally{
    button.disabled=false; button.textContent='Send Secure Email Change Instructions';
  }
}
$('#sendMemberEmailChangeButton')?.addEventListener('click',sendMemberEmailChange);


document.querySelectorAll('.admin-tab').forEach(button => button.addEventListener('click', () => { if (button.dataset.tab === 'quotes') loadRequests(); }));
loadRequests();
