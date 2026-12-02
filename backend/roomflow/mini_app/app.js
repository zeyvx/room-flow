const tg=window.Telegram&&window.Telegram.WebApp;
if(tg){tg.ready();tg.expand();tg.setHeaderColor&&tg.setHeaderColor('#101d2d');tg.setBackgroundColor&&tg.setBackgroundColor('#f4f7f9');}
const headers={};
if(tg&&tg.initData)headers['X-Telegram-Init-Data']=tg.initData;else headers['X-Dev-User-Id']='1';
let me=null,rooms=[],users=[];
const days=['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const $=s=>document.querySelector(s);
function escapeHTML(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
async function api(path,options={}){const response=await fetch('/api'+path,{...options,headers:{...headers,'Content-Type':'application/json',...(options.headers||{})}});let data={};try{data=await response.json();}catch{}if(!response.ok)throw new Error(data.detail||'Не удалось выполнить запрос');return data;}
function showMessage(message,type='error'){const el=$('#message');el.textContent=message;el.classList.remove('hidden','success');if(type==='success')el.classList.add('success');}
function clearMessage(){$('#message').textContent='';$('#message').classList.add('hidden');}
async function run(fn){clearMessage();try{await fn();}catch(error){showMessage(error.message||'Произошла ошибка');}}
function values(form){return Object.fromEntries(new FormData(form).entries());}
function empty(text,icon='⌂'){return '<div class="empty-state"><span class="empty-icon">'+icon+'</span>'+escapeHTML(text)+'</div>';}
function page(name){document.querySelectorAll('.page').forEach(el=>el.classList.toggle('hidden',el.id!==name));document.querySelectorAll('.nav-button').forEach(el=>el.classList.toggle('active',el.dataset.page===name));run(()=>load(name));window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('.nav-button').forEach(button=>button.addEventListener('click',()=>page(button.dataset.page)));
document.querySelectorAll('[data-go]').forEach(button=>button.addEventListener('click',()=>page(button.dataset.go)));
$('[data-home]').addEventListener('click',event=>{event.preventDefault();page('home');});
function fillRooms(){['#key-form select','#schedule-form select[name=room_id]','#issue-form select'].forEach(selector=>{const el=$(selector);if(el){const first=el.options[0].outerHTML;el.innerHTML=first+rooms.map(room=>'<option value="'+room.id+'">'+escapeHTML(room.name)+'</option>').join('');}});}
function statCard(label,value,icon,tone,note){return '<article class="stat-card"><div class="stat-top"><span>'+label+'</span><span class="stat-icon '+tone+'">'+icon+'</span></div><b class="stat-value">'+escapeHTML(value)+'</b><small class="stat-note">'+note+'</small></article>';}
async function load(name){
 if(name==='home'){
  const d=await api('/dashboard');
  $('#stats').innerHTML=statCard('Кабинеты',d.rooms,'▦','lilac','Всего помещений')+statCard('Ключи',d.keys,'⌑','mint','В системе')+statCard('Свободно',d.free_keys,'✓','blue','Доступны для выдачи')+statCard('Сотрудники',d.teachers,'♙','amber','В команде')+statCard('Новые заявки',d.issues,'⚑','rose','Требуют внимания');
 }
 if(name==='rooms'){
  rooms=await api('/rooms');fillRooms();
  $('#room-list').innerHTML=rooms.map(r=>'<article class="room-card"><h3>'+escapeHTML(r.name)+'</h3><div class="room-meta"><span class="pill">'+escapeHTML(r.floor||'Этаж не указан')+'</span><span class="pill">Ключей: '+escapeHTML(r.keys_count)+'</span></div>'+(r.description?'<small class="item-sub">'+escapeHTML(r.description)+'</small>':'')+'</article>').join('')||empty('Кабинетов пока нет. Добавьте первый кабинет.','▦');
 }
 if(name==='keys'){
  const data=await api('/keys');
  $('#key-list').innerHTML=data.map(k=>'<article class="list-item"><div class="item-main"><h3 class="item-title">'+escapeHTML(k.name)+'</h3><small class="item-sub">'+escapeHTML(k.room_name)+'</small><span class="status '+(k.holder_id?'busy':'')+'">'+(k.holder_id?'Выдан: '+escapeHTML(k.holder_name):'Свободен')+'</span></div><div class="item-actions">'+(k.holder_id?'<button class="action-button" data-return="'+k.id+'">Вернуть ключ</button>':'<button class="action-button" data-take="'+k.id+'">Получить ключ</button>')+'</div></article>').join('')||empty('Ключей пока нет.','⌑');
  document.querySelectorAll('[data-take]').forEach(b=>b.onclick=()=>run(async()=>{await api('/keys/'+b.dataset.take+'/checkout',{method:'POST'});showMessage('Ключ успешно выдан.','success');await load('keys');}));
  document.querySelectorAll('[data-return]').forEach(b=>b.onclick=()=>run(async()=>{await api('/keys/'+b.dataset.return+'/return',{method:'POST'});showMessage('Ключ успешно возвращён.','success');await load('keys');}));
 }
 if(name==='schedule'){
  const data=await api('/schedule');
  $('#schedule-list').innerHTML=data.map(l=>'<article class="list-item"><div class="item-main"><h3 class="item-title">'+escapeHTML(l.subject)+'</h3><small class="item-sub">'+escapeHTML(l.group_name||'Группа не указана')+' · '+escapeHTML(l.room_name)+' · '+escapeHTML(l.teacher_name)+'</small><span class="status">'+escapeHTML(days[l.weekday]||'')+' · '+escapeHTML(l.start_time)+'–'+escapeHTML(l.end_time)+'</span></div>'+(me.role==='admin'?'<div class="item-actions"><button class="action-button danger" data-delete="'+l.id+'">Удалить</button></div>':'')+'</article>').join('')||empty('Расписание пока не добавлено.','▤');
  document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>run(async()=>{if(!confirm('Удалить это занятие?'))return;await api('/schedule/'+b.dataset.delete,{method:'DELETE'});await load('schedule');showMessage('Занятие удалено.','success');}));
 }
 if(name==='issues'){
  const data=await api('/issues');
  $('#issue-list').innerHTML=data.map(i=>'<article class="list-item"><div class="item-main"><h3 class="item-title">'+escapeHTML(i.title)+'</h3><small class="item-sub">'+escapeHTML(i.room_name)+' · '+escapeHTML(i.user_name)+'</small>'+(i.description?'<small class="item-sub">'+escapeHTML(i.description)+'</small>':'')+'<span class="status '+(i.status==='done'?'done':'busy')+'">'+(i.status==='done'?'Решена':'Ожидает решения')+'</span></div>'+(me.role==='admin'&&i.status!=='done'?'<div class="item-actions"><button class="action-button" data-done="'+i.id+'">Отметить решённой</button></div>':'')+'</article>').join('')||empty('Заявок пока нет.','⚑');
  document.querySelectorAll('[data-done]').forEach(b=>b.onclick=()=>run(async()=>{await api('/issues/'+b.dataset.done+'?status=done',{method:'PATCH'});await load('issues');showMessage('Заявка отмечена как решённая.','success');}));
 }
 if(name==='history'){
  const data=await api('/history');
  $('#history-list').innerHTML=data.map(e=>'<article class="list-item"><div class="item-main"><h3 class="item-title">'+(e.action==='checkout'?'Ключ выдан':'Ключ возвращён')+': '+escapeHTML(e.key_name)+'</h3><small class="item-sub">'+escapeHTML(e.room_name)+' · '+escapeHTML(e.user_name)+'</small><small class="item-sub">'+escapeHTML(e.created_at)+'</small></div><span class="status '+(e.action==='checkout'?'busy':'')+'">'+(e.action==='checkout'?'Выдача':'Возврат')+'</span></article>').join('')||empty('Операций пока нет.','↺');
 }
 if(name==='users'&&me.role==='admin'){
  users=await api('/users');
  $('#user-list').innerHTML=users.map(u=>'<article class="list-item"><div class="item-main"><h3 class="item-title">'+escapeHTML(u.name)+'</h3><small class="item-sub">Telegram ID: '+escapeHTML(u.telegram_id)+'</small></div><span class="status">'+(u.role==='admin'?'Администратор':'Преподаватель')+'</span></article>').join('')||empty('Сотрудников пока нет.','♙');
 }
}
async function refreshUsers(){users=await api('/users');$('#schedule-form select[name=teacher_id]').innerHTML='<option value="">Выберите преподавателя</option>'+users.filter(u=>u.role!=='admin').map(u=>'<option value="'+u.id+'">'+escapeHTML(u.name)+'</option>').join('');}
function submit(id,endpoint,convert,after){$(id).onsubmit=event=>{event.preventDefault();run(async()=>{const form=event.target;const data=values(form);if(convert)convert(data);await api(endpoint,{method:'POST',body:JSON.stringify(data)});form.reset();if(after)await after();const target=id==='#room-form'?'rooms':id==='#key-form'?'keys':id==='#schedule-form'?'schedule':id==='#issue-form'?'issues':'users';await load(target);showMessage('Изменения сохранены.','success');});};}
submit('#room-form','/rooms',null);
submit('#key-form','/keys',data=>data.room_id=Number(data.room_id));
submit('#schedule-form','/schedule',data=>['room_id','teacher_id','weekday'].forEach(key=>data[key]=Number(data[key])));
submit('#issue-form','/issues',data=>data.room_id=Number(data.room_id));
submit('#user-form','/users',data=>data.telegram_id=Number(data.telegram_id),refreshUsers);
run(async()=>{me=await api('/me');$('#user-name').textContent=me.name||'Пользователь';if(me.role==='admin')document.body.classList.add('is-admin');await load('home');if(me.role==='admin')await refreshUsers();});
