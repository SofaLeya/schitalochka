/* Вупсень: локальный read-only помощник. Без сети, без записи профиля, без переписки. */
(function(root){
  var host=null,skills=[];
  function norm(s){
    return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9\s]/g,' ').replace(/\s+/g,' ').trim();
  }
  function dist(a,b){
    if(a===b)return 0;
    var m=a.length,n=b.length,i,j,prev=[],cur=[],t;
    if(!m)return n;if(!n)return m;
    for(j=0;j<=n;j++)prev[j]=j;
    for(i=1;i<=m;i++){
      cur=[i];
      for(j=1;j<=n;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a.charAt(i-1)===b.charAt(j-1)?0:1));
      t=prev;prev=cur;cur=t;
    }
    return prev[n];
  }
  function nearTok(tok,word){
    if(!tok||!word)return false;
    if(tok===word||tok.indexOf(word)===0||word.indexOf(tok)===0&&tok.length>=4)return true;
    var max=word.length<=4?1:word.length<=7?2:3;
    return Math.abs(tok.length-word.length)<=max&&dist(tok,word)<=max;
  }
  function hasAny(tokens,words){
    return tokens.some(function(tok){return words.some(function(w){return nearTok(tok,w)})});
  }
  function hasZero(q,tokens){
    return /(^|\s)(0|ноль|нуль|нол)(\s|$)/.test(q)||hasAny(tokens,['ноль','нуль','нулём']);
  }
  function money(n){return host&&host.money?host.money(n):String(n)}
  function dlabel(d){return host&&host.dateLabel?host.dateLabel(d):d}
  function clarify(text){
    return {ok:false,skill:null,intent:null,needClarify:true,text:text||'Не понял вопрос. Можно спросить: почему такой лимит, сколько можно потратить сегодня, до какого числа временный лимит или почему сегодня доступно 0.',amounts:null,dates:null,reasons:['unknown']};
  }
  function pack(skill,intent,text,snap,reasons){
    return {
      ok:true,skill:skill,intent:intent,needClarify:false,text:text,
      amounts:{limit:snap.limit,left:snap.left,spent:snap.spent,balance:snap.balance,ordinary:snap.ordinary,temp:snap.temp?snap.temp.v:null},
      dates:{today:snap.today,tempUntil:snap.temp?snap.temp.until:null,tempFrom:snap.temp?snap.temp.from:null},
      reasons:reasons||[]
    };
  }
  function srcPhrase(snap){
    if(snap.fxGap)return 'нет курса валюты, поэтому дневной план сейчас 0';
    if(snap.planSrc==='manual')return 'это твоя сумма';
    if(snap.planSrc==='calc')return 'по твоему расчёту';
    if(snap.planSrc==='full')return snap.cycle?'по остатку до ближайшей выплаты':'по вкладке «План»';
    if(snap.planSrc==='income')return 'по доходам и платежам';
    if(snap.planSrc==='irreg')return 'по осторожному доходу';
    if(snap.planSrc==='self')return 'по сумме «Сам себе зарплата»';
    if(snap.planSrc==='none'||!(snap.ordinary>0))return 'план не задан';
    return snap.planSrcLabel||'по текущему плану';
  }
  function leftReasons(snap){
    var r=[];
    if(snap.left==null){r.push('no-plan');return r}
    if(snap.fxGap)r.push('fx-gap');
    if(snap.temp&&!(snap.temp.v>0))r.push('temp-zero');
    if(snap.temp)r.push('temp-limit');
    if(!(snap.limit>0)&&!snap.temp)r.push('no-plan');
    if(snap.spent>0&&snap.limit>0&&snap.spent+1e-9>=snap.limit)r.push(snap.spent>snap.limit?'overspend':'spent-all');
    else if(snap.spent>0)r.push('underspend');
    if(snap.balance<=0)r.push('no-balance');
    else if(snap.left===0&&snap.balance<snap.limit-snap.spent)r.push('balance-cap');
    if(snap.pd&&snap.pd.waitingToday)r.push('waiting-income');
    if(snap.pd&&snap.pd.fxGap)r.push('fx-gap');
    if(snap.pd&&snap.pd.val<=0)r.push('payday-zero');
    if(snap.accounts&&snap.accounts.length>1)r.push('multi-account');
    if(!r.length&&snap.left===0)r.push('zero');
    return r;
  }
  function whyZeroText(snap){
    if(snap.left==null)return 'Сегодня доступно не 0, а план не задан. Без плана приложение не показывает сумму «на сегодня».';
    if(snap.left!==0)return 'Сегодня доступно не 0, а '+money(snap.left)+'.';
    var bits=[];
    if(snap.fxGap)bits.push('нет курса валюты, дневной план посчитан как 0');
    if(snap.temp&&!(snap.temp.v>0))bits.push('временный лимит равен 0 до '+dlabel(snap.temp.until)+' включительно');
    else if(snap.temp)bits.push('действует временный лимит '+money(snap.temp.v)+' до '+dlabel(snap.temp.until));
    if(snap.spent>0&&snap.limit>0&&snap.spent+1e-9>=snap.limit)bits.push('сегодня уже потрачено '+money(snap.spent)+' при лимите '+money(snap.limit));
    if(snap.balance<=0)bits.push('свободных денег на картах нет');
    else if(snap.limit>0&&snap.balance+1e-9<Math.max(0,snap.limit-snap.spent))bits.push('свободных денег меньше остатка лимита: '+money(snap.balance));
    if(snap.pd&&snap.pd.waitingToday&&snap.pd.val<=0)bits.push('сегодня ждут доход, а на жизнь после раскладки не остаётся');
    if(!bits.length)bits.push('по текущим данным на сегодня больше нечего тратить');
    return 'Сегодня доступно 0, потому что '+bits.join('; ')+'.';
  }
  function hasStem(tokens,stems){
    return tokens.some(function(tok){return stems.some(function(st){return tok===st||tok.indexOf(st)===0})});
  }
  function otherTopic(tokens,q){
    return hasStem(tokens,['копилк','зарплат','покупк','месяц','купить','кольц','плюс','минус'])||/сколько будет/.test(q);
  }
  function classifyDayLimit(query){
    var q=norm(query),tokens=q?q.split(' ').filter(Boolean):[];
    if(!q||otherTopic(tokens,q))return null;
    var zero=hasZero(q,tokens);
    var today=hasAny(tokens,['сегодня','сейчас']);
    var limit=hasAny(tokens,['лимит','лимита','лимите','лимиту']);
    var temp=hasAny(tokens,['временный','временного','временным','временно']);
    var why=hasAny(tokens,['почему','зачем','откуда']);
    var which=hasAny(tokens,['какой','такой','какая','какое']);
    var spendVerb=hasAny(tokens,['потратить','потрать','тратить','потратил','потратила']);
    var can=hasAny(tokens,['могу','можно']);
    var available=hasAny(tokens,['доступно']);
    var left=hasAny(tokens,['осталось']);
    var until=hasAny(tokens,['какого','какой','когда','числа','даты','срок','срока','кончится']);
    if(zero&&(today||available)&&(why||available||today))return 'why-zero';
    if(temp&&limit&&(until||why||which||hasAny(tokens,['до'])))return 'temp-until';
    if(temp&&until)return 'temp-until';
    if(today&&(spendVerb||available||(can&&spendVerb)||(hasAny(tokens,['сколько'])&&(spendVerb||can||available||left))))return 'spend-today';
    if(limit&&(why||which))return 'why-limit';
    return null;
  }
  var dayLimitSkill={
    id:'day-limit',
    title:'Дневной лимит',
    match:function(query){
      var intent=classifyDayLimit(query);
      if(intent==='why-zero')return 0.96;
      if(intent==='temp-until')return 0.93;
      if(intent==='spend-today')return 0.9;
      if(intent==='why-limit')return 0.88;
      return 0;
    },
    intent:function(query){
      return classifyDayLimit(query)||'why-limit';
    },
    run:function(query,snap){
      if(!snap||!snap.ok)return clarify('Сейчас нет данных, по которым можно ответить. Цифры не выдумываю.');
      var intent=this.intent(query);
      var reasons=leftReasons(snap);
      if(intent==='temp-until'){
        if(snap.temp)return pack(this.id,intent,'Временный лимит '+money(snap.temp.v)+' в день действует до '+dlabel(snap.temp.until)+' включительно. Обычный план — '+(snap.ordinary>0?money(snap.ordinary)+' в день':'не задан')+'.',snap,['temp-limit']);
        if(snap.tempExpired)return pack(this.id,intent,'Временный лимит уже закончился '+dlabel(snap.tempExpired.until)+'. Сейчас действует обычный план: '+(snap.ordinary>0?money(snap.ordinary)+' в день ('+srcPhrase(snap)+')':'не задан')+'.',snap,['temp-expired']);
        return pack(this.id,intent,'Временного лимита сейчас нет. '+(snap.limit>0?'Обычный лимит '+money(snap.limit)+' в день, '+srcPhrase(snap)+'.':'Дневной план не задан.'),snap,['no-temp']);
      }
      if(intent==='spend-today'){
        if(snap.left==null)return pack(this.id,intent,'План на день не задан, поэтому нельзя сказать, сколько можно потратить сегодня. Цифру не выдумываю.',snap,['no-plan']);
        var extra=snap.temp?' Сейчас потолок задаёт временный лимит до '+dlabel(snap.temp.until)+'.':'';
        return pack(this.id,intent,'Сегодня ещё можно потратить '+money(snap.left)+'. Лимит '+money(snap.limit)+', уже потрачено '+money(snap.spent)+', свободные деньги '+money(snap.balance)+'.'+extra,snap,reasons);
      }
      if(intent==='why-zero')return pack(this.id,intent,whyZeroText(snap),snap,reasons);
      if(snap.fxGap)return pack(this.id,intent,'Лимит сейчас '+money(snap.limit)+' в день, потому что нет курса валюты. Пока курс неизвестен, план на день не считается.',snap,['fx-gap']);
      if(snap.temp)return pack(this.id,intent,'Сейчас лимит '+money(snap.limit)+' в день: действует временный лимит до '+dlabel(snap.temp.until)+' включительно. Обычный план — '+(snap.ordinary>0?money(snap.ordinary)+' ('+srcPhrase(snap)+')':'не задан')+'.',snap,['temp-limit']);
      if(!(snap.limit>0))return pack(this.id,intent,'Дневной лимит не задан. Поэтому нет суммы «можно потратить сегодня».',snap,['no-plan']);
      var cycle=snap.cycle?' До '+dlabel(snap.cycle.next)+' осталось '+snap.cycle.days+' дн.':'';
      return pack(this.id,intent,'Лимит '+money(snap.limit)+' в день, '+srcPhrase(snap)+'. Сегодня уже потрачено '+money(snap.spent)+', ещё можно '+money(snap.left==null?0:snap.left)+'.'+cycle,snap,reasons.concat([snap.planSrc||'plan']));
    }
  };
  function register(skill){
    if(!skill||!skill.id||typeof skill.match!=='function'||typeof skill.run!=='function')return;
    skills=skills.filter(function(s){return s.id!==skill.id});
    skills.push(skill);
  }
  function ask(query){
    var snap=host&&host.read?host.read():null;
    var best=null,score=0;
    skills.forEach(function(skill){
      var s=+skill.match(query)||0;
      if(s>score){score=s;best=skill}
    });
    if(!best||score<0.75)return clarify();
    return best.run(query,snap);
  }
  function mountDemo(){
    var q='';
    try{q=new URLSearchParams(location.search).get('vupsen')||''}catch(e){}
    if(q!=='1'&&q!=='demo')return;
    if(document.getElementById('vupsen-demo'))return;
    var box=document.createElement('section');
    box.id='vupsen-demo';
    box.setAttribute('aria-label','Вупсень, техническое демо');
    box.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:40;background:#14111c;color:#fff;border:1px solid #6a45e8;border-radius:12px;padding:10px;font:14px/1.4 system-ui,sans-serif;max-height:42vh;overflow:auto';
    box.innerHTML='<b>Вупсень · демо</b><p style="margin:6px 0;opacity:.8">Только чтение текущих данных. Переписка не сохраняется.</p><form id="vupsen-form"><input id="vupsen-q" name="q" placeholder="Почему у меня такой лимит?" style="width:100%;box-sizing:border-box;margin-bottom:6px"><button type="submit">Спросить</button></form><pre id="vupsen-out" style="white-space:pre-wrap;margin:8px 0 0"></pre>';
    document.body.appendChild(box);
    box.querySelector('#vupsen-form').addEventListener('submit',function(ev){
      ev.preventDefault();
      var ans=ask(box.querySelector('#vupsen-q').value);
      box.querySelector('#vupsen-out').textContent=JSON.stringify(ans,null,2);
    });
  }
  function attach(next){
    host=next||null;
    if(typeof document!=='undefined'){
      if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountDemo);
      else mountDemo();
    }
  }
  register(dayLimitSkill);
  root.Vupsen={register:register,ask:ask,attach:attach,skills:function(){return skills.map(function(s){return s.id})},norm:norm};
})(typeof window!=='undefined'?window:this);
