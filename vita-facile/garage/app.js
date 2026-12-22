/* Garage Manager Pro — gestione personale veicoli (auto, moto, scooter…)
   Dati in localStorage. Nessuna dipendenza esterna: funziona offline. */
(function(){
"use strict";

/* ============================ Utilities ============================ */
var LS_KEY = "garageManagerPro.v1";
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,8); }
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
function num(v){ var n=parseFloat(v); return isNaN(n)?0:n; }
function eur(v,dec){ return new Intl.NumberFormat("it-IT",{style:"currency",currency:"EUR",minimumFractionDigits:dec==null?0:dec,maximumFractionDigits:dec==null?0:dec}).format(num(v)); }
function fmtKm(v){ return new Intl.NumberFormat("it-IT").format(Math.round(num(v))) + " km"; }
function todayISO(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function addDaysISO(iso,days){ var d=new Date((iso||todayISO())+"T12:00:00"); d.setDate(d.getDate()+days); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function addYearsISO(iso,years){ var d=new Date((iso||todayISO())+"T12:00:00"); d.setFullYear(d.getFullYear()+years); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function fmtDate(iso){ if(!iso) return "—"; var d=new Date(iso+"T12:00:00"); if(isNaN(d)) return esc(iso); return d.toLocaleDateString("it-IT",{day:"numeric",month:"short",year:"numeric"}); }
function daysUntil(iso){ if(!iso) return null; var a=new Date(todayISO()+"T12:00:00"), b=new Date(iso+"T12:00:00"); return Math.round((b-a)/86400000); }
function monthKey(iso){ return (iso||"").slice(0,7); }
function monthLabel(key){ var d=new Date(key+"-02T12:00:00"); var s=d.toLocaleDateString("it-IT",{month:"short"}).replace(".",""); var y=String(d.getFullYear()).slice(2); return s+" "+y; }
function cap(s){ return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; }

/* ============================ Icons (SVG) ============================ */
var P = {
  grid:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  car:'<path d="M4 16l1.6-5.1A2 2 0 0 1 7.5 9.5h9a2 2 0 0 1 1.9 1.4L20 16"/><path d="M3 16h18v4h-2.6"/><path d="M3 16v4h2.6"/><circle cx="7.5" cy="20" r="1.6"/><circle cx="16.5" cy="20" r="1.6"/><path d="M9.1 20h5.8"/>',
  moto:'<circle cx="5.5" cy="17" r="3"/><circle cx="18.5" cy="17" r="3"/><path d="M5.5 17L9 10h4l2.5 3M13 10l1.5-3.5H17M15.5 13l3 4"/><path d="M9 10l-1.5-2.5H5"/>',
  wrench:'<path d="M14.7 6.3a4.4 4.4 0 0 0-5.9 5.9L3 18l3 3 5.8-5.8a4.4 4.4 0 0 0 5.9-5.9L14 13l-3-3 3.7-3.7z"/>',
  calendar:'<rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><circle cx="12" cy="15" r="2.2"/>',
  fuel:'<path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16"/><path d="M2.5 21h15"/><path d="M15 9l3.2 3.2c.6.6.8 1 .8 1.8V19a2 2 0 0 0 4 0v-4.2c0-.8-.3-1.5-.8-2L19 9.5"/><rect x="6.5" y="6" width="5" height="4" rx="1"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v3"/><path d="M3 7v10a2 2 0 0 0 2 2h16a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14" r="1.3"/>',
  folder:'<path d="M3 5a1 1 0 0 1 1-1h5l2 2.5h9a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/><path d="M2 20h20"/>',
  bell:'<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
  shield:'<path d="M12 3l7 2.6v5.6c0 4.8-3 8.4-7 10-4-1.6-7-5.2-7-10V5.6z"/><path d="M9 12l2 2 4-4.5"/>',
  gauge:'<path d="M5 19a9 9 0 1 1 14 0"/><path d="M12 14l4-4"/><circle cx="12" cy="14" r="1.4"/>',
  file:'<path d="M6 2.5h8L19 8v13.5H6z"/><path d="M14 2.5V8h5"/><path d="M9 13h6M9 17h6"/>',
  edit:'<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4.2 1L5 14.8z"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13.5h9L17.5 7"/><path d="M10 11v5M14 11v5"/>',
  x:'<path d="M5 5l14 14M19 5L5 19"/>',
  check:'<path d="M4 12.5l5 5L20 6.5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  renew:'<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v5h-5"/>',
  alert:'<path d="M12 3.5L22 20H2z"/><path d="M12 10v4.5M12 17.4v.1"/>',
  download:'<path d="M12 3v12M6.5 10.5L12 16l5.5-5.5"/><path d="M4 19h16"/>',
  id:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="8.5" cy="11" r="2.2"/><path d="M5 16.3c.6-1.2 1.8-1.8 3.5-1.8s2.9.6 3.5 1.8M13.5 10h5M13.5 14h5"/>',
  euro:'<circle cx="12" cy="12" r="9"/><path d="M14.5 8.5a3.6 3.6 0 1 0 0 7c-.5 0-1-.1-1.4-.4M8 10.5h6M8 13.5h6"/>'
};
function ico(name,cls){ return '<svg class="'+(cls||"")+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(P[name]||P.file)+"</svg>"; }
function typeIcon(t){ var k=String(t||"").toLowerCase(); if(k.indexOf("moto")>=0||k.indexOf("scooter")>=0) return "moto"; if(k.indexOf("bici")>=0) return "gauge"; return "car"; }

/* ============================ Seed data ============================ */
function seedDB(){
  var off=function(d){ return addDaysISO(todayISO(),d); };
  var v={ id:"v-bravo", nome:"Bravo", marca:"Fiat", modello:"Bravo 2 1.6 Multijet (120 CV) Dualogic", tipo:"Auto", targa:"AB·123CD", anno:2008,
    alimentazione:"Diesel", colore:"grigio", coloreHex:"#64748b", foto:"", cilindrata:1600,
    kmAttuali:255000, kmAcquisto:0, dataAcquisto:off(-1600), prezzoAcquisto:2900, valoreAttuale:500,
    scadAssicurazione:off(198), scadRevisione:off(320), scadBollo:off(95), scadTagliando:off(60),
    prossimoTagliandoKm:268000, intervalloTagliandoKm:20000, note:"" };
  var interventions=[
    {id:uid(),vehicleId:v.id,data:off(-70),km:248500,tipo:"Tagliando",descrizione:"Tagliando completo con cambio olio e filtri",officina:"Officina meccanica",costo:289,note:"Prossimo tagliando a 268.000 km"},
    {id:uid(),vehicleId:v.id,data:off(-165),km:242000,tipo:"Cambio olio",descrizione:"Cambio olio motore e filtro",officina:"Officina meccanica",costo:119,note:""},
    {id:uid(),vehicleId:v.id,data:off(-215),km:239800,tipo:"Freni",descrizione:"Pastiglie e dischi freno anteriori",officina:"Officina meccanica",costo:335,note:""},
    {id:uid(),vehicleId:v.id,data:off(-335),km:238200,tipo:"Revisione",descrizione:"Revisione periodica presso centro autorizzato",officina:"Centro revisioni",costo:79,note:"Esito positivo"}
  ];
  var fuelSeed=[
    [off(-6),254800,49,1.749,"Q8"],[off(-24),254050,47,1.799,"Eni"],[off(-45),253300,50,1.719,"Q8"],
    [off(-68),252550,46,1.829,"Shell"],[off(-95),251800,48,1.779,"Agip"]
  ];
  var fuel=fuelSeed.map(function(r){ return {id:uid(),vehicleId:v.id,data:r[0],km:r[1],litri:r[2],prezzoLitro:r[3],totale:Math.round(r[2]*r[3]*100)/100,stazione:r[4],note:""}; });
  var expenses=[
    {id:uid(),vehicleId:v.id,data:off(-167),categoria:"Assicurazione",descrizione:"Premio polizza RC annuale",importo:645,note:""},
    {id:uid(),vehicleId:v.id,data:off(-270),categoria:"Bollo",descrizione:"Bollo auto annuale",importo:182,note:"Pagamento online"},
    {id:uid(),vehicleId:v.id,data:off(-20),categoria:"Lavaggio",descrizione:"Lavaggio completo",importo:35,note:""},
    {id:uid(),vehicleId:v.id,data:off(-40),categoria:"Pedaggi",descrizione:"Pedaggi autostradali",importo:28,note:""}
  ];
  var patente={ id:"patente", numero:"U1X0000000", dataRilascio:off(-3200), scadenza:off(210), note:"Patente B · rinnovo ogni 10 anni" };
  var documents=[
    {id:uid(),vehicleId:v.id,titolo:"Carta di circolazione — Bravo",tipo:"Libretto",data:off(-1600),scadenza:"",importo:null,note:"",fileName:"",dataUrl:""},
    {id:uid(),vehicleId:v.id,titolo:"Polizza RC Auto",tipo:"Assicurazione",data:off(-167),scadenza:v.scadAssicurazione,importo:645,note:"",fileName:"",dataUrl:""},
    {id:uid(),vehicleId:v.id,titolo:"Fattura tagliando 248.500 km",tipo:"Fattura",data:off(-70),scadenza:"",importo:289,note:"",fileName:"",dataUrl:""}
  ];
  return {vehicles:[v],interventions:interventions,fuel:fuel,expenses:expenses,documents:documents,patente:patente};
}
function normalizeDB(d){
  if(!d || typeof d!=="object") d=seedDB();
  ["vehicles","interventions","fuel","expenses","documents"].forEach(function(k){ if(!Array.isArray(d[k])) d[k]=[]; });
  if(!d.patente || typeof d.patente!=="object") d.patente={numero:"",dataRilascio:"",scadenza:"",note:""};
  ["numero","dataRilascio","scadenza","note"].forEach(function(k){ if(d.patente[k]==null) d.patente[k]=""; });
  return d;
}

/* ============================ State ============================ */
var DB;
try{ var raw=localStorage.getItem(LS_KEY); DB = normalizeDB(raw ? JSON.parse(raw) : seedDB()); }catch(e){ DB = normalizeDB(seedDB()); }
var ui={ view:"dashboard", vehicleId:"", maintQ:"", maintType:"", expQ:"", expCat:"", docQ:"", docType:"", dlFilter:"tutte" };
var confirmCb=null;

function vfTargetOrigin(){
  try{ var o=window.location.origin; return (o && o!=="null") ? o : "*"; }catch(e){ return "*"; }
}
function notifyParent(){
  try{ if(window.parent && window.parent!==window) window.parent.postMessage({type:"vf-garage-data",data:slimGarage(DB)},vfTargetOrigin()); }catch(e){}
}
window.addEventListener("message",function(ev){
  if(ev.source && ev.source!==window.parent) return;
  try{ if(window.location.origin!=="null" && ev.origin!==window.location.origin) return; }catch(e){ return; }
  if(ev.data && ev.data.type==="vf-request-garage") notifyParent();
});
function hasAttachmentsModule(){
  try{ return !!(window.VF && VF.attachments && VF.attachments.available && VF.attachments.available()); }catch(e){ return false; }
}
var garageReadyDone=false, garagePruneTimer=null;
function scheduleGaragePrune(){
  /* Incorporato in VitaFacile: la pulizia è gestita dal parent, che conosce sia i
     riferimenti del Garage sia quelli delle altre sezioni (stesso IndexedDB). */
  if(window.parent && window.parent!==window) return;
  if(!garageReadyDone) return;
  try{
    var A=window.VF&&VF.attachments;
    if(!A||!A.prune||!A.collectIds||!A.available||!A.available()) return;
    clearTimeout(garagePruneTimer);
    garagePruneTimer=setTimeout(function(){
      try{ Promise.resolve(A.prune(A.collectIds(DB,{photo:true}))).catch(function(){}); }catch(e){}
    },600);
  }catch(e){}
}
function slimGarage(g){
  try{ if(hasAttachmentsModule()) return VF.attachments.slimTree(g,{photo:true}); }catch(e){}
  return g;
}
function save(silent){
  try{ localStorage.setItem(LS_KEY,JSON.stringify(slimGarage(DB))); }
  catch(e){ if(!silent) toast("Spazio di archiviazione pieno: esporta un backup e libera spazio.","err"); scheduleGaragePrune(); return false; }
  notifyParent();
  scheduleGaragePrune();
  return true;
}
function adoptAttachment(att){
  try{
    var A=window.VF&&VF.attachments;
    if(att&&att.attId&&A&&A.adopt) return A.adopt(att).then(function(){ return att; },function(){ return att; });
  }catch(e){}
  return Promise.resolve(att);
}
function processGarageFile(file){
  if(!file) return Promise.reject(new Error("Nessun file selezionato."));
  try{
    if(window.parent && window.parent!==window && window.parent.VF && window.parent.VF.files && window.parent.VF.files.processAttachment){
      return Promise.resolve(window.parent.VF.files.processAttachment(file)).then(adoptAttachment);
    }
  }catch(e){}
  var A = window.VF && VF.attachments;
  if(A && A.putDataUrl){
    var isImg = /^image\//i.test(file.type||"") || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name||"");
    if(isImg){
      return A.compressImageFile(file).then(function(img){
        return A.putDataUrl(img.dataUrl,{fileName:img.fileName,fileType:img.fileType,size:img.size}).then(function(st){
          return {attId:st.attId||"",fileName:img.fileName,fileType:img.fileType,dataUrl:img.dataUrl,size:img.size};
        });
      });
    }
    if((file.size||0) > 15*1024*1024) return Promise.reject(new Error("File troppo grande (max 15 MB)."));
    var mime = file.type || (/\.pdf$/i.test(file.name||"") ? "application/pdf" : "application/octet-stream");
    return A.readAsDataURL(file).then(function(d){
      return A.putDataUrl(d,{fileName:file.name||"allegato",fileType:mime,size:file.size}).then(function(st){
        return {attId:st.attId||"",fileName:file.name||"allegato",fileType:mime,dataUrl:d,size:file.size};
      });
    });
  }
  return new Promise(function(resolve,reject){
    var r=new FileReader();
    r.onload=function(){ resolve({attId:"",fileName:file.name||"allegato",fileType:file.type||"application/octet-stream",dataUrl:String(r.result||""),size:file.size}); };
    r.onerror=function(){ reject(new Error("Impossibile leggere il file allegato.")); };
    r.readAsDataURL(file);
  });
}
var garageReady = (function(){
  var A = window.VF && VF.attachments;
  if(!A || !A.init) return Promise.resolve();
  return A.init().then(function(){
    if(!A.available()) return;
    return A.hydrateTree(DB,{photo:true}).then(function(){
      try{ localStorage.setItem(LS_KEY,JSON.stringify(A.slimTree(DB,{photo:true}))); }catch(e){}
    });
  }).catch(function(){});
})();
garageReady.then(function(){ garageReadyDone=true; save(true); });

function vehicleById(id){ for(var i=0;i<DB.vehicles.length;i++) if(DB.vehicles[i].id===id) return DB.vehicles[i]; return null; }
function primaryVehicle(){ return DB.vehicles[0]||null; }
function scopedVehicles(){ var pv=primaryVehicle(); return pv?[pv]:[]; }
function scopeLabel(){ var v=primaryVehicle(); return v ? (v.marca+" "+v.modello) : "Nessun veicolo"; }

/* ============================ Aggregates ============================ */
function spendEvents(vid){
  var ev=[];
  DB.interventions.forEach(function(x){ if(!vid||x.vehicleId===vid) ev.push({id:x.id,source:"intervento",vehicleId:x.vehicleId,date:x.data,category:"Manutenzione",label:x.descrizione,sub:x.tipo+" · "+(x.officina||"—"),amount:num(x.costo)}); });
  DB.fuel.forEach(function(x){ if(!vid||x.vehicleId===vid) ev.push({id:x.id,source:"rifornimento",vehicleId:x.vehicleId,date:x.data,category:"Carburante",label:"Rifornimento "+x.litri+" litri",sub:(x.stazione||"—")+" · "+x.prezzoLitro+" €/l",amount:num(x.totale)}); });
  DB.expenses.forEach(function(x){ if(!vid||x.vehicleId===vid) ev.push({id:x.id,source:"spesa",vehicleId:x.vehicleId,date:x.data,category:x.categoria||"Altro",label:x.descrizione,sub:x.categoria,amount:num(x.importo)}); });
  return ev;
}
function totalSpend(vid){ return spendEvents(vid).reduce(function(s,e){return s+e.amount;},0); }
function spendByCategory(vid){
  var m={}; spendEvents(vid).forEach(function(e){ m[e.category]=(m[e.category]||0)+e.amount; });
  return Object.keys(m).map(function(k){ return {label:k,value:m[k]}; }).sort(function(a,b){return b.value-a.value;});
}
function last6Months(vid){
  var keys=[], d=new Date(todayISO()+"T12:00:00");
  for(var i=5;i>=0;i--){ var t=new Date(d.getFullYear(),d.getMonth()-i,1); keys.push(t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")); }
  var sums={}; keys.forEach(function(k){sums[k]=0;});
  spendEvents(vid).forEach(function(e){ var k=monthKey(e.date); if(sums.hasOwnProperty(k)) sums[k]+=e.amount; });
  return keys.map(function(k){ return {label:monthLabel(k),value:Math.round(sums[k])}; });
}
function fuelComputed(vid){
  var rows=DB.fuel.filter(function(f){ return !vid||f.vehicleId===vid; }).slice().sort(function(a,b){ return a.data<b.data?-1:a.data>b.data?1:(num(a.km)-num(b.km)); });
  var prevByV={}, out=[];
  rows.forEach(function(f){
    var prev=prevByV[f.vehicleId], cons=null, delta=0;
    if(prev && num(f.km)>num(prev.km)){ delta=num(f.km)-num(prev.km); if(num(f.litri)>0) cons=num(f.litri)/delta*100; }
    out.push({f:f,cons:cons,delta:delta});
    prevByV[f.vehicleId]=f;
  });
  return out;
}
function avgConsumption(vid){
  var c=fuelComputed(vid), d=0,l=0;
  c.forEach(function(r){ if(r.cons!=null){ d+=r.delta; l+=num(r.f.litri); } });
  return d>0 ? l/d*100 : null;
}
function kmDriven(v){ var from=num(v.kmAcquisto); if(from>0 && from<num(v.kmAttuali)) return num(v.kmAttuali)-from; return num(v.kmAttuali); }
function costPerKm(v){ var d=kmDriven(v); return d>0 ? totalSpend(v.id)/d : null; }
function depreciation(v){ var p=num(v.prezzoAcquisto), a=num(v.valoreAttuale); if(p<=0) return null; return {amount:p-a,pct:(p-a)/p*100}; }

/* ============================ Deadlines ============================ */
var DL_DEFS=[
  {key:"assicurazione",label:"Assicurazione RC",field:"scadAssicurazione",icon:"shield"},
  {key:"revisione",label:"Revisione",field:"scadRevisione",icon:"check"},
  {key:"bollo",label:"Bollo / tassa di circolazione",field:"scadBollo",icon:"euro"},
  {key:"tagliando",label:"Tagliando",field:"scadTagliando",icon:"wrench"}
];
function dlStatus(days){
  if(days==null) return {k:"none",label:"Non impostata",pill:"pill-neutral"};
  if(days<0) return {k:"scaduto",label:"Scaduto",pill:"pill-expired"};
  if(days<=15) return {k:"critico",label:"Urgente",pill:"pill-urgent"};
  if(days<=30) return {k:"attenzione",label:"In scadenza",pill:"pill-warn"};
  if(days<=60) return {k:"prossimo",label:"Prossimo",pill:"pill-neutral"};
  return {k:"ok",label:"In regola",pill:"pill-ok"};
}
function deadlineItems(vid){
  var items=[];
  scopedVehicles().forEach(function(v){
    if(vid && v.id!==vid) return;
    DL_DEFS.forEach(function(def){
      var date=v[def.field]; if(!date) return;
      var days=daysUntil(date);
      items.push({kind:"deadline",vId:v.id,key:def.key,label:def.label,icon:def.icon,date:date,days:days,status:dlStatus(days),vehicle:v});
    });
  });
  return items.sort(function(a,b){ return a.days-b.days; });
}
function documentDeadlineItems(){
  var items=[];
  DB.documents.forEach(function(doc){
    if(ui.vehicleId && doc.vehicleId!==ui.vehicleId) return;
    if(!doc.scadenza) return;
    var v=vehicleById(doc.vehicleId); if(!v) return;
    var days=daysUntil(doc.scadenza);
    items.push({kind:"document",docId:doc.id,vId:v.id,label:"Documento: "+doc.titolo,icon:"file",date:doc.scadenza,days:days,status:dlStatus(days),vehicle:v});
  });
  return items;
}
function patenteItem(){
  var p=DB.patente||{};
  if(!p.scadenza) return null;
  var days=daysUntil(p.scadenza);
  return {kind:"patente",key:"patente",label:"Scadenza patente",icon:"id",date:p.scadenza,days:days,status:dlStatus(days),vehicle:null,patente:p};
}
function patenteItems(){ var it=patenteItem(); return it?[it]:[]; }
function allAlertItems(){
  var items=deadlineItems().concat(documentDeadlineItems()).concat(patenteItems());
  return items.filter(function(i){ return i.days<=30; }).sort(function(a,b){return a.days-b.days;});
}
function tagliandoInfo(v){
  var nextKm=num(v.prossimoTagliandoKm), interval=num(v.intervalloTagliandoKm)||15000;
  if(nextKm<=0) return null;
  var remaining=nextKm-num(v.kmAttuali);
  var pct=Math.max(0,Math.min(100,(1-remaining/interval)*100));
  var cls = remaining<=0 ? "p-red" : remaining<=1500 ? "p-orange" : remaining<=4000 ? "p-yellow" : "p-green";
  return {nextKm:nextKm,remaining:remaining,pct:Math.round(pct),cls:cls,interval:interval};
}

/* ============================ Toast / Modal ============================ */
function toast(msg,type){
  var root=document.getElementById("toastRoot"), el=document.createElement("div");
  el.className="toast"+(type?" "+type:""); el.textContent=msg; root.appendChild(el);
  setTimeout(function(){ el.style.opacity="0"; el.style.transition="opacity .3s"; setTimeout(function(){el.remove();},320); },4200);
}
function openModal(title,sub,bodyHTML,footHTML){
  document.getElementById("modalRoot").innerHTML =
   '<div class="modal-overlay" onclick="if(event.target===this)closeModal()"><div class="modal" role="dialog" aria-modal="true" aria-label="'+esc(title)+'">'+
   '<div class="modal-head"><div><h2>'+esc(title)+"</h2>"+(sub?'<p>'+esc(sub)+"</p>":"")+'</div>'+
   '<button type="button" class="icon-btn" onclick="closeModal()" aria-label="Chiudi">'+ico("x")+"</button></div>"+
   bodyHTML+(footHTML||"")+"</div></div>";
  var f=document.querySelector(".modal input,.modal select,.modal textarea"); if(f) setTimeout(function(){f.focus();},30);
}
function closeModal(){ document.getElementById("modalRoot").innerHTML=""; }
window.closeModal=closeModal;
function confirmModal(message,cb,label){
  confirmCb=cb;
  openModal("Conferma azione","",'<div class="modal-body"><p style="font-size:14.5px;line-height:1.65;color:var(--muted)">'+esc(message)+"</p></div>",
   '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button>'+
   '<button type="button" class="btn btn-danger" onclick="doConfirm()">'+esc(label||"Conferma")+"</button></div>");
}
window.doConfirm=function(){ var cb=confirmCb; confirmCb=null; closeModal(); if(cb) cb(); };

function vehicleOptions(selId,allowAll){
  var pv=primaryVehicle();
  if(!pv) return '<option value="">Nessun veicolo</option>';
  return '<option value="'+pv.id+'" selected>'+esc(pv.marca+" "+pv.modello+" · "+pv.targa)+"</option>";
}
function field(label,name,value,type,opts,extra){
  opts=opts||{}; extra=extra||"";
  var id="f-"+name;
  var input;
  if(opts.textarea){ input='<textarea class="input" id="'+id+'" name="'+name+'" rows="3" placeholder="'+esc(opts.hint||"")+'">'+esc(value||"")+"</textarea>"; }
  else if(opts.select){ input='<select class="input" id="'+id+'" name="'+name+'">'+opts.select+"</select>"; }
  else{ input='<input class="input" id="'+id+'" name="'+name+'" type="'+(type||"text")+'" value="'+esc(value==null?"":value)+'" '+(opts.step?'step="'+opts.step+'"':"")+(opts.min!=null?'min="'+opts.min+'"':"")+(opts.required?" required":"")+(opts.oninput?' oninput="'+opts.oninput+'"':"")+(opts.placeholder?' placeholder="'+esc(opts.placeholder)+'"':"")+(opts.max?' maxlength="'+opts.max+'"':"")+">"; }
  return '<div class="field'+(opts.full?" full":"")+'"><label for="'+id+'">'+label+(opts.hint?' <span class="hint">'+esc(opts.hint)+"</span>":"")+"</label>"+input+extra+"</div>";
}
function selectOpts(list,sel){ return list.map(function(o){ return '<option value="'+esc(o)+'"'+(sel===o?" selected":"")+">"+esc(o)+"</option>"; }).join(""); }

/* ============================ Vehicle form ============================ */
var TIPI=["Auto","Moto","Scooter","Furgone / Van","Bicicletta / E-bike","Altro"];
var ALIMENTAZIONI=["Benzina","Diesel","GPL","Metano","Ibrido","Elettrico","Altro"];
var COLORI=["#dc2626","#2563eb","#059669","#f59e0b","#111827","#e5e7eb","#7c3aed","#0f766e","#be185d","#92400e"];
window.setColor=function(hex,el){
  var inp=document.getElementById("f-coloreHex"); if(inp) inp.value=hex;
  document.querySelectorAll(".swatch").forEach(function(s){ s.classList.remove("sel"); });
  if(el) el.classList.add("sel");
};
function openVehicleForm(id){
  var v=id?vehicleById(id):{tipo:"Auto",alimentazione:"Benzina",coloreHex:"#dc2626",intervalloTagliandoKm:15000,kmAttuali:0};
  if(!v){ toast("Veicolo non trovato.","err"); return; }
  var sw=COLORI.map(function(c){ return '<button type="button" class="swatch'+(v.coloreHex===c?" sel":"")+'" style="background:'+c+'" onclick="setColor(\''+c+'\',this)" aria-label="Colore '+c+'"></button>'; }).join("");
  var body = buildVehicleForm(v,id,sw);
  openModal(id?"Modifica veicolo":"Nuovo veicolo","Dati anagrafici, valore e scadenze di assicurazione, revisione, bollo e tagliando.",body,
    '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button><button type="submit" form="vehicleForm" class="btn btn-primary">'+(id?"Salva modifiche":"Aggiungi al garage")+"</button></div>");
}
function buildVehicleForm(v,id,sw){
  return '<form id="vehicleForm" onsubmit="return saveVehicle(event,\''+(id||"")+'\')"><div class="modal-body"><div class="form-grid">'+
   '<div class="form-section">Identificazione</div>'+
   field("Nome *","nome",v.nome,"text",{required:true,placeholder:"Es. Stelvio, Monster, Vespa"})+
   field("Targa","targa",v.targa,"text",{placeholder:"AB·123CD",max:12})+
   field("Marca *","marca",v.marca,"text",{required:true,placeholder:"Es. Alfa Romeo"})+
   field("Modello *","modello",v.modello,"text",{required:true,placeholder:"Es. Stelvio 2.0 Turbo"})+
   field("Tipo","tipo",v.tipo,"text",{select:selectOpts(TIPI,v.tipo||"Auto")})+
   field("Alimentazione","alimentazione",v.alimentazione,"text",{select:selectOpts(ALIMENTAZIONI,v.alimentazione||"Benzina")})+
   field("Anno immatricolazione","anno",v.anno,"number",{min:1950,placeholder:"2022"})+
   field("Cilindrata (cc)","cilindrata",v.cilindrata,"number",{min:0,placeholder:"1995"})+
   '<div class="field full"><label>Colore</label><div class="color-row">'+sw+'<input type="color" id="f-coloreHex" name="coloreHex" value="'+esc(v.coloreHex||"#dc2626")+'" aria-label="Colore personalizzato"></div></div>'+
   field("Nome colore","colore",v.colore,"text",{placeholder:"Es. Rosso Alfa"})+
   field("Data acquisto","dataAcquisto",v.dataAcquisto,"date",{})+
   '<div class="form-section">Foto del veicolo</div>'+
   field("URL foto","foto",(v.foto&&!/^data:/i.test(v.foto))?v.foto:"","text",{full:true,placeholder:"https://… (lascia vuoto: per la Fiat Bravo viene usata la foto grigia predefinita)"})+
   '<div class="field full"><label>Carica una foto <span class="hint">(la tua auto/moto: immagine ottimizzata e salvata sul dispositivo)</span></label><input class="input" type="file" id="f-fotoFile" name="fotoFile" accept="image/*"></div>'+
   (vehiclePhoto(v)?'<div class="field full"><label>Foto attuale</label><img src="'+esc(vehiclePhoto(v))+'" alt="" style="width:100%;max-height:190px;object-fit:cover;border-radius:12px;border:1px solid var(--line2)"><label class="check-row" style="margin-top:8px"><input type="checkbox" name="rimuoviFoto" value="1"><span>Rimuovi la foto personalizzata (torna all’immagine predefinita, se prevista)</span></label></div>':"")+
   '<div class="form-section">Chilometri e valore</div>'+
   field("Km attuali *","kmAttuali",v.kmAttuali,"number",{required:true,min:0,step:1})+
   field("Km all’acquisto","kmAcquisto",v.kmAcquisto,"number",{min:0,step:1,hint:"per costo/km"})+
   field("Prezzo di acquisto (€)","prezzoAcquisto",v.prezzoAcquisto,"number",{min:0,step:"0.01"})+
   field("Valore attuale (€)","valoreAttuale",v.valoreAttuale,"number",{min:0,step:"0.01",hint:"aggiornalo per monitorare il deprezzamento"})+
   '<div class="form-section">Scadenze e manutenzione programmata</div>'+
   field("Scadenza assicurazione RC","scadAssicurazione",v.scadAssicurazione,"date",{})+
   field("Scadenza revisione","scadRevisione",v.scadRevisione,"date",{})+
   field("Scadenza bollo / tassa circolazione","scadBollo",v.scadBollo,"date",{})+
   field("Prossimo tagliando (data)","scadTagliando",v.scadTagliando,"date",{})+
   field("Prossimo tagliando a (km)","prossimoTagliandoKm",v.prossimoTagliandoKm,"number",{min:0,step:1})+
   field("Intervallo tagliando (km)","intervalloTagliandoKm",v.intervalloTagliandoKm,"number",{min:0,step:1,hint:"es. 15000 auto, 12000 moto"})+
   field("Note","note",v.note,"text",{textarea:true,full:true,hint:"",placeholder:"Note libere: pneumatici, accessori, officina di fiducia…"})+
   "</div></div></form>";
}
window.saveVehicle=function(ev,id){
  ev.preventDefault();
  var fd=new FormData(ev.target);
  var data={};
  ["nome","marca","modello","tipo","targa","anno","alimentazione","colore","coloreHex","foto","cilindrata","kmAttuali","kmAcquisto","dataAcquisto","prezzoAcquisto","valoreAttuale","scadAssicurazione","scadRevisione","scadBollo","scadTagliando","prossimoTagliandoKm","intervalloTagliandoKm","note"].forEach(function(k){ data[k]=String(fd.get(k)||"").trim(); });
  ["anno","cilindrata","kmAttuali","kmAcquisto","prezzoAcquisto","valoreAttuale","prossimoTagliandoKm","intervalloTagliandoKm"].forEach(function(k){ data[k]=data[k]===""?0:num(data[k]); });
  var old=id?vehicleById(id):null;
  data.fotoAttId="";
  if(old && typeof old.foto==="string" && /^data:/i.test(old.foto) && !data.foto){
    data.foto=old.foto;
    data.fotoAttId=old.fotoAttId||"";
  }
  if(fd.get("rimuoviFoto")!=null){ data.foto=""; data.fotoAttId=""; }
  var fileInput=document.getElementById("f-fotoFile");
  var file=fileInput&&fileInput.files&&fileInput.files[0]?fileInput.files[0]:null;
  function finish(att){
    if(att && att.dataUrl){ data.foto=att.dataUrl; data.fotoAttId=att.attId||""; }
    if(id){
      var v=vehicleById(id); if(!v) return false;
      Object.keys(data).forEach(function(k){ v[k]=data[k]; });
      toast("Veicolo aggiornato: "+v.marca+" "+v.modello);
    }else{
      data.id=uid(); DB.vehicles.push(data); ui.vehicleId=data.id;
      toast("Veicolo aggiunto al garage: "+data.marca+" "+data.modello);
    }
    save(); closeModal(); render(); return false;
  }
  if(file){
    processGarageFile(file).then(function(att){ finish(att); }).catch(function(err){ toast(err&&err.message?err.message:"Impossibile caricare la foto.","err"); });
    return false;
  }
  return finish(null);
};
window.deleteVehicle=function(id){
  var v=vehicleById(id); if(!v) return;
  var nI=DB.interventions.filter(function(x){return x.vehicleId===id;}).length;
  var nF=DB.fuel.filter(function(x){return x.vehicleId===id;}).length;
  var nE=DB.expenses.filter(function(x){return x.vehicleId===id;}).length;
  var nD=DB.documents.filter(function(x){return x.vehicleId===id;}).length;
  confirmModal("Eliminare "+v.marca+" "+v.modello+" ("+v.targa+")? Verranno eliminati anche "+nI+" interventi, "+nF+" rifornimenti, "+nE+" spese e "+nD+" documenti collegati. L’operazione non è reversibile.",function(){
    DB.vehicles=DB.vehicles.filter(function(x){return x.id!==id;});
    DB.interventions=DB.interventions.filter(function(x){return x.vehicleId!==id;});
    DB.fuel=DB.fuel.filter(function(x){return x.vehicleId!==id;});
    DB.expenses=DB.expenses.filter(function(x){return x.vehicleId!==id;});
    DB.documents=DB.documents.filter(function(x){return x.vehicleId!==id;});
    if(ui.vehicleId===id) ui.vehicleId="";
    save(); render(); toast("Veicolo eliminato.");
  },"Elimina veicolo");
};

/* ============================ Intervention form ============================ */
var INT_TIPI=["Tagliando","Cambio olio","Freni","Pneumatici","Batteria","Revisione","Riparazione","Pulizia / Detailing","Altro"];
function openInterventionForm(id,presetVehicle){
  var x=id?DB.interventions.find(function(i){return i.id===id;}):null;
  if(id&&!x) return;
  var body='<form id="intForm" onsubmit="return saveIntervention(event,\''+(id||"")+'\')"><div class="modal-body"><div class="form-grid">'+
   field("Veicolo *","vehicleId",x?x.vehicleId:(presetVehicle||ui.vehicleId),"text",{select:vehicleOptions(x?x.vehicleId:(presetVehicle||ui.vehicleId),false),required:true})+
   field("Tipo intervento","tipo",x?x.tipo:"Tagliando","text",{select:selectOpts(INT_TIPI,x?x.tipo:"Tagliando")})+
   field("Data *","data",x?x.data:todayISO(),"date",{required:true})+
   field("Km al momento dell’intervento *","km",x?x.km:vehicleKmAttuali(x?x.vehicleId:(presetVehicle||ui.vehicleId)),"number",{required:true,min:0,step:1})+
   field("Descrizione *","descrizione",x?x.descrizione:"","text",{required:true,full:true,placeholder:"Es. Tagliando completo, sostituzione pastiglie freno anteriore…"})+
   field("Officina / centro","officina",x?x.officina:"","text",{placeholder:"Es. Officina Rossi"})+
   field("Costo (€) *","costo",x?x.costo:"","number",{required:true,min:0,step:"0.01"})+
   '<label class="check-row full"><input type="checkbox" name="aggiornaTagliando" id="f-aggiornaTagliando" checked><span><strong>Aggiorna prossimo tagliando</strong> — se è un tagliando, imposta la nuova scadenza a +12 mesi e +intervallo km sul veicolo.</span></label>'+
   field("Note","note",x?x.note:"","text",{textarea:true,full:true,placeholder:"Note, garanzia, prossimi controlli…"})+
   "</div></div></form>";
  openModal(id?"Modifica intervento":"Nuovo intervento","Registra tagliandi, riparazioni e manutenzione con costo e chilometraggio.",body,
   '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button><button type="submit" form="intForm" class="btn btn-primary">'+(id?"Salva modifiche":"Registra intervento")+"</button></div>");
}
function vehicleKmAttuali(vid){ var v=vehicleById(vid); return v?num(v.kmAttuali):0; }
window.saveIntervention=function(ev,id){
  ev.preventDefault(); var fd=new FormData(ev.target);
  var data={vehicleId:String(fd.get("vehicleId")||""),tipo:String(fd.get("tipo")||"Altro"),data:String(fd.get("data")||todayISO()),km:num(fd.get("km")),descrizione:String(fd.get("descrizione")||"").trim(),officina:String(fd.get("officina")||"").trim(),costo:num(fd.get("costo")),note:String(fd.get("note")||"").trim()};
  var upd=fd.get("aggiornaTagliando")!=null;
  var v=vehicleById(data.vehicleId);
  if(v && data.km>num(v.kmAttuali)) v.kmAttuali=data.km;
  if(upd && v && data.tipo==="Tagliando"){
    v.scadTagliando=addYearsISO(data.data,1);
    var iv=num(v.intervalloTagliandoKm)||15000;
    v.prossimoTagliandoKm=data.km+iv;
  }
  if(id){ var x=DB.interventions.find(function(i){return i.id===id;}); if(x) Object.keys(data).forEach(function(k){x[k]=data[k];}); toast("Intervento aggiornato."); }
  else{ data.id=uid(); DB.interventions.unshift(data); toast("Intervento registrato"+(upd&&data.tipo==="Tagliando"?" · prossimo tagliando aggiornato":"")+"."); }
  save(); closeModal(); render(); return false;
};
window.deleteIntervention=function(id){ confirmModal("Eliminare questo intervento? Le spese collegate nelle statistiche verranno ricalcolate.",function(){ DB.interventions=DB.interventions.filter(function(x){return x.id!==id;}); save(); render(); toast("Intervento eliminato."); },"Elimina"); };

/* ============================ Fuel form ============================ */
function openFuelForm(id){
  var x=id?DB.fuel.find(function(i){return i.id===id;}):null; if(id&&!x) return;
  var vid=x?x.vehicleId:ui.vehicleId;
  var body='<form id="fuelForm" onsubmit="return saveFuel(event,\''+(id||"")+'\')"><div class="modal-body"><div class="form-grid">'+
   field("Veicolo *","vehicleId",vid,"text",{select:vehicleOptions(vid,false),required:true})+
   field("Data *","data",x?x.data:todayISO(),"date",{required:true})+
   field("Km al rifornimento *","km",x?x.km:vehicleKmAttuali(vid),"number",{required:true,min:0,step:1})+
   field("Litri *","litri",x?x.litri:"","number",{required:true,min:0,step:"0.01",oninput:"calcFuelTotal()"})+
   field("Prezzo per litro (€) *","prezzoLitro",x?x.prezzoLitro:"","number",{required:true,min:0,step:"0.001",oninput:"calcFuelTotal()"})+
   '<div class="field"><label>Totale calcolato</label><div class="input" id="fuelTotal" style="display:flex;align-items:center;font-weight:800">—</div></div>'+
   field("Distributore / stazione","stazione",x?x.stazione:"","text",{placeholder:"Es. Q8, Eni, Esso…"})+
   field("Note","note",x?x.note:"","text",{textarea:true,placeholder:"Serbatoio pieno, riserva, addebito…"})+
   "</div></div></form>";
  openModal(id?"Modifica rifornimento":"Nuovo rifornimento","Il consumo (l/100 km) viene calcolato automaticamente confrontando i km tra un pieno e l’altro.",body,
   '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button><button type="submit" form="fuelForm" class="btn btn-primary">'+(id?"Salva modifiche":"Salva rifornimento")+"</button></div>");
  setTimeout(window.calcFuelTotal,20);
}
window.calcFuelTotal=function(){
  var l=document.getElementById("f-litri"), p=document.getElementById("f-prezzoLitro"), out=document.getElementById("fuelTotal");
  if(!out) return; var t=num(l&&l.value)*num(p&&p.value); out.textContent=t>0?eur(t,2):"—";
};
window.saveFuel=function(ev,id){
  ev.preventDefault(); var fd=new FormData(ev.target);
  var litri=num(fd.get("litri")), prezzo=num(fd.get("prezzoLitro"));
  var data={vehicleId:String(fd.get("vehicleId")||""),data:String(fd.get("data")||todayISO()),km:num(fd.get("km")),litri:litri,prezzoLitro:prezzo,totale:Math.round(litri*prezzo*100)/100,stazione:String(fd.get("stazione")||"").trim(),note:String(fd.get("note")||"").trim()};
  var v=vehicleById(data.vehicleId); if(v&&data.km>num(v.kmAttuali)) v.kmAttuali=data.km;
  if(id){ var x=DB.fuel.find(function(i){return i.id===id;}); if(x) Object.keys(data).forEach(function(k){x[k]=data[k];}); toast("Rifornimento aggiornato."); }
  else{ data.id=uid(); DB.fuel.unshift(data); toast("Rifornimento registrato: "+eur(data.totale,2)+"."); }
  save(); closeModal(); render(); return false;
};
window.deleteFuel=function(id){ confirmModal("Eliminare questo rifornimento? Il calcolo dei consumi verrà aggiornato.",function(){ DB.fuel=DB.fuel.filter(function(x){return x.id!==id;}); save(); render(); toast("Rifornimento eliminato."); },"Elimina"); };

/* Quick diesel expense: only the amount is required (no km/litres needed) */
window.openQuickDieselForm=function(){
  var pv=primaryVehicle();
  if(!pv){ toast("Prima aggiungi la tua auto.","warn"); openVehicleForm(); return; }
  var body='<form id="quickDieselForm" onsubmit="return saveQuickDiesel(event)"><div class="modal-body"><div class="form-grid">'+
   field("Importo speso (€) *","importo","","number",{required:true,min:0,step:"0.01",placeholder:"Es. 60",full:true})+
   field("Data","data",todayISO(),"date",{})+
   field("Litri (facoltativo)","litri","","number",{min:0,step:"0.01",placeholder:"Se li sai, altrimenti lascia vuoto"})+
   field("Distributore / note (facoltativo)","note","","text",{placeholder:"Es. Q8, Eni Station"})+
   "</div></div></form>";
  openModal("Spesa diesel veloce","Solo l’importo: niente km e niente litri obbligatori. Se indichi anche i litri, la spesa entra nel calcolo dei consumi.",body,
   '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button><button type="submit" form="quickDieselForm" class="btn btn-primary">Salva spesa</button></div>');
  setTimeout(function(){ var el=document.getElementById("f-importo"); if(el) el.focus(); },30);
};
window.saveQuickDiesel=function(ev){
  ev.preventDefault(); var fd=new FormData(ev.target); var pv=primaryVehicle(); if(!pv) return false;
  var importo=num(fd.get("importo"));
  if(importo<=0){ toast("Inserisci l’importo speso.","err"); return false; }
  var data=String(fd.get("data")||todayISO()); var litri=num(fd.get("litri")); var note=String(fd.get("note")||"").trim();
  if(litri>0){
    DB.fuel.unshift({id:uid(),vehicleId:pv.id,data:data,km:num(pv.kmAttuali),litri:litri,prezzoLitro:Math.round(importo/litri*1000)/1000,totale:importo,stazione:note,note:"Spesa diesel veloce"});
    toast("Diesel registrato: "+eur(importo)+" · "+litri+" litri.");
  }else{
    DB.expenses.unshift({id:uid(),vehicleId:pv.id,data:data,categoria:"Diesel",descrizione:"Diesel — spesa veloce",importo:importo,note:note});
    toast("Spesa diesel registrata: "+eur(importo)+".");
  }
  save(); closeModal(); render(); return false;
};

/* ============================ Expense form ============================ */
var EXP_CAT=["Assicurazione","Bollo","Revisione","Manutenzione straordinaria","Pneumatici","Parcheggio","Pedaggi","Diesel","Carburante (buoni)","Lavaggio","Accessori","Multe","Altro"];
function openExpenseForm(id){
  var x=id?DB.expenses.find(function(i){return i.id===id;}):null; if(id&&!x) return;
  var vid=x?x.vehicleId:ui.vehicleId;
  var body='<form id="expForm" onsubmit="return saveExpense(event,\''+(id||"")+'\')"><div class="modal-body"><div class="form-grid">'+
   field("Veicolo *","vehicleId",vid,"text",{select:vehicleOptions(vid,false),required:true})+
   field("Categoria","categoria",x?x.categoria:"Altro","text",{select:selectOpts(EXP_CAT,x?x.categoria:"Altro")})+
   field("Data *","data",x?x.data:todayISO(),"date",{required:true})+
   field("Importo (€) *","importo",x?x.importo:"","number",{required:true,min:0,step:"0.01"})+
   field("Descrizione *","descrizione",x?x.descrizione:"","text",{required:true,full:true,placeholder:"Es. Premio polizza annuale, abbonamento parcheggio…"})+
   field("Note","note",x?x.note:"","text",{textarea:true,full:true,placeholder:"Metodo di pagamento, rata, ecc."})+
   "</div></div></form>";
  openModal(id?"Modifica spesa":"Nuova spesa","Spese manuali (assicurazione, bollo, parcheggio…). Carburante e manutenzione vengono conteggiati automaticamente nelle altre sezioni.",body,
   '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button><button type="submit" form="expForm" class="btn btn-primary">'+(id?"Salva modifiche":"Salva spesa")+"</button></div>");
}
window.saveExpense=function(ev,id){
  ev.preventDefault(); var fd=new FormData(ev.target);
  var data={vehicleId:String(fd.get("vehicleId")||""),categoria:String(fd.get("categoria")||"Altro"),data:String(fd.get("data")||todayISO()),importo:num(fd.get("importo")),descrizione:String(fd.get("descrizione")||"").trim(),note:String(fd.get("note")||"").trim()};
  if(id){ var x=DB.expenses.find(function(i){return i.id===id;}); if(x) Object.keys(data).forEach(function(k){x[k]=data[k];}); toast("Spesa aggiornata."); }
  else{ data.id=uid(); DB.expenses.unshift(data); toast("Spesa registrata: "+eur(data.importo)+"."); }
  save(); closeModal(); render(); return false;
};
window.deleteExpense=function(id){ confirmModal("Eliminare questa spesa?",function(){ DB.expenses=DB.expenses.filter(function(x){return x.id!==id;}); save(); render(); toast("Spesa eliminata."); },"Elimina"); };

/* ============================ Document form ============================ */
var DOC_TIPI=["Libretto","Assicurazione","Fattura","Ricevuta","Garanzia","Manuale","Contratto acquisto","Altro"];
function openDocumentForm(id){
  var x=id?DB.documents.find(function(i){return i.id===id;}):null; if(id&&!x) return;
  var vid=x?x.vehicleId:ui.vehicleId;
  var body='<form id="docForm" enctype="multipart/form-data" onsubmit="return saveDocument(event,\''+(id||"")+'\')"><div class="modal-body"><div class="form-grid">'+
   field("Titolo *","titolo",x?x.titolo:"","text",{required:true,full:true,placeholder:"Es. Polizza RC 2026, Fattura tagliando…"})+
   field("Veicolo *","vehicleId",vid,"text",{select:vehicleOptions(vid,false),required:true})+
   field("Tipo documento","tipo",x?x.tipo:"Altro","text",{select:selectOpts(DOC_TIPI,x?x.tipo:"Altro")})+
   field("Data documento","data",x?x.data:todayISO(),"date",{})+
   field("Scadenza (se prevista)","scadenza",x?x.scadenza:"","date",{hint:"crea un promemoria in Scadenze"})+
   field("Importo (€)","importo",x&&x.importo!=null?x.importo:"","number",{min:0,step:"0.01",placeholder:"Facoltativo"})+
   '<div class="field full"><label>Allega file <span class="hint">(PDF fino a 15 MB o foto: salvato sul dispositivo)</span></label><input class="input" type="file" id="f-fileDoc" name="docFile" accept=".pdf,image/*"></div>'+
   (x&&x.fileName?'<div class="field full"><label>File attuale</label><div class="small mut">'+esc(x.fileName)+(x.dataUrl?' · <span style="color:var(--green)">archiviato</span>':' · solo riferimento (non allegato)')+"</div></div>":"")+
   field("Note","note",x?x.note:"","text",{textarea:true,full:true,placeholder:"Dove si trova l’originale, numero polizza, ecc."})+
   "</div></div></form>";
  openModal(id?"Modifica documento":"Nuovo documento","Archivia libretti, polizze, fatture e garanzie con eventuali scadenze.",body,
   '<div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button><button type="submit" form="docForm" class="btn btn-primary">'+(id?"Salva modifiche":"Archivia documento")+"</button></div>");
}
window.saveDocument=function(ev,id){
  ev.preventDefault(); var form=ev.target, fd=new FormData(form);
  var imp=String(fd.get("importo")||"").trim();
  var data={vehicleId:String(fd.get("vehicleId")||""),titolo:String(fd.get("titolo")||"").trim(),tipo:String(fd.get("tipo")||"Altro"),data:String(fd.get("data")||todayISO()),scadenza:String(fd.get("scadenza")||""),importo:imp===""?null:num(imp),note:String(fd.get("note")||"").trim()};
  var fileInput=document.getElementById("f-fileDoc"); var file=fileInput&&fileInput.files&&fileInput.files[0]?fileInput.files[0]:null;
  function finish(extra){
    if(id){ var x=DB.documents.find(function(i){return i.id===id;}); if(x) Object.keys(data).forEach(function(k){x[k]=data[k];}); if(extra) Object.assign(x,extra); toast("Documento aggiornato."); }
    else{ data.id=uid(); if(extra) Object.assign(data,extra); DB.documents.unshift(data); toast("Documento archiviato."); }
    save(); closeModal(); render(); return false;
  }
  if(file){
    processGarageFile(file).then(function(att){
      finish({fileName:att.fileName,fileType:att.fileType,dataUrl:att.dataUrl,attId:att.attId||""});
    }).catch(function(err){
      toast(err&&err.message?err.message:"Impossibile leggere il file allegato.","err");
    });
    return false;
  }
  return finish(null);
};
window.deleteDocument=function(id){ confirmModal("Eliminare questo documento dall’archivio? Il file originale sul tuo dispositivo non verrà toccato.",function(){ DB.documents=DB.documents.filter(function(x){return x.id!==id;}); save(); render(); toast("Documento eliminato."); },"Elimina"); };

/* ============================ Renew deadlines ============================ */
window.renewDeadline=function(vId,key){
  var v=vehicleById(vId); if(!v) return;
  var def=DL_DEFS.find(function(d){return d.key===key;});
  var cur=v[def.field]; var base=(cur && daysUntil(cur)>0)?cur:todayISO();
  var next=addYearsISO(base,1); var extra="";
  if(key==="tagliando"){ var iv=num(v.intervalloTagliandoKm)||15000; if(num(v.prossimoTagliandoKm)<=num(v.kmAttuali)) extra=" Prossimo tagliando impostato a "+fmtKm(num(v.kmAttuali)+iv)+"."; }
  confirmModal("Rinnovare “"+def.label+"” per "+v.marca+" "+v.modello+"? Nuova scadenza: "+fmtDate(next)+"."+extra,function(){
    v[def.field]=next;
    if(key==="tagliando" && num(v.prossimoTagliandoKm)<=num(v.kmAttuali)) v.prossimoTagliandoKm=num(v.kmAttuali)+(num(v.intervalloTagliandoKm)||15000);
    save(); render(); toast(def.label+" rinnovata fino a "+fmtDate(next)+".");
  },"Rinnova +1 anno");
};
window.renewDocument=function(docId){
  var doc=DB.documents.find(function(d){return d.id===docId;}); if(!doc) return;
  var base=(doc.scadenza&&daysUntil(doc.scadenza)>0)?doc.scadenza:todayISO(); var next=addYearsISO(base,1);
  confirmModal("Estendere la scadenza di “"+doc.titolo+"” a "+fmtDate(next)+"?",function(){ doc.scadenza=next; save(); render(); toast("Scadenza documento aggiornata a "+fmtDate(next)+"."); },"Estendi +1 anno");
};
window.openPatenteForm=function(){
  var p=DB.patente||{};
  var body='<form id="patenteForm" onsubmit="return savePatente(event)"><div class="modal-body"><div class="form-grid">'+
    '<div class="form-section">Patente di guida</div>'+
    field("Numero patente","numero",p.numero,"text",{placeholder:"Es. U1X0000000",max:20})+
    field("Data di rilascio","dataRilascio",p.dataRilascio,"date",{})+
    field("Scadenza patente *","scadenza",p.scadenza,"date",{required:true})+
    field("Note","note",p.note,"textarea",{full:true,placeholder:"Es. Patente B · rinnovo ogni 10 anni"})+
    '</div></div><div class="modal-foot"><button type="button" class="btn btn-ghost" onclick="closeModal()">Annulla</button><button type="submit" class="btn btn-primary">Salva scadenza patente</button></div></form>';
  openModal("Scadenza patente","Imposta numero, data di rilascio e scadenza della patente.",body);
};
window.savePatente=function(ev){
  ev.preventDefault();
  var f=document.getElementById("patenteForm"); if(!f) return false;
  var data={numero:String(f.numero.value||"").trim(),dataRilascio:f.dataRilascio.value,scadenza:f.scadenza.value,note:String(f.note.value||"").trim()};
  if(!data.scadenza){ toast("Inserisci la data di scadenza della patente.","err"); return false; }
  if(!DB.patente) DB.patente={};
  Object.assign(DB.patente,data);
  save(); closeModal(); render(); toast("Scadenza patente salvata: "+fmtDate(data.scadenza)+".");
  return false;
};
window.renewPatente=function(){
  var p=DB.patente||{};
  var base=(p.scadenza&&daysUntil(p.scadenza)>0)?p.scadenza:todayISO(); var next=addYearsISO(base,10);
  confirmModal("Rinnovare la patente? Nuova scadenza: "+fmtDate(next)+" (+10 anni).",function(){
    if(!DB.patente) DB.patente={numero:"",dataRilascio:"",scadenza:"",note:""};
    DB.patente.scadenza=next; save(); render(); toast("Scadenza patente aggiornata a "+fmtDate(next)+".");
  },"Rinnova +10 anni");
};
window.quickVehicleUpdate=function(vId){
  var v=vehicleById(vId); if(!v) return;
  var kmEl=document.getElementById("statKm"), valEl=document.getElementById("statValore");
  if(kmEl&&kmEl.value!=="") v.kmAttuali=num(kmEl.value);
  if(valEl&&valEl.value!=="") v.valoreAttuale=num(valEl.value);
  save(); render(); toast("Km e valore di "+v.marca+" "+v.modello+" aggiornati.");
};
window.selectVehicle=function(id){ ui.vehicleId=(ui.vehicleId===id)?"" : id; render(); };
window.openPrimaryVehicleForm=function(){ var pv=primaryVehicle(); if(pv) openVehicleForm(pv.id); else openVehicleForm(); };
window.goView=function(view){ ui.view=view; render(); document.getElementById("content").focus({preventScroll:true}); };
window.setFilter=function(key,val,inputId){
  ui[key]=val; render();
  if(inputId){ var el=document.getElementById(inputId); if(el){ el.focus(); try{ el.setSelectionRange(el.value.length,el.value.length); }catch(e){} } }
};

/* ============================ Charts ============================ */
var PALETTE=["#f5a524","#2dd4bf","#38bdf8","#fb4d6d","#a78bfa","#34d399","#fb923c","#94a3b8"];
function barsHTML(items,cls,fmt){
  if(!items.length) return '<div class="empty" style="padding:26px"><strong>Nessun dato</strong>Aggiungi registrazioni per vedere il grafico.</div>';
  var max=Math.max.apply(null,items.map(function(i){return i.value;}).concat([1]));
  var cols=items.map(function(i){
    var h=Math.max(3,Math.round(i.value/max*100));
    return '<div class="bar-col"><div class="bar-val">'+esc(fmt?fmt(i.value):i.value)+'</div><div class="bar '+(cls||"")+'" style="height:'+h+'%"></div></div>';
  }).join("");
  var labs=items.map(function(i){ return "<span>"+esc(i.label)+"</span>"; }).join("");
  return '<div class="bars">'+cols+'</div><div class="bar-labels">'+labs+"</div>";
}
function donutHTML(cats){
  var total=cats.reduce(function(s,c){return s+c.value;},0);
  if(total<=0) return '<div class="empty" style="padding:26px"><strong>Nessuna spesa</strong>Le categorie appariranno qui.</div>';
  var acc=0, segs=cats.map(function(c,i){ var from=acc/total*360; acc+=c.value; var to=acc/total*360; return PALETTE[i%PALETTE.length]+" "+from+"deg "+to+"deg"; });
  var legend=cats.map(function(c,i){ return '<div class="legend-row"><span class="legend-dot" style="background:'+PALETTE[i%PALETTE.length]+'"></span><span>'+esc(c.label)+'</span><span class="r">'+eur(c.value)+"</span></div>"; }).join("");
  return '<div class="donut-wrap"><div class="donut" style="background:conic-gradient('+segs.join(",")+')"><div class="donut-center"><strong>'+eur(total)+'</strong><span>totale</span></div></div><div class="legend">'+legend+"</div></div>";
}
function hbarsHTML(cats){
  if(!cats.length) return '<p class="mut small">Nessuna categoria disponibile.</p>';
  var max=cats[0].value||1;
  return cats.map(function(c,i){ return '<div class="hbar-row"><span>'+esc(c.label)+'</span><div class="progress"><div class="'+("p-green")+'" style="width:'+Math.round(c.value/max*100)+'%;background:'+PALETTE[i%PALETTE.length]+'"></div></div><span class="v">'+eur(c.value)+"</span></div>"; }).join("");
}

/* ============================ Shared snippets ============================ */
function daysLabel(days){
  if(days==null) return "—";
  if(days<0) return (-days===1?"1 giorno fa":(-days)+" giorni fa");
  if(days===0) return "Oggi";
  if(days===1) return "Domani";
  return days+" giorni";
}
function deadlineRow(it,showActions){
  var v=it.vehicle, st=it.status;
  var action="";
  if(showActions){
    if(it.kind==="deadline") action='<button type="button" class="btn btn-teal btn-sm" onclick="renewDeadline(\''+v.id+'\',\''+it.key+'\')">'+ico("renew")+" Rinnova</button>";
    else if(it.kind==="patente") action='<button type="button" class="btn btn-ghost btn-sm" onclick="openPatenteForm()">'+ico("edit")+' Modifica</button> <button type="button" class="btn btn-teal btn-sm" onclick="renewPatente()">'+ico("renew")+" Rinnova</button>";
    else action='<button type="button" class="btn btn-teal btn-sm" onclick="renewDocument(\''+it.docId+'\')">'+ico("renew")+" Estendi</button>";
  }
  var sub = it.kind==="patente"
    ? "Patente"+(it.patente&&it.patente.numero?" n. "+esc(it.patente.numero):"")+" · "+fmtDate(it.date)
    : esc(v.marca+" "+v.modello)+' · <span class="plate">'+esc(v.targa||"—")+"</span> · "+fmtDate(it.date);
  return '<div class="deadline-row"><div class="dl-ico '+st.k+'">'+ico(it.icon)+'</div><div class="dl-main"><strong>'+esc(it.label)+'</strong><span>'+sub+'</span></div><div class="dl-right"><div class="dl-days" style="color:'+(st.k==="scaduto"?"var(--red)":st.k==="critico"?"var(--orange)":st.k==="attenzione"?"var(--yellow)":"var(--green)")+'">'+daysLabel(it.days)+'</div><span class="pill '+st.pill+' mt8">'+st.label+"</span>"+(action?' <div class="mt8">'+action+"</div>":"")+"</div></div>";
}
function alertItem(it){
  var cls=it.status.k==="scaduto"?"scaduto":it.status.k==="critico"?"critico":"warning";
  var agoTxt=it.days===-1?"da 1 giorno":"da "+(-it.days)+" giorni";
  var txt;
  if(it.vehicle){
    txt=it.days<0 ? "<strong>"+esc(it.label)+"</strong> di "+esc(it.vehicle.marca+" "+it.vehicle.modello)+" è <strong>scaduto</strong> "+agoTxt+" ("+fmtDate(it.date)+")."
      : "<strong>"+esc(it.label)+"</strong> di "+esc(it.vehicle.marca+" "+it.vehicle.modello)+" scade tra <strong>"+daysLabel(it.days)+"</strong> ("+fmtDate(it.date)+").";
  } else {
    txt=it.days<0 ? "<strong>"+esc(it.label)+"</strong> è <strong>scaduta</strong> "+agoTxt+" ("+fmtDate(it.date)+")."
      : "<strong>"+esc(it.label)+"</strong> scade tra <strong>"+daysLabel(it.days)+"</strong> ("+fmtDate(it.date)+").";
  }
  return '<div class="alert-item '+cls+'"><span style="color:'+(cls==="scaduto"?"var(--red)":cls==="critico"?"var(--orange)":"var(--yellow)")+'">'+ico("alert")+"</span><div>"+txt+"</div></div>";
}
function tagliandoBlock(v){
  var t=tagliandoInfo(v);
  if(!t) return '<p class="mut small">Tagliando a km non impostato. Modifica il veicolo per attivare il monitoraggio.</p>';
  var left=t.remaining>0 ? fmtKm(t.remaining)+" al prossimo tagliando" : "<strong style='color:var(--red)'>Tagliando a km SUPERATO di "+fmtKm(-t.remaining)+"</strong>";
  return '<div class="row-between"><strong style="font-size:13.5px">'+esc(v.marca+" "+v.modello)+'</strong><span class="pill '+(t.remaining<=0?"pill-expired":t.remaining<=1500?"pill-urgent":t.remaining<=4000?"pill-warn":"pill-ok")+'">'+left+"</span></div>"+
   '<div class="progress mt8"><div class="'+t.cls+'" style="width:'+t.pct+'%"></div></div>'+
   '<p class="tiny mut mt8">'+fmtKm(v.kmAttuali)+" percorsi · prossimo tagliando a "+fmtKm(t.nextKm)+" · data "+fmtDate(v.scadTagliando)+"</p>";
}
function emptyState(title,text,btnLabel,onclick){
  return '<div class="empty"><strong>'+esc(title)+"</strong><p>"+esc(text)+'</p><button type="button" class="btn btn-primary" onclick="'+onclick+'">'+esc(btnLabel)+"</button></div>";
}

/* ============================ Views ============================ */
function viewDashboard(){
  var pv=DB.vehicles[0]||null;
  if(!pv) return emptyState("Nessuna auto registrata","Aggiungi la tua unica auto per vedere subito in home foto, chilometri e scadenze di assicurazione, revisione, bollo e tagliando.","+ Aggiungi la tua auto","openVehicleForm()");
  var vid=pv.id;
  var items=deadlineItems(vid);
  var byKey={}; items.forEach(function(it){ byKey[it.key]=it; });
  var barCls={scaduto:"p-red",critico:"p-orange",attenzione:"p-yellow",prossimo:"p-green",ok:"p-green",none:"p-green"};
  function tile(key,label,iconName){
    var it=byKey[key];
    if(!it) return '<div class="dl-tile st-none"><div class="t-label"><span class="t-ico">'+ico(iconName)+"</span>"+label+'</div><div class="t-date">Non impostata</div><p class="tiny mut">Imposta la data nella scheda auto</p><button type="button" class="btn btn-ghost btn-sm mt8" onclick="openVehicleForm(\''+pv.id+'\')">Imposta data</button></div>';
    var pct=it.days<0?100:Math.min(100,Math.round(it.days/365*100));
    return '<div class="dl-tile st-'+it.status.k+'"><div class="t-label"><span class="t-ico">'+ico(iconName)+"</span>"+label+'<span class="pill '+it.status.pill+'" style="margin-left:auto">'+it.status.label+"</span></div>"+
     '<div class="t-date">'+fmtDate(it.date)+'</div><div class="t-days">'+daysLabel(it.days)+'</div>'+
     '<div class="progress mt8"><div class="'+barCls[it.status.k]+'" style="width:'+pct+'%"></div></div>'+
     '<button type="button" class="btn btn-ghost btn-sm mt8" onclick="renewDeadline(\''+pv.id+'\',\''+key+'\')">'+ico("renew")+" Rinnova +1 anno</button></div>";
  }
  var tkm=tagliandoInfo(pv);
  var tagTile=(function(){
    var kmSt=!tkm?null:(tkm.remaining<=0?"scaduto":tkm.remaining<=1500?"critico":tkm.remaining<=4000?"attenzione":"ok");
    var rank={scaduto:5,critico:4,attenzione:3,prossimo:2,ok:1,none:0};
    var tagIt=byKey["tagliando"]||null;
    var worstK=tagIt?tagIt.status.k:"none";
    if(kmSt && rank[kmSt]>(rank[worstK]||0)) worstK=kmSt;
    var pillHtml;
    if(tkm && tkm.remaining<=0) pillHtml='<span class="pill pill-expired" style="margin-left:auto">Scaduto (km)</span>';
    else if(tagIt) pillHtml='<span class="pill '+tagIt.status.pill+'" style="margin-left:auto">'+tagIt.status.label+"</span>";
    else if(tkm) pillHtml='<span class="pill '+(tkm.remaining<=1500?"pill-urgent":tkm.remaining<=4000?"pill-warn":"pill-ok")+'" style="margin-left:auto">'+fmtKm(tkm.remaining)+"</span>";
    else pillHtml='<span class="pill pill-neutral" style="margin-left:auto">Da impostare</span>';
    var bigLine=tagIt?fmtDate(tagIt.date):"Non impostata";
    var subLine=tagIt?daysLabel(tagIt.days):"Imposta data e km nella scheda auto";
    if(tkm) subLine+=(tagIt?" · ":"")+(tkm.remaining>0?fmtKm(tkm.remaining)+" al tagliando ("+fmtKm(tkm.nextKm)+")":"Superato a "+fmtKm(tkm.nextKm));
    var bar=tkm?'<div class="progress mt8"><div class="'+tkm.cls+'" style="width:'+tkm.pct+'%"></div></div>'
      :(tagIt?'<div class="progress mt8"><div class="'+barCls[tagIt.status.k]+'" style="width:'+(tagIt.days<0?100:Math.min(100,Math.round(tagIt.days/365*100)))+'%"></div></div>':"");
    var btns=(tagIt?'<button type="button" class="btn btn-ghost btn-sm mt8" onclick="renewDeadline(\''+pv.id+'\',\'tagliando\')">'+ico("renew")+" Rinnova +1 anno</button> ":"")
      +'<button type="button" class="btn btn-ghost btn-sm mt8" onclick="openVehicleForm(\''+pv.id+'\')">'+ico("edit")+" Imposta</button>";
    return '<div class="dl-tile st-'+worstK+'"><div class="t-label"><span class="t-ico">'+ico("wrench")+"</span>Tagliando"+pillHtml+"</div>"+
      '<div class="t-date">'+bigLine+'</div><div class="t-days">'+esc(subLine)+"</div>"+bar+'<div style="display:flex;gap:8px;flex-wrap:wrap">'+btns+"</div></div>";
  })();
  var photo=vehiclePhoto(pv);
  var dep0=depreciation(pv);
  var hero=(photo
    ? '<section class="single-hero"><img class="hero-bg" src="'+esc(photo)+'" alt="'+esc(pv.marca+" "+pv.modello)+'" onerror="this.remove()"><div class="hero-shade"></div>'
    : '<section class="single-hero" style="background:linear-gradient(130deg,'+esc(pv.coloreHex||"#334155")+',#10161f)">')+
    '<div class="hero-content"><div class="row-between"><span class="plate">'+esc(pv.targa||"—")+"</span>"+
    '<button type="button" class="btn btn-ghost btn-sm" onclick="openVehicleForm(\''+pv.id+'\')">'+ico("edit")+" Modifica auto</button></div>"+
    "<h2>"+esc(pv.marca)+" "+esc(pv.modello)+"</h2>"+
    '<p class="hero-sub">'+esc(pv.tipo||"Auto")+" · "+esc(pv.anno||"")+" · "+esc(pv.colore||"")+" · "+esc(pv.alimentazione||"")+(pv.cilindrata?" · "+esc(pv.cilindrata)+" cc":"")+"</p>"+
    '<div class="hero-chips"><span class="hero-chip">'+fmtKm(pv.kmAttuali)+'</span><span class="hero-chip">Valore '+eur(pv.valoreAttuale)+"</span>"+(dep0?'<span class="hero-chip">−'+dep0.pct.toFixed(0)+"% dall’acquisto</span>":"")+"</div></div></section>";
  var patTile=(function(){
    var it=patenteItem();
    if(!it) return '<div class="dl-tile st-none"><div class="t-label"><span class="t-ico">'+ico("id")+"</span>Scadenza patente</div>"+
      '<div class="t-date">Non impostata</div><p class="tiny mut">Aggiungi la scadenza della patente di guida</p>'+
      '<button type="button" class="btn btn-ghost btn-sm mt8" onclick="openPatenteForm()">Imposta scadenza</button></div>';
    var pct=it.days<0?100:Math.min(100,Math.round(it.days/365*100));
    var p=it.patente||{};
    return '<div class="dl-tile st-'+it.status.k+'"><div class="t-label"><span class="t-ico">'+ico("id")+"</span>Scadenza patente"+'<span class="pill '+it.status.pill+'" style="margin-left:auto">'+it.status.label+"</span></div>"+
      '<div class="t-date">'+fmtDate(it.date)+'</div><div class="t-days">'+daysLabel(it.days)+(p.numero?' · n. '+esc(p.numero):"")+'</div>'+
      '<div class="progress mt8"><div class="'+barCls[it.status.k]+'" style="width:'+pct+'%"></div></div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm mt8" onclick="renewPatente()">'+ico("renew")+' Rinnova</button><button type="button" class="btn btn-ghost btn-sm mt8" onclick="openPatenteForm()">'+ico("edit")+" Modifica</button></div></div>";
  })();
  var tiles='<div class="dl-tiles" aria-label="Scadenze principali">'+
    tile("assicurazione","Assicurazione","shield")+
    tile("revisione","Revisione","check")+
    tile("bollo","Bollo","euro")+
    tagTile+patTile+"</div>";
  var months=last6Months(vid); var spend6=months.reduce(function(s,m){return s+m.value;},0);
  var cons=avgConsumption(vid);
  var alerts=allAlertItems(); var crit=alerts.filter(function(a){return a.days<=15;}).length;
  var kpis='<div class="grid-kpi" style="grid-template-columns:repeat(4,1fr)">'+
   '<div class="kpi"><div class="kpi-label">Chilometri attuali</div><div class="kpi-value">'+fmtKm(pv.kmAttuali)+'</div><div class="kpi-sub">'+(tkm?fmtKm(tkm.remaining)+" al prossimo tagliando":"")+"</div></div>"+
   '<div class="kpi teal"><div class="kpi-label">Consumo medio</div><div class="kpi-value">'+(cons!=null?cons.toFixed(1).replace(".",",")+' <span style="font-size:13px;color:var(--muted)">l/100 km</span>':"—")+'</div><div class="kpi-sub">calcolato tra i pieni</div></div>'+
   '<div class="kpi"><div class="kpi-label">Spese ultimi 6 mesi</div><div class="kpi-value">'+eur(spend6)+'</div><div class="kpi-sub">carburante + manutenzione + altre</div></div>'+
   '<div class="kpi teal"><div class="kpi-label">Valore attuale</div><div class="kpi-value">'+eur(pv.valoreAttuale)+'</div><div class="kpi-sub">'+(dep0?"−"+eur(dep0.amount)+" (−"+dep0.pct.toFixed(0)+"% dall’acquisto)":"—")+"</div></div></div>";
  var alertsHTML = alerts.length? alerts.slice(0,6).map(alertItem).join("") : '<div class="alert-item"><span style="color:var(--green)">'+ico("check")+'</span><div>Nessuna scadenza nei prossimi 30 giorni. Ottimo: la tua auto è in regola.</div></div>';
  var lastInt=DB.interventions.filter(function(x){return x.vehicleId===vid;}).slice().sort(function(a,b){return a.data<b.data?1:-1;}).slice(0,5);
  var intHTML=lastInt.length? lastInt.map(function(x){ return '<div class="list-item"><div class="dl-ico">'+ico("wrench")+'</div><div class="dl-main"><strong>'+esc(x.descrizione)+'</strong><span>'+esc(x.tipo)+" · "+fmtDate(x.data)+'</span></div><strong class="amount">'+eur(x.costo)+"</strong></div>"; }).join("") : '<p class="mut small">Nessun intervento registrato.</p>';
  var comp=fuelComputed(vid); var consMap={}; comp.forEach(function(r){ consMap[r.f.id]=r.cons; });
  var lastFuel=DB.fuel.filter(function(x){return x.vehicleId===vid;}).slice().sort(function(a,b){return a.data<b.data?1:-1;}).slice(0,5);
  var fuelHTML=lastFuel.length? lastFuel.map(function(x){ var c=consMap[x.id]; return '<div class="list-item"><div class="dl-ico" style="color:var(--teal)">'+ico("fuel")+'</div><div class="dl-main"><strong>'+esc(x.litri)+" litri · "+eur(x.totale,2)+'</strong><span>'+fmtDate(x.data)+" · "+fmtKm(x.km)+(c!=null?" · "+c.toFixed(1).replace(".",",")+" l/100 km":"")+'</span></div></div>'; }).join("") : '<p class="mut small">Nessun rifornimento registrato.</p>';
  var quickRow='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px"><button type="button" class="btn btn-primary" onclick="openQuickDieselForm()">'+ico("fuel")+" Spesa diesel veloce</button>"+'<button type="button" class="btn btn-ghost" onclick="openFuelForm()">Rifornimento completo (litri e km)</button></div>';
  return hero+tiles+quickRow+kpis+
   '<div class="grid-2"><section class="card"><div class="row-between"><div><h3>Andamento delle spese</h3><p class="card-sub">Ultimi 6 mesi</p></div><button type="button" class="btn btn-ghost btn-sm" onclick="goView(\'spese\')">Dettaglio spese</button></div><div class="mt14">'+barsHTML(months,"",function(v){return eur(v);})+'</div></section>'+
   '<section class="card"><div class="row-between"><div><h3>Promemoria &amp; notifiche</h3><p class="card-sub">Scadenze entro 30 giorni'+(crit?" · "+crit+" critiche":"")+'</p></div><button type="button" class="btn btn-ghost btn-sm" onclick="goView(\'scadenze\')">Tutte le scadenze</button></div><div class="mt14">'+alertsHTML+"</div></section></div>"+
   '<div class="grid-2"><section class="card"><div class="row-between"><div><h3>Ultimi interventi</h3><p class="card-sub">Tagliandi e riparazioni recenti</p></div><button type="button" class="btn btn-ghost btn-sm" onclick="goView(\'manutenzione\')">Vedi tutti</button></div><div class="mt8">'+intHTML+'</div></section>'+
   '<section class="card"><div class="row-between"><div><h3>Ultimi rifornimenti</h3><p class="card-sub">Con consumo calcolato</p></div><button type="button" class="btn btn-ghost btn-sm" onclick="goView(\'rifornimenti\')">Vedi tutti</button></div><div class="mt8">'+fuelHTML+"</div></section></div>";
}

function vehiclePhoto(v){
  if(v && v.foto) return v.foto;
  var s=v?(((v.marca||"")+" "+(v.modello||"")+" "+(v.nome||"")).toLowerCase()):"";
  if(s.indexOf("bravo")>=0) return "assets/fiat-bravo-grigia.jpg";
  return "";
}
function viewVehicles(){
  var pv=DB.vehicles[0]||null;
  if(!pv) return emptyState("Nessuna auto registrata","Aggiungi la tua unica auto: foto, targa, chilometri, valore e scadenze di assicurazione, revisione, bollo e tagliando staranno tutti qui e in home.","+ Aggiungi la tua auto","openVehicleForm()");
  var photo=vehiclePhoto(pv);
  var dep=depreciation(pv); var cpk=costPerKm(pv);
  var hero=(photo
    ? '<section class="single-hero"><img class="hero-bg" src="'+esc(photo)+'" alt="'+esc(pv.marca+" "+pv.modello)+'" onerror="this.remove()"><div class="hero-shade"></div>'
    : '<section class="single-hero" style="background:linear-gradient(130deg,'+esc(pv.coloreHex||"#334155")+',#10161f)">')+
    '<div class="hero-content"><div class="row-between"><span class="plate">'+esc(pv.targa||"—")+"</span>"+
    '<button type="button" class="btn btn-primary btn-sm" onclick="openVehicleForm(\''+pv.id+'\')">'+ico("edit")+" Modifica auto</button></div>"+
    "<h2>"+esc(pv.marca)+" "+esc(pv.modello)+"</h2>"+
    '<p class="hero-sub">'+esc(pv.tipo||"Auto")+" · "+esc(pv.anno||"")+" · "+esc(pv.colore||"")+" · "+esc(pv.alimentazione||"")+(pv.cilindrata?" · "+esc(pv.cilindrata)+" cc":"")+"</p>"+
    '<div class="hero-chips"><span class="hero-chip">'+fmtKm(pv.kmAttuali)+'</span><span class="hero-chip">Valore '+eur(pv.valoreAttuale)+"</span><span class='hero-chip'>Spesa totale "+eur(totalSpend(pv.id))+"</span></div></div></section>";
  function kv(k,v){ return '<div class="kv-row"><span>'+k+"</span><strong>"+esc(v==null||v===""?"—":v)+"</strong></div>"; }
  var details='<section class="card"><h3>Dati della tua auto</h3><p class="card-sub">Anagrafica, chilometri e valore</p><div class="mt8">'+
    kv("Targa",pv.targa)+kv("Anno",pv.anno)+kv("Alimentazione",pv.alimentazione)+kv("Cilindrata",pv.cilindrata?pv.cilindrata+" cc":"")+kv("Colore",pv.colore)+
    kv("Km attuali",fmtKm(pv.kmAttuali))+kv("Km all’acquisto",num(pv.kmAcquisto)?fmtKm(pv.kmAcquisto):"—")+
    kv("Data acquisto",pv.dataAcquisto?fmtDate(pv.dataAcquisto):"—")+kv("Prezzo di acquisto",eur(pv.prezzoAcquisto))+kv("Valore attuale",eur(pv.valoreAttuale))+
    (dep?kv("Deprezzamento","−"+eur(dep.amount)+" (−"+dep.pct.toFixed(0)+"%)"):"")+
    kv("Spesa totale registrata",eur(totalSpend(pv.id)))+kv("Costo per km",cpk!=null?eur(cpk,2)+"/km":"—")+
    kv("Patente",DB.patente&&DB.patente.numero?DB.patente.numero:"—")+
    kv("Scadenza patente",DB.patente&&DB.patente.scadenza?fmtDate(DB.patente.scadenza)+" ("+daysLabel(daysUntil(DB.patente.scadenza))+")":"Non impostata")+
    "</div>"+(pv.note?'<p class="small mut mt14" style="line-height:1.6">'+esc(pv.note)+"</p>":"")+
    '<div class="mt14" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" onclick="openPatenteForm()">'+ico("id")+' Modifica scadenza patente</button><button type="button" class="btn btn-danger btn-sm" onclick="deleteVehicle(\''+pv.id+'\')">'+ico("trash")+" Elimina auto</button></div></section>";
  var items=deadlineItems(pv.id).concat(documentDeadlineItems().filter(function(d){return d.vId===pv.id;})).concat(patenteItems()).sort(function(a,b){return a.days-b.days;});
  var scadList=items.length? items.map(function(it){return deadlineRow(it,true);}).join("") : '<p class="mut small">Nessuna scadenza impostata.</p>';
  var deadlines='<section class="card"><h3>Scadenze</h3><p class="card-sub">Assicurazione, revisione, bollo, tagliando, patente e documenti</p><div class="mt8">'+scadList+"</div>"+
    '<div style="padding:13px 0 2px;border-top:1px solid var(--line);margin-top:6px">'+tagliandoBlock(pv)+"</div></section>";
  var credit=(!pv.foto && photo.indexOf("fiat-bravo-grigia")>=0)?'<p class="tiny mut">Foto illustrativa: David Villarreal Fernández · CC BY-SA 2.0 · Wikimedia Commons</p>':"";
  return hero+'<div class="grid-2eq">'+details+deadlines+"</div>"+credit;
}

function viewMaintenance(){
  var vid=ui.vehicleId||null;
  var list=DB.interventions.filter(function(x){ return (!vid||x.vehicleId===vid) && (!ui.maintType||x.tipo===ui.maintType) && (!ui.maintQ || (x.descrizione+" "+(x.officina||"")+" "+x.tipo).toLowerCase().indexOf(ui.maintQ.toLowerCase())>=0); })
    .slice().sort(function(a,b){return a.data<b.data?1:-1;});
  var tot=list.reduce(function(s,x){return s+num(x.costo);},0);
  var types=[""].concat(INT_TIPI);
  var typeOpts=types.map(function(t){ return '<option value="'+esc(t)+'"'+(ui.maintType===t?" selected":"")+">"+(t?"Tipo: "+esc(t):"Tutti i tipi")+"</option>"; }).join("");
  var typeSelect='<select class="input" onchange="setFilter(\'maintType\',this.value)">'+typeOpts+"</select>";
  var rows=list.map(function(x){ var v=vehicleById(x.vehicleId); return "<tr><td><strong>"+fmtDate(x.data)+"</strong></td><td>"+esc(v?v.marca+" "+v.modello:"—")+(v?'<span class="sub"><span class="plate">'+esc(v.targa||"")+"</span></span>":"")+'</td><td><strong>'+esc(x.descrizione)+'</strong><span class="sub">'+esc(x.tipo)+" · "+esc(x.officina||"—")+(x.note?" · "+esc(x.note):"")+'</span></td><td style="white-space:nowrap">'+fmtKm(x.km)+'</td><td class="amount">'+eur(x.costo)+'</td><td><div class="row-actions"><button type="button" class="icon-sm" onclick="openInterventionForm(\''+x.id+'\')" title="Modifica" aria-label="Modifica intervento">'+ico("edit")+'</button><button type="button" class="icon-sm danger" onclick="deleteIntervention(\''+x.id+'\')" title="Elimina" aria-label="Elimina intervento">'+ico("trash")+"</button></div></td></tr>"; }).join("");
  var head='<div class="grid-kpi" style="grid-template-columns:repeat(3,1fr)">'+
   '<div class="kpi"><div class="kpi-label">Interventi registrati</div><div class="kpi-value">'+list.length+'</div><div class="kpi-sub">'+esc(scopeLabel())+"</div></div>"+
   '<div class="kpi"><div class="kpi-label">Costo manutenzione (vista)</div><div class="kpi-value">'+eur(tot)+'</div><div class="kpi-sub">con i filtri correnti</div></div>'+
   '<div class="kpi teal"><div class="kpi-label">Costo medio per intervento</div><div class="kpi-value">'+(list.length?eur(tot/list.length):"—")+'</div><div class="kpi-sub">&nbsp;</div></div></div>';
  var body = list.length ? '<div class="table-wrap"><table><thead><tr><th>Data</th><th>Veicolo</th><th>Intervento</th><th>Km</th><th>Costo</th><th></th></tr></thead><tbody>'+rows+"</tbody></table></div>"
    : emptyState("Nessun intervento trovato","Registra tagliandi, cambi olio, freni, pneumatici e riparazioni per ricostruire lo storico di manutenzione.","+ Nuovo intervento","openInterventionForm()");
  return head+'<div class="filters"><div class="grow"><input class="input" id="maintSearch" type="search" placeholder="Cerca per intervento, officina, tipo…" value="'+esc(ui.maintQ)+'" oninput="setFilter(\'maintQ\',this.value,\'maintSearch\')"></div>'+typeSelect+
   '<button type="button" class="btn btn-primary btn-sm" onclick="openInterventionForm()">+ Nuovo intervento</button></div>'+body;
}

function viewDeadlines(){
  var items=deadlineItems().concat(documentDeadlineItems()).concat(patenteItems()).sort(function(a,b){return a.days-b.days;});
  var f=ui.dlFilter;
  var filtered=items.filter(function(it){
    if(f==="scadute") return it.days<0; if(f==="critiche") return it.days>=0&&it.days<=15;
    if(f==="30") return it.days>=0&&it.days<=30; if(f==="ok") return it.days>30; return true;
  });
  var counts={scad:items.filter(function(i){return i.days<0;}).length,crit:items.filter(function(i){return i.days>=0&&i.days<=15;}).length,m30:items.filter(function(i){return i.days>15&&i.days<=30;}).length,ok:items.filter(function(i){return i.days>30;}).length};
  function chip(key,label,n){
    var on=ui.dlFilter===key;
    return '<button type="button" class="btn btn-sm '+(on?"btn-primary":"btn-ghost")+'" onclick="setFilter(\'dlFilter\',\''+key+'\')">'+label+" · "+n+"</button>";
  }
  var rows=filtered.map(function(it){ return deadlineRow(it,true); }).join("")||'<p class="mut small" style="padding:16px 4px">Nessuna scadenza in questo filtro.</p>';
  var kmCards=scopedVehicles().map(function(v){ return '<section class="card">'+tagliandoBlock(v)+"</section>"; }).join("");
  return '<div class="grid-kpi" style="grid-template-columns:repeat(4,1fr)">'+
   '<div class="kpi red"><div class="kpi-label">Scadute</div><div class="kpi-value">'+counts.scad+'</div><div class="kpi-sub">azione immediata richiesta</div></div>'+
   '<div class="kpi"><div class="kpi-label">Urgenti (≤15 gg)</div><div class="kpi-value">'+counts.crit+'</div><div class="kpi-sub">da programmare ora</div></div>'+
   '<div class="kpi"><div class="kpi-label">Entro 30 giorni</div><div class="kpi-value">'+counts.m30+'</div><div class="kpi-sub">da tenere d’occhio</div></div>'+
   '<div class="kpi teal"><div class="kpi-label">In regola (&gt;30 gg)</div><div class="kpi-value">'+counts.ok+'</div><div class="kpi-sub">('+esc(scopeLabel())+")</div></div></div>"+
   '<div class="filters">'+chip("tutte","Tutte",items.length)+chip("scadute","Scadute",counts.scad)+chip("critiche","Entro 15 giorni",counts.crit)+chip("30","Entro 30 giorni",counts.m30)+chip("ok","Programmate",counts.ok)+
   '<span class="small mut">Usa <strong>Rinnova</strong> per estendere la scadenza, oppure modifica veicolo/patente per impostare una data precisa.</span><button type="button" class="btn btn-ghost btn-sm" onclick="openPatenteForm()">'+ico("id")+' Modifica scadenza patente</button></div>'+
   '<section class="card"><h3>Elenco scadenze</h3><p class="card-sub">Assicurazione RC · Revisione · Bollo · Tagliando · Patente · documenti con scadenza</p><div class="mt8">'+rows+"</div></section>"+
   '<p class="mt14" style="font-weight:800;font-size:15px">Tagliandi in base ai chilometri</p><p class="small mut mb0" style="margin-bottom:12px">Monitoraggio automatico in base a km attuali e prossimo tagliando impostato su ciascun veicolo.</p>'+
   '<div class="grid-3">'+(kmCards||"")+"</div>";
}

function viewFuel(){
  var vid=ui.vehicleId||null;
  var comp=fuelComputed(vid); var consMap={}; comp.forEach(function(r){consMap[r.f.id]=r;});
  var list=DB.fuel.filter(function(x){return !vid||x.vehicleId===vid;}).slice().sort(function(a,b){return a.data<b.data?1:-1;});
  var totLitri=list.reduce(function(s,x){return s+num(x.litri);},0), tot=list.reduce(function(s,x){return s+num(x.totale);},0);
  var avg=avgConsumption(vid); var cpk=null;
  if(vid){ var v1=vehicleById(vid); if(v1) cpk=costPerKm(v1); }
  var recent=comp.filter(function(r){return r.cons!=null;}).slice(-10);
  var chartItems=recent.map(function(r){ return {label:fmtDate(r.f.data).replace(/ [0-9]{4}$/,""),value:Math.round(r.cons*10)/10}; });
  var rows=list.map(function(x){ var v=vehicleById(x.vehicleId); var r=consMap[x.id]; var c=r&&r.cons!=null?r.cons.toFixed(1).replace(".",",")+" l/100 km":"—";
    return "<tr><td><strong>"+fmtDate(x.data)+"</strong></td><td>"+esc(v?v.marca+" "+v.modello:"—")+'</td><td style="white-space:nowrap">'+fmtKm(x.km)+'</td><td>'+esc(x.litri)+' l</td><td>'+eur(x.prezzoLitro,3)+'</td><td class="amount">'+eur(x.totale,2)+'</td><td>'+c+'</td><td>'+esc(x.stazione||"—")+'</td><td><div class="row-actions"><button type="button" class="icon-sm" onclick="openFuelForm(\''+x.id+'\')" title="Modifica" aria-label="Modifica rifornimento">'+ico("edit")+'</button><button type="button" class="icon-sm danger" onclick="deleteFuel(\''+x.id+'\')" title="Elimina" aria-label="Elimina rifornimento">'+ico("trash")+"</button></div></td></tr>"; }).join("");
  var head='<div class="grid-kpi">'+
   '<div class="kpi"><div class="kpi-label">Rifornimenti</div><div class="kpi-value">'+list.length+'</div><div class="kpi-sub">'+esc(scopeLabel())+"</div></div>"+
   '<div class="kpi teal"><div class="kpi-label">Litri totali</div><div class="kpi-value">'+totLitri.toFixed(1).replace(".",",")+' <span style="font-size:13px;color:var(--muted)">l</span></div><div class="kpi-sub">&nbsp;</div></div>'+
   '<div class="kpi"><div class="kpi-label">Spesa carburante</div><div class="kpi-value">'+eur(tot)+'</div><div class="kpi-sub">&nbsp;</div></div>'+
   '<div class="kpi teal"><div class="kpi-label">Consumo medio</div><div class="kpi-value">'+(avg!=null?avg.toFixed(1).replace(".",",")+' <span style="font-size:13px;color:var(--muted)">l/100 km</span>':"—")+'</div><div class="kpi-sub">calcolato tra i pieni</div></div>'+
   '<div class="kpi red"><div class="kpi-label">Costo complessivo / km</div><div class="kpi-value">'+(cpk!=null?eur(cpk,2):"—")+'</div><div class="kpi-sub">tutte le spese · veicolo selezionato</div></div></div>';
  var chartCard = chartItems.length? '<section class="card"><h3>Consumo ai rifornimenti</h3><p class="card-sub">Litri per 100 km · ultimi pieni registrati · '+esc(scopeLabel())+'</p><div class="mt14">'+barsHTML(chartItems,"teal",function(v){return String(v).replace(".",",");})+"</div></section>" : "";
  var body=list.length?'<div class="table-wrap"><table><thead><tr><th>Data</th><th>Veicolo</th><th>Km</th><th>Litri</th><th>€/litro</th><th>Totale</th><th>Consumo</th><th>Stazione</th><th></th></tr></thead><tbody>'+rows+"</tbody></table></div>"
    : emptyState("Nessun rifornimento registrato","Ogni pieno (km, litri, prezzo) alimenta il calcolo del consumo medio e del costo per km.","+ Registra rifornimento","openFuelForm()");
  return head+(chartCard?'<div style="margin-bottom:20px">'+chartCard+"</div>":"")+
   '<div class="filters"><span class="small mut">Storico completo · ordinato per data</span><span style="flex:1"></span><button type="button" class="btn btn-teal btn-sm" onclick="openQuickDieselForm()">'+ico("fuel")+" Spesa diesel veloce</button>"+'<button type="button" class="btn btn-primary btn-sm" onclick="openFuelForm()">+ Nuovo rifornimento</button></div>'+body;
}

function viewExpenses(){
  var vid=ui.vehicleId||null;
  var ev=spendEvents(vid);
  var cats=spendByCategory(vid);
  var thisMonth=monthKey(todayISO());
  var monthTot=ev.filter(function(e){return monthKey(e.date)===thisMonth;}).reduce(function(s,e){return s+e.amount;},0);
  var fuelTot=ev.filter(function(e){return e.source==="rifornimento";}).reduce(function(s,e){return s+e.amount;},0);
  var maintTot=ev.filter(function(e){return e.source==="intervento";}).reduce(function(s,e){return s+e.amount;},0);
  var filtered=ev.filter(function(e){ return (!ui.expCat||e.category===ui.expCat) && (!ui.expQ||(e.label+" "+e.sub+" "+e.category).toLowerCase().indexOf(ui.expQ.toLowerCase())>=0); })
    .slice().sort(function(a,b){return a.date<b.date?1:-1;});
  var catOpts=['<option value="">Tutte le categorie</option>'].concat(cats.map(function(c){ return '<option value="'+esc(c.label)+'"'+(ui.expCat===c.label?" selected":"")+">"+esc(c.label)+"</option>"; })).join("");
  var srcPill={intervento:'<span class="tag">Manutenzione</span>',rifornimento:'<span class="tag">Carburante</span>',spesa:'<span class="tag">Spesa</span>'};
  var editFn={intervento:"openInterventionForm",rifornimento:"openFuelForm",spesa:"openExpenseForm"};
  var delFn={intervento:"deleteIntervention",rifornimento:"deleteFuel",spesa:"deleteExpense"};
  var rows=filtered.map(function(e){ var v=vehicleById(e.vehicleId);
    return "<tr><td><strong>"+fmtDate(e.date)+"</strong></td><td>"+esc(v?v.marca+" "+v.modello:"—")+'</td><td><strong>'+esc(e.label)+'</strong><span class="sub">'+esc(e.sub)+'</span></td><td>'+esc(e.category)+"</td><td>"+srcPill[e.source]+'</td><td class="amount">'+eur(e.amount)+'</td><td><div class="row-actions"><button type="button" class="icon-sm" onclick="'+editFn[e.source]+'(\''+e.id+'\')" title="Modifica" aria-label="Modifica voce">'+ico("edit")+'</button><button type="button" class="icon-sm danger" onclick="'+delFn[e.source]+'(\''+e.id+'\')" title="Elimina" aria-label="Elimina voce">'+ico("trash")+"</button></div></td></tr>"; }).join("");
  var head='<div class="grid-kpi" style="grid-template-columns:repeat(4,1fr)">'+
   '<div class="kpi"><div class="kpi-label">Totale spese</div><div class="kpi-value">'+eur(ev.reduce(function(s,e){return s+e.amount;},0))+'</div><div class="kpi-sub">'+esc(scopeLabel())+"</div></div>"+
   '<div class="kpi teal"><div class="kpi-label">Questo mese</div><div class="kpi-value">'+eur(monthTot)+'</div><div class="kpi-sub">'+cap(new Date().toLocaleDateString("it-IT",{month:"long"}))+"</div></div>"+
   '<div class="kpi"><div class="kpi-label">Carburante (storico)</div><div class="kpi-value">'+eur(fuelTot)+'</div><div class="kpi-sub">da Rifornimenti</div></div>'+
   '<div class="kpi red"><div class="kpi-label">Manutenzione (storico)</div><div class="kpi-value">'+eur(maintTot)+'</div><div class="kpi-sub">da Manutenzione</div></div></div>';
  var body=filtered.length?'<div class="table-wrap"><table><thead><tr><th>Data</th><th>Veicolo</th><th>Descrizione</th><th>Categoria</th><th>Origine</th><th>Importo</th><th></th></tr></thead><tbody>'+rows+"</tbody></table></div>"
    : emptyState("Nessuna spesa trovata","Le spese includono automaticamente carburante e manutenzione, più quelle manuali che aggiungi qui.","+ Nuova spesa manuale","openExpenseForm()");
  return head+
   '<div class="grid-2eq"><section class="card"><h3>Ripartizione per categoria</h3><p class="card-sub">Tutte le voci di spesa · '+esc(scopeLabel())+'</p><div class="mt14">'+donutHTML(cats)+'</div></section>'+
   '<section class="card"><h3>Andamento mensile</h3><p class="card-sub">Ultimi 6 mesi</p><div class="mt14">'+barsHTML(last6Months(vid),"",function(v){return eur(v);})+"</div></section></div>"+
   '<div class="filters"><div class="grow"><input class="input" id="expSearch" type="search" placeholder="Cerca nelle spese…" value="'+esc(ui.expQ)+'" oninput="setFilter(\'expQ\',this.value,\'expSearch\')"></div><select class="input" onchange="setFilter(\'expCat\',this.value)">'+catOpts+'</select><button type="button" class="btn btn-primary btn-sm" onclick="openExpenseForm()">+ Nuova spesa</button></div>'+body;
}

function viewDocuments(){
  var vid=ui.vehicleId||null;
  var list=DB.documents.filter(function(d){ return (!vid||d.vehicleId===vid) && (!ui.docType||d.tipo===ui.docType) && (!ui.docQ||(d.titolo+" "+d.tipo+" "+(d.note||"")).toLowerCase().indexOf(ui.docQ.toLowerCase())>=0); })
    .slice().sort(function(a,b){return (a.scadenza||"9999")<(b.scadenza||"9999")?-1:1;});
  var typeOpts=['<option value="">Tutti i tipi</option>'].concat(DOC_TIPI.map(function(t){ return '<option value="'+esc(t)+'"'+(ui.docType===t?" selected":"")+">"+esc(t)+"</option>"; })).join("");
  var cards=list.map(function(d){ var v=vehicleById(d.vehicleId); var st=d.scadenza?dlStatus(daysUntil(d.scadenza)):null;
    var fileBlock = d.dataUrl ? '<a class="btn btn-teal btn-sm" href="'+d.dataUrl+'" download="'+esc(d.fileName||"documento")+'">'+ico("download")+" Apri / scarica</a>"
      : d.fileName ? '<span class="tag">File: '+esc(d.fileName)+" (solo riferimento)</span>" : '<span class="tag">Nessun file allegato</span>';
    return '<article class="doc-card"><div class="doc-ico">'+ico("file")+"</div><strong style='font-size:15px'>"+esc(d.titolo)+"</strong>"+
     '<p class="small mut mt8">'+esc(d.tipo)+" · "+esc(v?v.marca+" "+v.modello:"—")+(v&&v.targa?" · "+esc(v.targa):"")+"</p>"+
     '<p class="small" style="margin-top:10px">Data documento: <strong>'+fmtDate(d.data)+"</strong>"+(d.importo!=null?"<br>Importo: <strong>"+eur(d.importo)+"</strong>":"")+"</p>"+
     (d.scadenza?'<p class="mt8"><span class="pill '+st.pill+'">Scade '+fmtDate(d.scadenza)+" · "+daysLabel(daysUntil(d.scadenza))+"</span></p>":"")+
     (d.note?'<p class="small mut mt8" style="line-height:1.55">'+esc(d.note)+"</p>":"")+
     '<div class="row-between mt14">'+fileBlock+'<span><button type="button" class="icon-sm" onclick="openDocumentForm(\''+d.id+'\')" title="Modifica" aria-label="Modifica documento">'+ico("edit")+'</button> <button type="button" class="icon-sm danger" onclick="deleteDocument(\''+d.id+'\')" title="Elimina" aria-label="Elimina documento">'+ico("trash")+"</button></span></div></article>";
  }).join("");
  var body=list.length?'<div class="doc-grid">'+cards+"</div>":emptyState("Nessun documento trovato","Archivia libretto, polizze, fatture di tagliando e garanzie. Con allegato (PDF/foto) o con scadenza per i promemoria.","+ Nuovo documento","openDocumentForm()");
  return '<div class="filters"><div class="grow"><input class="input" id="docSearch" type="search" placeholder="Cerca nei documenti…" value="'+esc(ui.docQ)+'" oninput="setFilter(\'docQ\',this.value,\'docSearch\')"></div><select class="input" onchange="setFilter(\'docType\',this.value)">'+typeOpts+'</select><button type="button" class="btn btn-primary btn-sm" onclick="openDocumentForm()">+ Nuovo documento</button></div>'+body;
}

function viewStats(){
  var vid=ui.vehicleId||null;
  if(!vid){
    var rows=DB.vehicles.map(function(v){
      var avg=avgConsumption(v.id); var cpk=costPerKm(v); var dep=depreciation(v);
      return "<tr><td><strong>"+esc(v.marca+" "+v.modello)+'</strong><span class="sub"><span class="plate">'+esc(v.targa||"—")+"</span> · "+esc(v.tipo||"")+"</span></td><td>"+fmtKm(v.kmAttuali)+"</td><td>"+eur(v.valoreAttuale)+(dep?'<span class="sub">−'+dep.pct.toFixed(0)+"% dall’acquisto</span>":"")+"</td><td class='amount'>"+eur(totalSpend(v.id))+"</td><td>"+(cpk!=null?eur(cpk,2)+"/km":"—")+"</td><td>"+(avg!=null?avg.toFixed(1).replace(".",",")+" l/100 km":"—")+"</td></tr>";
    }).join("");
    var body=DB.vehicles.length?'<div class="table-wrap"><table><thead><tr><th>Veicolo</th><th>Km</th><th>Valore</th><th>Spesa totale</th><th>Costo/km</th><th>Consumo medio</th></tr></thead><tbody>'+rows+"</tbody></table></div>"
      : emptyState("Nessun veicolo","Aggiungi un veicolo per vedere le statistiche.","+ Aggiungi veicolo","openVehicleForm()");
    return '<div class="grid-2eq"><section class="card"><h3>Spese per categoria — flotta</h3><p class="card-sub">Seleziona un veicolo dall’alto per il dettaglio singolo.</p><div class="mt14">'+donutHTML(spendByCategory(null))+'</div></section>'+
     '<section class="card"><h3>Andamento mensile — flotta</h3><p class="card-sub">Ultimi 6 mesi</p><div class="mt14">'+barsHTML(last6Months(null),"",function(v){return eur(v);})+"</div></section></div>"+
     '<section class="card" style="margin-bottom:20px"><h3>Confronto veicoli</h3><p class="card-sub">Costo per km, consumo medio e valore residuo</p><div class="mt14">'+body+"</div></section>";
  }
  var v=vehicleById(vid); if(!v) return emptyState("Veicolo non disponibile","Seleziona un veicolo dal menu in alto.","Vai ai veicoli","goView('veicoli')");
  var dep=depreciation(v), cpk=costPerKm(v), avg=avgConsumption(v.id);
  var cats=spendByCategory(vid);
  var comp=fuelComputed(vid).filter(function(r){return r.cons!=null;}).slice(-10);
  var chartItems=comp.map(function(r){ return {label:fmtDate(r.f.data).replace(/ [0-9]{4}$/,""),value:Math.round(r.cons*10)/10}; });
  var depBar="";
  if(num(v.prezzoAcquisto)>0){
    var pctAtt=num(v.valoreAttuale)/num(v.prezzoAcquisto)*100;
    depBar='<div class="mt14"><div class="hbar-row"><span>Prezzo acquisto</span><div class="progress"><div class="p-green" style="width:100%;background:var(--accent)"></div></div><span class="v">'+eur(v.prezzoAcquisto)+'</span></div>'+
     '<div class="hbar-row"><span>Valore attuale</span><div class="progress"><div class="p-green" style="width:'+Math.min(100,pctAtt)+'%"></div></div><span class="v">'+eur(v.valoreAttuale)+"</span></div>"+
     (dep?'<p class="small mut">Deprezzamento <strong style="color:var(--orange)">−'+eur(dep.amount)+" (−"+dep.pct.toFixed(1).replace(".",",")+"%)</strong> dall’acquisto del "+fmtDate(v.dataAcquisto)+".</p>":"")+"</div>";
  }
  return '<div class="grid-kpi" style="grid-template-columns:repeat(4,1fr)">'+
   '<div class="kpi"><div class="kpi-label">Km percorsi (dall’acquisto)</div><div class="kpi-value">'+fmtKm(kmDriven(v))+'</div><div class="kpi-sub">attuali '+fmtKm(v.kmAttuali)+"</div></div>"+
   '<div class="kpi red"><div class="kpi-label">Costo totale / km</div><div class="kpi-value">'+(cpk!=null?eur(cpk,2):"—")+'</div><div class="kpi-sub">spesa totale '+eur(totalSpend(v.id))+"</div></div>"+
   '<div class="kpi teal"><div class="kpi-label">Consumo medio</div><div class="kpi-value">'+(avg!=null?avg.toFixed(1).replace(".",",")+' <span style="font-size:13px;color:var(--muted)">l/100 km</span>':"—")+'</div><div class="kpi-sub">carburante speso '+eur(DB.fuel.filter(function(f){return f.vehicleId===vid;}).reduce(function(s,f){return s+num(f.totale);},0))+"</div></div>"+
   '<div class="kpi"><div class="kpi-label">Valore attuale</div><div class="kpi-value">'+eur(v.valoreAttuale)+'</div><div class="kpi-sub">'+(dep?"−"+dep.pct.toFixed(0)+"% dall’acquisto":"—")+"</div></div></div>"+
   '<div class="grid-2eq"><section class="card"><h3>Aggiorna km e valore</h3><p class="card-sub">Per monitorare tagliando e deprezzamento nel tempo</p><div class="form-grid mt14" style="grid-template-columns:1fr 1fr auto;align-items:end">'+
    '<div class="field"><label for="statKm">Km attuali</label><input class="input" id="statKm" type="number" min="0" step="1" value="'+esc(v.kmAttuali)+'"></div>'+
    '<div class="field"><label for="statValore">Valore attuale (€)</label><input class="input" id="statValore" type="number" min="0" step="0.01" value="'+esc(v.valoreAttuale)+'"></div>'+
    '<button type="button" class="btn btn-primary" onclick="quickVehicleUpdate(\''+v.id+'\')">Salva</button></div>'+
    '<h3 style="margin-top:22px">Valore del veicolo</h3>'+depBar+"</section>"+
   '<section class="card"><h3>Spese per categoria</h3><p class="card-sub">'+esc(v.marca+" "+v.modello)+'</p><div class="mt14">'+donutHTML(cats)+"</div></section></div>"+
   '<div class="grid-2"><section class="card"><h3>Spesa mensile</h3><p class="card-sub">Ultimi 6 mesi</p><div class="mt14">'+barsHTML(last6Months(vid),"",function(x){return eur(x);})+"</div></section>"+
   '<section class="card"><h3>Consumo per rifornimento</h3><p class="card-sub">Litri / 100 km</p><div class="mt14">'+(chartItems.length?barsHTML(chartItems,"teal",function(x){return String(x).replace(".",",");}):'<p class="mut small">Servono almeno due rifornimenti per calcolare il consumo.</p>')+"</div></section></div>"+
   '<section class="card"><h3>Categorie di spesa</h3><p class="card-sub">Ordinate per importo</p><div class="mt14">'+hbarsHTML(cats)+"</div></section>";
}

/* ============================ Router / render ============================ */
var VIEW_META={
  dashboard:{t:"Panoramica",s:"La tua auto e le sue scadenze in evidenza",add:"Modifica auto",fn:"openPrimaryVehicleForm()"},
  veicoli:{t:"La mia auto",s:"Scheda, foto e dati del tuo unico veicolo",add:"Modifica auto",fn:"openPrimaryVehicleForm()"},
  manutenzione:{t:"Manutenzione & riparazioni",s:"Tagliandi, olio, freni, pneumatici e storico interventi",add:"+ Nuovo intervento",fn:"openInterventionForm()"},
  scadenze:{t:"Scadenze & promemoria",s:"Assicurazione, revisione, bollo, tagliando e documenti in scadenza",add:"Modifica auto",fn:"openPrimaryVehicleForm()"},
  rifornimenti:{t:"Rifornimenti & consumi",s:"Pieni, litri, prezzi e consumo medio l/100 km",add:"+ Nuovo rifornimento",fn:"openFuelForm()"},
  spese:{t:"Analisi spese",s:"Tutte le spese del garage, per categoria e mese",add:"+ Nuova spesa",fn:"openExpenseForm()"},
  documenti:{t:"Archivio documenti",s:"Libretti, polizze, fatture e garanzie (anche con allegato)",add:"+ Nuovo documento",fn:"openDocumentForm()"},
  statistiche:{t:"Statistiche",s:"Costi per km, consumi e deprezzamento della tua auto",add:"Modifica auto",fn:"openPrimaryVehicleForm()"}
};
var VIEW_FN={dashboard:viewDashboard,veicoli:viewVehicles,manutenzione:viewMaintenance,scadenze:viewDeadlines,rifornimenti:viewFuel,spese:viewExpenses,documenti:viewDocuments,statistiche:viewStats};

function renderVehicleSelect(){
  var chip=document.getElementById("vehicleChipText");
  var pv=primaryVehicle();
  if(chip) chip.textContent = pv ? (pv.marca+" "+pv.modello+" · "+(pv.targa||"")) : "Nessun veicolo";
}
function renderBadges(){
  var alerts=allAlertItems();
  var crit=alerts.filter(function(a){return a.days<=15;}).length;
  var bb=document.getElementById("bellBadge"), nb=document.getElementById("navDeadlineBadge");
  bb.hidden=crit===0; bb.textContent=crit||"";
  nb.hidden=crit===0; nb.textContent=crit||"";
  var nvc=document.getElementById("navVehicleCount"); if(nvc) nvc.textContent=DB.vehicles.length||"";
  var pvB=primaryVehicle();
  document.getElementById("footSummary").textContent=pvB?((pvB.marca+" "+pvB.modello)+" · valore "+eur(pvB.valoreAttuale)+(crit?" · "+crit+" scadenze critiche":" · nessuna urgenza")):"Nessuna auto registrata";
}
function render(){
  var pv0=primaryVehicle(); ui.vehicleId=pv0?pv0.id:"";
  var meta=VIEW_META[ui.view]||VIEW_META.dashboard;
  document.getElementById("pageTitle").textContent=meta.t;
  document.getElementById("pageSub").textContent=meta.s;
  var addBtn=document.getElementById("addBtn");
  addBtn.textContent=meta.add;
  addBtn.onclick=function(){ eval(meta.fn); };
  document.querySelectorAll(".nav-item").forEach(function(b){ b.classList.toggle("active",b.getAttribute("data-view")===ui.view); });
  renderVehicleSelect(); renderBadges();
  document.getElementById("content").innerHTML=(VIEW_FN[ui.view]||viewDashboard)();
}

/* ============================ Backup / notify ============================ */
function exportData(){
  var blob=new Blob([JSON.stringify(DB,null,2)],{type:"application/json"});
  var a=document.createElement("a"); a.href=URL.createObjectURL(blob);
  a.download="garage-manager-pro-backup-"+todayISO()+".json"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},1500);
  toast("Backup esportato in JSON.");
}
function importData(file){
  if(!file) return;
  var reader=new FileReader();
  reader.onload=function(){
    try{
      var parsed=JSON.parse(String(reader.result||""));
      if(!parsed||!Array.isArray(parsed.vehicles)) throw new Error("formato");
      var next=normalizeDB(parsed); ui.vehicleId="";
      var A=window.VF&&VF.attachments;
      var ready=(A&&A.ensureTreeStored)?A.init().then(function(){return A.ensureTreeStored(next,{photo:true});}).then(function(){return A.hydrateTree(next,{photo:true});}):Promise.resolve();
      ready.then(function(){
        DB=next; save(); render();
        toast("Backup importato: "+DB.vehicles.length+" veicoli ripristinati.");
      }).catch(function(e){ toast("Impossibile importare gli allegati: "+(e&&e.message?e.message:"errore"),"err"); });
    }catch(e){ toast("File non valido: seleziona un backup JSON esportato da Garage Manager Pro.","err"); }
  };
  reader.readAsText(file);
}
window.notifyBrowser=function(){
  if(!("Notification" in window)){ toast("Le notifiche browser non sono supportate in questo browser.","err"); return; }
  var alerts=allAlertItems();
  function done(){
    if(Notification.permission!=="granted"){ toast("Permesso notifiche non concesso.","warn"); return; }
    var crit=alerts.filter(function(a){return a.days<=15;}).length;
    try{ new Notification("Garage Manager Pro",{body:crit?crit+" scadenze critiche da gestire nel garage."+(alerts[0]?" Prima: "+alerts[0].label+" ("+daysLabel(alerts[0].days)+").":""):"Nessuna scadenza critica. Garage in regola."}); }catch(e){}
    toast("Notifiche attive: riceverai promemoria per assicurazione, revisione, bollo e tagliando.");
  }
  if(Notification.permission==="granted") done();
  else if(Notification.permission!=="denied") Notification.requestPermission().then(done); else done();
};

/* ============================ Init ============================ */
function injectIcons(){
  document.querySelectorAll("[data-ico]").forEach(function(el){ el.innerHTML=ico(el.getAttribute("data-ico")); });
}
document.addEventListener("DOMContentLoaded",function(){
  injectIcons();
  document.getElementById("mainNav").addEventListener("click",function(ev){
    var btn=ev.target.closest(".nav-item"); if(!btn) return;
    ui.view=btn.getAttribute("data-view"); render();
    document.body.classList.remove("nav-open");
    document.getElementById("content").focus({preventScroll:true});
  });
  var vfEl=document.getElementById("vehicleFilter"); if(vfEl) vfEl.addEventListener("change",function(){ ui.vehicleId=this.value; render(); });
  document.getElementById("bellBtn").addEventListener("click",function(){ ui.view="scadenze"; render(); });
  document.getElementById("notifyBtn").addEventListener("click",window.notifyBrowser);
  document.getElementById("exportBtn").addEventListener("click",exportData);
  document.getElementById("importBtn").addEventListener("click",function(){ document.getElementById("importFile").click(); });
  document.getElementById("importFile").addEventListener("change",function(){ importData(this.files[0]); this.value=""; });
  document.getElementById("resetBtn").addEventListener("click",function(){
    confirmModal("Ripristinare i dati demo (3 veicoli di esempio con rifornimenti, interventi e documenti)? I dati attuali verranno sostituiti. Esporta prima un backup se ti servono.",function(){
      DB=seedDB(); ui.vehicleId=""; save(); render(); toast("Dati demo ripristinati.");
    },"Ripristina demo");
  });
  document.getElementById("menuBtn").addEventListener("click",function(){ document.body.classList.toggle("nav-open"); });
  document.getElementById("sidebarClose").addEventListener("click",function(){ document.body.classList.remove("nav-open"); });
  document.getElementById("sidebarScrim").addEventListener("click",function(){ document.body.classList.remove("nav-open"); });
  document.addEventListener("keydown",function(ev){ if(ev.key==="Escape"){ closeModal(); document.body.classList.remove("nav-open"); } });
  if("serviceWorker" in navigator && window.isSecureContext){
    navigator.serviceWorker.register("sw.js").catch(function(){});
  }
  garageReady.then(function(){ render(); });
});

/* expose global handlers used by inline onclick */
window.openVehicleForm=openVehicleForm;
window.openInterventionForm=openInterventionForm;
window.openFuelForm=openFuelForm;
window.openExpenseForm=openExpenseForm;
window.openDocumentForm=openDocumentForm;
window.saveVehicle=window.saveVehicle;
window.saveIntervention=window.saveIntervention;
window.saveFuel=window.saveFuel;
window.saveExpense=window.saveExpense;
window.saveDocument=window.saveDocument;
window.deleteVehicle=window.deleteVehicle;
window.deleteIntervention=window.deleteIntervention;
window.deleteFuel=window.deleteFuel;
window.deleteExpense=window.deleteExpense;
window.deleteDocument=window.deleteDocument;
window.renewDeadline=window.renewDeadline;
window.renewDocument=window.renewDocument;
window.openPatenteForm=window.openPatenteForm;
window.savePatente=window.savePatente;
window.renewPatente=window.renewPatente;
window.quickVehicleUpdate=window.quickVehicleUpdate;
window.selectVehicle=window.selectVehicle;
window.goView=window.goView;
window.setFilter=window.setFilter;
window.setColor=window.setColor;
window.calcFuelTotal=window.calcFuelTotal;
window.openQuickDieselForm=window.openQuickDieselForm;
window.saveQuickDiesel=window.saveQuickDiesel;
window.openPrimaryVehicleForm=window.openPrimaryVehicleForm;
})();
