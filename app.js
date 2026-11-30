import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase.js";

const $ = (id) => document.getElementById(id);
const validConfig = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("PEGA_AQUI");
let app, auth, db, currentUser = null;
let appointments = [], services = [], settings = {openTime:"09:00",closeTime:"18:00",slotInterval:15,currency:"DOP",workdays:[1,2,3,4,5,6]};
let currentMonth = new Date(2026,11,1), selectedDate = "2026-12-01";
const defaultServices = [
  {name:"Uñas acrílicas",price:1500,duration:120},
  {name:"Soft Gel",price:1300,duration:90},
  {name:"Builder Gel",price:1200,duration:90},
  {name:"Dip Powder",price:1100,duration:90},
  {name:"Polygel",price:1400,duration:120},
  {name:"Manicura tradicional",price:500,duration:45},
  {name:"Retiro de uñas",price:300,duration:30},
  {name:"Mantenimiento",price:900,duration:75}
];
const money = n => new Intl.NumberFormat("es-DO",{style:"currency",currency:settings.currency,maximumFractionDigits:0}).format(Number(n||0));
const dateFmt = value => new Date(`${value}T12:00:00`).toLocaleDateString("es-DO",{day:"numeric",month:"long",year:"numeric"});
const timeFmt = value => {const [h,m]=value.split(":").map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString("es-DO",{hour:"numeric",minute:"2-digit"});};
const escapeHTML = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const todayISO = () => {const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
function toast(message){$("toast").textContent=message;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2800);}
function showError(id,msg){$(id).textContent=msg;}
function ownerCol(name){return collection(db,"users",currentUser.uid,name);}
function ownerDoc(name,id){return doc(db,"users",currentUser.uid,name,id);}
function parseMinutes(t){const [h,m]=t.split(":").map(Number);return h*60+m;}
function toTime(m){return `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;}
function slotIds(date,start,duration){const interval=Number(settings.slotInterval||15),first=Math.floor(parseMinutes(start)/interval)*interval,last=parseMinutes(start)+Number(duration);const ids=[];for(let m=first;m<last;m+=interval)ids.push(`${date}_${toTime(m).replace(":","")}`);return ids;}
function dateIsWorkday(date){return settings.workdays.includes(new Date(`${date}T12:00:00`).getDay());}
function validateAppointment(data){
  if(!data.clientName.trim())throw Error("Escribe el nombre de la clienta.");
  if(!data.date||!data.time)throw Error("Selecciona fecha y hora.");
  if(!dateIsWorkday(data.date))throw Error("Ese día está configurado como no laborable.");
  const start=parseMinutes(data.time),end=start+Number(data.duration);
  if(start<parseMinutes(settings.openTime)||end>parseMinutes(settings.closeTime))throw Error("La cita queda fuera del horario de trabajo.");
  if(start%Number(settings.slotInterval)!==0)throw Error(`Elige una hora en intervalos de ${settings.slotInterval} minutos.`);
  if(Number(data.deposit)>Number(data.price))throw Error("El anticipo no puede superar el precio.");
}
async function initFirebase(){
  if(!validConfig){$("loginError").textContent="Primero configura firebase.js siguiendo el README incluido en el proyecto.";return;}
  app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);
  onAuthStateChanged(auth,async user=>{
    currentUser=user;
    $("loginView").classList.toggle("hidden",!!user);
    $("appView").classList.toggle("hidden",!user);
    if(user){try{await loadAll();showView("dashboard");}catch(e){toast("No se pudieron cargar los datos: "+e.message);}}
  });
}
async function loadAll(){
  const [a,s,st]=await Promise.all([
    getDocs(query(ownerCol("appointments"),orderBy("date","asc"))),
    getDocs(ownerCol("services")),
    getDoc(ownerDoc("settings","main"))
  ]);
  appointments=a.docs.map(d=>({id:d.id,...d.data()}));
  services=s.docs.map(d=>({id:d.id,...d.data()}));
  if(!services.length){for(const item of defaultServices){await addDoc(ownerCol("services"),item);}const fresh=await getDocs(ownerCol("services"));services=fresh.docs.map(d=>({id:d.id,...d.data()}));}
  if(st.exists())settings={...settings,...st.data()};
  renderAll();
}
function renderAll(){renderDashboard();renderCalendar();renderDay();renderClients();renderServices();fillServiceSelect();loadSettingsForm();$("todayLabel").textContent=new Date().toLocaleDateString("es-DO",{weekday:"short",day:"numeric",month:"short"});}
function showView(name){
  document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));
  $(`${name}View`).classList.remove("hidden");
  document.querySelectorAll(".nav-link[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
  $("pageTitle").textContent=({dashboard:"Panel principal",agenda:"Agenda de citas",clients:"Directorio de clientas",services:"Servicios",settings:"Configuración"})[name];
  if(name==="agenda"){renderCalendar();renderDay();}
}
function statusBadge(status){return `<span class="status ${status.toLowerCase()}">${escapeHTML(status)}</span>`;}
function appointmentRows(items){
  if(!items.length)return `<div class="empty">No hay citas para mostrar.</div>`;
  return `<table><thead><tr><th>Hora</th><th>Clienta</th><th>Servicio</th><th>Estado</th><th>Saldo</th><th>Acciones</th></tr></thead><tbody>${items.map(a=>`<tr><td>${timeFmt(a.time)}</td><td><b>${escapeHTML(a.clientName)}</b><br><small class="muted">${escapeHTML(a.phone||"Sin teléfono")}</small></td><td>${escapeHTML(a.serviceName)}</td><td>${statusBadge(a.status)}</td><td>${money(Math.max(0,Number(a.price)-Number(a.deposit)))}</td><td><div class="row-actions"><button class="mini-btn" data-edit="${a.id}">Editar</button><button class="mini-btn" data-delete="${a.id}">Eliminar</button></div></td></tr>`).join("")}</tbody></table>`;
}
function renderDashboard(){
  const monthKey=`${currentMonth.getFullYear()}-${String(currentMonth.getMonth()+1).padStart(2,"0")}`;
  const month=appointments.filter(a=>a.date.startsWith(monthKey)&&a.status!=="Cancelada");
  const today=appointments.filter(a=>a.date===todayISO()&&a.status!=="Cancelada");
  $("statMonth").textContent=month.length;$("statToday").textContent=today.length;
  $("statPending").textContent=month.filter(a=>a.status==="Pendiente").length;
  $("statIncome").textContent=money(month.reduce((sum,a)=>sum+Number(a.deposit||0)+(a.status==="Completada"?Math.max(0,Number(a.price)-Number(a.deposit||0)):0),0));
  const next=appointments.filter(a=>a.date>=todayISO()&&a.status!=="Cancelada").sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,6);
  $("upcomingList").innerHTML=next.length?`<table><thead><tr><th>Fecha</th><th>Hora</th><th>Clienta</th><th>Servicio</th><th>Estado</th></tr></thead><tbody>${next.map(a=>`<tr><td>${dateFmt(a.date)}</td><td>${timeFmt(a.time)}</td><td>${escapeHTML(a.clientName)}</td><td>${escapeHTML(a.serviceName)}</td><td>${statusBadge(a.status)}</td></tr>`).join("")}</tbody></table>`:`<div class="empty">Todavía no hay próximas citas. Registra tu primera reserva.</div>`;
}
function renderCalendar(){
  $("monthLabel").textContent=currentMonth.toLocaleDateString("es-DO",{month:"long",year:"numeric"});
  const year=currentMonth.getFullYear(),month=currentMonth.getMonth(),first=new Date(year,month,1).getDay(),days=new Date(year,month+1,0).getDate(),prevDays=new Date(year,month,0).getDate();
  let html="";
  for(let i=0;i<42;i++){
    let day,other=false,date;
    if(i<first){day=prevDays-first+i+1;date=new Date(year,month-1,day);other=true;}
    else if(i>=first+days){day=i-first-days+1;date=new Date(year,month+1,day);other=true;}
    else{day=i-first+1;date=new Date(year,month,day);}
    const iso=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
    const count=appointments.filter(a=>a.date===iso&&a.status!=="Cancelada").length;
    html+=`<button class="day-cell ${other?"other":""} ${iso===selectedDate?"selected":""} ${iso===todayISO()?"today":""}" data-date="${iso}"><span class="day-number">${day}</span>${count?`<span class="day-count"><i class="day-dot"></i>${count} cita${count===1?"":"s"}</span>`:""}</button>`;
  }
  $("calendarGrid").innerHTML=html;
}
function renderDay(){
  $("selectedDateLabel").textContent=dateFmt(selectedDate);
  const q=($("agendaSearch").value||"").toLowerCase();
  const list=appointments.filter(a=>a.date===selectedDate&&a.clientName.toLowerCase().includes(q)).sort((a,b)=>a.time.localeCompare(b.time));
  $("dayAppointments").innerHTML=appointmentRows(list);
}
function renderClients(){
  const q=($("clientSearch").value||"").toLowerCase();
  const map=new Map();
  appointments.forEach(a=>{const key=(a.phone||a.clientName).toLowerCase();if(!map.has(key))map.set(key,{name:a.clientName,phone:a.phone||"",count:0,last:a.date});const c=map.get(key);c.count++;if(a.date>c.last)c.last=a.date;});
  const list=[...map.values()].filter(c=>(c.name+" "+c.phone).toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name));
  $("clientsList").innerHTML=list.length?`<table><thead><tr><th>Clienta</th><th>Teléfono</th><th>Citas registradas</th><th>Última cita</th></tr></thead><tbody>${list.map(c=>`<tr><td><b>${escapeHTML(c.name)}</b></td><td>${escapeHTML(c.phone||"—")}</td><td>${c.count}</td><td>${dateFmt(c.last)}</td></tr>`).join("")}</tbody></table>`:`<div class="empty">No hay clientas registradas todavía.</div>`;
}
function renderServices(){
  $("servicesList").innerHTML=services.length?services.map(s=>`<article class="service-card"><h4>${escapeHTML(s.name)}</h4><strong>${money(s.price)}</strong><p>Duración aproximada: ${s.duration} minutos</p><div class="service-actions"><button class="mini-btn" data-service-edit="${s.id}">Editar</button><button class="mini-btn" data-service-delete="${s.id}">Eliminar</button></div></article>`).join(""):`<div class="empty">No hay servicios. Agrega el primero.</div>`;
}
function fillServiceSelect(){
  $("appointmentService").innerHTML=services.map(s=>`<option value="${s.id}">${escapeHTML(s.name)}</option>`).join("");
}
function loadSettingsForm(){
  $("openTime").value=settings.openTime;$("closeTime").value=settings.closeTime;$("slotInterval").value=String(settings.slotInterval);$("currency").value=settings.currency;
  document.querySelectorAll('input[name="workday"]').forEach(el=>el.checked=settings.workdays.includes(Number(el.value)));
}
function openAppointment(id=null,date=selectedDate){
  $("appointmentForm").reset();$("appointmentId").value=id||"";$("appointmentError").textContent="";
  fillServiceSelect();
  $("appointmentDate").value=date;$("appointmentStatus").value="Pendiente";$("appointmentDuration").value=60;
  if(id){const a=appointments.find(x=>x.id===id);if(!a)return;$("appointmentModalTitle").textContent="Editar cita";$("clientName").value=a.clientName;$("clientPhone").value=a.phone||"";$("appointmentDate").value=a.date;$("appointmentTime").value=a.time;$("appointmentService").value=a.serviceId||"";$("appointmentDuration").value=a.duration;$("appointmentPrice").value=a.price;$("appointmentDeposit").value=a.deposit||0;$("appointmentStatus").value=a.status;$("appointmentNotes").value=a.notes||"";}
  else{$("appointmentModalTitle").textContent="Nueva cita";const s=services[0];if(s){$("appointmentService").value=s.id;$("appointmentDuration").value=s.duration;$("appointmentPrice").value=s.price;}}
  $("appointmentDialog").showModal();
}
async function saveAppointment(e){
  e.preventDefault();showError("appointmentError","");
  const id=$("appointmentId").value,service=services.find(s=>s.id===$("appointmentService").value);
  const data={clientName:$("clientName").value.trim(),phone:$("clientPhone").value.trim(),date:$("appointmentDate").value,time:$("appointmentTime").value,serviceId:service?.id||"",serviceName:service?.name||"Servicio personalizado",duration:Number($("appointmentDuration").value),price:Number($("appointmentPrice").value),deposit:Number($("appointmentDeposit").value||0),status:$("appointmentStatus").value,notes:$("appointmentNotes").value.trim(),updatedAt:serverTimestamp()};
  try{
    validateAppointment(data);
    const ref=id?ownerDoc("appointments",id):doc(ownerCol("appointments"));
    await runTransaction(db,async tx=>{
      let old=null;
      if(id){const snap=await tx.get(ref);if(!snap.exists())throw Error("La cita ya no existe.");old=snap.data();}
      const newIds=data.status==="Cancelada"?[]:slotIds(data.date,data.time,data.duration);
      const oldIds=old&&old.status!=="Cancelada"?slotIds(old.date,old.time,old.duration):[];
      const allIds=[...new Set([...newIds,...oldIds])];
      const snaps=await Promise.all(allIds.map(k=>tx.get(ownerDoc("locks",k))));
      const lockMap=new Map(allIds.map((k,i)=>[k,snaps[i]]));
      for(const key of newIds){const snap=lockMap.get(key);if(snap.exists()&&snap.data().appointmentId!==ref.id)throw Error("Ese horario ya está ocupado. Elige otra hora.");}
      for(const key of oldIds){const snap=lockMap.get(key);if(snap.exists()&&snap.data().appointmentId===ref.id)tx.delete(ownerDoc("locks",key));}
      for(const key of newIds)tx.set(ownerDoc("locks",key),{appointmentId:ref.id,date:data.date,createdAt:serverTimestamp()});
      tx.set(ref,{...data,createdAt:old?.createdAt||serverTimestamp()});
    });
    $("appointmentDialog").close();await loadAll();toast(id?"Cita actualizada.":"Cita guardada correctamente.");
  }catch(err){showError("appointmentError",err.message||"No se pudo guardar la cita.");}
}
async function removeAppointment(id){
  const a=appointments.find(x=>x.id===id);if(!a||!confirm(`¿Eliminar la cita de ${a.clientName}? Esta acción no se puede deshacer.`))return;
  try{await runTransaction(db,async tx=>{const ref=ownerDoc("appointments",id),snap=await tx.get(ref);if(!snap.exists())return;const old=snap.data();const ids=old.status==="Cancelada"?[]:slotIds(old.date,old.time,old.duration);const lockSnaps=await Promise.all(ids.map(k=>tx.get(ownerDoc("locks",k))));ids.forEach((k,i)=>{if(lockSnaps[i].exists()&&lockSnaps[i].data().appointmentId===id)tx.delete(ownerDoc("locks",k));});tx.delete(ref);});await loadAll();toast("Cita eliminada.");}catch(e){toast("Error al eliminar: "+e.message);}
}
function openService(id=null){
  $("serviceForm").reset();$("serviceId").value=id||"";$("serviceError").textContent="";
  const s=services.find(x=>x.id===id);$("serviceModalTitle").textContent=s?"Editar servicio":"Agregar servicio";
  if(s){$("serviceName").value=s.name;$("servicePrice").value=s.price;$("serviceDuration").value=s.duration;}
  $("serviceDialog").showModal();
}
async function saveService(e){
  e.preventDefault();const id=$("serviceId").value,data={name:$("serviceName").value.trim(),price:Number($("servicePrice").value),duration:Number($("serviceDuration").value)};
  try{if(!data.name||data.duration<15||data.duration%15)throw Error("Revisa el nombre y la duración (múltiplos de 15 minutos).");if(id)await updateDoc(ownerDoc("services",id),data);else await addDoc(ownerCol("services"),data);$("serviceDialog").close();await loadAll();toast("Servicio guardado.");}catch(err){showError("serviceError",err.message);}
}
async function deleteService(id){
  const s=services.find(x=>x.id===id);if(!s||!confirm(`¿Eliminar el servicio "${s.name}"? Las citas anteriores conservarán su información.`))return;
  await deleteDoc(ownerDoc("services",id));await loadAll();toast("Servicio eliminado.");
}
async function saveSettings(e){
  e.preventDefault();const open=$("openTime").value,close=$("closeTime").value;
  if(parseMinutes(close)<=parseMinutes(open)){showError("settingsMessage","La hora de cierre debe ser posterior a la apertura.");return;}
  settings={openTime:open,closeTime:close,slotInterval:Number($("slotInterval").value),currency:$("currency").value,workdays:[...document.querySelectorAll('input[name="workday"]:checked')].map(x=>Number(x.value))};
  try{await setDoc(ownerDoc("settings","main"),settings);$("settingsMessage").textContent="Configuración guardada correctamente.";renderAll();toast("Configuración actualizada.");}catch(e){showError("settingsMessage",e.message);}
}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();showError("loginError","");try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);}catch(err){showError("loginError","No se pudo iniciar sesión. Verifica tu correo y contraseña.");}});
$("logoutBtn").addEventListener("click",()=>signOut(auth));
document.querySelectorAll(".nav-link[data-view]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.goto)));
$("topAddBtn").addEventListener("click",()=>openAppointment());
$("agendaAddBtn").addEventListener("click",()=>openAppointment());
$("selectedAddBtn").addEventListener("click",()=>openAppointment(null,selectedDate));
$("appointmentForm").addEventListener("submit",saveAppointment);
$("serviceForm").addEventListener("submit",saveService);
$("addServiceBtn").addEventListener("click",()=>openService());
$("settingsForm").addEventListener("submit",saveSettings);
$("prevMonth").addEventListener("click",()=>{currentMonth=new Date(currentMonth.getFullYear(),currentMonth.getMonth()-1,1);renderCalendar();});
$("nextMonth").addEventListener("click",()=>{currentMonth=new Date(currentMonth.getFullYear(),currentMonth.getMonth()+1,1);renderCalendar();});
$("agendaSearch").addEventListener("input",renderDay);$("clientSearch").addEventListener("input",renderClients);
$("calendarGrid").addEventListener("click",e=>{const b=e.target.closest("[data-date]");if(!b)return;selectedDate=b.dataset.date;const d=new Date(`${selectedDate}T12:00:00`);currentMonth=new Date(d.getFullYear(),d.getMonth(),1);renderCalendar();renderDay();});
document.body.addEventListener("click",e=>{
  const edit=e.target.closest("[data-edit]");if(edit)openAppointment(edit.dataset.edit);
  const del=e.target.closest("[data-delete]");if(del)removeAppointment(del.dataset.delete);
  const se=e.target.closest("[data-service-edit]");if(se)openService(se.dataset.serviceEdit);
  const sd=e.target.closest("[data-service-delete]");if(sd)deleteService(sd.dataset.serviceDelete);
  const close=e.target.closest("[data-close]");if(close)$(close.dataset.close).close();
});
$("appointmentService").addEventListener("change",()=>{const s=services.find(x=>x.id===$("appointmentService").value);if(s){$("appointmentDuration").value=s.duration;$("appointmentPrice").value=s.price;}});
initFirebase();
