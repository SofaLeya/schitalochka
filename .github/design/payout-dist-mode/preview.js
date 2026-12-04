(function(){
  var raw=/*RAW_MODE*/false;
  var ym='2026-12', day=5, date='2026-12-04';
  var el=function(id){return document.getElementById(id)};
  var occasion, caseId;
  var api=window.__schPayoutDist;
  var accounts=[
    {id:'main',type:'main',start:10000,name:'Основная карта'},
    {id:'health',type:'save',start:0,name:'Аптека'},
    {id:'beauty',type:'save',start:0,name:'Бьюти'},
    {id:'net',type:'save',start:0,name:'Подписки'},
    {id:'sport',type:'save',start:0,name:'Спорт'},
    {id:'fund',type:'save',start:0,name:'Подушка'}
  ];
  var rules=[
    {id:'r1',day:day,acc:'health',amt:670,name:'Аптека'},
    {id:'r2',day:day,acc:'beauty',amt:867,name:'Бьюти'},
    {id:'r3',day:day,acc:'net',amt:75,name:'Подписки'},
    {id:'r4',day:day,acc:'sport',amt:375,name:'Спорт'}
  ];

  function seed(which){
    caseId=which;
    T=date;
    S=migrate({v:1,onb:1,setup:1,demo:false,simple:false,cur:'RUB',planFrom:'2026-12-01',
      accounts:accounts.map(function(a){return Object.assign({},a)}),
      rules:rules.map(function(r){return Object.assign({},r)}),recur:[],rare:[],carry:[],
      incomes:[{id:'salary',name:'Студия «Маяк»',day:day,amt:2736,acc:'main'}],
      entries:[{id:'received',type:'i',iid:'salary',amt:which==='short'?1500:2746,date:date,payYm:ym,acc:'main',cat:'salary'}]});
    occasion=payKey(incomeRows(ym).find(function(r){return r.id==='salary'}));
    if(which==='partial'||which==='rest'){
      setPayoutPref(dayPrefKey(day),{mode:'all',allRest:which==='rest'?'fund':'rules'});
      S.carry=[{id:'carry',acc:'beauty',amt:100,from:'2026-11-05',toPayKey:occasion,toDate:date}];
      S.entries.push({id:'finished-rule',type:'t',amt:1020,date:date,payYm:ym,rule:'r1',from:'main',to:'health',payKey:occasion});
      if(which==='rest')S.entries.push({id:'finished-rest',type:'t',amt:309,date:date,payYm:ym,from:'main',to:'fund',payKey:occasion,allSaveRest:1});
    }
    open();
  }

  function open(){
    el('demo-return').hidden=true;
    var edit=S.entries.some(function(e){return e.type==='t'&&e.payKey===occasion});
    api.open(day,ym,edit,occasion);
    if(!raw&&api.state().allSave)poReplanAllSave();
    update();
  }

  function decorate(){
    var sheet=el('ov').querySelector('.sheet'),ctx=payoutContext(day,ym,occasion);
    var info=poIncome(day,ym,occasion),inc=el('po_inc'),mode=el('po_mode_part').parentNode;
    var list=el('po_list'),carry=el('po_carry'),short=el('po_cl'),legacyTotal=el('po_tot');
    var primary=sheet.querySelector('[data-a=poDo]'),cancel=sheet.querySelector('[data-a=close]');
    sheet.classList.add('payout-preview');
    sheet.setAttribute('aria-labelledby','po_title');
    sheet.innerHTML=
      '<div class="po-head"><h3 id="po_title">Выплата '+dlabel(ctx.date)+'</h3><p class="fine">'+
      esc(ctx.row.name)+' · Зарплата</p></div>'+
      '<div class="po-income"><label for="po_inc">Пришло, ₽</label>'+
      '<div class="po-income-plan"><span class="fine">Ожидалось</span><strong>'+esc(money(info.plan))+'</strong></div></div>'+
      '<div class="po-date-mode"><p class="fine">Только для этой выплаты</p></div>'+
      '<div class="po-list-title"><h4>Копилки</h4><span class="fine">✓ Уже переведено</span></div>'+
      '<div class="po-totals" role="status"><div><span>В копилки</span><strong id="demo-save"></strong></div>'+
      '<div><span>На жизнь останется</span><strong id="demo-life"></strong></div></div>'+
      '<p class="fine" id="demo-over" hidden></p>'+
      '<details><summary>Настроить суммы</summary><div class="po-tools-grid">'+
      '<button class="btn ghost sm" type="button" onclick="poFill(\'plan\')">Восстановить суммы</button>'+
      '<button class="btn ghost sm" type="button" data-distribution-tool onclick="poFill(\'fit\')">Уложиться в выплату</button>'+
      '<button class="btn ghost sm" type="button" data-distribution-tool onclick="poFill(\'order\')">По порядку сверху</button>'+
      '<button class="btn ghost sm" type="button" onclick="poFill(\'zero\')">Обнулить</button></div></details><footer></footer>';
    sheet.querySelector('label[for=po_inc]').appendChild(inc);
    sheet.querySelector('.po-date-mode').prepend(mode);
    el('po_mode_part').textContent='По плану';
    if(carry){
      var help=carry.querySelectorAll(':scope > .fine');
      help[0].textContent='С прошлой выплаты';
      help[1].remove();
      sheet.querySelector('.po-totals').before(carry);
    }
    var listHint=list.querySelector(':scope > p');
    if(listHint)listHint.remove();
    sheet.querySelector('.po-totals').before(list);
    var radios=document.createElement('span');
    radios.hidden=true;
    short.querySelectorAll('input[name=po_m]').forEach(function(input){radios.appendChild(input.parentNode)});
    short.appendChild(radios);
    var shortHint=short.querySelector(':scope > span.fine');
    if(shortHint)shortHint.remove();
    var details=sheet.querySelector('details');
    details.before(short,legacyTotal);
    sheet.querySelector('footer').append(cancel,primary);
  }

  function update(){
    if(!el('demo-save')||!api.state())return;
    var totals=api.totals();
    el('demo-save').textContent=money(totals.sum);
    el('demo-life').textContent=money(totals.life);
    var over=el('demo-over');
    over.hidden=totals.sum<=totals.inc+0.5;
    over.textContent=over.hidden?'':el('po_tot').querySelector('span').textContent.replace(/^больше на /,'Сверх выплаты на ');
    el('po_mode_part').setAttribute('aria-pressed',String(!api.state().allSave));
    el('po_mode_all').setAttribute('aria-pressed',String(api.state().allSave));
    document.querySelectorAll('[data-distribution-tool]').forEach(function(btn){btn.hidden=totals.shortVisible});
    document.querySelectorAll('.po_in').forEach(function(field,i){
      var row=field.parentNode,check=row.querySelector('.po_ck'),name=row.querySelector('.t').textContent;
      field.setAttribute('aria-label','Сумма · '+name);
      check.setAttribute('aria-label','Уже переведено · '+name);
      if(!check.id){
        check.id='po-check-preview-'+i;
        var target=document.createElement('label');
        target.htmlFor=check.id;
        target.className='po-check-target';
        row.appendChild(target);
      }
    });
  }

  var originalOpen=openSheet, originalUpdate=window.poUpd, originalTick=window.poTick;
  openSheet=function(html){originalOpen(html);if(api.state())decorate()};
  window.poUpd=function(){originalUpdate();update()};
  window.poTick=function(check){
    var field=check.parentNode.querySelector('.po_in');
    var reopen=!check.checked&&field.hasAttribute('data-po-paid-carry');
    var selected=api.state().mode;
    originalTick(check);
    if(reopen){
      open();
      if(selected!==api.state().mode)api.mode(selected);
    }else update();
  };

  render=function(){};
  navPush=function(){};
  navBack=function(){};
  dayTick=function(){};
  setTimeout=window.setTimeout.bind(window);
  el('demo-case').addEventListener('change',function(){seed(this.value)});
  el('demo-reopen').addEventListener('click',open);
  document.addEventListener('click',function(e){
    var target=e.target.closest('button[data-a]');
    if(!target||!api.state())return;
    var action=target.dataset.a;
    if(action!=='poDo'&&action!=='close')return;
    setTimeout(function(){
      if(api.state())return;
      el('demo-status').textContent=action==='poDo'?'Раскладка сохранена в превью.':'Раскладка закрыта.';
      el('demo-return').hidden=false;
    },0);
  },true);

  window.payoutPreviewProbe=function(){
    return {caseId:caseId, totals:api.totals(),
      rows:[].slice.call(document.querySelectorAll('.po_in')).map(function(x){
        return {id:x.dataset.rule||x.dataset.carry||x.dataset.acc,done:x.dataset.done||null,amount:+x.value,base:+x.dataset.base};
      }),
      transfers:S.entries.filter(function(e){return e.type==='t'}).map(function(e){return {id:e.id,amt:e.amt,carry:e.carryRestore||null}}),
      receipt:S.entries.find(function(e){return e.type==='i'}).amt,
      prefs:JSON.parse(JSON.stringify(S.payoutPrefs||{})),
      carries:S.carry.length};
  };
  seed('regular');
})();
