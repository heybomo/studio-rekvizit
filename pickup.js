'use strict';
const Pickup=(()=>{
 let base=null,plan={},panel='items',selected='',anchor='',listKey='all',filterText='',scope='all',focus='',map=null,picker=null,editIds=[],draftPt=null,activeTrip=null,lastSearch=0,staged=null;
 const routes=new Map(),markers=new Map(),warns=new Set(),zones=['вс','пн','вт','ср','чт','пт','сб'];
 const DD=86400000,clock=()=>new Date(Date.now()+10800000),today=()=>clock().toISOString().slice(0,10);
 const utc=d=>Date.parse(d+'T00:00:00Z'),after=(d,n)=>new Date(utc(d)+n*DD).toISOString().slice(0,10),dow=d=>new Date(utc(d)).getUTCDay();
 const showDate=(d,full=false)=>new Date(utc(d)).toLocaleDateString('ru-RU',{timeZone:'UTC',day:'numeric',month:full?'long':'short',...(full?{weekday:'short'}:{})});
 const mm=n=>String(n).padStart(2,'0'),hm=t=>mm(Math.floor(t/60)%24)+':'+mm(t%60)+(t>=1440?' +'+Math.floor(t/1440):''),minutes=t=>+t.split(':')[0]*60+(+t.split(':')[1]);
 const span=t=>[t>=60?Math.floor(t/60)+' ч':'',t%60?t%60+' мин':''].filter(Boolean).join(' ')||'0 мин';
 const km=d=>d.toLocaleString('ru-RU',{maximumFractionDigits:1})+' км';
 const dist=(a,b)=>{const r=Math.PI/180,u=Math.sin((a[0]-b[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((a[1]-b[1])*r/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,u)))};
 const pos=a=>a.map(n=>n.toFixed(5)).join(','),dOf=(k,v)=>'data-'+k+'="'+esc(v)+'"',b=(a,t,i='',cls='',d='',hint='')=>btn('ride-'+a,t,i,cls,d,hint);
 const box=()=>el('tripDialog'),prefs=()=>({week:'18:00',off:'10:00',load:30,margin:35,method:'area',first:'',...plan.prefs});
 const startOf=(d,s=prefs())=>minutes([0,6].includes(dow(d))?s.off:s.week);
 const firstDay=()=>{const p=prefs(),d=today();if(p.first)return p.first;return clock().getUTCHours()*60+clock().getUTCMinutes()>startOf(d,p)?after(d,1):d};
 const get=r=>plan.rows?.[r.id]||{};
 const home=()=>base.home?{...base.known['0'],name:base.home,rows:[]}:plan.origin?{...plan.origin,rows:[]}:null;
 const point=r=>{
  const val=get(r),known=base.known[r.id],exact=val.pt||known?.pt;
  return {pt:exact||base.approx[r.id]||base.cities[r.city]||null,idx:val.pt?null:known?.idx,exact:!!exact,
   name:val.name||(r.addr?[r.city,r.addr].join(', '):place(r)),status:val.done?'done':val.delivery?'ship':exact?'ready':base.cities[r.city]?'check':'ship'};
 };
 const statusNames={done:'Забрано',ship:'Доставка',ready:'Самовывоз',check:'Уточнить адрес'};
 function group(rows){
  const stops=new Map(),check=[],ship=[],done=[];
  for(const r of rows){
   const a=point(r),v=get(r);
   if(a.status!=='ready'){({check,ship,done})[a.status].push(r);continue}
   const id=pos(a.pt)+'|'+(v.date||'');
   if(!stops.has(id))stops.set(id,{...a,rows:[],date:v.date||'',early:0,late:Infinity,minutes:0});
   const stop=stops.get(id);
   stop.rows.push(r);if(v.early)stop.early=Math.max(stop.early,minutes(v.early));if(v.late)stop.late=Math.min(stop.late,minutes(v.late)+(v.early&&minutes(v.late)<minutes(v.early)?1440:0));
   stop.minutes=Math.max(stop.minutes,+v.minutes||prefs().load);
  }
  return {stops:[...stops.values()],check,ship,done};
 }
 function leg(a,b,real=null){
  let d=real?.distance,s=real?.duration,approx=false;
  if(s==null&&a.idx!=null&&b.idx!=null&&base.matrix){d=base.matrix.distances[a.idx][b.idx];s=base.matrix.durations[a.idx][b.idx]}
  if(d==null||s==null){d=dist(a.pt,b.pt)*1360;s=d*3.6/36;approx=true}
  return {d:d/1000,t:s===0?0:Math.ceil(s*(1+prefs().margin/100)/300)*5,approx};
 }
 function timeAt(a,start,endOfTravel){
  const plus=start>=1080&&a.late<360&&a.early<360?1440:0;
  let early=a.early+(a.early>0&&a.early<360&&start>=1080?1440:0);
  const arrival=Math.max(endOfTravel,early);
  return {arrival,wait:arrival-endOfTravel,missed:arrival>a.late+plus,end:arrival+a.minutes};
 }
 function order(stops,start){
  const n=stops.length;if(n<2)return stops;
  const h=home(),all=[...stops,h],cost=all.map(a=>all.map(v=>leg(a,v)));
  const compare=(x,y)=>x.bad-y.bad||x.time-y.time||x.distance-y.distance;
  function branch(o,j){
   const v=cost[o.i][j],a=timeAt(stops[j],start,o.time+v.t);
   return {i:j,bad:o.bad+Number(a.missed),time:a.end,distance:o.distance+v.d,path:[...o.path,j]};
  }
  let seed={i:n,bad:0,time:start,distance:0,path:[]};
  if(n>11){
   const rest=new Set(stops.map((_,j)=>j));
   while(rest.size){seed=Array.from(rest,j=>branch(seed,j)).sort(compare)[0];rest.delete(seed.i)}
   return seed.path.map(i=>stops[i]);
  }
  const sets=new Array(1<<n);sets[0]=[seed];
  for(let mask=0;mask<sets.length-1;mask++)for(const opt of sets[mask]){
   if(!opt)continue;
   for(let j=0;j<n;j++)if(!(mask&(1<<j))){
    const next=mask|(1<<j),candidate=branch(opt,j);sets[next]??=[];
    if(!sets[next][j]||compare(candidate,sets[next][j])<0)sets[next][j]=candidate;
   }
  }
  const best=sets[sets.length-1].map(o=>({...o,time:o.time+cost[o.i][n].t,distance:o.distance+cost[o.i][n].d})).sort(compare)[0];
  return best.path.map(i=>stops[i]);
 }
 function clusters(raw){
  const rest=raw.slice(),out=[],h=home();
  if(prefs().method==='single')return rest.length?[rest]:[];
  while(rest.length){
   rest.sort((a,b)=>dist(h.pt,a.pt)-dist(h.pt,b.pt));
   const part=[rest.shift()];
   for(let j=0;j<rest.length;){
    const p=rest[j],near=part.every(s=>dist(s.pt,p.pt)<=16)&&part.some(s=>dist(s.pt,p.pt)<=10);
    if(near)part.push(rest.splice(j,1)[0]);else j++;
   }
   out.push(part);
  }
  return out;
 }
 function timed(date,stops,start){
  const path=[home(),...stops,home()],key=path.map(s=>pos(s.pt)).join(';'),response=routes.get(key);
  let t=start,total=0,onRoad=0,approx=false;
  const steps=path.slice(1).map((s,i)=>{
   const l=leg(path[i],s,response?.legs[i]);approx||=l.approx;total+=l.d;onRoad+=l.t;
   const visit=s.rows.length?timeAt(s,start,t+l.t):{arrival:t+l.t,end:t+l.t,wait:0};
   t=visit.end;return {...s,...visit,leg:l};
  });
  return {date,key,path,stops,steps,start,finish:t,onRoad,km:total,approx,response};
 }
 function calendar(rows){
  const g=group(rows),days=new Map(),first=firstDay();
  function add(date,s){
   if(!days.has(date))days.set(date,[]);
   const list=days.get(date),same=list.find(w=>pos(w.pt)===pos(s.pt));
   if(same){same.rows.push(...s.rows);same.early=Math.max(same.early,s.early);same.late=Math.min(same.late,s.late);same.minutes=Math.max(same.minutes,s.minutes)}
   else list.push({...s,rows:[...s.rows]});
  }
  if(!home()){g.trips=[];return g}
  for(const s of g.stops.filter(s=>s.date))add(s.date,s);
  const auto=g.stops.filter(s=>!s.date).filter(s=>{
   for(const [d,manual]of days)if(d>=first&&manual.some(a=>pos(a.pt)===pos(s.pt))){add(d,s);return false}
   return true;
  });
  let offset=0;
  for(const chunk of clusters(auto)){
   let day=after(first,offset++);
   for(const stop of chunk)add(day,stop);
  }
  let freeAt=0;
  g.trips=Array.from(days.keys()).sort().map(date=>{
   const midnight=utc(date)/60000;
   const depart=Math.max(startOf(date),freeAt-midnight);
   const v=timed(date,order(days.get(date),depart),depart);freeAt=midnight+v.finish;
   return v;
  });return g;
 }
 function save(next,message){
  if(next.prefs&&!next.prefs.first&&chosen().length)next.prefs.first=firstDay();
  change({action:'plan',plan:next,revision},()=>{if(box().open)box().close();if(message)toast(message)});
 }
 const clone=()=>structuredClone(plan);
 function nextSettings(changes){const n=clone();n.prefs={...prefs(),...changes};save(n,'План обновлён')}
 function updateRows(ids,fn,msg){
  const n=clone();n.rows??={};
  for(let id of ids)n.rows[id]=fn(n.rows[id]||{},byId(id));
  save(n,msg);
 }
 const tabs=(rows,g)=>'<div class="ride-tabs">'+b('panel','Товары · '+rows.length,'ShoppingBag',panel==='items'?'is-active':'',dOf('tab','items'))+b('panel','Календарь забора'+(g.trips.length?' · '+g.trips.length:''),'Clock',panel==='plan'?'is-active':'',dOf('tab','plan'))+b('panel','Уточнить · '+g.check.length,'MapPin',panel==='check'?'is-active':'',dOf('tab','check'))+'</div>';
 function basketTop(rows){
  if(!base)return '<p class="warn">Не удалось загрузить карту. Обновите страницу для повторной загрузки.</p>';
  const g=calendar(rows),x=g.trips[0];
  return tabs(rows,g)+(rows.length?'<button class="ride-peek" data-act="ride-panel" data-tab="plan"><i>'+icon('Map',24)+'</i><span><b>'+(x?'Первый выезд · '+showDate(x.date)+' в '+hm(x.start):'Спланировать забор')+'</b><small>'+(x?'Остановок в плане — '+g.trips.reduce((a,t)=>a+t.stops.length,0)+' · ':'')+'Уточнить адрес — '+g.check.length+' · Доставка — '+g.ship.length+'</small></span>'+icon('ChevronRight',20)+'</button>':'');
 }
 function head(title){return '<div class="dlghead"><h2 id="tripTitle">'+title+'</h2>'+b('dismiss','','X','small','','Закрыть')+'</div>'}
 function dialog(title,html,wide=false){
  if(picker)picker.remove();picker=null;
  box().className=wide?'ride-dialog wide':'ride-dialog';box().innerHTML=head(title)+html;
  if(!box().open)box().showModal();box().scrollTop=0;
 }
 function product(r){
  return !base?'':b('edit',esc(get(r).pt?point(r).name:'Место и дата забора'),'MapPin','link pickup-link',idAttr(r));
 }
 function row(r){
  return !base?'':b('edit',esc(statusNames[point(r).status]),'MapPin','link pickup-link',idAttr(r));
 }
 function cardLine(r,action='edit'){
  const p=point(r);
  return '<div class="stopcard">'+btn('detail',thumb(r),'','mini',idAttr(r),'Открыть товар')+'<div class="tagname">'+btn('detail',esc(r.name),'','titlebtn',idAttr(r))+'<span>'+esc(p.name)+' · '+rub(line(r).p)+'</span><div class="point-links">'+link(r)+b('edit',p.exact?'Изменить точку':'Указать точку','','link',idAttr(r))+'</div></div>'+(action==='cart'?(cart[r.id]?b('in','В корзине','Check','marked',idAttr(r)):btn('add','','Plus','add',idAttr(r),'Добавить в корзину')):action==='done'?b('undo','Вернуть','','link',idAttr(r)):action==='ship'?'':b('ship','Доставка','','outline',idAttr(r)))+'</div>';
 }
 function checks(g){
  return '<section class="ride-card missing-list"><header><h2>Уточнить адрес · '+g.check.length+'</h2>'+b('allmap','На карте','Map','link')+'</header><p>Без точного места встречи машина сюда не поедет. Поставьте метку на карте или выберите доставку.</p>'+g.check.map(r=>cardLine(r)).join('')+(!g.check.length?'<p class="success">Все адреса для самовывоза указаны.</p>':'')+'<details><summary>Доставка и другие города · '+g.ship.length+'</summary><p>Для местного самовывоза укажите точку выдачи в Москве или области.</p>'+g.ship.map(r=>cardLine(r,'ship')).join('')+'</details><details><summary>Забрано · '+g.done.length+'</summary>'+g.done.map(r=>cardLine(r,'done')).join('')+'</details></section>';
 }

 function yandex(points){
  return 'https://yandex.ru/maps/?rtext='+points.map(x=>pos(x.pt)).join('~')+'&rtt=auto';
 }
 function navigation(t){
  if(t.path.length>20)return '<span class="ride-note">Длинный маршрут. Открывайте участки отдельно.</span>';
  return '<a class="ride-yandex" target="_blank" rel="noopener noreferrer" href="'+esc(yandex(t.path))+'">'+icon('Map',17)+' В Яндекс Картах</a>';
 }
 function week(g){
  if(!selected)selected=g.trips[0]?.date||firstDay();
  if(!anchor)anchor=after(selected,-((dow(selected)+6)%7));
  const arr=Array.from({length:7},(_,i)=>after(anchor,i));
  return '<div class="ride-card agenda"><header><div class="cal-week">'+b('week','','ChevronLeft','small',dOf('n',-1),'Предыдущая неделя')+'<strong>'+showDate(arr[0])+' – '+showDate(arr[6])+'</strong>'+b('week','','ChevronRight','small',dOf('n',1),'Следующая неделя')+'</div><div class="cal-acts">'+b('first','К выезду','','link')+b('prefs','Настроить','Settings2','outline')+'</div></header><div class="weekline">'+arr.map((d,i)=>{
   const trip=g.trips.find(t=>t.date===d);
   return '<button data-act="ride-day" data-date="'+d+'" aria-pressed="'+(selected===d)+'" class="'+(i>4?'offday ':'')+(d===selected?'on ':'')+(trip?'has-trip ':'')+(d===today()?'current':'')+'"><small>'+zones[dow(d)]+'</small><b>'+Number(d.slice(8))+'</b><span>'+(trip?hm(trip.start):'—')+'</span></button>';
  }).join('')+'</div><footer><div class="sched-note">'+icon('Clock',15)+' Будни с '+prefs().week+' · Сб и вс с '+prefs().off+' · '+prefs().load+' мин на остановку</div>'+b('calendar','В календарь','Download','link',g.trips.length?'':'disabled','Скачать все выезды в календарь')+'</footer></div>';
 }
 function summaries(g){
  return '<div class="route-strip"><div class="ride-modes">'+b('scheme','По районам','MapPin',prefs().method==='area'?'on':'',dOf('opt','area'))+b('scheme','За один выезд','Map',prefs().method==='single'?'on':'',dOf('opt','single'))+'</div><span>Выездов · '+g.trips.length+' &nbsp; Остановок · '+g.trips.reduce((s,x)=>s+x.stops.length,0)+'</span></div>';
 }
 function timeline(t){
  const tags=t.stops.map(x=>x.rows).flat();
  let text='<div class="stop home"><time>'+hm(t.start)+'</time><i>'+icon('MapPin',15)+'</i><div><b>Выезд из дома</b><span>'+esc(home().name)+'</span></div></div>';
  for(const [j,s]of t.steps.entries()){
   const go='<a class="path-leg" href="'+esc(yandex([t.path[j],s]))+'" target="_blank" rel="noopener noreferrer">'+icon('Map',14)+' '+km(s.leg.d)+' · '+span(s.leg.t)+'</a>';
   const att=dOf('ids',s.rows.map(r=>r.id).join(','));
   text+='<div class="drive">'+go+(s.wait?' · ожидание '+span(s.wait):'')+'</div>';
   if(!s.rows.length){text+='<div class="stop home"><time>'+hm(s.end)+'</time><i>'+icon('Check',14)+'</i><div><b>Возвращение домой</b><span>'+esc(home().name)+'</span></div></div>';continue}
   text+='<div class="stop"><time>'+hm(s.arrival)+'<small>'+hm(s.end)+'</small></time><i>'+(j+1)+'</i><div>'+b('fly',esc(s.name),'','pointname',dOf('j',j),'Показать на карте')+
    (s.early||isFinite(s.late)?'<span class="'+(s.missed?'late':'')+'">'+(s.missed?'Не успеваем · ':'')+(s.early?'с '+hm(s.early)+' ':'')+(isFinite(s.late)?'до '+hm(s.late):'')+'</span>':'')+
    s.rows.map(r=>'<div class="cargo">'+btn('detail',thumb(r),'','mini',idAttr(r),'Открыть товар')+'<div>'+btn('detail',esc(r.name),'','titlebtn',idAttr(r))+'<span>'+line(r).q+' шт. · '+rub(cost(line(r)))+'</span>'+link(r)+(line(r).note?'<span class="driver-note">'+esc(line(r).note)+'</span>':'')+'</div></div>').join('')+
    '<div class="stop-actions">'+b('edit','Изменить','Pencil','link',att)+b('done','Забрал','Check','finished',att)+'</div></div></div>';
  }
  const picked=chosen().map(r=>r.id);
  const closeby=items.filter(r=>!picked.includes(r.id)&&point(r).status==='ready'&&!['Нет в наличии','В резерве'].includes(r.stock)).map(r=>({r,d:Math.min(...t.stops.map(s=>dist(s.pt,point(r).pt)))})).filter(a=>a.d<=5).sort((a,b)=>a.d-b.d).slice(0,6);
  return '<section class="ride-card triplist"><header><h2>'+esc(showDate(t.date,true))+'</h2><strong>'+tags.length+' поз.</strong></header>'+
   (t.date<today()?'<p class="notice">Дата прошла. Перенесите выезд или отметьте забранные товары.</p>':'')+
   (t.steps.some(s=>s.missed)?'<p class="notice">Есть опоздание. Перенесите остановку или уточните время у продавца.</p>':'')+
   (t.start>startOf(t.date)?'<p class="notice">Старт сдвинут до возвращения с предыдущей поездки.</p>':'')+
   '<div class="metrics"><div><strong>'+km(t.km)+'</strong><span>весь путь</span></div><div><strong>'+span(t.finish-t.start)+'</strong><span>с забором</span></div><div><strong>'+hm(t.finish)+'</strong><span>дома</span></div></div>'+
   (t.finish>=1440?'<p class="ride-note">Возврат после полуночи, '+showDate(after(t.date,Math.floor(t.finish/1440)))+'.</p>':'')+
   '<div class="itinerary">'+text+'</div><div class="save-route">'+b('move','Перенести выезд','Clock','outline')+b('copy','Копировать','Files','outline')+'</div>'+
   (closeby.length?'<details><summary>Можно забрать рядом · '+closeby.length+'</summary><p class="ride-note">До 5 км по прямой от остановок</p>'+closeby.map(({r,d})=>'<small>'+(d<0.05?'По тому же адресу':km(d)+' от остановки')+'</small>'+cardLine(r,'cart')).join('')+'</details>':'')+'</section>';
 }
 function tripBody(t){
  return '<div class="day-body">'+(t?'<section class="ride-card map-pane"><div id="route-map" class="pickup-map" aria-label="Маршрут дня на карте"></div><div class="map-foot">'+navigation(t)+'<div class="ride-note" id="route-status">'+(t.approx?'Оценка по расстоянию':'Время по дорогам')+' · без пробок · запас '+prefs().margin+'%</div></div><div class="map-credit">Маршрут OSRM · © OpenStreetMap · <a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/fixthemap">Исправить карту</a></div></section>'+timeline(t):
   '<section class="ride-card no-trip"><i>'+icon('Map',34)+'</i><h2>На '+showDate(selected)+' выездов нет</h2><p>Чтобы добавить остановку, выберите товар с адресом или отметьте место встречи.</p><div>'+b('allmap','Карта всех товаров','Map','primary')+b('panel','Уточнить адрес','MapPin','outline',dOf('tab','check'))+'</div></section>')+'</div>';
 }
 function showTrip(rows){
  if(!base||panel==='items')return false;
  const g=calendar(rows),root=el('results');
  root.innerHTML=tabs(rows,g);
  if(panel==='check'){root.insertAdjacentHTML('beforeend',checks(g));return true}
  if(!home()){
   root.insertAdjacentHTML('beforeend','<section class="ride-card no-trip"><i>'+icon('MapPin',32)+'</i><h2>Где начать и закончить поездку?</h2><p>Место старта сохраняется только в этом браузере и не попадает в ссылку для друзей.</p><div>'+b('origin','Выбрать точку старта','MapPin','primary')+b('allmap','Карта товаров','Map','outline')+'</div></section>'+checks(g));return true;
  }
  const weekHtml=week(g);
  activeTrip=g.trips.find(x=>x.date===selected);
  const traversals=g.trips.map(t=>b('day',showDate(t.date)+' · '+t.stops.length+' ост.','',selected===t.date?'on':'',dOf('date',t.date))).join('');
  root.insertAdjacentHTML('beforeend',summaries(g)+weekHtml+(g.trips.length>1||g.trips.length&&!activeTrip?'<div class="trip-shortcuts">'+traversals+'</div>':'')+
   (g.check.length||g.ship.length?'<button class="excluded" data-act="ride-panel" data-tab="check">'+icon('CircleAlert',16)+'<span>Вне маршрута · '+[g.check.length?'уточнить '+g.check.length:'',g.ship.length?'доставка '+g.ship.length:''].filter(Boolean).join(' · ')+'</span>'+icon('ChevronRight',16)+'</button>':'')+
   tripBody(activeTrip)+(g.done.length?'<details class="ride-card completed"><summary>Забрано · '+g.done.length+'</summary>'+g.done.map(r=>cardLine(r,'done')).join('')+'</details>':''));
  if(activeTrip)mountTrip(activeTrip);
  return true;
 }
 function mkMap(node){
  const obj=L.map(node,{zoomControl:false,scrollWheelZoom:false,attributionControl:true,preferCanvas:false}).setView([55.757,37.625],10);
  obj.attributionControl.setPrefix(false);
  L.control.zoom({position:'topright',zoomInTitle:'Приблизить',zoomOutTitle:'Отдалить'}).addTo(obj);
  const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',referrerPolicy:'strict-origin-when-cross-origin'});
  let ok=0,bad=0;
  layer.on('tileload',()=>{ok++;obj.getContainer().classList.remove('unloaded')}).on('tileerror',()=>{if(!ok&&++bad>2)obj.getContainer().classList.add('unloaded')});
  layer.addTo(obj);
  requestAnimationFrame(()=>{if(obj.getContainer().isConnected)obj.invalidateSize()});
  return obj;
 }
 function pin(obj,pt,label,cls,title){
  const div=L.divIcon({className:'trip-pin '+cls,html:'<span>'+label+'</span>',iconSize:[34,34],iconAnchor:[17,17]});
  const m=L.marker(pt,{icon:div,title,alt:title,keyboard:true,autoPanOnFocus:false}).addTo(obj);
  m.bindTooltip(esc(title),{direction:'top',offset:[0,-16]});
  return m;
 }
 const fit=(obj,pts,max=14)=>{if(pts.length)obj.fitBounds(L.latLngBounds(pts),{padding:[40,45],maxZoom:max,animate:false})};
 let requestTime=0,job=0;
 function mountTrip(t){
  map=mkMap('route-map');const m=map;
  fit(m,t.path.map(p=>p.pt));
  const homeIcon=pin(m,home().pt,icon('MapPin',18),'residence','Дом · '+home().name);
  homeIcon.setZIndexOffset(400);
  t.stops.forEach((s,j)=>{
   const mark=pin(m,s.pt,j+1,'numbered',s.name);
   mark.on('click',()=>edit(s.rows.map(x=>x.id)));markers.set(j,mark);
  });
  const control=L.control({position:'topleft'});
  control.onAdd=()=>{const v=L.DomUtil.create('div','focus-btn');v.innerHTML=b('fit','Весь маршрут','Map','','','Показать все остановки');L.DomEvent.disableClickPropagation(v);return v};control.addTo(m);
  const strokes=L.layerGroup().addTo(m);
  const paint=(path,solid)=>{
   strokes.clearLayers();
   L.polyline(path,{weight:9,color:'#fff',opacity:.88,interactive:false}).addTo(strokes);
   L.polyline(path,{weight:solid?5:3,color:'#5743e4',dashArray:solid?null:'8 9',opacity:.92,interactive:false}).addTo(strokes);
  };
  if(t.response){
   paint(t.response.path,true);
   el('route-status').textContent='По дорогам · без пробок · запас '+prefs().margin+'%';
   return;
  }
  paint(t.path.map(a=>a.pt),false);
  if(warns.has(t.key)||t.path.length>80){
   el('route-status').innerHTML='Схема по прямой · время '+(t.approx?'оценочное':'по дорогам')+' без пробок '+(t.path.length<=80?b('retry','Обновить','','link'):'');return;
  }
  el('route-status').textContent='Уточняем путь по дорогам…';
  const n=++job;
  setTimeout(async()=>{
   if(n!==job||map!==m)return;
   requestTime=Date.now();
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12500);
   try{
    const coords=t.path.map(s=>pos([s.pt[1],s.pt[0]])).join(';');
    const res=await fetch('https://routing.openstreetmap.de/routed-car/route/v1/driving/'+coords+'?geometries=geojson&overview=simplified&steps=false&continue_straight=false',{signal:controller.signal,credentials:'omit'});
    if(!res.ok)throw Error();
    const json=await res.json(),rt=json.routes?.[0];if(!rt||rt.legs.length!==t.path.length-1||json.waypoints?.some(w=>w.distance>1000))throw Error();
    routes.set(t.key,{legs:rt.legs.map(k=>({distance:k.distance,duration:k.duration})),path:rt.geometry.coordinates.map(([lng,lat])=>[lat,lng])});
   }catch{warns.add(t.key)}
   finally{clearTimeout(timer)}
   if(n===job&&map===m){
    if(routes.has(t.key)){
     const fresh=calendar(chosen()).trips.find(v=>v.key===t.key&&v.date===t.date);
     if(!fresh)return;
     activeTrip=fresh;paint(fresh.response.path,true);
     el('route-status').textContent='По дорогам · без пробок · запас '+prefs().margin+'%';
     $('.triplist').outerHTML=timeline(fresh);
    }else el('route-status').innerHTML='Схема по прямой · '+(t.approx?'время оценочное':'время по дорогам')+' без пробок '+b('retry','Обновить','','link');
   }
  },Math.max(300,1200-(Date.now()-requestTime)));
 }

 function relevant(){
  return (scope==='cart'?chosen():items).filter(r=>{
   const a=point(r);
   return (listKey==='all'||a.status===listKey)&&(!focus||a.pt&&pos(a.pt)===focus)&&(!filterText||norm([r.name,r.id,r.cat,a.name,r.city,r.addr].join(' ')).includes(norm(filterText)));
  });
 }
 function renderList(){
  const priority={ready:0,check:1,ship:2,done:3};
  const rows=relevant().sort((a,b)=>priority[point(a).status]-priority[point(b).status]||collator.compare(point(a).name,point(b).name));
  el('map-results').innerHTML='<div class="list-count">Позиций · '+rows.length+(focus?b('clearfocus','Все точки','X','link'):'')+'</div>'+rows.map(r=>cardLine(r,'cart')).join('')+(!rows.length?'<p class="ride-note">Нет подходящих товаров. Измените поиск или фильтр.</p>':'');
  el('map-results').scrollTop=0;
 }
 function showMap(){
  const rows=scope==='cart'?chosen():items;
  el('count').textContent=rows.length;
  if(!base){el('results').innerHTML='<p class="warn">Не удалось загрузить карту. Обновите страницу.</p>';return}
  const g=group(rows);
  const fields=[['all','Все',rows.length],['ready','С адресом',rows.filter(r=>point(r).status==='ready').length],['check','Уточнить',g.check.length],['ship','Доставка',g.ship.length]];
  el('results').innerHTML='<div class="route-strip"><div class="ride-modes">'+b('scope','Все товары','Boxes',scope==='all'?'on':'',dOf('opt','all'))+b('scope','В корзине','ShoppingCart',scope==='cart'?'on':'',dOf('opt','cart'))+'</div>'+b('plan','Календарь забора','Clock','primary')+'</div><div class="map-browser"><section class="ride-card overview"><div class="pickup-map" id="overview"></div><div class="map-legend"><span><i></i>Место забора</span><span><i class="maybe"></i>Город или район</span><span><i class="house"></i>Дом</span></div><p class="ride-note">Число на точке — количество позиций. В маршрут входят только адреса домов. Магазины и другие регионы — в списке доставки.</p></section>'+
   '<section class="ride-card finder"><label class="search">'+icon('Search')+'<input type="search" value="'+esc(filterText)+'" placeholder="Товар, город или улица" id="map-find" aria-label="Поиск по карте"></label><div class="map-tabs">'+fields.map(([k,a,n])=>b('filter',a+' '+n,'',listKey===k?'on':'',dOf('key',k))).join('')+'</div><div id="map-results"></div></section></div>';
  map=mkMap('overview');
  const ctrl=L.control({position:'topleft'});ctrl.onAdd=()=>{const v=L.DomUtil.create('div','focus-btn');v.innerHTML=b('city','Москва','','')+b('region','Область','','');L.DomEvent.disableClickPropagation(v);return v};ctrl.addTo(map);
  renderPins();renderList();
 }
 function renderPins(){
  for(const m of markers.values())m.remove();markers.clear();
  const loc=new Map(),orig=focus;focus='';
  for(const r of relevant()){
   const p=point(r);if(!p.pt||p.status==='ship'||p.status==='done')continue;
   const k=pos(p.pt);
   if(!loc.has(k))loc.set(k,{...p,items:[]});
   loc.get(k).items.push(r);
  }
  focus=orig;
  for(const [key,p]of loc){
   const info=p.name+' · '+p.items.length+' поз.'+(p.exact?'':' · примерный район');
   const m=pin(map,p.pt,p.items.length,(p.exact?'spot':'maybe')+(p.items.some(r=>cart[r.id])?' chosen':''),info);
   if(p.exact)m.setZIndexOffset(200);
   if(p.name==='Москва'&&!p.exact){
    const tag=m.getElement();if(tag)tag.classList.add('moscow-area');
   }
   m.on('click',()=>{
    focus=key;filterText='';el('map-find').value='';renderList();
    map.setView(p.pt,Math.max(map.getZoom(),p.exact?13:11));
    L.popup({closeButton:true,offset:[0,-10]}).setLatLng(p.pt).setContent('<b>'+esc(info)+'</b><br>'+esc(p.items[0].name)+(p.items.length>1?' и ещё '+(p.items.length-1):'')+'<br>'+b('show','Показать товары','','link')).openOn(map);
   });markers.set(key,m);
  }
  const h=home();
  if(h)markers.set('home',pin(map,h.pt,icon('MapPin',18),'residence','Дом · '+h.name).setZIndexOffset(300));
  if(focus&&markers.has(focus))map.setView(markers.get(focus).getLatLng(),13);
  else if(filterText||scope==='cart'||listKey==='ready')fit(map,Array.from(markers.values(),m=>m.getLatLng()),13);
  else map.setView([55.746,37.62],10);
 }
 function settings(){
  const p=prefs();
  dialog('График машины','<p class="route-base">'+icon('MapPin')+'<span><b>Дом · старт и возврат</b><br>'+esc(home().name)+'</span></p>'+(base.home?'':b('origin','Изменить точку старта','MapPin','link'))+'<form id="ride-settings"><label>Первый выезд<input type="date" required name="first" value="'+firstDay()+'"></label><div class="fields"><label>Будни с<input type="time" min="18:00" name="week" required value="'+p.week+'"></label><label>Сб и вс с<input type="time" name="off" required value="'+p.off+'"></label></div><div class="fields"><label>Забор, мин<input type="number" min="1" max="480" name="load" required value="'+p.load+'"></label><label>Запас в пути, %<input type="number" min="0" max="300" required name="margin" value="'+p.margin+'"></label></div><p class="ride-note">Одна машина. Конец смены не ограничен. После каждой поездки считаем дорогу домой. «+1» означает следующий день. Запас добавляется к времени без пробок, с округлением вверх до 5 минут.</p><p class="ride-note">При открытии карты загружаются тайлы OpenStreetMap. Для маршрута сервис OSRM получает координаты остановок. Товары и комментарии остаются в браузере.</p><button class="primary">Пересчитать календарь</button></form>');
 }
 function moveDay(){
  dialog('Перенести выезд','<form id="ride-move"><p>Все остановки этого выезда перенесутся вместе. Если на эту дату уже есть поездка, они объединятся.</p><label>Новая дата<input type="date" name="day" required value="'+selected+'"></label><button class="primary">Перенести</button></form>');
 }
 function edit(ids){
  editIds=ids;const origin=ids[0]==='start',r=origin?{name:'Эта точка будет началом и концом каждого выезда.',city:'Москва'}:byId(ids[0]),v=origin?plan.origin||{}:get(r),a=origin?{pt:v.pt,exact:!!v.pt}:point(r);
  draftPt=a.exact?a.pt:null;
  const input=v.name||(r.addr?[r.city,r.addr].join(', '):r.city||'Москва');
  dialog(origin?'Откуда выезжаем':ids.length>1?'Общая остановка':'Место и дата забора','<p class="ride-note">'+esc(origin?r.name:ids.map(id=>byId(id).name).join(' · '))+'</p><form id="ride-edit">'+
   '<label>Адрес встречи<div class="fieldbar"><input type="text" name="address" maxlength="180" required value="'+esc(input)+'" autocomplete="off">'+b('search','Найти','Search','outline')+'</div></label><div id="address-options"></div><div id="picker-map" class="pickup-map"></div><label>Координаты<input type="text" name="coords" placeholder="Широта, долгота" value="'+(draftPt?pos(draftPt):'')+'"></label><span id="picker-help" class="ride-note">'+(draftPt?'Точку можно перенести на карте.':'Нажмите на карту в месте встречи. Центр города не считается адресом.')+' Для поиска адрес отправится в OpenStreetMap.</span>'+
   '<div class="fields"><label>Дата · пусто для авто<input type="date" name="date" value="'+esc(v.date)+'"></label><label>На забор, мин<input type="number" name="minutes" min="1" max="480" placeholder="'+prefs().load+'" value="'+esc(v.minutes)+'"></label></div><div class="fields"><label>Продавец ждёт с<input type="time" name="early" value="'+esc(v.early)+'"></label><label>Приехать до<input type="time" name="late" value="'+esc(v.late)+'"></label></div><span class="ride-note">Окно встречи необязательно. Одинаковые адреса в один день объединяются в одну остановку.</span><div id="edit-error" role="alert"></div><div class="actions">'+b('delivery','Доставка','','outline')+'<button class="primary">Сохранить точку</button></div>'+b('resetloc','Вернуть исходные данные','RotateCcw','link')+'</form>',true);
  if(origin){
   box().querySelectorAll('.fields,[data-act="ride-delivery"],[data-act="ride-resetloc"],.fields+.ride-note').forEach(x=>x.hidden=true);
   box().querySelector('.fieldbar').parentElement.firstChild.textContent='Адрес старта и возврата';
  }
  picker=mkMap('picker-map').setView(a.pt||home()?.pt||base.cities['Москва'],a.exact?16:a.pt&&r.city!=='Москва'?12:10);
  let marker=null;
  function setPt(pt,recenter=false){
   draftPt=pt;
   if(marker)marker.remove();marker=null;
   if(pt){
    marker=pin(picker,pt,icon('MapPin',19),'numbered','Место встречи');
    if(recenter)picker.setView(pt,16);
   }
   el('ride-edit').elements.coords.value=pt?pos(pt):'';
   el('edit-error').textContent='';
  }
  if(draftPt)setPt(draftPt);
  picker.on('click',e=>setPt([e.latlng.lat,e.latlng.lng]));
  const f=el('ride-edit').elements;
  if(!origin&&base.known[r.id]?.src&&!v.pt){
   const source=document.createElement('a');source.className='coord-source';source.href=base.known[r.id].src;
   source.target='_blank';source.rel='noopener noreferrer';source.textContent='Источник координат';el('picker-help').append(' ',source);
  }
  f.address.oninput=()=>{setPt(null);el('address-options').innerHTML=''};
  f.coords.onchange=()=>{const pt=parseCoordinates(f.coords.value);if(pt)setPt(pt,true)};
  staged=setPt;
 }
 function parseCoordinates(str){
  const pair=str.trim().split(/[ ,;]+/).map(Number);
  if(pair.length!==2||pair.some(x=>!Number.isFinite(x))||pair[0]<53||pair[0]>59||pair[1]<33||pair[1]>42)return null;
  return pair;
 }
 async function search(){
  const add=el('ride-edit').elements.address.value.trim(),out=el('address-options');
  if(add.length<4){out.textContent='Укажите город, улицу и номер дома.';return}
  if(Date.now()-lastSearch<1300)return;
  lastSearch=Date.now();out.textContent='Ищем адрес…';
  try{
   const url=new URL('https://nominatim.openstreetmap.org/search');
   url.search=new URLSearchParams({q:add,limit:5,format:'jsonv2',countrycodes:'ru',addressdetails:'1','accept-language':'ru',viewbox:'33,59,42,53',bounded:'1'});
   const reply=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(10000)});
   if(!reply.ok)throw Error();
   const results=await reply.json();
   if(!out.isConnected||el('ride-edit').elements.address.value.trim()!==add)return;
   out.innerHTML='';
   if(!results.length){out.textContent='Дом не найден. Отметьте точку вручную или вставьте координаты.';return}
   for(const it of results){
    const button=document.createElement('button');button.type='button';button.textContent=it.display_name;
    button.onclick=()=>{
     const point=[+it.lat,+it.lon];
     if(it.address?.house_number||it.category==='building'){
      staged(point,true);out.textContent='Проверьте выбранное здание на карте.';
     }else{
      staged(null);picker.setView(point,15);out.textContent='Найден только ориентир. Укажите точку встречи на карте.';
     }
    };out.append(button);
   }
  }catch{out.textContent='Поиск недоступен. Нажмите на карту или вставьте координаты.';}
 }

 function submit(e){
  if(!['ride-edit','ride-settings','ride-move'].includes(e.target.id))return;
  e.preventDefault();
  const f=e.target.elements;
  if(e.target.id==='ride-settings'){
   anchor='';selected=f.first.value;
   nextSettings({first:selected,week:f.week.value,off:f.off.value,load:+f.load.value,margin:+f.margin.value});
  }else if(e.target.id==='ride-move'){
   const ids=activeTrip.stops.flatMap(s=>s.rows.map(r=>r.id));
   selected=f.day.value;anchor='';
   updateRows(ids,v=>({...v,date:selected}),'Выезд перенесён');
  }else{
   const where=parseCoordinates(f.coords.value);
   if(!where){el('edit-error').textContent='Отметьте точку в Москве или области, либо укажите координаты в порядке «широта, долгота».';return}
   const day=f.date.value;
   if(day){selected=day;anchor=''}else if(!activeTrip){selected='';anchor=''}
   const exact=f.address.value.trim();
   if(!exact){el('edit-error').textContent='Введите адрес или название точки.';return}
   focus='';
   if(editIds[0]==='start'){
    const next=clone();next.origin={pt:where,name:exact};save(next,'Старт и возврат сохранены');return;
   }
   updateRows(editIds,(v,r)=>{
    const original=base.known[r.id],keep=original&&pos(original.pt)===pos(where);
    return {pt:keep?null:where,name:exact,date:day,early:f.early.value,late:f.late.value,minutes:+f.minutes.value||null,delivery:false,done:false};
   },'Точка сохранена');
  }
 }
 function overviewText(t){
  return [showDate(t.date,true)+' · '+km(t.km)+' · время московское',hm(t.start)+'  Выезд · '+home().name,...t.steps.map(s=>s.rows.length?hm(s.arrival)+'–'+hm(s.end)+'  '+s.name+'\n'+s.rows.map(r=>r.name+' × '+line(r).q).join(', ')+(s.missed?' · согласовать время':''):hm(s.end)+'  Дома · '+home().name),t.path.length<=20?yandex(t.path):''].join('\n');
 }
 function downloadCalendar(){
  const g=calendar(chosen());if(!g.trips.length)return;
  const stamp=ts=>new Date(ts).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const date=(day,t)=>stamp(utc(day)+(t-180)*60000);
  const protect=s=>s.replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[;,]/g,c=>'\\'+c);
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Studio//Pickup//RU','CALSCALE:GREGORIAN','X-WR-CALNAME:Забор реквизита'];
  for(const t of g.trips){
   const count=t.stops.reduce((n,s)=>n+s.rows.length,0);
   lines.push('BEGIN:VEVENT','UID:studio-'+storageName.slice(-10)+'-'+t.date+'@pickup.local','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+date(t.date,t.start),'DTEND:'+date(t.date,t.finish),'SUMMARY:Забор реквизита · '+count+' поз. · '+t.stops.length+' ост.','LOCATION:'+protect(home().name),'DESCRIPTION:'+protect(overviewText(t)),'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const fold=s=>{let out='',n=0;for(let ch of s){let len=utf8.encode(ch).length;if(n+len>73){out+='\r\n ';n=1}out+=ch;n+=len}return out};
  const file=new Blob([lines.map(fold).join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download='Забор-реквизита.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 function openPlan(){
  panel='plan';selected='';anchor='';
  if(base&&home()&&!prefs().first&&chosen().some(r=>point(r).status==='ready')){
   const n=clone();n.prefs={...prefs(),first:firstDay()};save(n);
  }else results();
 }
 function complete(stopIds){
  const n=clone();n.rows??={};
  for(const trip of calendar(chosen()).trips)for(const stop of trip.stops)for(const r of stop.rows){
   n.rows[r.id]={...n.rows[r.id],date:trip.date,done:stopIds.includes(r.id)};
  }
  save(n,'Отмечено как забранное');
 }
 function act(d){
  const k=d.act.slice(5);
  switch(k){
   case 'panel':if(d.tab==='plan'){openPlan();break}panel=d.tab;selected='';anchor='';results();break;
   case 'plan':go('cart');openPlan();break;
   case 'allmap':go('pickup');break;
   case 'scope':scope=d.opt;listKey='all';focus='';filterText='';results();break;
   case 'filter':listKey=d.key;focus='';results();break;
   case 'clearfocus':focus='';map.closePopup();renderList();break;
   case 'show':el('map-results').scrollIntoView({behavior:'smooth',block:'nearest'});break;
   case 'region':fit(map,Array.from(markers.values(),m=>m.getLatLng()),12);break;
   case 'city':map.setView([55.746,37.62],10);break;
   case 'in':go('cart');break;
   case 'day':selected=d.date;anchor='';results();break;
   case 'week':anchor=after(anchor,7*+d.n);selected=anchor;results();break;
   case 'first':selected='';anchor='';results();break;
   case 'origin':edit(['start']);break;
   case 'prefs':settings();break;
   case 'scheme':selected='';anchor='';nextSettings({method:d.opt});break;
   case 'dismiss':box().close();break;
   case 'move':moveDay();break;
   case 'edit':edit((d.ids||d.id).split(','));break;
   case 'search':search();break;
   case 'resetloc':focus='';updateRows(editIds,()=>({}),'Исходные данные восстановлены');break;
   case 'delivery':focus='';updateRows(editIds,v=>({...v,delivery:true,done:false}),'Выбрана доставка');break;
   case 'ship':updateRows([d.id],v=>({...v,delivery:true}),'Выбрана доставка');break;
   case 'done':complete(d.ids.split(','));break;
   case 'undo':updateRows([d.id],v=>({...v,done:false}),'Возвращено в план');break;
   case 'retry':warns.delete(activeTrip.key);results();break;
   case 'fit':fit(map,activeTrip.path.map(s=>s.pt));break;
   case 'fly':{
    const marker=markers.get(+d.j);
    if(marker){map.setView(marker.getLatLng(),16);marker.openTooltip();if(innerWidth<900)el('route-map').scrollIntoView({block:'center',behavior:'smooth'})}
    break;
   }
   case 'copy':{
    const text=overviewText(activeTrip);
    const fallback=()=>{dialog('Маршрут дня','<textarea rows="12" readonly>'+esc(text)+'</textarea>');box().querySelector('textarea').select()};
    if(navigator.clipboard)navigator.clipboard.writeText(text).then(()=>toast('Маршрут скопирован'),fallback);else fallback();break;
   }
   case 'calendar':downloadCalendar();break;
  }
 }
 async function init(ownerKey){
  base=await pack('places');
  if(ownerKey){
   try{
    const code=await crypto.subtle.digest('SHA-256',utf8.encode(ownerKey)),blob=decode64(base.owner);
    const key=await crypto.subtle.importKey('raw',code,{name:'AES-GCM'},false,['decrypt']);
    const origin=JSON.parse(txt.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:blob.slice(0,12),additionalData:utf8.encode('origin-v1')},key,blob.slice(12))));
    base.home=origin.home;base.known['0']=origin.start;
    for(const k of ['distances','durations']){
     base.matrix[k][0]=origin.edges[k][0];base.matrix[k].forEach((row,i)=>row[0]=origin.edges[k][1][i]);
    }
   }catch{toast('Для домашней точки откройте полную личную ссылку.')}
  }
  document.addEventListener('submit',submit);
  document.addEventListener('input',e=>{if(e.target.id==='map-find'){filterText=e.target.value;focus='';map.closePopup();renderPins();renderList()}});
  box().addEventListener('close',()=>{if(picker)picker.remove();picker=null;box().innerHTML=''});
 }
 function leave(){
  job++;activeTrip=null;if(map)map.remove();map=null;markers.clear();
 }
 function enter(page){
  panel='items';selected='';anchor='';
  if(page==='pickup'){listKey='all';filterText='';scope='all';focus=''}
 }
 return {init,leave,enter,selectPlan:()=>{panel='plan'},showMap,basketTop,showTrip,row,product,act,restore:v=>{plan=v||{}}};
})();
