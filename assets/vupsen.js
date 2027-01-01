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
    return {ok:false,skill:null,intent:null,needClarify:true,text:text||'Не понял вопрос. Можно спросить: почему такой лимит, сколько можно потратить сегодня, сколько уже потрачено сегодня, до какого числа временный лимит, почему сегодня доступно 0 или можно ли купить что-то за указанную сумму.',amounts:null,dates:null,reasons:['unknown']};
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
    return hasStem(tokens,['копилк','зарплат','месяц','плюс','минус'])||/сколько будет/.test(q);
  }
  function otherDay(tokens){
    return hasAny(tokens,['вчера','завтра','позавчера','послезавтра'])
      ||hasStem(tokens,['январ','феврал','март','апрел','июн','июл','август','сентябр','октябр','ноябр','декабр','понедельник','вторник','сред','четверг','пятниц','суббот','воскресен','недел'])
      ||(hasAny(tokens,['через'])&&hasStem(tokens,['ден','дн','недел','месяц','год']));
  }
  function classifyDayLimit(query){
    var q=norm(query),tokens=q?q.split(' ').filter(Boolean):[];
    if(!q||otherTopic(tokens,q))return null;
    if(hasStem(tokens,['купить','покупк','кольц']))return null;
    var zero=hasZero(q,tokens);
    var today=hasAny(tokens,['сегодня','сейчас']);
    var limit=hasAny(tokens,['лимит','лимита','лимите','лимиту','бюджет','бюджета']);
    var temp=hasAny(tokens,['временный','временного','временным','временно']);
    var why=hasAny(tokens,['почему','зачем','откуда']);
    var which=hasAny(tokens,['какой','такой','какая','какое','маленький','маленьк']);
    var spendInf=hasAny(tokens,['потратить','потрать','тратить']);
    var spentPast=hasAny(tokens,['потратил','потратила','потратили','потрачено']);
    var can=hasAny(tokens,['могу','можно']);
    var available=hasAny(tokens,['доступно']);
    var left=hasAny(tokens,['осталось']);
    var until=hasAny(tokens,['какого','какой','когда','числа','даты','срок','срока','кончится']);
    if(otherDay(tokens))return 'need-date';
    if(zero&&(today||available)&&(why||available||today))return 'why-zero';
    if(temp&&limit&&(until||why||which||hasAny(tokens,['до'])))return 'temp-until';
    if(temp&&until)return 'temp-until';
    if(spentPast&&today&&hasAny(tokens,['сколько'])&&!can)return 'spent-today';
    if(today&&(spendInf||available||(can&&spendInf)||(hasAny(tokens,['сколько'])&&(spendInf||can||available||left)&&!spentPast)))return 'spend-today';
    if(!today&&can&&spendInf&&hasAny(tokens,['сколько']))return 'need-date';
    if(limit&&(why||which))return 'why-limit';
    return null;
  }
  var WORD_AMT={тысяча:1000,тысячи:1000,тысяч:1000,тысячу:1000,тыс:1000};
  var WORD_N={один:1,одна:1,две:2,два:2,три:3,четыре:4,пять:5,шесть:6,семь:7,восемь:8,девять:9,десять:10};
  var CUR_MARKS=[
    ['RUB',/₽|руб(?:лей|ля|ль)?|(^|[^a-z])rub([^a-z]|$)/],
    ['USD',/\$|доллар|(^|[^a-z])usd([^a-z]|$)/],
    ['EUR',/€|евро|(^|[^a-z])eur([^a-z]|$)/],
    ['GBP',/£|фунт|(^|[^a-z])gbp([^a-z]|$)/],
    ['KZT',/₸|тенге|(^|[^a-z])kzt([^a-z]|$)/],
    ['GEL',/₾|(^|[^a-z])gel([^a-z]|$)/],
    ['UAH',/₴|гривн|(^|[^a-z])uah([^a-z]|$)/],
    ['CNY',/¥|юан|(^|[^a-z])cny([^a-z]|$)/],
    ['JPY',/(^|[^a-z])jpy([^a-z]|$)|иен/],
    ['TRY',/₺|(^|[^a-z])try([^a-z]|$)/],
    ['BYN',/(^|[^a-z])byn([^a-z]|$)/],
    ['CHF',/(^|[^a-z])chf([^a-z]|$)/],
    ['PLN',/zł|(^|[^a-z])pln([^a-z]|$)/],
    ['INR',/₹|(^|[^a-z])inr([^a-z]|$)/],
    ['KRW',/₩|(^|[^a-z])krw([^a-z]|$)/],
    ['THB',/฿|(^|[^a-z])thb([^a-z]|$)/],
    ['AMD',/֏|(^|[^a-z])amd([^a-z]|$)/],
    ['AZN',/₼|(^|[^a-z])azn([^a-z]|$)/],
    ['ILS',/₪|(^|[^a-z])ils([^a-z]|$)/],
    ['CAD',/c\$|(^|[^a-z])cad([^a-z]|$)/]
  ];
  var KNOWN_CUR={RUB:1,USD:1,EUR:1,GEL:1,KZT:1,BYN:1,AMD:1,UZS:1,KGS:1,TJS:1,AZN:1,TRY:1,RSD:1,MDL:1,UAH:1,PLN:1,CZK:1,HUF:1,GBP:1,CHF:1,ILS:1,AED:1,THB:1,VND:1,IDR:1,CNY:1,JPY:1,KRW:1,INR:1,MNT:1,CAD:1};
  function detectCurrencies(low){
    var found=[],re=/(?:^|[^a-z])([a-z]{3})(?![a-z])/g,m,code;
    CUR_MARKS.forEach(function(row){
      if(row[1].test(low)&&found.indexOf(row[0])<0)found.push(row[0]);
    });
    while((m=re.exec(low))){
      code=m[1].toUpperCase();
      if(KNOWN_CUR[code]){if(found.indexOf(code)<0)found.push(code)}
      else if(found.indexOf('UNK')<0)found.push('UNK');
    }
    if(/[¥$€£₸₾֏₴₺₼₪฿₫₩₮₹]/.test(low)&&!found.length)found.push('UNK');
    return found;
  }
  // Только одна полностью распознанная сумма. Не превращать "двадцать пять
  // тысяч" в 5 тысяч, "2 млн" в 2 или неизвестную валюту в рубли.
  function scanMoney(low){
    var out=[],re=/(^|[^0-9])([−\-–—]\s*)?((?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+)|\d+)(?:[.,](\d{1,2})(?!\d))?(?:\s*([кk]|тыс(?:яча|ячи|яч|ячу)?)(?![а-яa-z0-9])\.?)?/g,m;
    while((m=re.exec(low))){
      var n=Number(m[3].replace(/[ \u00a0\u202f]/g,'')+(m[4]?'.'+m[4]:''));
      if(m[5])n*=1000;
      if(m[2])n=-n;
      out.push({amount:n,start:m.index+m[1].length,end:re.lastIndex});
    }
    var words=/(^|[^а-яa-z0-9])(один|одна|две|два|три|четыре|пять|шесть|семь|восемь|девять|десять)\s+(тысяча|тысячи|тысяч|тысячу|тыс)(?![а-яa-z0-9])/g;
    while((m=words.exec(low)))out.push({amount:WORD_N[m[2]]*WORD_AMT[m[3]],start:m.index+m[1].length,end:words.lastIndex});
    return out;
  }
  function parsePurchaseAmount(query,snap){
    var low=String(query||'').toLowerCase().replace(/ё/g,'е'),q=norm(low),tokens=q?q.split(' ').filter(Boolean):[];
    if(otherDay(tokens)||/(^|\s)(май|мая|мае|маю|весной|летом|осенью|зимой|потом|позже)(\s|$)/.test(q)||/(^|\s)(?:следующ[а-я]*|будущ[а-я]*|конце|начале)\s+(?:месяц[а-я]*|год[а-я]*|недел[а-я]*)(\s|$)/.test(q)||/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(low))
      return {needClarify:true,text:'Покупку оцениваю только на сегодня. Уточни дату и сумму.'};
    var profile=(snap&&snap.cur)||'RUB';
    var curs=detectCurrencies(low);
    if(curs.indexOf('UNK')>=0)return {needClarify:true,text:'Валюта суммы неясна. Уточни сумму в валюте профиля.'};
    if(curs.length>1)return {needClarify:true,text:'В вопросе несколько валют. Уточни одну сумму в валюте профиля.'};
    var amounts=scanMoney(low);
    var unclear={needClarify:true,text:'Назови одну точную сумму покупки, например 5 000 или 5к, и валюту. Ничего не угадываю.'};
    if(amounts.length!==1)return unclear;
    var a=amounts[0],amount=a.amount,rest=low.slice(0,a.start)+' '+low.slice(a.end);
    if(!(amount>0)||!Number.isFinite(amount)||amount>Number.MAX_SAFE_INTEGER/100||/(?:^|[^а-я])минус(?:$|[^а-я])|[−\-–—]\s*$/.test(low.slice(0,a.start)))
      return {needClarify:true,text:'Сумма покупки должна быть положительной. Уточни сумму.'};
    // Любой оставшийся числительный/множитель означает, что выражение
    // разобрано не целиком; не принимаем даже одну найденную цифру.
    if(/(^|\s)(?:нол[ьяь]?|нуль|один|одна|две|два|три|четыре|пять|шесть|семь|восемь|девять|десят[а-я]*|[а-я]+надцать|двадцать|тридцать|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяносто|сто|двести|триста|четыреста|[а-я]+сот|полтор[аы]|тыс[а-я]*|млн|миллион[а-я]*|млрд|миллиард[а-я]*)(\s|$)/.test(norm(rest)))return unclear;
    // После суммы допускаем только известные обозначения валют и слова
    // уточнения сегодняшней покупки. Незнакомое название/множитель — вопрос.
    var suffix=low.slice(a.end).trim().replace(/^[\s.,!?]+|[\s.,!?]+$/g,'');
    if(suffix&&!/^(?:(?:₽|\$|€|£|₸|₾|₴|¥|₺|֏|₼|₪|₹|₩|฿|руб(?:\.|лей|ля|ль)?|евро|доллар(?:а|ов)?|фунт(?:а|ов)?|тенге|грив(?:ен|на|ны)|юан(?:ь|я|ей)|иен(?:а|ы)?|[a-z]{3})(?:\s+|$))?(?:(?:сегодня|сейчас|могу|можно|купить|хватит|ли|потратить)(?:\s+|$))*$/.test(suffix))return unclear;
    if(/(^|\s)(белорусск[а-я]*|турецк[а-я]*|шведск[а-я]*|норвежск[а-я]*|датск[а-я]*|канадск[а-я]*|австралийск[а-я]*|сингапурск[а-я]*|гонконгск[а-я]*|новозеландск[а-я]*|лир[а-я]*|крон[а-я]*|песо|динар[а-я]*|дирхам[а-я]*|шекел[а-я]*|рупи[а-я]*|форинт[а-я]*|вон[а-я]*|сумах|сом(?:а|ов|ах|ами)?)(\s|$)/.test(norm(rest)))return unclear;
    var foundCur=curs[0]||null;
    if(foundCur&&foundCur!==profile){
      if(!host||!host.convert)return {needClarify:true,text:'Сумма в другой валюте. Уточни сумму в валюте профиля.'};
      var conv=host.convert(amount,foundCur);
      if(!conv||!conv.ok||!(conv.amount>0)||!Number.isFinite(conv.amount))return {needClarify:true,text:'Нет надёжного курса для этой валюты. Уточни сумму в валюте профиля.'};
      amount=conv.amount;
    }
    return {amount:amount};
  }
  function classifyPurchase(query){
    var q=norm(query),tokens=q?q.split(' ').filter(Boolean):[];
    if(!q)return 0;
    var buy=hasStem(tokens,['купить','покупк','кольц']);
    if(otherTopic(tokens,q)&&!buy)return 0;
    var whatIf=/что будет/.test(q)||hasAny(tokens,['если']);
    var spend=hasAny(tokens,['потратить','потрачу','потратишь','потрат']);
    var enough=hasAny(tokens,['хватит','хватитли'])||/хватит ли/.test(q);
    if(buy||(whatIf&&spend)||(enough&&(buy||hasStem(tokens,['покупк'])||/\d/.test(q)||hasAny(tokens,['тысяч','тысячи','тысячу','к']))))return 0.97;
    return 0;
  }
  var dayLimitSkill={
    id:'day-limit',
    title:'Дневной лимит',
    match:function(query){
      var intent=classifyDayLimit(query);
      if(intent==='why-zero')return 0.96;
      if(intent==='temp-until')return 0.93;
      if(intent==='spend-today'||intent==='spent-today')return 0.9;
      if(intent==='why-limit')return 0.88;
      if(intent==='need-date')return 0.86;
      return 0;
    },
    intent:function(query){
      return classifyDayLimit(query)||'why-limit';
    },
    run:function(query,snap){
      if(!snap||!snap.ok)return clarify('Сейчас нет данных, по которым можно ответить. Цифры не выдумываю.');
      var intent=this.intent(query);
      var reasons=leftReasons(snap);
      if(intent==='need-date')return clarify('Уточни дату: сегодня или другой день? За другой день этими данными не отвечаю.');
      if(intent==='spent-today')return pack(this.id,intent,'Сегодня уже потрачено '+money(snap.spent)+'.',snap,['spent-today']);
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
  function matchSkill(query,snap){
    var best=null,score=0;
    skills.forEach(function(skill){
      var s=+skill.match(query,snap)||0;
      if(s>score){score=s;best=skill}
    });
    return {best:best,score:score};
  }
  function skillIsClarify(skill,query){
    if(!skill)return true;
    if(skill.id==='day-limit')return classifyDayLimit(query)==='need-date';
    if(skill.id==='spend'){var c=classifySpend(query);return !c||c.intent==='need-period'}
    if(skill.id==='ahead'){var a=classifyAhead(query);return !a||a.intent==='need-clarify'}
    if(skill.id==='piggies')return piggyIntent(query)==='need-intent';
    return false;
  }
  function followupCue(query){
    return /^(а|и)(?:\s|$)/.test(norm(query));
  }
  function unsupportedFollowDate(tokens){
    return hasAny(tokens,['завтра','послезавтра','позавчера'])||otherDay(tokens.filter(function(tok){return tok!=='вчера'&&tok!=='сегодня'&&tok!=='сейчас'}));
  }
  function onlyKnown(tokens,ok){
    return tokens.every(function(tok){return ok(tok)});
  }
  function livePiggy(id){
    var list=(host&&host.piggies?host.piggies():null)||[];
    return list.filter(function(p){return p.id===id})[0]||null;
  }
  function dialogRewrite(query,previous){
    var last=previous&&previous.answer;
    if(!last||!last.ok||last.needClarify||!followupCue(query))return null;
    var p=spendTokens(query),q=p.q,tokens=p.tokens;
    var spendPeriod=last.skill==='spend'&&(last.intent==='spent-month'||last.intent==='spent-prev-month'||last.intent==='spent-yesterday'||last.intent==='spent-today-all')
      ||last.skill==='day-limit'&&last.intent==='spent-today';
    if(last.skill==='spend'&&(last.intent==='avg-month'||last.intent==='over-today')){
      if(!onlyKnown(tokens,function(tok){
        if(['а','и','я','за','в','во','сколько','скока','скоко','прошлый','прошлом','прошлого','предыдущий','предыдущем','предыдущего','этот','этом','этого','текущий','текущем','текущего','вчера','сегодня','сейчас'].indexOf(tok)>=0)return true;
        return hasStem([tok],['месяц']);
      }))return null;
      return {clarify:'Это другой показатель, общий итог периода не подставляю. Уточни: средний расход, перерасход или траты за вчера, сегодня, этот месяц или прошлый месяц.'};
    }
    if(spendPeriod){
      if(unsupportedFollowDate(tokens)||hasStem(tokens,['недел','год','январ','феврал','март','апрел','июн','июл','август','сентябр','октябр','ноябр','декабр'])||tokens.some(function(tok){return tok==='май'||tok==='мая'||tok==='мае'}))
        return {clarify:'Будущие или другие даты в этот короткий вопрос не подставляю. Уточни период: вчера, сегодня, этот месяц или прошлый месяц.'};
      if(!onlyKnown(tokens,function(tok){
        if(['а','и','я','за','в','во','сколько','скока','скоко','прошлый','прошлом','прошлого','предыдущий','предыдущем','предыдущего','этот','этом','этого','текущий','текущем','текущего','вчера','сегодня','сейчас'].indexOf(tok)>=0)return true;
        return hasStem([tok],['месяц']);
      }))return null;
      var prev=hasAny(tokens,['прошлый','прошлом','прошлого','предыдущий','предыдущем','предыдущего']);
      var cur=hasAny(tokens,['этот','этом','этого','текущий','текущем','текущего']);
      var yest=hasAny(tokens,['вчера']);
      var tod=hasAny(tokens,['сегодня','сейчас']);
      var n=(prev?1:0)+(cur?1:0)+(yest?1:0)+(tod?1:0);
      if(n!==1)return {clarify:'В коротком вопросе несколько периодов или период не назван. Уточни: вчера, сегодня, этот месяц или прошлый месяц.'};
      if(prev)return {query:'Сколько я потратила за прошлый месяц?'};
      if(cur)return {query:'Сколько я потратила за этот месяц?'};
      if(yest)return {query:'Сколько я потратила вчера?'};
      return {query:'Сколько я сегодня потратила?'};
    }
    if(last.skill==='ahead'&&(last.intent==='next-payout'||last.intent==='overview')){
      if(unsupportedFollowDate(tokens))
        return {clarify:'Другую дату в платежи до выплаты не подставляю. Уточни: какие платежи до следующей выплаты?'};
      if(!onlyKnown(tokens,function(tok){
        if(['а','и','какие','какой','какая','платежи','платеж','до','нее','неё','следующей','выплаты','зарплаты','сколько'].indexOf(tok)>=0)return true;
        return hasStem([tok],['платеж','обязател','оплат']);
      }))return null;
      if(hasStem(tokens,['платеж','обязател','оплат'])&&(hasAny(tokens,['до'])||hasAny(tokens,['нее','неё'])))
        return {query:'Какие обязательные платежи до следующей выплаты?'};
      return null;
    }
    if(last.skill==='piggies'&&last.piggy&&last.piggy.id){
      var list=(host&&host.piggies?host.piggies():null)||[];
      var hits=piggyHits(query,list);
      if(hits.length>1)return {clarify:'Нашлось несколько копилок. Назови одну точно, старую сумму не подставляю.'};
      if(hits.length===1&&hits[0].id!==last.piggy.id)return {clarify:'Это уже другая копилка. Назови её в полном вопросе, прошлый ответ не переношу.'};
      if(!onlyKnown(tokens,function(tok){
        if(['а','и','в','во','сколько','скока','скоко','до','цели','цель','не','хватает','осталось'].indexOf(tok)>=0)return true;
        if(last.piggy.name&&norm(last.piggy.name).split(' ').indexOf(tok)>=0)return true;
        return hits.length===1&&norm(hits[0].name).split(' ').indexOf(tok)>=0;
      }))return {clarify:'В коротком вопросе про копилку есть неизвестные слова или период. Уточни полный вопрос, старую сумму не подставляю.'};
      if(!(hasStem(tokens,['цел'])||/до цели|не хватает/.test(q)))return null;
      var live=livePiggy(last.piggy.id);
      if(!live)return {clarify:'Список копилок изменился. Спроси про копилку ещё раз.'};
      return {query:'Сколько не хватает до цели копилки '+live.name+'?'};
    }
    if(last.skill==='purchase'){
      if(unsupportedFollowDate(tokens))
        return {clarify:'Покупку оцениваю только на сегодня. Уточни сумму ещё раз.'};
      var low=String(query||'').toLowerCase().replace(/ё/g,'е');
      var amounts=scanMoney(low),curs=detectCurrencies(low);
      if(amounts.length!==1||!(amounts[0].amount>0))return {clarify:'Назови одну точную сумму покупки. Старую сумму не подставляю.'};
      if(curs.indexOf('UNK')>=0||curs.length>1)return {clarify:'Валюта суммы неясна. Уточни сумму в валюте профиля.'};
      var rest=norm(low.slice(0,amounts[0].start)+' '+low.slice(amounts[0].end));
      var restTokens=rest?rest.split(' ').filter(Boolean):[];
      if(!onlyKnown(restTokens,function(tok){
        if(['а','и','за','на','могу','купить','руб','рублей','рубля','рубль','евро','доллар','доллара','долларов','тенге'].indexOf(tok)>=0)return true;
        return /^[a-z]{3}$/.test(tok)&&KNOWN_CUR[tok.toUpperCase()];
      }))return {clarify:'Это уже другой вопрос. Уточни сумму покупки или задай новый вопрос целиком.'};
      var frag=String(query||'').replace(/^\s*[АаИи]\s+/,'').replace(/[?？]+\s*$/,'').trim();
      if(!frag)return {clarify:'Назови одну точную сумму покупки. Старую сумму не подставляю.'};
      return {query:'Могу купить вещь '+frag+'?'};
    }
    return null;
  }
  function ask(query,previous){
    var snap=host&&host.read?host.read():null;
    var found=matchSkill(query,snap),best=found.best,score=found.score;
    var last=previous&&previous.answer,ctx=last&&last.needClarify&&last.followup;
    if(ctx&&ctx.kind==='piggy-name'){
      // Exact choices win even when a jar is called «Копилка». Otherwise a new
      // complete question goes to its own skill without touching the old list.
      var key=norm(query),exact=ctx.choices.filter(function(c){return norm(c.name)===key});
      var nameLike=key&&key.split(' ').length<=5&&!/[?？]/.test(query)&&
        !/^(?:как|какая|какой|какие|какое|какую|когда|где|что|сколько|зачем|почему|хватит|можно|могу|покажи|расскажи|объясни|хочу)(?: |$)/.test(key);
      if(exact.length||(!best||score<0.75)&&nameLike)
        return piggySkill.run(query,snap,{intent:ctx.intent,choices:ctx.choices});
    }
    if(best&&score>=0.75&&!skillIsClarify(best,query))return best.run(query,snap);
    var rewritten=dialogRewrite(query,previous);
    if(rewritten){
      if(rewritten.clarify)return clarify(rewritten.clarify);
      var next=matchSkill(rewritten.query,snap);
      if(!next.best||next.score<0.75)return clarify();
      return next.best.run(rewritten.query,snap);
    }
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
    box.setAttribute('aria-label','Помощник, техническое демо');
    box.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:40;background:#14111c;color:#fff;border:1px solid #6a45e8;border-radius:12px;padding:10px;font:14px/1.4 system-ui,sans-serif;max-height:42vh;overflow:auto';
    box.innerHTML='<b>Помощник · демо</b><p style="margin:6px 0;opacity:.8">Только чтение текущих данных. Переписка не сохраняется.</p><form id="vupsen-form"><input id="vupsen-q" name="q" placeholder="Почему у меня такой лимит?" style="width:100%;box-sizing:border-box;margin-bottom:6px"><button type="submit">Спросить</button></form><pre id="vupsen-out" style="white-space:pre-wrap;margin:8px 0 0"></pre>';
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
  var purchaseSkill={
    id:'purchase',
    title:'Оценка покупки',
    match:function(query){return classifyPurchase(query)},
    run:function(query,snap){
      if(!snap||!snap.ok)return clarify('Сейчас нет данных, по которым можно ответить. Цифры не выдумываю.');
      var parsed=parsePurchaseAmount(query,snap);
      if(parsed.needClarify)return clarify(parsed.text);
      var amount=parsed.amount,left=snap.left,balance=snap.balance;
      var afterLeft=left==null?null:Math.max(0,left-amount);
      var overLimit=left==null?null:Math.max(0,snap.spent+amount-(snap.limit||0));
      var fundsOk=balance+1e-9>=amount;
      var bits=['Сегодня доступно '+(left==null?'неизвестно: план не задан':money(left))+'.'];
      bits.push('Покупка '+money(amount)+'.');
      if(left!=null)bits.push('После покупки на сегодня останется '+money(afterLeft)+'.');
      if(overLimit>0)bits.push('Она превышает дневной лимит на '+money(overLimit)+'.');
      else if(left!=null)bits.push('В дневной лимит укладывается.');
      bits.push(fundsOk?'Свободных средств на счёте хватает на эту сумму.':'Свободных средств не хватает: сейчас '+money(balance)+'.');
      var outlook=host&&host.outlook?host.outlook(amount):null;
      var reasons=['purchase'];
      if(!outlook||!outlook.ok){
        bits.push('Последствия до выплаты пока не могу оценить'+(outlook&&outlook.blocker?': '+outlook.blocker:'')+'.');
        reasons.push('no-outlook');
      }else if(outlook.gap){
        var first=outlook.firstNeed||outlook.need;
        bits.push('До '+dlabel(outlook.until)+' по прогнозу не хватит '+(outlook.firstNeedText||money(first))+' ('+dlabel(outlook.gapDate)+').'+(outlook.need>first+0.005&&outlook.minDate?' Максимальная нехватка '+(outlook.needText||money(outlook.need))+' ('+dlabel(outlook.minDate)+').':'')+' Безопасный остаток '+money(outlook.safe)+'. Наличие денег на счёте само по себе не значит, что их хватит до выплаты.');
        reasons.push('forecast-gap');
      }else{
        bits.push('До '+dlabel(outlook.until)+' прогноз не показывает дефицит. Безопасный остаток '+money(outlook.safe)+'. Это оценка по текущему плану, а не обещание.');
        reasons.push('forecast-ok');
      }
      if(!fundsOk)reasons.push('no-funds');
      if(overLimit>0)reasons.push('over-limit');
      if(left!=null&&amount>left+1e-9)reasons.push('over-available');
      return {
        ok:true,skill:this.id,intent:'purchase',needClarify:false,text:bits.join(' '),
        amounts:{limit:snap.limit,left:left,spent:snap.spent,balance:balance,purchase:amount,afterLeft:afterLeft,overLimit:overLimit,safe:outlook&&outlook.ok?outlook.safe:null,need:outlook&&outlook.ok?outlook.need:null,firstNeed:outlook&&outlook.ok?outlook.firstNeed:null},
        dates:{today:snap.today,until:outlook&&outlook.ok?outlook.until:null,gapDate:outlook&&outlook.gap?outlook.gapDate:null,minDate:outlook&&outlook.gap?outlook.minDate:null},
        reasons:reasons
      };
    }
  };
  function piggyIntent(query){
    var q=norm(query),tokens=q?q.split(' ').filter(Boolean):[];
    if(!q)return null;
    if(hasStem(tokens,['купить','покупк','кольц'])||/хватит ли/.test(q))return null;
    var pig=hasStem(tokens,['копилк']);
    var next=hasAny(tokens,['когда'])&&hasStem(tokens,['пополн']);
    var miss=hasStem(tokens,['нехват'])||/не хватает/.test(q)||(hasAny(tokens,['осталось'])&&hasStem(tokens,['цел','отпуск']));
    var save=hasStem(tokens,['отлож']);
    var bal=hasAny(tokens,['сколько'])&&(pig||hasAny(tokens,['меня']));
    if(next)return 'next-topup';
    if(miss)return 'goal-left';
    if(save)return 'set-aside';
    if(bal&&pig)return 'balance';
    if(pig&&hasAny(tokens,['сколько']))return 'balance';
    return pig? 'need-intent':null;
  }
  function phraseRanges(q,name){
    var out=[],i=0;
    if(!q||!name)return out;
    while((i=q.indexOf(name,i))>=0){
      var before=i===0||q.charAt(i-1)===' ';
      var after=i+name.length===q.length||q.charAt(i+name.length)===' ';
      if(before&&after)out.push({start:i,end:i+name.length});
      i+=1;
    }
    return out;
  }
  function phraseCovered(range,longer){
    return longer.some(function(r){return range.start>=r.start&&range.end<=r.end});
  }
  function phrasePrefix(longer,shorter){
    return longer===shorter||longer.indexOf(shorter+' ')===0;
  }
  function piggyHits(query,list){
    var q=norm(query),matches=[],hits=[];
    (list||[]).forEach(function(p){
      var n=norm(p.name),ranges=n?phraseRanges(q,n):[];
      if(ranges.length)matches.push({p:p,n:n,ranges:ranges});
    });
    matches.forEach(function(m){
      var longer=[];
      matches.forEach(function(o){if(o!==m&&o.n.length>m.n.length)longer=longer.concat(o.ranges)});
      if(m.ranges.some(function(r){return !phraseCovered(r,longer)}))hits.push(m.p);
    });
    if(hits.length===1){
      var n=norm(hits[0].name);
      var extra=(list||[]).filter(function(p){var m=norm(p.name);return m!==n&&phrasePrefix(m,n)});
      if(extra.length)return hits.concat(extra);
    }
    return hits;
  }
  function askPiggyName(text,intent,choices){
    var answer=clarify(text);
    answer.followup={kind:'piggy-name',intent:intent,choices:choices.map(function(p){return {id:p.id,name:p.name}})};
    return answer;
  }
  function piggyPack(intent,text,p,reasons){
    return {
      ok:true,skill:'piggies',intent:intent,needClarify:false,text:text,
      amounts:p?{balance:p.balance,goal:p.goal,goalLeft:p.goalLeft==null?null:Math.max(0,p.goalLeft),plan:p.planAmt,monthly:p.monthly,nextAmt:p.nextTopup?p.nextTopup.amt:null,bill:p.bill?p.bill.amt:null}:null,
      dates:p?{next:p.nextTopup?p.nextTopup.date:null,bill:p.bill?p.bill.date:null}:null,
      reasons:reasons||[],piggy:p?{id:p.id,name:p.name,cur:p.cur}:null
    };
  }
  var piggySkill={
    id:'piggies',
    title:'Копилки',
    match:function(query){
      var intent=piggyIntent(query);
      if(!intent)return 0;
      return intent==='need-intent'?0.86:0.95;
    },
    run:function(query,snap,pending){
      if(!snap||!snap.ok)return clarify('Сейчас нет данных, по которым можно ответить. Цифры не выдумываю.');
      var intent=pending?pending.intent:(piggyIntent(query)||'balance');
      var list=(host&&host.piggies?host.piggies():null)||snap.piggies||[],hits;
      if(!list.length)return clarify('Копилок сейчас нет. Назови копилку, если она появится — без данных сумму не выдумываю.');
      if(pending){
        // Re-read live data; never reuse yesterday's balance or silently switch
        // to a new jar with the same name if the original was deleted/renamed.
        var valid=list.filter(function(p){return pending.choices.some(function(c){return c.id===p.id&&norm(c.name)===norm(p.name)})});
        hits=valid.filter(function(p){return norm(p.name)===norm(query)});
        if(hits.length!==1){
          var choices=hits.length?hits:valid;
          if(!choices.length)return clarify('Список копилок изменился. Спроси про копилку ещё раз.');
          return askPiggyName('Уточни точное название: '+choices.map(function(p){return '«'+p.name+'»'}).join(', ')+'.',intent,choices);
        }
      }else hits=piggyHits(query,list);
      if(hits.length>1)return askPiggyName('Нашлось несколько похожих копилок: '+hits.map(function(p){return '«'+p.name+'»'}).join(', ')+'. Уточни название.',intent,hits);
      if(hits.length!==1){
        if(intent==='need-intent'||!hasStem(norm(query).split(' ').filter(Boolean),['копилк']))return askPiggyName('Не понял, про какую копилку речь. Назови её точно.',intent,list);
        return askPiggyName(list.length===1?'Уточни название копилки: сейчас есть «'+list[0].name+'».':'Уточни копилку: '+list.map(function(p){return '«'+p.name+'»'}).join(', ')+'.',intent,list);
      }
      var p=hits[0],bits=[],reasons=['piggy'];
      if(intent==='need-intent')return clarify('Уточни, что узнать про копилку «'+p.name+'»: баланс, сколько не хватает до цели, следующее пополнение или сколько отложить.');
      bits.push('Копилка «'+p.name+'».');
      bits.push('Сейчас в ней '+p.balText+(p.fx&&p.rateOk&&p.balanceBase!=null?' (≈ '+money(p.balanceBase)+')':p.fx&&!p.rateOk?'. Курс валюты неизвестен, в основную валюту не перевожу.':'.'));
      if(p.goal!=null){
        bits.push('Цель '+p.goalText+'.');
        if(p.goalReached)bits.push('Цель уже достигнута.');
        else bits.push('До цели не хватает '+p.goalLeftText+'.');
      }else bits.push('Цель не задана.');
      if(p.bill){
        bits.push('Ближайшее обязательство «'+p.bill.name+'»: '+p.bill.amtText+' ('+p.bill.cur+') · '+dlabel(p.bill.date)+'. Копилка в '+p.cur+'.');
        if(!p.bill.comparable)bits.push('Нехватку до платежа не считаю: нет надёжного курса.');
        else if(p.bill.gap>0)bits.push('До платежа не хватает '+p.bill.gapText+'.');
        else bits.push('На платёж в копилке хватает.');
      }else bits.push('Платежей из этой копилки в плане нет.');
      if(p.nextTopup)bits.push('Следующее пополнение '+dlabel(p.nextTopup.date)+' · '+money(p.nextTopup.amt)+'.');
      else bits.push('Достоверного следующего пополнения сейчас нет, дату не выдумываю.');
      if(intent==='balance'){
        reasons.push('balance');
        return piggyPack(intent,bits.join(' '),p,reasons);
      }
      if(intent==='goal-left'){
        reasons.push('goal-left');
        if(p.goal==null)return piggyPack(intent,'У копилки «'+p.name+'» цель не задана, поэтому нехватку до цели не считаю. Сейчас в ней '+p.balText+'.',p,reasons.concat(['no-goal']));
        if(p.goalReached)return piggyPack(intent,'На копилку «'+p.name+'» уже хватает: цель '+p.goalText+', сейчас '+p.balText+'.',p,reasons.concat(['goal-reached']));
        return piggyPack(intent,'До цели копилки «'+p.name+'» не хватает '+p.goalLeftText+'. Цель '+p.goalText+', сейчас '+p.balText+'.',p,reasons);
      }
      if(intent==='next-topup'){
        reasons.push('next-topup');
        if(!p.nextTopup)return piggyPack(intent,'У копилки «'+p.name+'» нет достоверного следующего пополнения. Дату не выдумываю. Сейчас в ней '+p.balText+'.',p,reasons.concat(['no-plan']));
        return piggyPack(intent,'Следующее пополнение копилки «'+p.name+'» — '+dlabel(p.nextTopup.date)+', сумма '+money(p.nextTopup.amt)+'. Сейчас в ней '+p.balText+'.',p,reasons);
      }
      reasons.push('set-aside');
      if(p.planAmt>0)return piggyPack(intent,'В копилку «'+p.name+'» по плану нужно отложить '+money(p.planAmt)+(p.planKind==='month'?' в месяц':' к сроку')+'. Сейчас в ней '+p.balText+(p.goalLeft>0?', до цели не хватает '+p.goalLeftText:'')+'.',p,reasons.concat(['plan']));
      if(p.monthly>0)return piggyPack(intent,'В копилку «'+p.name+'» по правилам раскладки откладывается '+p.monthlyText+' в месяц. Сейчас в ней '+p.balText+(p.goalLeft>0?', до цели не хватает '+p.goalLeftText:'')+'.',p,reasons.concat(['rules']));
      if(p.goalLeft>0)return piggyPack(intent,'План пополнения копилки «'+p.name+'» не задан. До цели не хватает '+p.goalLeftText+', сейчас в ней '+p.balText+'. Сколько откладывать каждый раз, не выдумываю.',p,reasons.concat(['no-plan','goal-left']));
      if(p.bill&&!p.bill.comparable)return piggyPack(intent,'План пополнения копилки «'+p.name+'» не задан. Платёж в '+p.bill.cur+', копилка в '+p.cur+', курс неизвестен — нехватку не считаю. Сейчас в ней '+p.balText+'.',p,reasons.concat(['no-plan','fx-gap']));
      if(p.bill&&p.bill.gap>0)return piggyPack(intent,'План пополнения копилки «'+p.name+'» не задан. До обязательства «'+p.bill.name+'» '+dlabel(p.bill.date)+' не хватает '+p.bill.gapText+'. Платёж в '+p.bill.cur+', копилка в '+p.cur+'. Сейчас в ней '+p.balText+'.',p,reasons.concat(['no-plan','bill-gap']));
      return piggyPack(intent,'План пополнения копилки «'+p.name+'» не задан, поэтому сумму «нужно отложить» не выдумываю. Сейчас в ней '+p.balText+'.',p,reasons.concat(['no-plan']));
    }
  };
  function spendTokens(query){
    var q=norm(query);
    return {q:q,tokens:q?q.split(' ').filter(Boolean):[]};
  }
  function classifySpend(query){
    var p=spendTokens(query),q=p.q,tokens=p.tokens;
    if(!q)return null;
    if(hasStem(tokens,['копилк','купить','покупк','кольц']))return null;
    if(classifyPurchase(query))return null;
    var can=hasAny(tokens,['могу','можно']);
    var spendInf=hasAny(tokens,['потратить','потрать','тратить']);
    if(can&&spendInf)return null;
    if(classifyDayLimit(query)==='spent-today')return null;
    if(classifyDayLimit(query)==='spend-today'||classifyDayLimit(query)==='why-limit'||classifyDayLimit(query)==='why-zero'||classifyDayLimit(query)==='temp-until')return null;
    var spent=hasAny(tokens,['потратила','потратил','потратили','потрачено','трачу','тратим','тратила','тратил']);
    var howMuch=hasAny(tokens,['сколько','скока','скоко']);
    var avg=hasAny(tokens,['среднем','средний','средняя','среднее'])||/в среднем/.test(q);
    var over=hasAny(tokens,['вышла','вышел','вышли','превысила','превысил','превысили','перерасход'])||/за план/.test(q)||/выше плана/.test(q);
    var plan=hasAny(tokens,['план','плана','плане','лимит','лимита']);
    var income=hasStem(tokens,['зарплат','доход','аванс','заработ']);
    var spendAvg=avg&&(spent||hasStem(tokens,['расход','трат']))&&!income;
    if(income&&!spent&&!(over&&plan))return null;
    if(!(spendAvg||(over&&plan)||(howMuch&&(spent||hasStem(tokens,['расход','трат'])))))return null;
    var yesterday=hasAny(tokens,['вчера']);
    var today=hasAny(tokens,['сегодня','сейчас']);
    var monthWord=hasStem(tokens,['месяц']);
    var thisMark=hasAny(tokens,['этот','этом','этого','текущий','текущем','текущего']);
    var prevMark=hasAny(tokens,['прошлый','прошлом','прошлого','предыдущий','предыдущем','предыдущего']);
    var namedN=['январ','феврал','март','апрел','июн','июл','август','сентябр','октябр','ноябр','декабр'].filter(function(st){return hasStem(tokens,[st])}).length
      +(tokens.some(function(tok){return tok==='май'||tok==='мая'||tok==='мае'})?1:0);
    var namedMonth=namedN>0;
    var week=hasStem(tokens,['недел']);
    var year=hasStem(tokens,['год','года','году','лет']);
    var onLife=false,specificOn=false;
    tokens.forEach(function(tok,i){
      if(tok!=='на')return;
      var next=tokens[i+1]||'';
      if(next==='жизнь'||next==='жизни')onLife=true;
      else if(next&&!hasAny([next],['сколько','скока','скоко']))specificOn=true;
    });
    var unknown=tokens.some(function(tok,i){
      if(/^\d+$/.test(tok))return true;
      if(tok==='на')return false;
      if(tok==='жизнь'||tok==='жизни')return i>0&&tokens[i-1]==='на'?false:true;
      if(['я','мне','за','в','во','и','или','же','ли','все','всех','пожалуйста','подскажи','скажи'].indexOf(tok)>=0)return false;
      if(hasAny([tok],['сколько','скока','скоко','потратила','потратил','потратили','потрачено','трачу','тратим','тратила','тратил','вчера','сегодня','сейчас','этот','этом','этого','текущий','текущем','текущего','прошлый','прошлом','прошлого','предыдущий','предыдущем','предыдущего','день','дня','дней','среднем','средний','средняя','среднее','вышла','вышел','вышли','превысила','превысил','превысили','перерасход','план','плана','плане','лимит','лимита','денег','деньги','выше']))return false;
      if(hasStem([tok],['месяц','расход','трат','зарплат','доход','аванс','заработ']))return false;
      return true;
    });
    var prevMonth=monthWord&&prevMark&&!thisMark;
    var thisMonth=monthWord&&!prevMonth;
    var future=hasAny(tokens,['завтра','послезавтра'])||hasStem(tokens,['будущ','следующ']);
    var mixed=(thisMark&&prevMark&&monthWord)||namedN>1||(namedMonth&&monthWord)||(yesterday&&today)||(week&&(thisMonth||prevMonth||yesterday||today));
    var periods=(yesterday?1:0)+(today?1:0)+(thisMonth?1:0)+(prevMonth?1:0);
    var askPeriod='Уточни период: вчера, сегодня, этот месяц или прошлый месяц.';
    if(future)return {intent:'need-period',clarify:'Будущие траты в факт не входят. '+askPeriod};
    if(specificOn||unknown)return {intent:'need-period',clarify:'Такой разрез пока не считаю, общий итог не подставляю. '+askPeriod};
    if(income&&(spent||hasStem(tokens,['расход','трат'])))return {intent:'need-period',clarify:'Доходы и расходы вместе не смешиваю. Уточни, нужны траты или доходы.'};
    if(week||year||namedMonth)return {intent:'need-period',clarify:'Такой период пока не считаю. '+askPeriod};
    if(mixed||periods>1)return {intent:'need-period',clarify:'В вопросе несколько периодов. Уточни один: вчера, сегодня, этот месяц или прошлый месяц.'};
    if(over&&plan){
      if(yesterday||thisMonth||prevMonth||periods>1)return {intent:'need-period',clarify:'Перерасход считаю только за сегодня. Уточни: на сколько вышла за план сегодня?'};
      return {intent:'over-today'};
    }
    if(spendAvg){
      if(yesterday||today||prevMonth)return {intent:'need-period',clarify:'Среднее считаю как на главной: траты на жизнь за этот месяц, делённые на число прошедших дней. Уточни, нужен этот месяц?'};
      if(!thisMonth&&!hasAny(tokens,['день','дня']))return {intent:'need-period',clarify:'Уточни период среднего: в этом месяце?'};
      return {intent:'avg-month'};
    }
    if(yesterday)return {intent:'spent-yesterday'};
    if(today)return {intent:'spent-today-all'};
    if(thisMonth)return {intent:'spent-month'};
    if(prevMonth)return {intent:'spent-prev-month'};
    return {intent:'need-period',clarify:askPeriod};
  }
  function spendPack(intent,text,snap,facts,reasons){
    return {
      ok:true,skill:'spend',intent:intent,needClarify:false,text:text,
      amounts:{
        life:facts.life,all:facts.all,avg:facts.avg,over:facts.over,limit:facts.limit,spent:facts.spent
      },
      dates:{today:snap.today,period:facts.period||null},
      reasons:reasons||[]
    };
  }
  function lifeAllText(life,all){
    var a='на жизнь '+money(life);
    if(all!=null&&Math.abs((+all||0)-(+life||0))>0.005)a+=', все расходы '+money(all);
    else a+=', все расходы те же';
    return a;
  }
  function demoNote(pack,day){
    if(!pack||!pack.hasDemo)return '';
    if(day)return ' Демонстрационные записи в дневной итог не входят.';
    if(!pack.hasReal)return ' Это демонстрационные записи, не реальные траты.';
    var split=(+pack.realLife||0)+(+pack.demoLife||0);
    if(Math.abs(split-(+pack.life||0))>0.005)return ' Данные смешанные: демонстрационные и реальные записи пересекаются, отдельную разбивку не показываю.';
    return ' Из них реальные на жизнь '+money(pack.realLife)+', демонстрационные '+money(pack.demoLife)+'.';
  }
  var spendSkill={
    id:'spend',
    title:'Анализ расходов',
    match:function(query){
      var c=classifySpend(query);
      if(!c)return 0;
      if(c.intent==='need-period')return 0.87;
      if(c.intent==='over-today')return 0.92;
      return 0.91;
    },
    run:function(query,snap){
      var facts=host&&host.spend?host.spend():null;
      if(!facts||!facts.ok)return clarify('Сейчас нет данных о расходах. Цифры не выдумываю.');
      var c=classifySpend(query);
      if(!c)return clarify();
      if(c.intent==='need-period')return clarify(c.clarify);
      if(!facts.hasReal&&!facts.hasDemo&&c.intent!=='over-today'){
        return spendPack(c.intent,'В истории пока нет записей, поэтому траты '+money(0)+'.',snap,{life:0,all:0,period:facts.today},['empty']);
      }
      if(c.intent==='spent-yesterday'||c.intent==='spent-today-all'){
        var day=c.intent==='spent-yesterday'?facts.yestDay:facts.todayDay;
        var label=c.intent==='spent-yesterday'?'Вчера, '+dlabel(day.date):'Сегодня, '+dlabel(day.date);
        if(day.future)return clarify('Будущие траты в факт не входят. Уточни прошедший день.');
        var reasons=['day'];
        if(day.empty)reasons.push('no-entries');
        if(day.hasDemo)reasons.push('demo');
        var extra=day.empty?' Записей за этот день нет.':'';
        extra+=demoNote(day,true);
        if(facts.month.future&&c.intent==='spent-today-all')extra+=' Записи с будущей датой в сегодняшний факт не входят.';
        return spendPack(c.intent,label+': '+lifeAllText(day.life,day.all)+'.'+extra,snap,{life:day.life,all:day.all,spent:day.lifeSpent,period:day.date},reasons);
      }
      if(c.intent==='spent-month'||c.intent==='spent-prev-month'){
        var m=c.intent==='spent-month'?facts.month:facts.prevMonth;
        var title=c.intent==='spent-month'?'В этом месяце':'В прошлом месяце';
        var reasonsM=['month'];
        if(m.future)reasonsM.push('future-held');
        if(m.hasDemo)reasonsM.push(!m.hasReal?'demo-only':(Math.abs(((+m.realLife||0)+(+m.demoLife||0))-(+m.life||0))>0.005?'demo-mixed-split':'demo-mixed'));
        var note=m.future?' Записи с будущей датой в этот итог не входят.':'';
        if(m.empty)note=' Записей за этот месяц нет.'+note;
        note+=demoNote(m,false);
        return spendPack(c.intent,title+' ('+m.ym+'): '+lifeAllText(m.life,m.all)+'.'+note,snap,{life:m.life,all:m.all,avg:m.avg,period:m.ym},reasonsM);
      }
      if(c.intent==='avg-month'){
        var avg=facts.month.avg;
        var avgReasons=['avg'];
        if(facts.month.hasDemo)avgReasons.push(!facts.month.hasReal?'demo-only':(Math.abs(((+facts.month.realLife||0)+(+facts.month.demoLife||0))-(+facts.month.life||0))>0.005?'demo-mixed-split':'demo-mixed'));
        return spendPack(c.intent,'В этом месяце в среднем '+money(avg)+' в день: траты на жизнь '+money(facts.month.life)+' за '+facts.month.days+' дн., как на главной.'+demoNote(facts.month,false),snap,{life:facts.month.life,all:facts.month.all,avg:avg,period:facts.month.ym},avgReasons);
      }
      var spent=facts.todayDay.lifeSpent,limit=facts.limit;
      if(facts.fxGap)return spendPack('over-today','Нет курса валюты, поэтому дневной план сейчас не считается. Перерасход не выдумываю. Сегодня на жизнь '+money(facts.todayDay.life)+'.',snap,{life:facts.todayDay.life,all:facts.todayDay.all,spent:spent,limit:null,period:facts.today},['fx-gap']);
      if(facts.temp&&!(facts.temp.v>0)){
        var over0=Math.max(0,(+spent||0)-0);
        if(!(over0>0.005))return spendPack('over-today','Сегодня действует нулевой временный лимит. План не превышен: на жизнь '+money(spent)+'.',snap,{life:facts.todayDay.life,spent:spent,limit:0,over:0,period:facts.today},['temp-zero','within']);
        return spendPack('over-today','Сегодня действует нулевой временный лимит. На жизнь потрачено '+money(spent)+', это на '+money(over0)+' выше плана.',snap,{life:facts.todayDay.life,spent:spent,limit:0,over:over0,period:facts.today},['temp-zero']);
      }
      if(!(limit>0)&&!facts.temp)return spendPack('over-today','Дневной план не задан, поэтому сказать, на сколько вышла за план, нельзя. Сегодня на жизнь '+money(facts.todayDay.life)+'.',snap,{life:facts.todayDay.life,spent:spent,limit:0,period:facts.today},['no-plan']);
      var over=spent-limit;
      if(over>0.005)return spendPack('over-today','Сегодня на жизнь '+money(spent)+' при лимите '+money(limit)+': выше плана на '+money(over)+'.',snap,{life:facts.todayDay.life,spent:spent,limit:limit,over:over,period:facts.today},facts.temp?['over','temp']:['over']);
      return spendPack('over-today','Сегодня план не превышен: на жизнь '+money(spent)+' при лимите '+money(limit)+'.',snap,{life:facts.todayDay.life,spent:spent,limit:limit,over:0,period:facts.today},facts.temp?['within','temp']:['within']);
    }
  };
  function classifyAhead(query){
    var p=spendTokens(query),q=p.q,tokens=p.tokens;
    if(!q)return null;
    if(hasStem(tokens,['копилк','купить','покупк','кольц']))return null;
    if(classifyPurchase(query))return null;
    if(classifyDayLimit(query))return null;
    var payout=hasStem(tokens,['выплат','зарплат','поступлен','аванс']);
    var bills=hasStem(tokens,['платеж','платёж','обязател','оплат']);
    var next=hasAny(tokens,['следующая','следующей','следующую','ближайшая','ближайшей'])||hasAny(tokens,['когда']);
    var month=hasStem(tokens,['месяц']);
    var until=hasAny(tokens,['до'])||/до следующей|до выплаты|до зарплаты/.test(q);
    var left=hasAny(tokens,['осталось','остались','какие']);
    var howMuch=hasAny(tokens,['сколько','скока','скоко']);
    var ahead=/что меня ждет|что ждет по деньгам|по деньгам/.test(q);
    var expectPay=hasStem(tokens,['ожида']);
    if(/средн/.test(q)||/осталось до/.test(q)&&!hasStem(tokens,['следующ']))return null;
    var unknown=tokens.some(function(tok){
      if(/^\d+$/.test(tok))return true;
      if(['я','мне','за','в','во','и','или','же','ли','все','всех','пожалуйста','подскажи','скажи','по','до','у','на'].indexOf(tok)>=0)return false;
      if(['когда','сколько','скока','скоко','какие','какая','какой','что','следующая','следующей','следующую','ближайшая','ближайшей','этот','этом','этого','текущий','текущем','осталось','остались','меня','ждет','ждут','еще'].indexOf(tok)>=0)return false;
      if(hasStem([tok],['выплат','зарплат','поступлен','аванс','платеж','обязател','оплат','месяц','ожида','денег','деньг']))return false;
      return true;
    });
    var intents=[];
    if(bills&&until)intents.push('bills-until');
    else if(payout&&(next||expectPay||ahead))intents.push('next-payout');
    if(bills&&month&&(left||howMuch))intents.push('month-left');
    if((payout||bills||ahead)&&(unknown||intents.length>1))
      return {intent:'need-clarify',clarify:'Уточни одно: следующая выплата, платежи до неё или сколько осталось оплатить в этом месяце.'};
    if(ahead&&!intents.length)return {intent:'overview'};
    if(intents.length===1)return {intent:intents[0]};
    if((payout||bills)&&(howMuch||next||left||month||until))return {intent:'need-clarify',clarify:'Уточни: когда следующая выплата и сколько ожидается, какие платежи до неё или сколько осталось оплатить в этом месяце.'};
    return null;
  }
  function aheadPack(intent,text,facts,reasons){
    return {ok:true,skill:'ahead',intent:intent,needClarify:false,text:text,amounts:facts,dates:{next:facts.next||null,until:facts.until||null},reasons:reasons||[]};
  }
  function listNames(rows,limit){
    return (rows||[]).slice(0,limit||3).map(function(r){return r.name+' '+money(r.amt)}).join(', ');
  }
  var aheadSkill={
    id:'ahead',
    title:'Что ждёт по деньгам',
    match:function(query){
      var c=classifyAhead(query);
      if(!c)return 0;
      if(c.intent==='need-clarify')return 0.86;
      return 0.9;
    },
    run:function(query){
      var c=classifyAhead(query);
      if(!c)return clarify();
      if(c.intent==='need-clarify')return clarify(c.clarify);
      var facts=host&&host.ahead?host.ahead():null;
      if(!facts||!facts.ok)return clarify('Сейчас нет данных о выплатах и платежах. Цифры не выдумываю.');
      if(c.intent==='next-payout'||c.intent==='overview'){
        if(!facts.hasIncome)return aheadPack(c.intent,'График выплат не задан, поэтому дату и сумму следующей выплаты не называю.',{next:null},['no-income']);
        if(facts.fxGap&&(facts.inFx||!facts.next||facts.expected==null))return aheadPack(c.intent,(facts.next?'Следующая выплата '+dlabel(facts.next)+', но нет курса валюты.':'Нет курса валюты для ожидаемой выплаты.')+' Ожидаемую сумму не выдумываю.',{next:facts.next||null},['fx-gap']);
        if(!facts.next)return aheadPack(c.intent,'Ближайшей ожидаемой выплаты в прогнозе нет. Уже полученные деньги за ожидаемые не выдаю.',{next:null},['no-next']);
        if(facts.inFx||facts.expected==null)return aheadPack(c.intent,'Следующая выплата '+dlabel(facts.next)+', но нет курса валюты. Ожидаемую сумму не выдумываю.',{next:facts.next},['fx-gap']);
        var pay='Следующая выплата '+dlabel(facts.next)+': ожидается ещё '+money(facts.expected);
        if(facts.received>0.005)pay+=' (уже получено '+money(facts.received)+', это не ожидаемые деньги)';
        if(facts.allSave)pay+='. Вся сумма идёт в копилки';
        if(facts.uncertain)pay+='. Часть суммы ещё не подтверждена как полученная';
        pay+='.';
        if(c.intent==='next-payout')return aheadPack('next-payout',pay,{next:facts.next,expected:facts.expected,received:facts.received},facts.partial?['partial']:['expected']);
        var over=pay;
        if(facts.billFx||facts.freeSum==null)over+=' Платежи до неё из‑за курса не суммирую.';
        else{
          over+=' До неё со свободных денег '+money(facts.freeSum)+(facts.potSum>0.005?', из копилок '+money(facts.potSum):'')+'.';
          if(facts.topSum>0.005)over+=' Пополнения копилок '+money(facts.topSum)+'.';
        }
        return aheadPack('overview',over,{next:facts.next,expected:facts.expected,free:facts.freeSum,pot:facts.potSum,top:facts.topSum},['overview']);
      }
      if(c.intent==='bills-until'){
        if(!facts.next)return clarify('Нет даты следующей выплаты. Уточни месяц или сначала задай график выплат.');
        if(facts.billFx||facts.freeSum==null)return aheadPack('bills-until','До '+dlabel(facts.next)+' есть платежи, но нет курса валюты. Суммы не выдумываю.',{next:facts.next},['fx-gap']);
        if(!(facts.free.length||facts.pots.length||(facts.tops&&facts.tops.length)))return aheadPack('bills-until','До следующей выплаты '+dlabel(facts.next)+' неоплаченных обязательных платежей нет.',{next:facts.next,free:0,pot:0,top:0},['none']);
        var t='До '+dlabel(facts.next)+' со свободных денег '+money(facts.freeSum);
        if(facts.free.length)t+=' ('+listNames(facts.free)+')';
        t+='. Из копилок '+money(facts.potSum);
        if(facts.pots.length)t+=' ('+listNames(facts.pots)+')';
        t+='.';
        if(facts.tops&&facts.tops.length)t+=' Пополнения копилок '+money(facts.topSum)+' ('+listNames(facts.tops)+').';
        return aheadPack('bills-until',t,{next:facts.next,free:facts.freeSum,pot:facts.potSum,top:facts.topSum},['until']);
      }
      if(facts.monthFx||facts.monthFreeSum==null)return aheadPack('month-left','В этом месяце остались платежи, но нет курса валюты. Суммы не выдумываю.',{free:null},['fx-gap']);
      if(!(facts.monthFree.length||facts.monthPot.length))return aheadPack('month-left','В этом месяце неоплаченных обязательных платежей нет.',{free:0,pot:0},['none']);
      var m='В этом месяце со свободных денег осталось оплатить '+money(facts.monthFreeSum);
      if(facts.monthFree.length)m+=' ('+listNames(facts.monthFree)+')';
      m+='. Из копилок '+money(facts.monthPotSum);
      if(facts.monthPot.length)m+=' ('+listNames(facts.monthPot)+')';
      m+='.';
      return aheadPack('month-left',m,{free:facts.monthFreeSum,pot:facts.monthPotSum},['month']);
    }
  };
  function catHits(query,list){
    var q=norm(query),matches=[],hits=[];
    (list||[]).forEach(function(c){
      var n=norm(c.name),ranges=n?phraseRanges(q,n):[];
      if(ranges.length)matches.push({c:c,n:n,ranges:ranges});
    });
    matches.forEach(function(m){
      var longer=[];
      matches.forEach(function(o){if(o!==m&&o.n.length>m.n.length)longer=longer.concat(o.ranges)});
      if(m.ranges.some(function(r){return !phraseCovered(r,longer)}))hits.push(m.c);
    });
    if(hits.length===1){
      var n=norm(hits[0].name);
      var extra=(list||[]).filter(function(c){var m=norm(c.name);return m!==n&&phrasePrefix(m,n)});
      if(extra.length)return hits.concat(extra);
    }
    return hits;
  }
  function classifyCats(query){
    var p=spendTokens(query),q=p.q,tokens=p.tokens;
    if(!q)return null;
    if(hasStem(tokens,['копилк','купить','покупк','кольц']))return null;
    if(classifyPurchase(query))return null;
    var dayIntent=classifyDayLimit(query);
    if(dayIntent==='why-limit'||dayIntent==='why-zero'||dayIntent==='temp-until')return null;
    var names=(host&&host.catNames?host.catNames():null)||[];
    var hits=catHits(query,names);
    var spent=hasAny(tokens,['потратила','потратил','потратили','потрачено','тратила','тратил']);
    var canSpend=tokens.some(function(tok){return tok==='можно'||tok==='могу'||tok==='потратить'||tok==='потрать'});
    var top=/на что/.test(q)&&(/больше всего/.test(q)||hasAny(tokens,['больше']))&&(spent||hasStem(tokens,['трат','расход']));
    var growthChange=/стала тратить больше|стали тратить больше|тратить больше|выросли трат|траты выросли/.test(q);
    var growthCompare=/чем в прошлом|чем в предыдущ|по сравнению|больше чем в прошлом/.test(q)||(hasAny(tokens,['больше'])&&hasStem(tokens,['прошл'])&&!/больше всего/.test(q)&&(spent||hasStem(tokens,['трат'])));
    var growth=!top&&(growthChange||growthCompare);
    var askAmt=hasAny(tokens,['сколько','скока','скоко'])||/ушло на|ушло в/.test(q);
    var named=tokens.some(function(tok,i){var next=tokens[i+1]||'';return tok==='на'&&next&&['сколько','скока','скоко','что','чем'].indexOf(next)<0});
    var one=hits.length&&askAmt&&!canSpend;
    var catBudget=(hits.length||named)&& (dayIntent==='spend-today'||canSpend&&hasAny(tokens,['сегодня','сейчас']));
    if(dayIntent==='spend-today'&&!catBudget)return null;
    if(!(top||growth||one||catBudget||(askAmt&&named&&!hits.length)))return null;
    if(hits.length>1)return {intent:'need-clarify',clarify:'Нашлось несколько похожих категорий. Назови одну точно, сумму не угадываю.'};
    if(catBudget)return {intent:'need-clarify',clarify:'Отдельного лимита категории нет. Общий доступный лимит на сегодня не подставляю как бюджет категории.'};
    if(growth&&(hits.length||named&&!hasAny(tokens,['жизнь','жизни'])))return {intent:'need-clarify',clarify:'Рост по одной категории пока не считаю. Спроси, на чём траты выросли в целом, сумму не подставляю.'};
    var rest=catsRest(q,hits),unknown=rest.filter(function(tok){return !catsAllowedTok(tok)});
    if(unknown.length){
      if(!hits.length&&unknown.every(function(tok){return tok==='жизнь'||tok==='жизни'}))return null;
      if(askAmt&&named&&!hits.length)return {intent:'need-clarify',clarify:'Не узнала категорию. Назови её как в профиле, сумму не подставляю.'};
      return {intent:'need-clarify',clarify:'Такой период или уточнение для категорий пока не считаю. Уточни этот месяц или прошлый месяц и одну категорию.'};
    }
    var prev=hasAny(tokens,['прошлый','прошлом','прошлого','предыдущий','предыдущем','предыдущего']);
    var cur=hasAny(tokens,['этот','этом','этого','текущий','текущем','текущего']);
    if(prev&&cur)return {intent:'need-clarify',clarify:'В вопросе несколько периодов. Уточни этот месяц или прошлый месяц.'};
    if(askAmt&&named&&!hits.length&&!hasAny(tokens,['жизнь','жизни']))return {intent:'need-clarify',clarify:'Не узнала категорию. Назови её как в профиле, сумму не подставляю.'};
    if(top)return {intent:'top',period:prev&&!cur?'prev':'month'};
    if(growth)return {intent:'growth'};
    if(one)return {intent:'one',period:prev&&!cur?'prev':'month',cat:hits[0]};
    return null;
  }
  function catsAllowedTok(tok){
    return ['я','мне','пожалуйста','подскажи','скажи','ли','же','сколько','скока','скоко','ушло','на','что','чем','больше','всего','потратила','потратил','потратили','потрачено','тратила','тратил','тратить','стала','за','в','во','этот','этом','этого','текущий','текущем','текущего','прошлый','прошлом','прошлого','предыдущий','предыдущем','предыдущего','месяц','месяца','месяце'].indexOf(tok)>=0;
  }
  function catsRest(q,hits){
    var rest=q;
    (hits||[]).slice().sort(function(a,b){return norm(b.name).length-norm(a.name).length}).forEach(function(c){
      var n=norm(c.name);if(!n)return;
      var ranges=phraseRanges(rest,n),i;
      for(i=ranges.length-1;i>=0;i--)rest=rest.slice(0,ranges[i].start)+' '+rest.slice(ranges[i].end);
      rest=rest.replace(/\s+/g,' ').trim();
    });
    return rest?rest.split(' ').filter(Boolean):[];
  }
  function catsPeriodText(facts,period){
    if(period==='prev')return 'В прошлом месяце ('+dlabel(facts.prevFrom)+' — '+dlabel(facts.prevTo)+')';
    return 'В этом месяце ('+dlabel(facts.monthFrom)+' — '+dlabel(facts.monthTo)+')';
  }
  function catsRank(rows,key){
    return (rows||[]).slice(0,3).map(function(r,i){return (i+1)+') '+r.name+' '+money(key?r[key]:r.amt)}).join('; ');
  }
  var catsSkill={
    id:'cats',
    title:'Категории расходов',
    match:function(query){
      var c=classifyCats(query);
      if(!c)return 0;
      if(c.intent==='need-clarify')return 0.93;
      return 0.94;
    },
    run:function(query){
      var c=classifyCats(query);
      if(!c)return clarify();
      if(c.intent==='need-clarify')return clarify(c.clarify);
      var need=c.intent==='growth'?'growth':(c.period==='prev'?'prev':'month');
      var facts=host&&host.cats?host.cats(need):null;
      if(!facts||!facts.ok)return clarify('Сейчас нет данных о категориях. Цифры не выдумываю.');
      if(facts.fxGap)return {ok:true,skill:'cats',intent:c.intent,needClarify:false,text:'Нет надёжного курса валюты, суммы по категориям не называю.',amounts:null,dates:{today:facts.today},reasons:['fx-gap']};
      if(c.intent==='top'){
        var pack=c.period==='prev'?facts.prev:facts.month;
        var head=catsPeriodText(facts,c.period);
        if(pack.empty||!pack.rows.length)return {ok:true,skill:'cats',intent:'top',needClarify:false,text:head+': трат по категориям нет.',amounts:{rows:[]},dates:{from:c.period==='prev'?facts.prevFrom:facts.monthFrom,to:c.period==='prev'?facts.prevTo:facts.monthTo},reasons:['empty']};
        var note=pack.hasDemo?(pack.hasReal?' Есть демонстрационные записи.':' Это демонстрационные записи, не реальные траты.'):'';
        if(pack.future)note+=' Записи с будущей датой в этот итог не входят.';
        if(pack.unlinked>0.005)note+=' Возвраты без покупки категории не уменьшают.';
        return {ok:true,skill:'cats',intent:'top',needClarify:false,text:head+' больше всего: '+catsRank(pack.rows)+'.'+note,amounts:{rows:pack.rows.slice(0,3)},dates:{from:c.period==='prev'?facts.prevFrom:facts.monthFrom,to:c.period==='prev'?facts.prevTo:facts.monthTo},reasons:['top']};
      }
      if(c.intent==='one'){
        var src=c.period==='prev'?facts.prev:facts.month;
        var row=(src.rows||[]).filter(function(r){return r.id===c.cat.id})[0];
        var amt=row?row.amt:0;
        var head1=catsPeriodText(facts,c.period);
        var extra=c.period==='month'&&!hasStem(norm(query).split(' ').filter(Boolean),['месяц'])?' Текущий месяц.':'';
        if(src.hasDemo)extra+=src.hasReal?' Есть демонстрационные записи.':' Это демонстрационные записи, не реальные траты.';
        if(src.future)extra+=' Записи с будущей датой в этот итог не входят.';
        if(src.unlinked>0.005)extra+=' Возвраты без покупки эту категорию не уменьшают.';
        return {ok:true,skill:'cats',intent:'one',needClarify:false,text:head1+' на «'+c.cat.name+'» ушло '+money(amt)+'.'+extra,amounts:{amt:amt,cat:c.cat.id},dates:{from:c.period==='prev'?facts.prevFrom:facts.monthFrom,to:c.period==='prev'?facts.prevTo:facts.monthTo},reasons:amt>0.005?['cat']:['zero']};
      }
      var g=facts.growth||[];
      var span='Сравниваю '+dlabel(facts.spanPrevFrom)+' — '+dlabel(facts.spanPrevTo)+' и '+dlabel(facts.spanCurFrom)+' — '+dlabel(facts.spanCurTo)+' ('+facts.span+' дн.)';
      var gDemo=(facts.curSpan&&facts.curSpan.hasDemo)||(facts.prevSpan&&facts.prevSpan.hasDemo);
      var gReal=(facts.curSpan&&facts.curSpan.hasReal)||(facts.prevSpan&&facts.prevSpan.hasReal);
      var gUnlinked=((facts.curSpan&&facts.curSpan.unlinked)||0)+((facts.prevSpan&&facts.prevSpan.unlinked)||0);
      var gNote=gDemo?(gReal?' Есть демонстрационные записи.':' Это демонстрационные записи, не реальные траты.'):'';
      if(gUnlinked>0.005)gNote+=' Возвраты без покупки категории не уменьшают.';
      if(!g.length)return {ok:true,skill:'cats',intent:'growth',needClarify:false,text:span+': категорий с ростом нет.'+gNote,amounts:{rows:[]},dates:{span:facts.span,prevTo:facts.spanPrevTo,curTo:facts.spanCurTo},reasons:['no-growth']};
      return {ok:true,skill:'cats',intent:'growth',needClarify:false,text:span+': больше всего выросли '+catsRank(g,'delta')+'.'+gNote,amounts:{rows:g.slice(0,3)},dates:{span:facts.span,prevTo:facts.spanPrevTo,curTo:facts.spanCurTo},reasons:['growth']};
    }
  };
  register(dayLimitSkill);
  register(purchaseSkill);
  register(piggySkill);
  register(spendSkill);
  register(aheadSkill);
  register(catsSkill);
  root.Vupsen={register:register,ask:ask,attach:attach,skills:function(){return skills.map(function(s){return s.id})},norm:norm};
})(typeof window!=='undefined'?window:this);
