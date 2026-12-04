/* Preview adapter. Account balances, split validation and payday eligibility use the app. */
(function(){
  var date='2026-11-25', api=window.__schExpenseFunding, pay=window.__schPayPraise;
  var app=document.getElementById('app');
  function seed(data){
    T=date;
    S=migrate(Object.assign({v:1,setup:1,onb:1,demo:false,simple:true,cur:'RUB',dayLimit:100,
      planFrom:'2026-11-01',accounts:[],entries:[],incomes:[],rules:[],recur:[]},data));
  }
  function expense(data){
    seed({accounts:data.accounts,entries:data.entries});
    var d=data.draft, old=data.old, total=+d.amt;
    if(data.changed){
      d.fundingAmounts={};
      d.fundingAccounts.slice().forEach(function(id){
        api.setAmount(d,id,data.amounts[id]);
        if(!d.fundingAmounts)d.fundingAmounts={};
      });
    }
    if(data.auto){
      var chosen=d.acc;
      d.fundingAccounts=api.accounts().filter(function(a){return a.id!==chosen&&isLive(a)}).map(function(a){return a.id});
    }
    var v=api.validate(d,total,old);
    return {checked:v, accounts:api.accounts().map(function(a){
      return {id:a.id,name:accName(a),type:a.type,available:api.available(a,old,d.date)};
    }), preserved:!!(old&&v.plan&&v.plan.parts===old.funding)};
  }
  function payday(scenario){
    var confirmed=scenario!=='waiting', earmark=scenario==='earmarked';
    var entries=[{id:'spent',type:'e',amt:10,cat:'prod',date:date,acc:'main'}];
    if(confirmed)entries.push({id:'salary-fact',type:'i',amt:50000,cat:'salary',date:date,acc:'main',iid:'salary',payYm:'2026-11'});
    var incomes=[{id:'salary',name:'Зарплата',amt:50000,day:25,acc:'main'}];
    if(scenario!=='received')incomes.push({id:'next',name:'Зарплата',amt:50000,day:10,acc:'main'});
    seed({simple:true,dayLimit:scenario==='tight'||scenario==='earmarked'?4000:2000,
      planCalc:scenario==='received'?{inc:50000,fixed:50000}:null,
      accounts:[{id:'main',name:'Основная карта',type:'main',start:0},{id:'save',name:'Подушка',type:'save',start:0}],
      incomes:incomes,entries:entries,payoutPrefs:earmark?{'src:salary':{mode:'all',allRest:'rules'}}:{}});
    var due=isPayDay(T), got=payDayIncomeReceived(T), reserved=pay.earmarked(), spare=pay.spare(), tip=pay.check();
    var state=!got?'waiting':reserved>0?'earmarked':tip?'spare':spare!=null&&spare<=0?'tight':'received';
    return {state:state,due:due,got:got,reserved:reserved,spare:spare,tip:tip};
  }
  function petCard(data){
    var result=payday(data.scenario);
    var copy={
      waiting:['Зарплата ожидается','Запланирована на сегодня. Когда придёт, отметь поступление.'],
      received:['Зарплата пришла','Поступление уже учтено.'],
      earmarked:['Зарплата для копилок','В этой выплате есть деньги для копилок.'],
      tight:['Зарплата пришла','Пока свободного остатка нет.'],
      spare:['Зарплата пришла','Можно отложить до '+(result.tip?fundingMoney(result.tip.left,'RUB'):'')+', если хочется.']
    }[result.state];
    var mood=result.tip?'joy':'ok';
    var action=result.state==='spare'&&!data.dismissed
      ?'<div class="btns"><button type="button" class="btn sm" data-preview="offer">Отложить</button><button type="button" class="btn sm ghost" data-preview="later">Позже</button></div>':'';
    if(data.dismissed)copy[1]=data.dismissed==='saved'?'В превью перевод отмечен.':'Предложение скрыто.';
    applyPetTheme();
    app.innerHTML='<div class="card monster'+(petBgOn()?' hasbg':'')+'">'+stage(mood,12,0,result.tip?'pay':'')+
      '<div class="mt"><div class="bub" role="status"><b>'+esc(copy[0])+'</b><p>'+esc(copy[1])+'</p></div>'+action+'</div></div>';
    return result;
  }
  function post(message){parent.postMessage(Object.assign({channel:'sch-preview'},message),'*')}
  window.addEventListener('message',function(e){
    var msg=e.data;
    if(e.source!==parent||!msg||msg.channel!=='sch-preview')return;
    try{
      var result=msg.method==='expense'?expense(msg.data):petCard(msg.data);
      post({id:msg.id,result:result});
    }catch(error){post({id:msg.id,error:String(error)})}
  });
  document.addEventListener('click',function(e){
    var btn=e.target.closest('[data-preview],[data-a="petTap"]');
    if(!btn)return;
    e.stopImmediatePropagation();
    if(btn.dataset.preview)post({action:btn.dataset.preview});
    else petReact(btn,false);
  },true);
  dayTick=function(){};
  setTimeout=window.setTimeout.bind(window);
  new ResizeObserver(function(){post({height:app.getBoundingClientRect().height})}).observe(app);
  post({ready:true});
})();
