'use strict';
/* فواتيري — فواتير وعملاء وحساب مديونيات. البيانات على جهاز المستخدم. */
var STORE_KEY='fawater.v1';
var TRIAL_LIMIT=30;
var ACTIVATION_SECRET='FAWATERI-2026';
var state=loadState();
var cart=[], cartCustomerId='', cartCustomerName='', cartDiscount=0, cartPaid='';

function defaultState(){return {settings:{shopName:'نشاطي',owner:'',phone:'',currency:'ج.م',license:'',createdAt:today()},customers:[],invoices:[],counters:{inv:1}};}
function loadState(){try{var r=localStorage.getItem(STORE_KEY);if(!r)return defaultState();var s=JSON.parse(r);var d=defaultState();s.settings=Object.assign(d.settings,s.settings||{});s.counters=Object.assign(d.counters,s.counters||{});s.customers=s.customers||[];s.invoices=s.invoices||[];return s;}catch(e){return defaultState();}}
function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(state));}catch(e){toast('مش قادر أحفظ على الجهاز');}}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function num(n){return (Number(n)||0).toLocaleString('en-US',{maximumFractionDigits:2});}
function money(n){return num(n)+' '+(state.settings.currency||'ج.م');}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function el(id){return document.getElementById(id);}
function $(s,r){return (r||document).querySelector(s);}
function toast(m){var t=el('toast');t.textContent=m;t.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(function(){t.hidden=true;},2600);}
function openModal(title,body,onMount){var r=el('modalRoot');r.innerHTML='<div class="modal-bg" data-close="1"><div class="modal" role="dialog" aria-modal="true"><div class="row between no-print"><h3>'+esc(title)+'</h3><button class="close" type="button" data-close="1" aria-label="إغلاق">✕</button></div><div class="modal-body">'+body+'</div></div></div>';r.querySelectorAll('[data-close="1"]').forEach(function(b){b.addEventListener('click',function(e){if(e.target===b)closeModal();});});if(onMount)onMount($('.modal',r));}
function closeModal(){el('modalRoot').innerHTML='';}

/* الترخيص */
function hashStr(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function norm(s){return String(s||'').trim().replace(/\s+/g,' ').toLowerCase();}
function expectedCode(){var raw=hashStr(norm(state.settings.shopName)+'|'+ACTIVATION_SECRET).toString(36).toUpperCase();return (raw+'000000').slice(0,6);}
function isLicensed(){return !!state.settings.license&&state.settings.license.trim().toUpperCase()===expectedCode();}
function trialLeft(){return Math.max(0,TRIAL_LIMIT-state.invoices.length);}
function canCreate(){return isLicensed()||trialLeft()>0;}
function refreshBadge(){var b=el('trialBadge');if(isLicensed()){b.hidden=false;b.className='badge';b.textContent='نسخة كاملة ✓';}else{b.hidden=false;b.className='badge locked';b.textContent='تجريبي: باقي '+trialLeft()+' فاتورة';}}

var TABS={home:renderHome,customers:renderCustomers,new:renderNew,invoices:renderInvoices,debts:renderDebts,reports:renderReports,settings:renderSettings};
var currentTab='home';
function go(t){currentTab=t;document.querySelectorAll('#tabbar button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-tab')===t);});window.scrollTo(0,0);(TABS[t]||renderHome)();refreshBadge();}
document.addEventListener('DOMContentLoaded',function(){
  el('tabbar').addEventListener('click',function(e){var b=e.target.closest('button[data-tab]');if(b)go(b.getAttribute('data-tab'));});
  el('trialBadge').addEventListener('click',function(){go('settings');});
  go('home');
  if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(function(){});}
});

/* حسابات */
function invPaid(v){return v.paid||0;}
function invDue(v){return Math.max(0,v.total-invPaid(v));}
function customerDebt(id){return state.invoices.filter(function(v){return v.customerId===id;}).reduce(function(s,v){return s+invDue(v);},0);}
function totalDebt(){return state.invoices.reduce(function(s,v){return s+invDue(v);},0);}
function monthStart(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01';}
function paidThisMonth(){return state.invoices.filter(function(v){return v.date>=monthStart();}).reduce(function(s,v){return s+invPaid(v);},0);}
function statusOf(v){var d=invDue(v);return d<=0?['مدفوعة','ok']:(invPaid(v)>0?['مدفوعة جزئيًا','warn']:['غير مدفوعة','bad']);}

/* الرئيسية */
function renderHome(){
  var recent=state.invoices.slice(-5).reverse();
  el('view').innerHTML=''+
   '<h2>أهلاً'+(state.settings.owner?' يا '+esc(state.settings.owner):'')+'</h2>'+
   '<p class="hint">فواتيرك وعملاؤك ومديونياتك في مكان واحد، على جهازك.</p>'+
   '<div class="grid3">'+
     '<div class="stat bad"><span class="k">مديونيات</span><span class="v">'+num(totalDebt())+'</span></div>'+
     '<div class="stat good"><span class="k">محصّل الشهر</span><span class="v">'+num(paidThisMonth())+'</span></div>'+
     '<div class="stat gold"><span class="k">العملاء</span><span class="v">'+state.customers.length+'</span></div>'+
   '</div>'+
   '<div class="row wrap" style="margin:14px 0">'+
     '<button class="btn" type="button" onclick="startInvoice()">🧾 فاتورة جديدة</button>'+
     '<button class="btn ghost" type="button" onclick="openCustomerForm()">➕ عميل جديد</button>'+
     '<button class="btn ghost" type="button" onclick="go(\'debts\')">💰 المديونيات</button>'+
   '</div>'+
   '<div class="sec-title"><h3>آخر الفواتير</h3><button class="btn small ghost" type="button" onclick="go(\'invoices\')">الكل</button></div>'+
   (recent.length?'<div class="list">'+recent.map(invoiceRow).join('')+'</div>':'<div class="card empty">لسه مفيش فواتير. ابدأ بفاتورة جديدة.</div>');
}
function invoiceRow(v){var st=statusOf(v);return '<div class="item" onclick="openInvoice(\''+v.id+'\')"><div class="r"><div><div class="t">'+esc(v.no)+' · '+esc(v.customerName||'بدون اسم')+'</div><div class="s">'+esc(v.date)+'</div></div><div style="text-align:left"><div class="t">'+num(v.total)+'</div><span class="pill '+st[1]+'">'+st[0]+'</span></div></div></div>';}

/* العملاء */
var custQuery='';
function renderCustomers(){
  var q=custQuery.trim().toLowerCase();
  var list=state.customers.slice().sort(function(a,b){return a.name.localeCompare(b.name,'ar');});
  if(q)list=list.filter(function(c){return c.name.toLowerCase().indexOf(q)>-1||(c.phone||'').indexOf(q)>-1;});
  el('view').innerHTML=''+
   '<div class="row between"><h2>العملاء</h2><button class="btn small" type="button" onclick="openCustomerForm()">➕ عميل</button></div>'+
   '<p class="hint">'+state.customers.length+' عميل · إجمالي المديونيات '+money(totalDebt())+'</p>'+
   '<div class="searchbar"><input id="custSearch" type="search" placeholder="دوّر بالاسم أو التليفون" value="'+esc(custQuery)+'"></div>'+
   (list.length?'<div class="list">'+list.map(function(c){var d=customerDebt(c.id);return '<div class="item"><div class="r"><div><div class="t">'+esc(c.name)+'</div><div class="s">'+esc(c.phone||'بدون رقم')+(d>0?' · عليه '+num(d):'')+'</div></div><div style="display:flex;gap:6px"><button class="btn small ghost" type="button" onclick="openCustomerForm(\''+c.id+'\')">تعديل</button><button class="btn small" type="button" onclick="startInvoice(\''+c.id+'\')">فاتورة</button></div></div></div>';}).join('')+'</div>':'<div class="card empty">مفيش عملاء. ضيف أول عميل.</div>');
  var s=el('custSearch');
  if(s)s.addEventListener('input',function(){custQuery=s.value;var p=s.selectionStart;renderCustomers();var n=el('custSearch');n.focus();try{n.setSelectionRange(p,p);}catch(e){}});
}
function openCustomerForm(id){
  var c=id?state.customers.find(function(x){return x.id===id;}):null;
  openModal(c?'تعديل عميل':'عميل جديد',''+
   '<label class="field"><span>الاسم</span><input id="cName" value="'+esc(c?c.name:'')+'" placeholder="اسم العميل"></label>'+
   '<label class="field"><span>التليفون</span><input id="cPhone" inputmode="tel" value="'+esc(c?c.phone:'')+'"></label>'+
   '<label class="field"><span>ملاحظات</span><input id="cNote" value="'+esc(c?c.note:'')+'"></label>'+
   '<button class="btn wide" type="button" id="cSave">حفظ</button>',function(m){
    $('#cSave',m).addEventListener('click',function(){
      var name=el('cName').value.trim();
      if(!name){toast('اكتب اسم العميل');return;}
      var data={name:name,phone:el('cPhone').value.trim(),note:el('cNote').value.trim()};
      if(c)Object.assign(c,data);else state.customers.push(Object.assign({id:uid()},data));
      save();closeModal();toast(c?'تم التعديل':'تمت الإضافة');
      if(currentTab==='customers')renderCustomers();else renderHome();
    });
  });
}

/* فاتورة جديدة */
function startInvoice(customerId){
  cart=[];cartDiscount=0;cartPaid='';
  cartCustomerId=customerId||'';
  var c=customerId?state.customers.find(function(x){return x.id===customerId;}):null;
  cartCustomerName=c?c.name:'';
  go('new');
}
function cartTotals(){
  var sub=cart.reduce(function(s,l){return s+(Number(l.price)||0)*(Number(l.qty)||0);},0);
  var d=Number(cartDiscount)||0;
  return {sub:sub,disc:d,total:Math.max(0,sub-d)};
}
function renderNew(){
  var t=cartTotals();
  el('view').innerHTML=''+
   '<div class="row between"><h2>فاتورة جديدة</h2><button class="btn small ghost" type="button" onclick="startInvoice()">تفريغ</button></div>'+
   '<p class="hint">اختار العميل، اكتب البنود، وحدد المدفوع لو الفاتورة على حساب.</p>'+
   '<div class="card">'+
     '<label class="field"><span>العميل</span><select id="invCustomer">'+
       '<option value="">— اختر عميل —</option>'+
       state.customers.map(function(c){return '<option value="'+c.id+'"'+(c.id===cartCustomerId?' selected':'')+'>'+esc(c.name)+'</option>';}).join('')+
     '</select></label>'+
     '<button class="btn small ghost wide" type="button" onclick="openCustomerForm()">➕ عميل جديد مش في القائمة</button>'+
   '</div>'+
   '<div class="card">'+
     '<div class="sec-title" style="margin-top:0"><h3>بنود الفاتورة</h3><span class="small-muted">'+cart.length+' بند</span></div>'+
     (cart.length?cart.map(function(l,i){return '<div class="cart-line"><div><div class="t">'+esc(l.desc)+'</div><div class="s">'+num(l.price)+' × '+num(l.qty)+' = '+num(l.price*l.qty)+'</div></div><div class="qty"><button type="button" data-dec="'+i+'">−</button><b>'+num(l.qty)+'</b><button type="button" data-inc="'+i+'">+</button></div><button class="btn small danger" type="button" data-del="'+i+'">✕</button></div>';}).join(''):'<div class="empty">مفيش بنود. ضيف بند من تحت.</div>')+
   '</div>'+
   '<div class="card">'+
     '<label class="field"><span>وصف البند</span><input id="lDesc" placeholder="مثال: صيانة تكييف"></label>'+
     '<div class="grid"><label class="field"><span>الكمية</span><input id="lQty" type="number" inputmode="decimal" step="any" value="1"></label>'+
     '<label class="field"><span>السعر</span><input id="lPrice" type="number" inputmode="decimal" step="any" value=""></label></div>'+
     '<button class="btn wide" type="button" id="addLine">إضافة البند</button>'+
   '</div>'+
   (cart.length?'<div class="card">'+
     '<div class="grid"><label class="field"><span>خصم</span><input id="invDiscount" type="number" inputmode="decimal" step="any" value="'+(Number(cartDiscount)||0)+'"></label>'+
     '<label class="field"><span>المدفوع الآن</span><input id="invPaid" type="number" inputmode="decimal" step="any" value="'+(cartPaid===''?t.total:cartPaid)+'"></label></div>'+
     '<div class="total-row"><span>الإجمالي قبل الخصم</span><b>'+money(t.sub)+'</b></div>'+
     '<div class="total-row"><span>الخصم</span><b>'+money(t.disc)+'</b></div>'+
     '<div class="total-row big"><span>الإجمالي</span><b>'+money(t.total)+'</b></div>'+
     '<button class="btn wide" type="button" id="saveInv" style="margin-top:12px">حفظ الفاتورة</button>'+
   '</div>':'');
  var sel=el('invCustomer');
  if(sel)sel.addEventListener('change',function(){cartCustomerId=sel.value;var c=state.customers.find(function(x){return x.id===sel.value;});cartCustomerName=c?c.name:'';});
  el('addLine').addEventListener('click',function(){
    var d=el('lDesc').value.trim(),q=Number(el('lQty').value)||1,p=Number(el('lPrice').value)||0;
    if(!d){toast('اكتب وصف البند');return;}
    cart.push({desc:d,qty:q,price:p});renderNew();
  });
  document.querySelectorAll('[data-inc]').forEach(function(b){b.addEventListener('click',function(){cart[+b.getAttribute('data-inc')].qty+=1;renderNew();});});
  document.querySelectorAll('[data-dec]').forEach(function(b){b.addEventListener('click',function(){var i=+b.getAttribute('data-dec');cart[i].qty=Math.max(1,cart[i].qty-1);renderNew();});});
  document.querySelectorAll('[data-del]').forEach(function(b){b.addEventListener('click',function(){cart.splice(+b.getAttribute('data-del'),1);renderNew();});});
  var dd=el('invDiscount');if(dd)dd.addEventListener('input',function(){cartDiscount=Number(dd.value)||0;renderNew();});
  var pp=el('invPaid');if(pp)pp.addEventListener('input',function(){cartPaid=pp.value;});
  var sv=el('saveInv');if(sv)sv.addEventListener('click',saveInvoice);
}
function saveInvoice(){
  if(!canCreate()){openModal('النسخة التجريبية خلصت','<p>النسخة التجريبية بتسمح بـ'+TRIAL_LIMIT+' فاتورة. فعّل النسخة الكاملة من الإعدادات.</p><button class="btn wide" type="button" onclick="closeModal();go(\'settings\')">الإعدادات والتفعيل</button>');return;}
  if(!cart.length){toast('الفاتورة فاضية');return;}
  if(!cartCustomerId){toast('اختار العميل الأول');return;}
  var t=cartTotals();
  var inv={id:uid(),no:'ف-'+String(state.counters.inv).padStart(4,'0'),date:today(),customerId:cartCustomerId,customerName:cartCustomerName,lines:cart.map(function(l){return {desc:l.desc,qty:l.qty,price:l.price};}),discount:t.disc,total:t.total,paid:cartPaid===''?t.total:(Number(cartPaid)||0),createdAt:new Date().toISOString()};
  state.counters.inv+=1;state.invoices.push(inv);save();
  cart=[];cartDiscount=0;cartPaid='';
  refreshBadge();
  openModal('تم حفظ الفاتورة','<p>'+esc(inv.no)+' بإجمالي <b>'+money(inv.total)+'</b> والمتبقي <b>'+money(invDue(inv))+'</b>.</p><div class="row wrap" style="margin-top:12px"><button class="btn" type="button" onclick="closeModal();printInvoice(\''+inv.id+'\')">🖨️ طباعة</button><button class="btn ghost" type="button" onclick="closeModal();openInvoice(\''+inv.id+'\')">عرض</button><button class="btn ghost" type="button" onclick="closeModal();startInvoice(\''+inv.customerId+'\')">فاتورة جديدة</button></div>');
}

/* الفواتير */
var invFilter='all';
function renderInvoices(){
  var list=state.invoices.slice().reverse();
  if(invFilter!=='all')list=list.filter(function(v){var d=invDue(v);return invFilter==='paid'?d<=0:d>0;});
  var chips=[['all','الكل'],['paid','مدفوعة'],['due','عليها فلوس']];
  el('view').innerHTML='<h2>الفواتير</h2><p class="hint">'+state.invoices.length+' فاتورة · إجمالي '+money(state.invoices.reduce(function(s,v){return s+v.total;},0))+'</p>'+
   '<div class="row wrap" style="margin-bottom:12px">'+chips.map(function(c){return '<button class="btn small '+(invFilter===c[0]?'':'ghost')+'" type="button" onclick="invFilter=\''+c[0]+'\';renderInvoices()">'+c[1]+'</button>';}).join('')+'</div>'+
   (list.length?'<div class="list">'+list.map(invoiceRow).join('')+'</div>':'<div class="card empty">مفيش فواتير هنا.</div>');
}
function openInvoice(id){
  var v=state.invoices.find(function(x){return x.id===id;});if(!v)return;
  var st=statusOf(v);
  openModal('فاتورة '+v.no,'<div class="row between"><span class="pill '+st[1]+'">'+st[0]+'</span><span class="small-muted">'+esc(v.date)+'</span></div>'+
   '<p class="small-muted">'+esc(v.customerName)+'</p>'+
   '<table class="table"><thead><tr><th>البند</th><th>كمية</th><th>سعر</th><th>إجمالي</th></tr></thead><tbody>'+v.lines.map(function(l){return '<tr><td>'+esc(l.desc)+'</td><td>'+num(l.qty)+'</td><td>'+num(l.price)+'</td><td>'+num(l.qty*l.price)+'</td></tr>';}).join('')+'</tbody></table>'+
   '<div class="total-row"><span>الإجمالي</span><b>'+money(v.total)+'</b></div>'+
   '<div class="total-row"><span>المدفوع</span><b>'+money(invPaid(v))+'</b></div>'+
   '<div class="total-row big"><span>المتبقي</span><b>'+money(invDue(v))+'</b></div>'+
   (invDue(v)>0?'<label class="field" style="margin-top:12px"><span>تسجيل دفعة</span><input id="payAmt" type="number" inputmode="decimal" step="any" value="'+invDue(v)+'"></label><button class="btn wide" type="button" id="payBtn">تسجيل الدفعة</button>':'')+
   '<div class="row wrap no-print" style="margin-top:12px"><button class="btn" type="button" onclick="printInvoice(\''+v.id+'\')">🖨️ طباعة</button><button class="btn ghost" type="button" onclick="closeModal()">إغلاق</button></div>',function(m){
     var pb=$('#payBtn',m);
     if(pb)pb.addEventListener('click',function(){
       var amt=Number($('#payAmt',m).value)||0;
       if(amt<=0){toast('اكتب مبلغ صحيح');return;}
       v.paid=Math.min(v.total,(v.paid||0)+amt);save();closeModal();toast('تم تسجيل الدفعة');
       if(currentTab==='debts')renderDebts();else if(currentTab==='invoices')renderInvoices();else renderHome();
     });
   });
}

/* المديونيات */
function renderDebts(){
  var rows=state.customers.map(function(c){return {c:c,d:customerDebt(c.id)};}).filter(function(r){return r.d>0;}).sort(function(a,b){return b.d-a.d;});
  el('view').innerHTML='<h2>المديونيات</h2><p class="hint">إجمالي اللي ليك عند العملاء: <b>'+money(totalDebt())+'</b></p>'+
   (rows.length?'<div class="list">'+rows.map(function(r){return '<div class="item"><div class="r"><div><div class="t">'+esc(r.c.name)+'</div><div class="s">'+esc(r.c.phone||'')+'</div></div><div style="text-align:left"><div class="t" style="color:#b91c1c">'+num(r.d)+'</div><button class="btn small ghost" type="button" onclick="startInvoice(\''+r.c.id+'\')">فاتورة</button></div></div></div>';}).join('')+'</div>':'<div class="card empty">مفيش مديونيات. تمام 👌</div>');
}

/* التقارير */
function renderReports(){
  var list=state.invoices.filter(function(v){return v.date>=monthStart();});
  var total=list.reduce(function(s,v){return s+v.total;},0);
  var paid=list.reduce(function(s,v){return s+invPaid(v);},0);
  var counts={};
  list.forEach(function(v){counts[v.customerName]=(counts[v.customerName]||0)+v.total;});
  var top=Object.keys(counts).map(function(k){return {n:k,t:counts[k]};}).sort(function(a,b){return b.t-a.t;}).slice(0,8);
  el('view').innerHTML='<h2>تقارير الشهر</h2><p class="hint">من '+esc(monthStart())+' لحد النهارده</p>'+
   '<div class="grid"><div class="stat"><span class="k">عدد الفواتير</span><span class="v">'+list.length+'</span></div>'+
   '<div class="stat"><span class="k">إجمالي الفواتير</span><span class="v">'+num(total)+'</span></div>'+
   '<div class="stat good"><span class="k">المحصّل</span><span class="v">'+num(paid)+'</span></div>'+
   '<div class="stat bad"><span class="k">غير محصّل (الشهر)</span><span class="v">'+num(total-paid)+'</span></div></div>'+
   '<div class="sec-title"><h3>أكبر العملاء هذا الشهر</h3></div>'+
   (top.length?'<div class="card"><table class="table"><thead><tr><th>العميل</th><th>الإجمالي</th></tr></thead><tbody>'+top.map(function(r){return '<tr><td>'+esc(r.n)+'</td><td>'+num(r.t)+'</td></tr>';}).join('')+'</tbody></table></div>':'<div class="card empty">مفيش فواتير الشهر ده.</div>')+
   '<p class="hint">كل المديونيات (كل الفترات): '+money(totalDebt())+'</p>';
}

/* الطباعة */
function printInvoice(id){
  var v=state.invoices.find(function(x){return x.id===id;});if(!v)return;
  var s=state.settings;
  var root=el('printRoot')||document.body.appendChild(Object.assign(document.createElement('div'),{id:'printRoot'}));
  root.innerHTML='<div class="invoice-head"><div><div class="shop">'+esc(s.shopName)+'</div>'+(s.phone?'<div class="small-muted">'+esc(s.phone)+'</div>':'')+'</div><div style="text-align:left"><b>فاتورة</b><div class="small-muted">'+esc(v.no)+'</div><div class="small-muted">'+esc(v.date)+'</div></div></div>'+
   '<p>العميل: '+esc(v.customerName)+'</p>'+
   '<table class="table"><thead><tr><th>البند</th><th>كمية</th><th>سعر</th><th>إجمالي</th></tr></thead><tbody>'+v.lines.map(function(l){return '<tr><td>'+esc(l.desc)+'</td><td>'+num(l.qty)+'</td><td>'+num(l.price)+'</td><td>'+num(l.qty*l.price)+'</td></tr>';}).join('')+'</tbody></table>'+
   '<div class="total-row"><span>الإجمالي</span><b>'+money(v.total)+'</b></div><div class="total-row"><span>المدفوع</span><b>'+money(invPaid(v))+'</b></div><div class="total-row big"><span>المتبقي</span><b>'+money(invDue(v))+'</b></div>'+
   '<p class="small-muted" style="margin-top:18px;text-align:center">شكرًا لتعاملكم معنا</p>';
  document.body.classList.add('printing');window.print();
  setTimeout(function(){document.body.classList.remove('printing');root.innerHTML='';},800);
}

/* الإعدادات */
function renderSettings(){
  var s=state.settings,lic=isLicensed();
  el('view').innerHTML='<h2>الإعدادات</h2>'+
   '<div class="card"><label class="field"><span>اسم النشاط</span><input id="sShop" value="'+esc(s.shopName)+'"></label>'+
   '<label class="field"><span>اسمك</span><input id="sOwner" value="'+esc(s.owner)+'"></label>'+
   '<div class="grid"><label class="field"><span>تليفون يظهر في الفاتورة</span><input id="sPhone" inputmode="tel" value="'+esc(s.phone)+'"></label>'+
   '<label class="field"><span>العملة</span><input id="sCurrency" value="'+esc(s.currency)+'"></label></div>'+
   '<button class="btn wide" type="button" id="sSave">حفظ</button></div>'+
   '<div class="card '+(lic?'':'licence-box')+'"><h3 style="margin-top:0">النسخة</h3>'+(lic?'<p>النسخة الكاملة مفعّلة ✓</p>':'<p>انت على النسخة التجريبية. باقي <b>'+trialLeft()+'</b> فاتورة من '+TRIAL_LIMIT+'.</p><label class="field"><span>كود التفعيل</span><input id="sLicense"></label><button class="btn gold wide" type="button" id="sActivate">تفعيل النسخة الكاملة</button><p class="hint" style="margin-top:10px">الكود مربوط باسم النشاط.</p>')+'</div>'+
   '<div class="card"><h3 style="margin-top:0">نسخة احتياطية</h3><p class="hint">البيانات على الجهاز ده بس. نزّل نسخة كل فترة.</p><div class="row wrap"><button class="btn" type="button" onclick="exportBackup()">⬇️ تنزيل نسخة</button><button class="btn ghost" type="button" onclick="document.getElementById(\'impFile\').click()">⬆️ استرجاع</button></div><input id="impFile" type="file" accept="application/json,.json" hidden></div>'+
   '<div class="card"><h3 style="margin-top:0">حاجات تانية</h3><p class="hint">'+state.customers.length+' عميل · '+state.invoices.length+' فاتورة</p><button class="btn danger wide" type="button" onclick="wipeAll()">مسح كل البيانات</button></div>'+
   '<p class="hint" style="text-align:center">فواتيري — نسخة ١.٠</p>';
  el('sSave').addEventListener('click',function(){s.shopName=el('sShop').value.trim()||'نشاطي';s.owner=el('sOwner').value.trim();s.phone=el('sPhone').value.trim();s.currency=el('sCurrency').value.trim()||'ج.م';save();el('shopName').textContent=s.shopName;refreshBadge();toast('تم الحفظ');});
  var a=el('sActivate');
  if(a)a.addEventListener('click',function(){var code=(el('sLicense').value||'').trim().toUpperCase();if(code===expectedCode()){s.license=code;save();refreshBadge();renderSettings();toast('تم التفعيل');}else{toast('الكود مش صح');}});
  el('impFile').addEventListener('change',function(e){var f=e.target.files[0];if(!f)return;var r=new FileReader();r.onload=function(){try{var d=JSON.parse(r.result);if(!d.invoices||!d.customers)throw 0;if(!confirm('هيتم استبدال البيانات الحالية. تمام؟'))return;state=Object.assign(defaultState(),d);save();el('shopName').textContent=state.settings.shopName;go('home');toast('تم الاسترجاع');}catch(err){toast('الملف مش نسخة صحيحة');}};r.readAsText(f);});
}
function exportBackup(){
  var b=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
  var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='fawateri-backup-'+today()+'.json';document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},2000);toast('تم تنزيل النسخة');
}
function wipeAll(){
  if(!confirm('هيتم مسح كل العملاء والفواتير. متأكد؟'))return;
  if(!confirm('آخر تأكيد: مفيش رجوع إلا بنسخة احتياطية.'))return;
  state=defaultState();save();el('shopName').textContent=state.settings.shopName;go('home');toast('تم المسح');
}
