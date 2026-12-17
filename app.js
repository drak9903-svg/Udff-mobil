/* UDFF olgu formu — mobil (PWA) sürüm. Kayıtlar cihazda (localStorage) tutulur. */
(function(){
"use strict";
var $=function(s){return document.querySelector(s)};
var UF=["udff","der"], SF=["vs","kpa"], RF=["img","pdff","sd","r2"];
var DRAFT="udff-mobil-taslak", STORE="udff-mobil-kayitlar", LASTBK="udff-mobil-son-yedek";
var col=null, cases=[], editing=null, saving=false, delArmed=false;

/* yerel kayıt deposu: claude.ai sürümündeki koleksiyonla aynı arayüz */
function makeStore(){
  var data={}, subs=[];
  try{ data=JSON.parse(localStorage.getItem(STORE)||"{}")||{}; }catch(e){ data={}; }
  function persist(){ localStorage.setItem(STORE,JSON.stringify(data)); }
  function emit(){
    var docs=Object.keys(data).map(function(id){ return {id:id,data:function(){ return JSON.parse(JSON.stringify(data[id])); }}; });
    subs.forEach(function(f){ try{ f({docs:docs}); }catch(e){} });
  }
  window.addEventListener("storage",function(e){ if(e.key===STORE){ try{ data=JSON.parse(e.newValue||"{}")||{}; }catch(x){} emit(); } });
  function change(id,val){
    return new Promise(function(res,rej){
      var had=Object.prototype.hasOwnProperty.call(data,id), prev=data[id];
      if(val===undefined) delete data[id]; else data[id]=JSON.parse(JSON.stringify(val));
      try{ persist(); }catch(e){
        if(had) data[id]=prev; else delete data[id];
        var er=new Error("kayıt yapılamadı"); er.code=(e&&(e.name==="QuotaExceededError"||e.code===22))?"quota_exceeded":"write_failed"; rej(er); return;
      }
      res(); setTimeout(emit,0);
    });
  }
  return {
    doc:function(id){ return { set:function(o){ return change(id,o); }, delete:function(){ return change(id,undefined); } }; },
    onSnapshot:function(f){ subs.push(f); setTimeout(emit,0); }
  };
}

/* ölçüm satırları */
(function build(){
  function rowsOf(box,n,f,lab,cls,pre){
    for(var a=1;a<=n;a++){
      var r=document.createElement("div"); r.className="row "+cls;
      var e=document.createElement("b"); e.textContent=a; r.appendChild(e);
      for(var b=0;b<f.length;b++){ e=document.createElement("input"); e.setAttribute("data-k",pre+a+"_"+f[b]); e.setAttribute("data-n","");
        e.inputMode="decimal"; e.setAttribute("aria-label",lab+" "+a+" "+f[b]); r.appendChild(e); }
      box.appendChild(r);
    }
  }
  rowsOf($("#usg-rows"),5,UF,"UDFF","u","u");
  rowsOf($("#swe-rows"),5,SF,"Sertlik","u","u");
  rowsOf($("#mr-rows"),5,RF,"ROI","r","r");
  var lab=["R1","R2","R3","L1","L2"];
  document.querySelectorAll("#mr-rows .row:not(.head) > b").forEach(function(b,ix){ b.textContent=lab[ix]; });
})();

function num(v){ if(v==null) return null; v=String(v).trim().replace(",","."); if(v==="") return null; var n=Number(v); return isFinite(n)?n:null; }
function fmt(n,d){ return n==null?"–":n.toFixed(d==null?1:d).replace(".",","); }
function med(a){ a=a.filter(function(x){return x!=null}).sort(function(x,y){return x-y}); if(!a.length) return null;
  var h=Math.floor(a.length/2); return a.length%2?a[h]:(a[h-1]+a[h])/2; }
function quant(a,p){ a=a.slice().sort(function(x,y){return x-y}); var k=(a.length-1)*p, f=Math.floor(k), c=Math.ceil(k); return a[f]+(a[c]-a[f])*(k-f); }
function iqrm(a,m){ a=a.filter(function(x){return x!=null}); return (a.length>=4&&m)?(quant(a,.75)-quant(a,.25))/m:null; }

var LAB=["alt","ast","plt"];
function labState(){
  var off=!!(document.querySelector('[data-k="lab_yok"]')||{}).checked;
  LAB.forEach(function(k){ var el=document.querySelector('[data-k="'+k+'"]'); if(!el) return; el.disabled=off; el.closest("label").classList.toggle("off",off); });
}
function collect(){
  var o={}; document.querySelectorAll("[data-k]").forEach(function(el){
    var k=el.getAttribute("data-k");
    if(el.type==="checkbox") o[k]=el.checked;
    else if(el.hasAttribute("data-n")) o[k]=num(el.value);
    else o[k]=el.value.trim();
  });
  if(o.lab_yok) LAB.forEach(function(k){ o[k]=null; });
  return o;
}
function isHbv(o){ return o.hbv?o.hbv==="Var":o.kch==="HBV"; }
var MAXGUN=30;
function gunFark(a,b){ if(!a||!b) return null; var x=Date.parse(a), y=Date.parse(b); return isFinite(x)&&isFinite(y)?Math.round(Math.abs(x-y)/864e5):null; }
/* eski kayıtlarda da hesaplanır */
function flags(o){
  o.gun=gunFark(o.usg_tarih,o.mr_tarih);
  o.sure_disi=o.gun!=null&&o.gun>MAXGUN;
  o.hbv_grup=isHbv(o);
  o.udff_kalite=o.udff_iqr_med!=null&&o.udff_iqr_med>0.30+1e-9;   /* ana analiz */
  o.udff_kalite15=o.udff_iqr_med!=null&&o.udff_iqr_med>0.15+1e-9; /* duyarlılık analizi */
  o.kpa_kalite=o.kpa_iqr_med!=null&&o.kpa_iqr_med>0.30+1e-9;
  o.dislandi=!!(o.d_art||o.d_roi||o.d_usg||o.d_olc||o.sure_disi);
  return o;
}
function derive(o){
  var i, ud=[], kp=[], pd=[], r2=[], dr=[];
  for(i=1;i<=5;i++) ud.push(o["u"+i+"_udff"]);
  for(i=1;i<=5;i++) dr.push(o["u"+i+"_der"]);
  for(i=1;i<=5;i++) kp.push(o["u"+i+"_kpa"]);
  var pl=[], pt=[];
  for(i=1;i<=5;i++){ var p=o["r"+i+"_pdff"]; pt.push(p); if(i<=3){ pd.push(p); r2.push(o["r"+i+"_r2"]); } else pl.push(p); }
  o.pdff_sol=med(pl);
  o.pdff_tum=med(pt);
  o.bmi=(o.boy&&o.kilo)?o.kilo/Math.pow(o.boy/100,2):null;
  o.udff_n=ud.filter(function(x){return x!=null}).length;
  o.udff_med3=med(ud.slice(0,3));
  o.udff_med=med(ud);
  o.udff_iqr_med=iqrm(ud,o.udff_med);
  o.der_med=med(dr);
  o.kpa_n=kp.filter(function(x){return x!=null}).length;
  o.kpa_med=med(kp);
  o.kpa_iqr_med=iqrm(kp,o.kpa_med);
  o.pdff_med=med(pd);
  o.r2_med=med(r2);
  o.t2=o.r2_med?1000/o.r2_med:null;
  return flags(o);
}
function pc(v){ return v==null?"–":fmt(v)+" %"; }
function showCalc(){
  var o=derive(collect());
  $("#c-bmi").textContent=fmt(o.bmi);
  $("#c-u3").textContent=pc(o.udff_med3);
  $("#c-udff").textContent=pc(o.udff_med);
  $("#c-iqr").textContent=fmt(o.udff_iqr_med,2);
  $("#c-der").textContent=o.der_med==null?"–":fmt(o.der_med)+" cm";
  $("#c-n").textContent=o.udff_n;
  $("#c-kpa").textContent=o.kpa_med==null?"–":fmt(o.kpa_med)+" kPa";
  $("#c-kiqr").textContent=fmt(o.kpa_iqr_med,2);
  $("#c-kn").textContent=o.kpa_n;
  $("#q-udff").hidden=!o.udff_kalite; $("#q-udff15").hidden=!(o.udff_kalite15&&!o.udff_kalite); $("#c-iqr").classList.toggle("bad",o.udff_kalite);
  $("#q-kpa").hidden=!o.kpa_kalite; $("#c-kiqr").classList.toggle("bad",o.kpa_kalite);
  $("#c-gun").textContent=o.gun==null?"–":o.gun+" gün"; $("#c-gun").classList.toggle("bad",o.sure_disi); $("#q-gun").hidden=!o.sure_disi;
  $("#hbv-box").hidden=!o.hbv_grup;
  $("#c-pdff").textContent=pc(o.pdff_med);
  $("#c-pdffl").textContent=pc(o.pdff_sol);
  $("#c-pdfft").textContent=pc(o.pdff_tum);
  $("#c-r2").textContent=o.r2_med==null?"–":fmt(o.r2_med)+" s⁻¹";
  $("#c-t2").textContent=o.t2==null?"–":fmt(o.t2)+" ms";
}
function fill(o){
  document.querySelectorAll("[data-k]").forEach(function(el){
    var k=el.getAttribute("data-k"), v=o?o[k]:null;
    el.classList.remove("ai");
    if(el.type==="checkbox") el.checked=!!v;
    else if(v==null) el.value="";
    else el.value=(typeof v==="number")?String(v).replace(".",","):v;
  });
  labState(); showCalc();
}
function today(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function say(t,cls){ var m=$("#msg"); m.textContent=t; m.className="msg"+(cls?" "+cls:""); }
function saveDraft(){ try{ localStorage.setItem(DRAFT,JSON.stringify({e:editing,o:collect()})); }catch(e){} }
function clearDraft(){ try{ localStorage.removeItem(DRAFT); }catch(e){} }
function blank(){ editing=null; fill(null); document.querySelector('[data-k="tarih"]').value=today(); $("#btn-del").hidden=true; disarm(); showCalc(); }
function disarm(){ delArmed=false; $("#btn-del").textContent="Bu olguyu sil"; }
function docId(no){ return "olgu-"+no.replace(/[^A-Za-z0-9_-]/g,"").toUpperCase(); }

/* kaydet */
function save(){
  if(saving||!col) return;
  var o=derive(collect());
  if(!o.no||docId(o.no)==="olgu-"){ say("Çalışma no gerekli.","err"); document.querySelector('[data-k="no"]').focus(); return; }
  var id=docId(o.no);
  if(editing!==id && cases.some(function(c){return c._id===id})){ say("Bu çalışma no zaten kayıtlı. Listeden açıp düzenleyin.","err"); return; }
  o.no=id.slice(5); o.guncelleme=new Date().toISOString();
  saving=true; $("#btn-save").disabled=true; say("Kaydediliyor…");
  var renamed=editing&&editing!==id?editing:null;
  col.doc(id).set(o).then(function(){
    return renamed?col.doc(renamed).delete():null;
  }).then(function(){
    editing=id; $("#btn-del").hidden=false; clearDraft(); say(o.no+" kaydedildi.","ok");
  }).catch(function(e){
    say(e&&e.code==="quota_exceeded"?"Cihaz depolaması dolu, kaydedilemedi. Yedek alıp yer açın.":"Kaydedilemedi. Tekrar deneyin.","err");
  }).then(function(){ saving=false; $("#btn-save").disabled=!col; });
}
function del(){
  if(!editing||!col||saving) return;
  if(!delArmed){ delArmed=true; $("#btn-del").textContent="Silmek için tekrar dokunun"; setTimeout(disarm,4000); return; }
  saving=true; var id=editing;
  col.doc(id).delete().then(function(){ clearDraft(); blank(); say(id.slice(5)+" silindi.","ok"); })
    .catch(function(){ say("Silinemedi.","err"); })
    .then(function(){ saving=false; });
}

/* liste */
var STR=[["S0 < 6,4",50,function(p){return p<6.4}],["S1",30,function(p){return p>=6.4&&p<17.4}],["S2",30,function(p){return p>=17.4&&p<22.1}],["S3 ≥ 22,1",30,function(p){return p>=22.1}]];
function grade(p){ return p==null?null:p<6.4?"S0":p<17.4?"S1":p<22.1?"S2":"S3"; }
/* Sectra / ölçüm durumu */
var DUR={kirmizi:"Sectra’ya eklenmedi",yesil:"Sectra’da, ölçüm bekliyor",mor:"MR ölçüldü"}, durFilter="";
function durum(c){
  if([1,2,3].every(function(i){ return c["r"+i+"_pdff"]!=null&&c["r"+i+"_pdff"]!==""; })) return "mor";
  return c.sectra?"yesil":"kirmizi";
}
function dotButton(c){
  var d=durum(c), b=document.createElement("button"); b.type="button"; b.className="dot";
  var i=document.createElement("i"); i.className="c-"+d; b.appendChild(i);
  if(d==="mor"){ b.disabled=true; b.setAttribute("aria-label",(c.no||c._id)+": "+DUR.mor); b.title=DUR.mor; return b; }
  b.setAttribute("aria-label",(c.no||c._id)+": "+DUR[d]+". Değiştirmek için dokunun."); b.title=DUR[d];
  b.addEventListener("click",function(){
    if(!col) return;
    var o=Object.assign({},c), id=o._id; delete o._id; o.sectra=!c.sectra;
    col.doc(id).set(o).then(function(){
      if(editing===id){ var el=document.querySelector('[data-k="sectra"]'); if(el) el.checked=o.sectra; saveDraft(); }
      say((c.no||id)+": "+(o.sectra?"Sectra’ya eklendi.":"Sectra işareti kaldırıldı."),"ok");
    }).catch(function(){ say("Durum kaydedilemedi.","err"); });
  });
  return b;
}
function caseRow(c,subText){
  var li=document.createElement("li"); li.className="st-row";
  li.appendChild(dotButton(c)); li.appendChild(caseButton(c,subText)); return li;
}
function renderLegend(){
  var box=$("#legend"), main=cases.filter(function(c){return !c.hbv_grup}); box.textContent="";
  var n={kirmizi:0,yesil:0,mor:0}; main.forEach(function(c){ n[durum(c)]++; });
  [["","Tümü",main.length],["kirmizi",DUR.kirmizi,n.kirmizi],["yesil",DUR.yesil,n.yesil],["mor",DUR.mor,n.mor]].forEach(function(f){
    var b=document.createElement("button"); b.type="button"; b.setAttribute("aria-pressed",String(durFilter===f[0]));
    if(f[0]){ var i=document.createElement("i"); i.className="c-"+f[0]; b.appendChild(i); }
    b.appendChild(document.createTextNode(f[1]+" ("+f[2]+")"));
    b.addEventListener("click",function(){ durFilter=f[0]; renderList(); });
    box.appendChild(b);
  });
  box.hidden=!main.length;
}
function caseButton(c,subText){
  var bt=document.createElement("button"); bt.type="button";
  var i=document.createElement("span"); i.className="id"; i.textContent=c.no||c._id;
  var v=document.createElement("span"); v.className="v";
  v.textContent="UDFF "+(c.udff_med==null?"–":fmt(c.udff_med))+"  ·  PDFF "+(c.pdff_med==null?"–":fmt(c.pdff_med));
  var s=document.createElement("span"); s.className="sub"; s.textContent=subText;
  bt.appendChild(i); bt.appendChild(v); bt.appendChild(s);
  bt.addEventListener("click",function(){ openCase(c); });
  return bt;
}
function renderList(){
  var ok=cases.filter(function(c){return !c.dislandi&&!c.hbv_grup}), hb=cases.filter(function(c){return c.hbv_grup}), hbok=hb.filter(function(c){return !c.dislandi}).length;
  var box=$("#strata"); box.textContent="";
  STR.forEach(function(s){
    var n=ok.filter(function(c){return c.pdff_med!=null&&s[2](c.pdff_med)}).length;
    var d=document.createElement("div"); d.className="st";
    var a=document.createElement("span"); a.textContent=s[0];
    var t=document.createElement("div"); t.className="track"; var f=document.createElement("div"); f.className="fill";
    f.style.width=Math.min(100,n/s[1]*100)+"%"; t.appendChild(f);
    var b=document.createElement("span"); b.textContent=n+"/"+s[1];
    d.appendChild(a); d.appendChild(t); d.appendChild(b); box.appendChild(d);
  });
  var ub=$("#ustrata"); ub.textContent=""; var uw=ok.filter(function(c){return c.udff_med!=null});
  [["< %5",function(u){return u<5}],["%5–7",function(u){return u>=5&&u<7}],["≥ %7",function(u){return u>=7}]].forEach(function(s){
    var n=uw.filter(function(c){return s[1](c.udff_med)}).length;
    var d=document.createElement("div"); d.className="st";
    var a=document.createElement("span"); a.textContent=s[0];
    var t=document.createElement("div"); t.className="track"; var f=document.createElement("div"); f.className="fill";
    f.style.width=(uw.length?n/uw.length*100:0)+"%"; t.appendChild(f);
    var b=document.createElement("span"); b.textContent=String(n);
    d.appendChild(a); d.appendChild(t); d.appendChild(b); ub.appendChild(d);
  });
  $("#t-all").textContent=cases.length;
  $("#t-tur").textContent=ok.filter(function(c){return c.grup==="Türetme"}).length;
  $("#t-dog").textContent=ok.filter(function(c){return c.grup==="Doğrulama"}).length;
  $("#t-dis").textContent=cases.filter(function(c){return c.dislandi}).length;
  $("#t-hbv").textContent=hbok;
  (function(){ var hs=$("#hstrata"); hs.textContent=""; var d=document.createElement("div"); d.className="st"; var a=document.createElement("span"); a.textContent="HBV";
    var t=document.createElement("div"); t.className="track"; var f=document.createElement("div"); f.className="fill"; f.style.width=Math.min(100,hbok/35*100)+"%"; t.appendChild(f);
    var b=document.createElement("span"); b.textContent=hbok+"/35"; d.appendChild(a); d.appendChild(t); d.appendChild(b); hs.appendChild(d); })();
  var ul=$("#list"); ul.textContent=""; renderLegend();
  var shown=cases.filter(function(c){ return !c.hbv_grup&&(!durFilter||durum(c)===durFilter); });
  $("#list-empty").hidden=shown.length>0;
  $("#list-empty").textContent=cases.length>hb.length?"Bu durumda olgu yok.":"Henüz kayıt yok. İlk olguyu Form sekmesinden girin.";
  var hl=$("#hbv-list"); hl.textContent=""; $("#hbv-empty").hidden=hb.length>0;
  function yeni(a,b){ return String(b.guncelleme||"").localeCompare(String(a.guncelleme||"")); }
  function alt(c){ return [DUR[durum(c)],c.tarih,c.grup,c.prot,grade(c.pdff_med),c.gun!=null?"USG–MR "+c.gun+" gün":"",c.dislandi?"dışlandı":"",(c.udff_n||0)+"/5 UDFF",c.udff_kalite?"UDFF kalitesi yetersiz":"",c.kpa_kalite?"sertlik güvenilmez":""].filter(Boolean).join(", "); }
  shown.sort(yeni).forEach(function(c){ ul.appendChild(caseRow(c,alt(c))); });
  hb.sort(yeni).forEach(function(c){ hl.appendChild(caseRow(c,alt(c))); });
  renderFlow();
  renderSearch();
  renderBackupInfo();
}

/* arama */
var QF=[["no","No"],["tarih","Tarih"],["usg_tarih","USG tarihi"],["mr_tarih","MR tarihi"],["endik","Endikasyon"],["oper","Operatör"],["okur","MR ölçen"],["notlar","Not"],["grup","Grup"],["prot","Protokol"]];
function norm(s){ return String(s==null?"":s).toLocaleLowerCase("tr").replace(/[\s.\-_\/]/g,""); }
function openCase(c){ editing=c._id; fill(c); $("#btn-del").hidden=false; disarm(); clearDraft(); location.hash="#form"; say((c.no||c._id)+" düzenleniyor."); window.scrollTo(0,0); }
function renderSearch(){
  var q=norm($("#q").value), ul=$("#q-list"), m=$("#q-msg"); ul.textContent="";
  if(!q){ m.hidden=false; m.textContent=cases.length?cases.length+" kayıtlı olgu içinde aramak için yazmaya başlayın.":"Henüz kayıt yok."; return; }
  var hits=[];
  cases.forEach(function(c){
    var where=[]; QF.forEach(function(f){ if(norm(c[f[0]]).indexOf(q)>=0) where.push(f[1]); });
    if(norm(c._id).indexOf(q)>=0&&where.indexOf("No")<0) where.unshift("No");
    if(where.length) hits.push({c:c,w:where,exact:norm(c.no)===q});
  });
  hits.sort(function(a,b){ return (b.exact-a.exact)||String(a.c.no).localeCompare(String(b.c.no),"tr",{numeric:true}); });
  m.hidden=hits.length>0; m.textContent="Eşleşen olgu yok.";
  hits.forEach(function(h){
    var c=h.c;
    ul.appendChild(caseRow(c,[DUR[durum(c)],c.tarih,c.grup,grade(c.pdff_med),c.hbv_grup?"HBV":"",c.dislandi?"dışlandı":"","eşleşme: "+h.w.join(", ")].filter(Boolean).join(" · ")));
  });
}

/* tarama (STARD) */
var SCR=[["cekilen","mDIXON-Quant çekilen"],["udff_yok","30 gün içinde UDFF yok"],["uygunsuz","Başka nedenle uygun değil (yaş, eksik kayıt vb.)"]];
var scr={};
function buildScr(){ var box=$("#scr"); SCR.forEach(function(s){ var r=document.createElement("div"); r.className="sr";
  var l=document.createElement("span"); l.textContent=s[1];
  var m=document.createElement("button"); m.type="button"; m.textContent="−"; m.setAttribute("aria-label",s[1]+" azalt");
  var i=document.createElement("input"); i.inputMode="numeric"; i.id="s-"+s[0]; i.value="0"; i.setAttribute("aria-label",s[1]);
  var p=document.createElement("button"); p.type="button"; p.textContent="+"; p.setAttribute("aria-label",s[1]+" artır");
  function set(v){ scr[s[0]]=Math.max(0,v|0); i.value=scr[s[0]]; renderFlow(); }
  m.addEventListener("click",function(){ set((scr[s[0]]||0)-1); });
  p.addEventListener("click",function(){ set((scr[s[0]]||0)+1); });
  i.addEventListener("input",function(){ scr[s[0]]=parseInt(i.value,10)||0; renderFlow(); });
  r.appendChild(l); r.appendChild(m); r.appendChild(i); r.appendChild(p); box.appendChild(r); }); }
function fillScr(){ SCR.forEach(function(s){ $("#s-"+s[0]).value=scr[s[0]]||0; }); renderFlow(); }
function renderFlow(){ var ok=cases.filter(function(c){return !c.dislandi&&!c.hbv_grup}), hb=cases.filter(function(c){return !c.dislandi&&c.hbv_grup}), d=cases.filter(function(c){return c.dislandi});
  function n(f){ return d.filter(function(c){return c[f]}).length; }
  var t=["Çekilen "+(scr.cekilen||0),"30 gün içinde UDFF yok "+(scr.udff_yok||0),"Başka nedenle uygun değil "+(scr.uygunsuz||0),"Formu doldurulan "+cases.length,"Dışlanan "+d.length+" (artefakt "+n("d_art")+", ROI "+n("d_roi")+", USG "+n("d_usg")+", ölçüm "+n("d_olc")+", 30 gün aşımı "+n("sure_disi")+")","HBV, ayrı grup "+hb.length,"Ana analiz "+ok.length];
  var f=$("#flow"); f.textContent=""; t.forEach(function(x,ix){ var s=document.createElement("span"); s.textContent=(ix?"→ ":"")+x; f.appendChild(s); }); }
function saveScr(){ if(!col){ say("Kayıt deposu açılamadı.","err"); return; }
  var o=Object.assign({},scr); o.guncelleme=new Date().toISOString();
  col.doc("tarama").set(o).then(function(){ say("Tarama kaydedildi.","ok"); }).catch(function(){ say("Tarama kaydedilemedi.","err"); }); }

/* dosya kaydetme: iPhone'da paylaşım menüsü, diğerlerinde indirme */
var isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
var standalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
function blobDl(name,data,mime){ var b=new Blob([data],{type:mime}), a=document.createElement("a"); a.href=URL.createObjectURL(b); a.download=name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); },1500); }
function dl(name,data,mime){
  try{
    if(isIOS&&navigator.canShare&&window.File){
      var file=new File([data],name,{type:mime});
      if(navigator.canShare({files:[file]})){
        return navigator.share({files:[file],title:name}).catch(function(e){ if(e&&e.name==="AbortError"){ var x=new Error("declined"); x.code="declined"; throw x; } throw e; });
      }
    }
    blobDl(name,data,mime); return Promise.resolve();
  }catch(e){ return Promise.reject(e); }
}

/* yedekleme ve aktarma */
function xsay(t,cls){ var m=$("#x-msg"); m.hidden=!t; m.textContent=t||""; m.className="fmsg"+(cls?" "+cls:""); }
function exportText(){
  var out=cases.map(function(c){ var o={}; Object.keys(c).forEach(function(k){ if(c[k]!=null&&c[k]!==""&&c[k]!==false) o[k]=c[k]; }); return o; });
  return JSON.stringify({udff:1,t:new Date().toISOString().slice(0,16).replace("T"," "),cases:out,tarama:scr});
}
function renderBackupInfo(){
  var el=$("#yedek-son"), t=null; try{ t=localStorage.getItem(LASTBK); }catch(e){}
  if(!cases.length){ el.textContent="Bu cihazda henüz kayıt yok."; el.className="fmsg"; return; }
  if(!t){ el.textContent=cases.length+" olgu kayıtlı. Henüz yedek alınmadı."; el.className="fmsg err"; return; }
  var d=new Date(t), days=Math.floor((Date.now()-d.getTime())/864e5);
  el.textContent=cases.length+" olgu kayıtlı. Son yedek: "+d.toLocaleDateString("tr-TR")+" "+d.toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit"})+(days>=7?" ("+days+" gün önce)":"")+".";
  el.className="fmsg"+(days>=7?" err":"");
}
function backup(){
  if(!cases.length){ xsay("Yedeklenecek kayıt yok.","err"); return; }
  var name="udff-yedek-"+today()+".json";
  dl(name,exportText(),"application/json").then(function(){
    try{ localStorage.setItem(LASTBK,new Date().toISOString()); }catch(e){}
    renderBackupInfo(); xsay(cases.length+" olgu yedek dosyasına yazıldı ("+name+"). Dosyayı telefon dışında da (e-posta, bulut) saklayın.","ok");
  }).catch(function(e){ if(!e||e.code!=="declined") xsay("Yedek dosyası kaydedilemedi.","err"); });
}
function xcopy(){
  if(!cases.length){ xsay("Kopyalanacak kayıt yok.","err"); return; }
  var txt=exportText(), ta=$("#x-out"); ta.value=txt; ta.hidden=false; ta.focus(); ta.select();
  var fb=function(){ xsay(cases.length+" olgu kutuya yazıldı. Panoya otomatik kopyalanamadı: kutudaki metni seçip kopyalayın."); };
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function(){ xsay(cases.length+" olgu panoya kopyalandı.","ok"); },fb);
    else { var ok=document.execCommand&&document.execCommand("copy"); ok?xsay(cases.length+" olgu panoya kopyalandı.","ok"):fb(); }
  }catch(e){ fb(); }
}
function importRaw(raw,done){
  var d;
  if(!raw){ xsay("Önce kopyaladığınız metni kutuya yapıştırın.","err"); return; }
  try{ d=JSON.parse(raw); }catch(e){ xsay("Metin okunamadı. “Listeyi kopyala” ile alınan metnin ya da yedek dosyasının tamamı gerekli.","err"); return; }
  var list=Array.isArray(d)?d:(d&&Array.isArray(d.cases)?d.cases:null);
  if(!list){ xsay("Metinde olgu listesi bulunamadı.","err"); return; }
  if(!col){ xsay("Kayıt deposu açılamadı.","err"); return; }
  list=list.filter(function(c){ return c&&(c._id||c.no); }).map(function(c){ var o=derive(Object.assign({},c)); o._id=c._id||docId(String(c.no)); return o; });
  var add=list.filter(function(c){ return !cases.some(function(x){ return x._id===c._id; }); });
  var tasks=add.map(function(c){ var o=Object.assign({},c), id=o._id; delete o._id; return col.doc(id).set(o); });
  var scrNew=d&&d.tarama&&!Object.keys(scr).some(function(k){ return scr[k]; });
  if(scrNew){ var so=Object.assign({},d.tarama); so.guncelleme=new Date().toISOString(); tasks.push(col.doc("tarama").set(so)); }
  if(!tasks.length){ xsay("Yeni olgu yok; "+list.length+" olgunun hepsi zaten kayıtlı."); return; }
  xsay(add.length+" olgu ekleniyor…");
  Promise.all(tasks).then(function(){
    xsay(add.length+" yeni olgu eklendi"+(list.length-add.length?" ("+(list.length-add.length)+" zaten vardı, değiştirilmedi)":"")+(scrNew?"; tarama sayıları da alındı":"")+".","ok");
    if(done) done();
  }).catch(function(e){ xsay(e&&e.code==="quota_exceeded"?"Cihaz depolaması doldu; bazı olgular eklenemedi.":"Bazı olgular eklenemedi. Tekrar deneyin.","err"); });
}
function ximport(){ importRaw($("#x-in").value.trim(),function(){ $("#x-in").value=""; }); }
function restoreFile(f){
  if(!f) return;
  var r=new FileReader();
  r.onload=function(){ importRaw(String(r.result||"").trim()); };
  r.onerror=function(){ xsay("Dosya okunamadı.","err"); };
  r.readAsText(f);
}

/* sütunlar */
function KEYS(){ var i, k=["no","tarih","usg_tarih","mr_tarih","grup","onam","yas","cins","boy","kilo","prot","surum","endik","kch","dm","lipid","lab_yok","alt","ast","plt","aclik","hbv","hbvdna","antiviral","gecersiz","oper"];
  UF.forEach(function(f){ for(i=1;i<=5;i++) k.push("u"+i+"_"+f); });
  SF.forEach(function(f){ for(i=1;i<=5;i++) k.push("u"+i+"_"+f); });
  k.push("okur","kor","sectra");
  RF.forEach(function(f){ for(i=1;i<=5;i++) k.push("r"+i+"_"+f); });
  k.push("d_art","d_roi","d_usg","d_olc","notlar"); return k; }

/* UDFF grupları ve çapraz tablo (Excel formülleri) */
function addGroups(XLSX,ws,wb,n,cU,cP,cD,cG,cH){
  var L=XLSX.utils.encode_col, E="'Çapraz tablo'!", T1=E+"$B$3", T2=E+"$B$4", c1=cP+1, c2=cP+2, c3=cP+3;
  for(var R=2;R<=n+1;R++){
    var u=L(cU)+R;
    ws[L(c1)+R]={t:"n",f:'IF('+u+'="","",IF('+u+'>='+T1+',1,0))'};
    ws[L(c2)+R]={t:"n",f:'IF('+u+'="","",IF('+u+'>='+T2+',1,0))'};
    ws[L(c3)+R]={t:"s",f:'IF('+u+'="","",IF('+u+'<'+T1+',"Eşik 1 altı",IF('+u+'<'+T2+',"Eşik 1–2 arası","Eşik 2 ve üstü")))'};
  }
  function rg(c){ return "Veri!$"+L(c)+"$2:$"+L(c)+"$2000"; }
  var D=rg(cD), P=rg(cP), G=rg(cG), HB=rg(cH), C=rg(c3), B1=rg(c1), B2=rg(c2);
  var s=[["PDFF derecesine göre UDFF çapraz tablosu (dışlananlar ve HBV grubu hariç)"],
    ["Eşikleri buradan değiştirebilirsiniz; Veri sayfasındaki UDFF sütunları ve tablolar kendiliğinden güncellenir."],
    ["UDFF eşik 1 (%)",5],["UDFF eşik 2 (%)",7],
    ["Referans: MR-PDFF (Tang): S0 < %6,4 · S1 %6,4–17,4 · S2 %17,4–22,1 · S3 ≥ %22,1. Steatoz = S1 ve üzeri."],[]];
  var cls=["Eşik 1 altı","Eşik 1–2 arası","Eşik 2 ve üstü"], gr=["S0","S1","S2","S3"];
  [["Tümü",null],["Türetme","Türetme"],["Doğrulama","Doğrulama"]].forEach(function(k){
    var base=D+",0,"+HB+",0"+(k[1]?","+G+',"'+k[1]+'"':"");
    var top=s.length+3;
    s.push([k[0]+": PDFF derecesi × UDFF sınıfı"]);
    s.push(["PDFF derecesi"].concat(cls,["Toplam"]));
    gr.forEach(function(g,gi){
      var r=top+gi, row=[g];
      cls.forEach(function(c){ row.push({f:'COUNTIFS('+base+','+P+',"'+g+'",'+C+',"'+c+'")'}); });
      row.push({f:"SUM(B"+r+":D"+r+")"}); s.push(row);
    });
    var row=["Toplam"];
    ["B","C","D","E"].forEach(function(c){ row.push({f:"SUM("+c+top+":"+c+(top+3)+")"}); }); s.push(row);
    s.push([]);
    s.push([k[0]+": steatoz (PDFF ≥ S1) tanısı","Doğru pozitif","Yanlış pozitif","Yanlış negatif","Doğru negatif","Duyarlılık","Özgüllük","PPD","NPD","Doğruluk"]);
    [["UDFF ≥ eşik 1",B1],["UDFF ≥ eşik 2",B2]].forEach(function(b){
      var r=s.length+1, st=P+',"<>S0",'+P+',"<>"';
      s.push([b[0],
        {f:'COUNTIFS('+base+','+st+','+b[1]+',1)'},
        {f:'COUNTIFS('+base+','+P+',"S0",'+b[1]+',1)'},
        {f:'COUNTIFS('+base+','+st+','+b[1]+',0)'},
        {f:'COUNTIFS('+base+','+P+',"S0",'+b[1]+',0)'},
        {f:'IFERROR(B'+r+'/(B'+r+'+D'+r+'),"")'},
        {f:'IFERROR(E'+r+'/(E'+r+'+C'+r+'),"")'},
        {f:'IFERROR(B'+r+'/(B'+r+'+C'+r+'),"")'},
        {f:'IFERROR(E'+r+'/(E'+r+'+D'+r+'),"")'},
        {f:'IFERROR((B'+r+'+E'+r+')/SUM(B'+r+':E'+r+'),"")'}]);
    });
    s.push([]);
  });
  s.push(["Not: Türetme kohortunda bulunan yeni UDFF eşikleri B3–B4'e yazılarak UDFF temelli derecelendirme PDFF dereceleriyle karşılaştırılabilir (ağırlıklı kappa istatistik programında hesaplanır)."]);
  var cs=XLSX.utils.aoa_to_sheet(s.map(function(r){ return r.map(function(v){ return (v&&v.f)?null:v; }); }));
  s.forEach(function(r,ri){ r.forEach(function(v,ci){ if(v&&v.f){ var a=L(ci)+(ri+1); cs[a]=/^IFERROR/.test(v.f)?{t:"n",f:v.f,z:"0.0%"}:{t:"n",f:v.f}; } }); });
  cs["!ref"]="A1:J"+s.length;
  cs["!cols"]=[{wch:34}].concat(Array(9).fill({wch:13}));
  XLSX.utils.book_append_sheet(wb,cs,"Çapraz tablo");
}

/* Excel */
function xlsx(){
  if(!cases.length){ say("İndirilecek kayıt yok.","err"); return; }
  if(!window.XLSX){ say("Excel bileşeni yüklenemedi. CSV indirmeyi deneyin.","err"); return; }
  var i, keys=KEYS();
  var H=["Çalışma no","Kayıt tarihi","USG tarihi","MR tarihi","Grup","Onam (1/0)","Yaş","Cinsiyet","Boy (cm)","Kilo (kg)","MR protokolü","Sekans sürümü","MR endikasyonu","Kronik KC hastalığı","Diyabet (1/0)","Hiperlipidemi öyküsü (1/0)","Laboratuvar yok (1/0)","ALT (U/L)","AST (U/L)","Trombosit (10⁹/L)","Açlık (saat)","HBV","HBV DNA (IU/mL)","Antiviral tedavi","Geçersiz ölçüm sayısı","Operatör"];
  ["UDFF %","ROI derinliği cm"].forEach(function(n){ for(i=1;i<=5;i++) H.push(n+" "+i); });
  ["Vs m/s","E kPa"].forEach(function(n){ for(i=1;i<=5;i++) H.push(n+" "+i); });
  H.push("MR ölçen kişi","Kör ölçüm (1/0)","Sectra’ya eklendi (1/0)");
  ["ROI görüntü no","PDFF %","ROI içi sapma","R2* s⁻¹"].forEach(function(n){ for(i=1;i<=5;i++) H.push(n+" "+(i<=3?"R"+i:"L"+(i-3))); });
  H.push("Dışlama: MR artefaktı (1/0)","Dışlama: ROI alanı yok (1/0)","Dışlama: USG yetersiz (1/0)","Dışlama: ölçüm sayısı yetersiz (1/0)","Notlar");
  var ck=["bmi","udff_n","udff_med3","udff_med","udff_iqr_med","der_med","kpa_n","kpa_med","kpa_iqr_med","pdff_med","pdff_sol","pdff_tum","r2_med","t2","dislandi","gun","sure_disi","hbv_grup","udff_kalite","udff_kalite15","kpa_kalite"];
  H.push("BMI (kg/m²)","Geçerli UDFF sayısı","UDFF medyan ilk 3 (%)","UDFF medyan 5 (%)","UDFF IQR/medyan","UDFF ROI derinliği medyan (cm)","Geçerli sertlik sayısı","Sertlik medyan (kPa)","Sertlik IQR/medyan","PDFF sağ lob medyan (%)","PDFF sol lob medyan (%)","PDFF tüm KC medyan (%)","R2* sağ lob medyan (s⁻¹)","T2* (ms, 1000/R2*)","Dışlandı (1/0)","USG–MR arası (gün)","30 gün aşımı (1/0)","HBV grubu, ana analiz dışı (1/0)","UDFF IQR/medyan > 0,30 (1/0)","UDFF IQR/medyan > 0,15 (1/0)","Sertlik güvenilmez (1/0)","PDFF derecesi (Tang)","UDFF ≥ eşik 1 (1/0)","UDFF ≥ eşik 2 (1/0)","UDFF sınıfı");
  function val(v){ if(v==null||v==="") return null; if(typeof v==="boolean") return v?1:0; if(typeof v==="number") return Math.round(v*1000)/1000; return v; }
  var aoa=[H];
  cases.slice().sort(function(a,b){return String(a.no).localeCompare(String(b.no))}).forEach(function(c){
    var r=keys.map(function(k){return val(c[k])}).concat(ck.map(function(k){return val(c[k])})); r.push(grade(c.pdff_med),null,null,null); aoa.push(r);
  });
  var buf;
  try{
    var ws=XLSX.utils.aoa_to_sheet(aoa); ws["!cols"]=H.map(function(){return {wch:14}});
    var wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,"Veri");
    addGroups(XLSX,ws,wb,aoa.length-1,keys.length+ck.indexOf("udff_med"),H.length-4,keys.length+ck.indexOf("dislandi"),keys.indexOf("grup"),keys.length+ck.indexOf("hbv_grup"));
    buf=XLSX.write(wb,{bookType:"xlsx",type:"array"});
  }catch(e){ say("Excel dosyası oluşturulamadı.","err"); return; }
  dl("udff-olgular-"+today()+".xlsx",buf,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").then(function(){ say("Excel hazır.","ok"); }).catch(function(e){ if(!e||e.code!=="declined") say("Excel indirilemedi.","err"); });
}

/* CSV */
function csv(){
  if(!cases.length){ say("İndirilecek kayıt yok.","err"); return; }
  var keys=KEYS();
  function cell(v){ if(v==null) return ""; if(typeof v==="number") return String(Math.round(v*1000)/1000).replace(".",",");
    if(typeof v==="boolean") return v?"1":"0"; v=String(v); return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; }
  var rows=[keys.join(";")];
  cases.slice().sort(function(a,b){return String(a.no).localeCompare(String(b.no))}).forEach(function(c){ rows.push(keys.map(function(k){return cell(c[k])}).join(";")); });
  var data="﻿"+rows.join("\r\n");
  dl("udff-olgular-"+today()+".csv",data,"text/csv;charset=utf-8").then(function(){ say("CSV hazır.","ok"); }).catch(function(e){ if(!e||e.code!=="declined") say("CSV indirilemedi.","err"); });
}

/* görünüm */
function route(){
  var h=location.hash, v=h==="#liste"?"liste":h==="#ara"?"ara":"form";
  ["form","liste","ara"].forEach(function(n){ $("#view-"+n).hidden=n!==v; $("#tab-"+n).removeAttribute("aria-current"); });
  $("#tab-"+v).setAttribute("aria-current","page");
  $("#btn-save").hidden=v!=="form";
  if(v==="ara"){ renderSearch(); setTimeout(function(){ $("#q").focus(); },50); }
}
window.addEventListener("hashchange",route); route();

var t=null;
document.addEventListener("input",function(e){ if(!e.target.closest("[data-k]")) return; e.target.classList.remove("ai");
  if(e.target.getAttribute("data-k")==="kch"&&e.target.value==="HBV") document.querySelector('[data-k="hbv"]').value="Var"; showCalc(); clearTimeout(t); t=setTimeout(saveDraft,600); });
document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="hidden"){ clearTimeout(t); saveDraft(); } });
$("#btn-save").addEventListener("click",save);
document.querySelector('[data-k="lab_yok"]').addEventListener("change",labState);
$("#btn-del").addEventListener("click",del);
$("#btn-new").addEventListener("click",function(){ clearDraft(); blank(); say("Yeni form."); window.scrollTo(0,0); });
$("#btn-csv").addEventListener("click",csv);
$("#btn-xlsx").addEventListener("click",xlsx);
$("#btn-scr").addEventListener("click",saveScr);
$("#q").addEventListener("input",renderSearch);
$("#btn-xcopy").addEventListener("click",xcopy);
$("#btn-ximp").addEventListener("click",ximport);
$("#btn-yedek").addEventListener("click",backup);
$("#btn-yukle").addEventListener("click",function(){ $("#yedek-in").value=""; $("#yedek-in").click(); });
$("#yedek-in").addEventListener("change",function(){ restoreFile(this.files&&this.files[0]); });
buildScr(); renderFlow();

/* taslak */
blank();
try{ var d=JSON.parse(localStorage.getItem(DRAFT)||"null"); if(d&&d.o){ editing=d.e||null; fill(d.o); $("#btn-del").hidden=!editing; } }catch(e){}

/* kayıt deposunu aç */
try{
  localStorage.setItem("udff-mobil-test","1"); localStorage.removeItem("udff-mobil-test");
  col=makeStore();
  $("#btn-save").disabled=false; say("Hazır. Kayıtlar bu cihazda saklanır.");
  col.onSnapshot(function(snap){
    cases=snap.docs.filter(function(x){return x.id.indexOf("olgu-")===0}).map(function(x){ var o=Object.assign({},x.data()); o._id=x.id; return flags(o); });
    var td=snap.docs.filter(function(x){return x.id==="tarama"})[0];
    scr=td?Object.assign({},td.data()):{}; delete scr.guncelleme; fillScr();
    renderList();
  });
  if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(function(){});
}catch(e){ col=null; say("Bu tarayıcıda kayıt yapılamıyor (gizli sekme olabilir).","err"); }

/* fotoğraftan doldur: kullanıcının kendi Claude API anahtarıyla */
var KEY="udff-mobil-api-anahtari", MODEL="claude-opus-5-5", PER_REQ=8, MAXPX=2000;
var FP=[
"These are photos from a liver-fat research study: ultrasound UDFF (ultrasound-derived fat fraction) and point shear-wave elastography screens, MRI mDIXON-Quant ROI measurements on PDFF and R2*/T2* maps, lab result sheets and patient info. They may be phone photos of a monitor. The photos are given in the order the user took them.",
"Extract ONLY the measurement values you can actually read. NEVER output patient names, ID numbers, file/protocol numbers or dates of birth.",
"Rules:",
"- yas = age in years; cins K=female E=male; boy in cm; kilo in kg; alt/ast in U/L; plt = platelets in 10^9/L (same number as 10^3/uL); gecersiz = number of invalid/failed ultrasound measurements if the device shows it.",
"- udff: one item per distinct UDFF measurement, in measurement order (use the measurement number or time on screen if visible, otherwise photo order). udff in %, der = ROI depth (Depth) in cm.",
"- swe: one item per distinct shear-wave measurement in order; vs = shear wave speed m/s, kpa = elasticity kPa.",
"- If one screen or results table lists several measurements, include each one. Do not list the same measurement twice even if it appears in two photos. Ignore summary rows (median, mean, IQR).",
"- mr: one item per ROI. ROI on a fat-fraction/PDFF map: mean value in % goes in pdff, ROI standard deviation in sd. ROI on an R2* map: mean in s^-1 goes in r2; if only T2* in ms is shown, r2 = 1000/T2*. img = image/slice number shown on screen. lob = sag (right lobe) or sol (left lobe) only if clearly labeled or anatomically unambiguous, else null.",
"- Use null or an empty array when something is not visible. Do not guess.",
"- not: a short note IN TURKISH about anything unreadable or uncertain, or an empty string."
].join("\n");
var NUM={anyOf:[{type:"number"},{type:"null"}]}, STRN={anyOf:[{type:"string"},{type:"null"}]};
function obj(props){ return {type:"object",additionalProperties:false,required:Object.keys(props),properties:props}; }
var SCHEMA=obj({
  yas:NUM, cins:{anyOf:[{type:"string",enum:["K","E"]},{type:"null"}]}, boy:NUM, kilo:NUM, alt:NUM, ast:NUM, plt:NUM, gecersiz:NUM,
  udff:{type:"array",items:obj({udff:{type:"number"},der:NUM})},
  swe:{type:"array",items:obj({vs:NUM,kpa:NUM})},
  mr:{type:"array",items:obj({img:STRN,pdff:NUM,sd:NUM,r2:NUM,lob:{anyOf:[{type:"string",enum:["sag","sol"]},{type:"null"}]}})},
  not:{type:"string"}
});
var fCtl=null, useFallbacks=true;
function getKey(){ try{ return localStorage.getItem(KEY)||""; }catch(e){ return ""; } }
function fsay(t,cls){ var m=$("#f-msg"); m.hidden=!t; m.textContent=t||""; m.className="fmsg"+(cls?" "+cls:""); }
function keyView(){ var k=!!getKey(); $("#f-key").hidden=k; $("#f-ready").hidden=!k; }
$("#btn-key").addEventListener("click",function(){
  var v=$("#f-keyin").value.trim();
  if(!/^sk-ant-/.test(v)){ fsay("Bu bir Claude API anahtarına benzemiyor; “sk-ant-” ile başlamalı.","err"); return; }
  try{ localStorage.setItem(KEY,v); }catch(e){ fsay("Anahtar kaydedilemedi.","err"); return; }
  $("#f-keyin").value=""; keyView(); fsay("Anahtar bu cihaza kaydedildi. Artık fotoğraf seçebilirsiniz.","ok");
});
$("#btn-keyx").addEventListener("click",function(){ try{ localStorage.removeItem(KEY); }catch(e){} keyView(); fsay("Anahtar silindi. Yeni anahtarı yazıp kaydedin."); });
keyView();

function fld(k){ return document.querySelector('[data-k="'+k+'"]'); }
function empty(k){ var el=fld(k); return !!el&&el.value.trim()===""; }
function put(k,v){
  var el=fld(k); if(!el||el.disabled||v==null||v===""||el.value.trim()!=="") return 0;
  if(el.hasAttribute("data-n")){ v=num(v); if(v==null) return 0; el.value=String(Math.round(v*1000)/1000).replace(".",","); }
  else if(el.tagName==="SELECT"){ v=String(v); if(![].some.call(el.options,function(o){return o.value===v})) return 0; el.value=v; }
  else el.value=String(v);
  el.classList.add("ai"); return 1;
}
function slot(idx,k){ for(var j=0;j<idx.length;j++) if(empty(k.replace("#",idx[j]))) return idx[j]; return null; }
function merge(r){
  var n=0, lost=0; if(!r||typeof r!=="object") return {n:0,lost:0,not:""};
  ["yas","cins","boy","kilo","alt","ast","plt","gecersiz"].forEach(function(k){ n+=put(k,r[k]); });
  var all=[1,2,3,4,5];
  (Array.isArray(r.udff)?r.udff:[]).forEach(function(m){ if(!m||num(m.udff)==null) return; var i=slot(all,"u#_udff"); if(i==null){lost++;return;} n+=put("u"+i+"_udff",m.udff)+put("u"+i+"_der",m.der); });
  (Array.isArray(r.swe)?r.swe:[]).forEach(function(m){ if(!m||(num(m.vs)==null&&num(m.kpa)==null)) return;
    var i=null; for(var j=1;j<=5;j++) if(empty("u"+j+"_vs")&&empty("u"+j+"_kpa")){i=j;break;}
    if(i==null){lost++;return;} n+=put("u"+i+"_vs",m.vs)+put("u"+i+"_kpa",m.kpa); });
  (Array.isArray(r.mr)?r.mr:[]).forEach(function(m){ if(!m) return;
    var idx=m.lob==="sag"?[1,2,3]:m.lob==="sol"?[4,5]:all, i;
    if(num(m.pdff)!=null){ i=slot(idx,"r#_pdff"); if(i==null){lost++;return;} n+=put("r"+i+"_pdff",m.pdff)+put("r"+i+"_sd",m.sd)+put("r"+i+"_img",m.img)+put("r"+i+"_r2",m.r2); }
    else if(num(m.r2)!=null){ i=slot(m.lob==="sol"?[4,5]:[1,2,3,4,5],"r#_r2"); if(i==null){lost++;return;} n+=put("r"+i+"_r2",m.r2); }
  });
  return {n:n,lost:lost,not:typeof r.not==="string"?r.not.trim():""};
}

/* fotoğrafı küçült (API görsel sınırı 5 MB) ve base64 JPEG'e çevir */
function loadBitmap(file){
  if(window.createImageBitmap) return createImageBitmap(file,{imageOrientation:"from-image"}).catch(function(){ return loadImg(file); });
  return loadImg(file);
}
function loadImg(file){ return new Promise(function(res,rej){ var u=URL.createObjectURL(file), im=new Image(); im.onload=function(){ res(im); setTimeout(function(){URL.revokeObjectURL(u);},0); }; im.onerror=function(){ URL.revokeObjectURL(u); var e=new Error("image"); e.code="image_rejected"; rej(e); }; im.src=u; }); }
function toJpeg(file){
  return loadBitmap(file).then(function(bm){
    var w=bm.width, h=bm.height, s=Math.min(1,MAXPX/Math.max(w,h)), c=document.createElement("canvas");
    c.width=Math.round(w*s); c.height=Math.round(h*s); c.getContext("2d").drawImage(bm,0,0,c.width,c.height);
    if(bm.close) bm.close();
    return c.toDataURL("image/jpeg",0.85).split(",")[1];
  });
}

function askClaude(images,batch,total,signal){
  var client=new window.Anthropic({apiKey:getKey(),dangerouslyAllowBrowser:true,maxRetries:2,timeout:180000});
  var content=images.map(function(d){ return {type:"image",source:{type:"base64",media_type:"image/jpeg",data:d}}; });
  content.push({type:"text",text:FP+(total>1?"\n\nThis is batch "+batch+" of "+total+".":"")});
  var req={model:MODEL,max_tokens:16000,output_config:{effort:"high",format:{type:"json_schema",schema:SCHEMA}},messages:[{role:"user",content:content}]};
  if(useFallbacks){ req.betas=["server-side-fallback-2026-07-01"]; req.fallbacks="default"; }
  return client.beta.messages.create(req,{signal:signal}).catch(function(e){
    if(useFallbacks&&e&&e.status===400&&/fallback/i.test(String(e.message))){ useFallbacks=false; return askClaude(images,batch,total,signal); }
    throw e;
  }).then(function(r){
    if(r&&r.stop_reason==="refusal"){ var x=new Error("refused"); x.code="refused"; throw x; }
    if(r&&r.stop_reason==="max_tokens"){ var y=new Error("max"); y.code="invalid_json"; throw y; }
    var t=(r&&r.content||[]).filter(function(b){return b.type==="text"}).map(function(b){return b.text}).join("");
    try{ return JSON.parse(t); }catch(e){ var z=new Error("json"); z.code="invalid_json"; throw z; }
  });
}
function fErr(e){
  var A=window.Anthropic||{}, st=e&&e.status, msg=String(e&&e.message||"");
  if(e&&(e.name==="AbortError"||(A.APIUserAbortError&&e instanceof A.APIUserAbortError))) return null;
  if(st===401) return "API anahtarı geçersiz. “API anahtarını değiştir” ile doğru anahtarı girin.";
  if(st===403) return "Bu API anahtarının bu işleme izni yok.";
  if(st===400&&/credit|balance|billing/i.test(msg)) return "Claude hesabınızda kredi kalmamış. console.anthropic.com > Billing bölümünden kredi ekleyin.";
  if(st===400&&/image/i.test(msg)) return "Bir fotoğraf okunamadı (biçim veya boyut). Başka bir fotoğraf deneyin.";
  if(st===413) return "Fotoğraflar çok büyük. Daha az fotoğrafla tekrar deneyin.";
  if(st===429) return "Kullanım sınırına ulaşıldı. Biraz sonra tekrar deneyin.";
  if(st===529||st>=500) return "Claude şu an yoğun. Birkaç dakika sonra tekrar deneyin.";
  if(e&&e.code==="image_rejected") return "Bir fotoğraf açılamadı. Başka bir fotoğraf deneyin.";
  if(e&&e.code==="invalid_json") return "Fotoğraflardan değer çıkarılamadı. Daha net bir fotoğrafla tekrar deneyin.";
  if(e&&e.code==="refused") return "Bu fotoğraflar işlenemedi.";
  if(!navigator.onLine) return "İnternet bağlantısı yok. Fotoğraf okuma için internet gerekir.";
  return "Okuma sırasında bağlantı hatası oldu. Tekrar deneyin.";
}
function readPhotos(files){
  if(!files||!files.length) return;
  if(!window.Anthropic){ fsay("Claude bileşeni yüklenemedi. Uygulamayı internete bağlıyken yeniden açın.","err"); return; }
  if(!getKey()){ keyView(); fsay("Önce API anahtarını girin.","err"); return; }
  files=[].slice.call(files); var chunks=[]; for(var i=0;i<files.length;i+=PER_REQ) chunks.push(files.slice(i,i+PER_REQ));
  fCtl=new AbortController(); var sig=fCtl.signal, tot={n:0,lost:0,notes:[]}, k=0;
  $("#btn-foto").disabled=true; $("#btn-fstop").hidden=false;
  function step(){
    if(k>=chunks.length) return Promise.resolve();
    if(sig.aborted){ var a=new Error("abort"); a.name="AbortError"; return Promise.reject(a); }
    fsay(files.length+" fotoğraf okunuyor…"+(chunks.length>1?" ("+(k+1)+"/"+chunks.length+")":"")+" Bu 1–2 dakika sürebilir.");
    return Promise.all(chunks[k].map(toJpeg)).then(function(imgs){ return askClaude(imgs,k+1,chunks.length,sig); }).then(function(r){
      var m=merge(r); tot.n+=m.n; tot.lost+=m.lost; if(m.not) tot.notes.push(m.not); showCalc(); saveDraft(); k++; return step();
    });
  }
  step().then(function(){
    var t=tot.n?tot.n+" alan dolduruldu. Renkli alanları kontrol edip Kaydet’e basın.":"Doldurulacak yeni değer bulunamadı (alanlar dolu olabilir).";
    if(tot.lost) t+="\n"+tot.lost+" ölçüm için boş satır kalmadı, yazılmadı.";
    if(tot.notes.length) t+="\nNot: "+tot.notes.join(" ");
    fsay(t,tot.n?"ok":"");
    var first=document.querySelector(".ai"); if(first) first.scrollIntoView({block:"center",behavior:"smooth"});
  }).catch(function(e){
    showCalc(); saveDraft(); var m=fErr(e);
    if(m==null) fsay(tot.n?"Durduruldu. "+tot.n+" alan dolduruldu.":"Durduruldu.");
    else fsay((tot.n?tot.n+" alan dolduruldu, sonra hata oldu. ":"")+m,"err");
  }).then(function(){ $("#btn-foto").disabled=false; $("#btn-fstop").hidden=true; fCtl=null; });
}
$("#btn-foto").addEventListener("click",function(){ $("#f-in").value=""; $("#f-in").click(); });
$("#f-in").addEventListener("change",function(){ readPhotos(this.files); });
$("#btn-fstop").addEventListener("click",function(){ if(fCtl) fCtl.abort(); });

/* çevrimdışı çalışma */
if("serviceWorker" in navigator&&/^https?:$/.test(location.protocol)){
  window.addEventListener("load",function(){ navigator.serviceWorker.register("sw.js").catch(function(){}); });
}

/* ana ekrana ekleme ipucu */
var deferred=null, HIDE="udff-mobil-kurulum-gizle";
function hidden(){ try{ return localStorage.getItem(HIDE)==="1"; }catch(e){ return false; } }
function showInstall(txt,btn){ if(standalone||hidden()) return; $("#install-txt").textContent=txt; $("#btn-install").hidden=!btn; $("#install").hidden=false; }
$("#btn-install-x").addEventListener("click",function(){ $("#install").hidden=true; try{ localStorage.setItem(HIDE,"1"); }catch(e){} });
window.addEventListener("beforeinstallprompt",function(e){ e.preventDefault(); deferred=e; showInstall("Bu formu telefonunuza uygulama olarak yükleyebilirsiniz: ana ekranda simgesiyle açılır, internetsiz çalışır.",true); });
$("#btn-install").addEventListener("click",function(){ if(!deferred) return; deferred.prompt(); deferred.userChoice.then(function(){ deferred=null; $("#install").hidden=true; }); });
window.addEventListener("appinstalled",function(){ $("#install").hidden=true; });
if(isIOS&&!standalone) showInstall("Uygulama olarak kullanmak için Safari’de alttaki Paylaş düğmesine (kare ve yukarı ok) dokunun, sonra “Ana Ekrana Ekle”yi seçin. Kayıtlar ana ekrandaki uygulamada ayrı tutulur; olguları oradan girin.",false);
})();
