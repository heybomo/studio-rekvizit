'use strict';
const $=s=>document.querySelector(s), el=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
function icon(n,z=18){
 return '<svg aria-hidden="true" width="'+z+'" height="'+z+'" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" fill="none">'+(paths[n]||paths.Box).map(([k,a])=>'<'+k+' '+Object.entries(a).map(([p,v])=>p+'="'+esc(v)+'"').join(' ')+'/>').join('')+'</svg>';
}
const rub=n=>n===null?'Уточнить':n.toLocaleString('ru-RU').replace(/\s/g,'\u00a0')+'\u00a0₽';
const place=r=>r.city||((r.area==='Магазины')?'Интернет-магазин':'Уточнить адрес');
const collator=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
const catIcons='Table2 Armchair Archive LampDesk Phone AudioLines Clock Microscope Gauge Cpu Files BookOpen Globe Landmark Shapes Box Orbit Dices'.split(' ');
const featured=[25,243,38,273,20,286,258,79,250,14,18,270,180,200,7,24];
const modal=el('modal');
const initial=()=>({q:'',cat:'',group:'',site:'',area:'',city:'',min:'',max:'',photo:false,available:false,missing:false,chosen:false,risk:false,kit:''});
let details={},items=[],cart={},revision=-1,sets=[],cats=[],host=false,lan=false,mode='catalog',view='grid',filter=initial(),orders={catalog:['default',1],cart:['id',1]},edit=null,photo=0,toastTimer,offline=false;
const ids=()=>Object.keys(cart);
const line=r=>cart[r.id]||{p:r.price,q:r.qty,d:0,note:'',version:null};
const cost=c=>c.p===null?null:c.p*c.q+c.d;
const sum=rs=>rs.reduce((s,r)=>s+(cost(line(r))||0),0);
const missing=rs=>rs.filter(r=>line(r).p===null).length;
const chosen=()=>items.filter(x=>cart[x.id]);
const byId=id=>items.find(x=>x.id===id);
const norm=s=>s.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[\s-]+/g,' ').trim();
const unique=key=>[...new Set(items.map(r=>r[key]).filter(Boolean))].sort(collator.compare);
function toast(t){
 el('toast').textContent=t;el('toast').hidden=false;clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>el('toast').hidden=true,3500);
}
function btn(act,text,ico='',cls='',data='',label='',z=18){
 return '<button type="button" class="'+cls+'" data-act="'+act+'" '+data+(label?' title="'+esc(label)+'" aria-label="'+esc(label)+'"':'')+'>'+(ico?icon(ico,z):'')+text+'</button>';
}
const idAttr=r=>'data-id="'+r.id+'"';
const closeBtn=()=>btn('close','','X','small plain','','Закрыть',22);
const logo=()=>'<div class="brand"><i>'+icon('Boxes',27)+'</i>Реквизит</div>';
const navs=[['catalog','Каталог','LayoutGrid'],['kits','Подборки','Layers3'],['pickup','Карта забора','Map'],['cart','Корзина','ShoppingCart']];
function side(){
 const nav=navs.map(([act,t,i])=>btn('go',t+(act==='cart'?'<small>'+ids().length+'</small>':''),i,'nav '+(mode===act?'active':''),'data-page="'+act+'"')).join('');
 const rows=['',...cats].map((c,i)=>btn('cat',esc(c||'Все категории')+'<small>'+items.filter(r=>!c||r.cat===c).length+'</small>',i?catIcons[i-1]:'Grid2X2','cat '+(mode==='catalog'&&c===filter.cat?'selected':''),'data-cat="'+esc(c)+'"')).join('');
 const saveList=mode==='catalog'?btn('listcsv','Скачать выборку','Download','nav','','Скачать найденные товары в CSV'):'';
 return '<div class="sidehead">'+logo()+btn('hide','','X','small onlyphone','','Закрыть меню')+'</div><nav>'+nav+saveList+'</nav><h3 class="kicker">Категории</h3>'+rows;
}
function status(){
 const c=chosen();
 return (host?btn('connect','<span>Поделиться</span>','Files','connect','','Поделиться ссылкой на каталог',18):'')+btn('go','<span class="carttag">Корзина</span><em>'+ids().length+'</em><b>'+rub(sum(c))+(missing(c)?' + ?':'')+'</b>','ShoppingCart','primary total','data-page="cart"','Открыть корзину',19);
}
function dropdown(name,values,value,label=''){
 return '<span class="select"><select name="'+name+'" aria-label="'+esc(label||name)+'">'+values.map(x=>{let [k,t]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(k)+'"'+(String(k)===String(value)?' selected':'')+'>'+esc(t)+'</option>'}).join('')+'</select>'+icon('ChevronDown',16)+'</span>';
}
const columns={condition:'Состояние',stock:'Остаток',rating:'Рейтинг',reviews:'Отзывы',estimate:'Доставка на фото, ₽',ship:'Получение',was:'До скидки, ₽',risk:'Проверить',sizes:'Размеры',description:'Описание',body:'Данные продавца',id:'№',photos:'Фото',name:'Название',cat:'Категория',site:'Площадка',price:'Цена, ₽',qty:'Кол-во',delivery:'Доставка, ₽',sum:'Сумма, ₽',city:'Город',addr:'Адрес',area:'Район поиска',group:'Группа',kit:'Подборка',note:'Примечание',terms:'Условия',date:'Дата',chosen:'В корзине',comment:'Комментарий'};
function sortChoice(){
 const [k,dir]=orders.catalog;
 let ops=[['default:1','По умолчанию'],['price:1','Сначала дешевле'],['price:-1','Сначала дороже'],['name:1','Название от А до Я'],['name:-1','Название от Я до А'],['id:1','По номеру'],['id:-1','С конца списка']];
 if(!ops.some(o=>o[0]===k+':'+dir))ops.push([k+':'+dir,columns[k]+(dir===1?' по возр.':' по убыв.')]);
 return icon('ArrowUpDown',17)+dropdown('order',ops,k+':'+dir,'Сортировка');
}
function chips(){
 const labels={available:'Без резерва и снятых',photo:'С фото',chosen:'В корзине',missing:'Без цены',risk:'Требует проверки',min:'От '+filter.min+' ₽',max:'До '+filter.max+' ₽',kit:sets[filter.kit]?.title};
 const active=Object.entries(filter).filter(([k,v])=>k!=='q'&&v!==false&&v!=='');
 return active.length?'<div class="chips">'+active.map(([k,v])=>btn('drop',esc(labels[k]||v),'X','chip','data-key="'+k+'"')).join('')+btn('reset','Сбросить','','link')+'</div>':'';
}
function toolbar(){
 return '<div class="toolbar"><label class="search">'+icon('Search',20)+'<input id="query" type="search" aria-label="Поиск по каталогу" placeholder="Поиск по названию, городу или номеру" value="'+esc(filter.q)+'"></label>'+btn('filter','Фильтры','SlidersHorizontal','filter')+'<div class="order" id="order">'+sortChoice()+'</div><div class="switch">'+btn('grid','','LayoutGrid',view==='grid'?'picked':'','','Карточки',19)+btn('table','','List',view==='table'?'picked':'','','Таблица с сортировкой',21)+'</div></div>'+chips();
}
function render(){
 el('shell').innerHTML='<div class="shade" data-act="hide"></div><aside>'+side()+'</aside><main><div class="top">'+btn('menu','','Menu','small onlyphone','','Меню и категории',25)+'<div class="heading"><h1>'+navs.find(n=>n[0]===mode)[1]+'</h1><span id="count"></span></div><div id="status">'+status()+'</div></div><div id="disco" '+(offline?'':'hidden')+'>Браузер заблокировал сохранение. Выгрузите корзину перед закрытием страницы.</div>'+(mode==='catalog'?toolbar():'')+'<div id="results"></div></main>';
 results();
}
function field(r,k){
 const c=line(r);
 switch(k){
 case 'body':return details[r.id]?.body;case 'price':return c.p;case 'sum':return cost(c);case 'delivery':return c.d;case 'qty':return c.q;
 case 'chosen':return +!!cart[r.id];case 'photos':return r.photos.length;case 'comment':return c.note;
 case 'date':return r.date?.split('.').reverse().join('');case 'city':return place(r);
 case 'default':{let i=featured.indexOf(r.n);return i<0?1000+r.n:i;}
 default:return r[k];
 }
}
function sorted(){
 const words=norm(filter.q).split(' ');
 const config=mode==='cart'?orders.cart:orders.catalog;
 const [key,direction]=config;
 const rows=mode==='cart'?chosen():items.filter(r=>{
  const c=line(r);
  return words.every(w=>r.search.includes(w)||norm(details[r.id]?.body||'').includes(w))&&['cat','site','area','city','group'].every(k=>!filter[k]||r[k]===filter[k])&&
   (!filter.available||!['Нет в наличии','В резерве'].includes(r.stock))&&(!filter.photo||r.photos.length)&&(!filter.risk||r.risk)&&(!filter.chosen||!!cart[r.id])&&(!filter.missing||c.p===null)&&
   (filter.min===''||c.p!==null&&c.p>=+filter.min)&&(filter.max===''||c.p!==null&&c.p<=+filter.max)&&(filter.kit===''||sets[+filter.kit].ids.includes(r.n));
 });
 return rows.sort((a,b)=>{
  const x=field(a,key),y=field(b,key),mx=x==null||x==='',my=y==null||y==='';
  if(mx||my)return mx===my?a.n-b.n:mx?1:-1;
  return direction*(typeof x==='number'?x-y:collator.compare(x,y))||a.n-b.n;
 });
}
function thumb(r){
 return r.photos.length?'<img loading="lazy" decoding="async" alt="'+esc(r.name)+'" data-file="tiles'+r.tiles+':'+r.n+'">':'<span class="placeholder">'+icon('ImageOff',27)+'Без фото</span>';
}
function link(r,full=false){
 const site=esc(r.site);
 if(!r.url)return '<span class="no-source">'+site+' · Без ссылки</span>';
 const title=({'Авито':'Открыть на Авито','Ozon':'Открыть на Ozon','Wildberries':'На Wildberries','Hoff':'Открыть в Hoff','Шатура':'Сайт «Шатура»'})[r.site]||site;
 const label=title+' · '+esc(r.name)+' (в новой вкладке)';
 return '<a class="source" href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="'+label+'" title="'+label+'">'+(full?title:site)+icon('ExternalLink',full?16:14)+'</a>';
}
function stepper(r){
 const a=idAttr(r),c=cart[r.id];
 return c?'<div class="step">'+btn('less','','Minus','',a,c.q===r.qty?'Убрать из корзины':'Уменьшить количество',16)+btn('detail',c.q,'','quantity',a+' data-focus="q"','Задать количество')+btn('more','','Plus','',a,'Увеличить количество',16)+'</div>':btn('add','','Plus','add',a,'В корзину · '+r.name,21);
}
function card(r){
 const c=line(r);
 return '<article class="card'+(cart[r.id]?' in':'')+'"><button class="pic" data-act="detail" '+idAttr(r)+'>'+thumb(r)+(r.risk&&r.risk!=='Без ссылки'?'<span class="flag">'+icon('CircleAlert',14)+esc(r.risk)+'</span>':'')+'</button><div class="info">'+btn('detail',esc(r.name),'','name',idAttr(r),r.name)+'<div class="location">'+icon(r.city?'MapPin':'ShoppingBag',14)+esc(place(r))+'</div><div class="buy"><div><strong>'+rub(c.p)+'</strong>'+(c.q>1?'<small>за шт. · '+c.q+' шт.</small>':'')+'</div>'+stepper(r)+'</div>'+link(r,true)+'</div></article>';
}
function cell(r,k){
 const c=line(r),a=idAttr(r);
 switch(k){
 case 'name':return btn('detail',esc(r.name),'','titlebtn',a)+(mode==='cart'?Pickup.row(r):'');
 case 'photos':return btn('detail',thumb(r),'','mini',a,'Открыть фото');
 case 'site':return link(r);
 case 'rating':return r.rating?icon('Star',15)+' '+r.rating.toFixed(1).replace('.',','):'—';case 'estimate':case 'was':return r[k]===null?'—':rub(r[k]);case 'sum':return '<b>'+rub(cost(c))+'</b>';
 case 'price':case 'delivery':return btn('detail',rub(field(r,k))+icon('Pencil',13),'','edit',a+' data-focus="'+(k==='price'?'p':'d')+'"','Изменить цену и доставку');
 case 'chosen':return stepper(r);
 case 'qty':return mode==='cart'?stepper(r):c.q;
 default:return esc(k==='date'?r.date:(field(r,k)||'—'));
 }
}
function table(rows){
 const basket=mode==='cart', [key,dir]=orders[mode];
 const cols=basket?['photos','name','price','qty','delivery','sum','site','city','comment']:['id','photos','name','price','qty','sum','cat','city','site','condition','risk','stock','rating','reviews','was','ship','estimate','delivery','sizes','addr','group','kit','terms','description','body','note','comment','date','chosen'];
 return '<div class="scroll'+(basket?' basketlist':'')+'">'+(basket?'<div class="moborder">'+icon('ArrowUpDown')+dropdown('basketSort',[['id:1','По номеру'],['price:1','Сначала дешевле'],['price:-1','Сначала дороже'],['name:1','Название от А до Я'],['name:-1','Название от Я до А'],['qty:1','Количество по возрастанию'],['qty:-1','Количество по убыванию'],['sum:1','Сумма по возрастанию'],['sum:-1','Сумма по убыванию']],key+':'+dir,'Сортировка корзины')+'</div>':'')+'<table><thead><tr>'+cols.map(k=>'<th class="col-'+k+'" aria-sort="'+(k===key?(dir>0?'ascending':'descending'):'none')+'">'+btn('sort',esc(columns[k])+icon(key===k?(dir===1?'ChevronUp':'ChevronDown'):'ArrowUpDown',14),'',key===k?'accent':'','data-key="'+k+'"')+'</th>').join('')+(basket?'<th class="end"></th>':'')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+cols.map(k=>'<td class="col-'+k+'">'+cell(r,k)+'</td>').join('')+(basket?'<td class="end">'+btn('remove','','Trash2','small danger',idAttr(r),'Убрать')+'</td>':'')+'</tr>').join('')+'</tbody></table></div>';
}
function kits(){
 return '<div class="kits">'+sets.map((s,i)=>{
 const rows=s.ids.map(id=>items.find(r=>r.n===id));
 return '<article class="kit"><div class="cover">'+rows.slice(0,3).map(r=>btn('detail',thumb(r),'','',idAttr(r))).join('')+'</div><div class="pad"><h2>'+esc(s.title)+'</h2><p>'+esc(s.desc)+'</p><div class="buy">'+btn('seeKit','Состав · '+rows.length,'','link','data-index="'+i+'"')+'<strong>'+rub(sum(rows))+'</strong></div>'+btn('kit','Добавить подборку','Plus','primary','data-index="'+i+'"')+'</div></article>';
 }).join('')+'</div>';
}
function basket(rows){
 const diff=rows.reduce((s,r)=>s+(r.was!=null&&line(r).p===r.price?(r.was-r.price)*line(r).q:0),0);
 const n=missing(rows),delivery=rows.reduce((s,r)=>s+(line(r).p===null?0:line(r).d),0);
 return '<section class="summary"><div><div class="muted">'+(n?'По известным ценам':'Итого с доставкой')+'</div><div class="amount">'+rub(sum(rows))+'</div><div class="muted">Товары '+rub(sum(rows)-delivery)+' · Доставка '+rub(delivery)+'</div>'+(diff?'<div class="muted" title="Для позиций с известной ценой до скидки">С учётом известных цен до скидок '+rub(sum(rows)+diff)+' (+'+rub(diff)+')</div>':'')+'</div><div class="exports">'+btn('xlsx','Excel','FileSpreadsheet','primary')+btn('docx','Word','FileText')+btn('csv','CSV','Download')+'</div></section>'+(n?'<div class="warn">Без цены '+n+' поз. Они и их доставка пока не учтены. Нажмите на цену, чтобы её указать.</div>':'')+'<div class="subrow"><span>Корзина · '+rows.length+' поз.</span>'+btn('sharecart','Поделиться','Files','link')+btn('clear','Очистить','Trash2','link danger')+'</div>'+table(rows);
}
function results(){
 Pickup.leave();if(mode==='pickup'){Pickup.showMap();return;}
 const rows=sorted(),basketPage=mode==='cart',kitsPage=mode==='kits';
 el('count').textContent=kitsPage?sets.length:rows.length;
 if(basketPage&&Pickup.showTrip(rows))return;
 el('results').innerHTML=(basketPage?Pickup.basketTop(rows):'')+(kitsPage?kits():!rows.length?'<div class="blank">'+icon(basketPage?'ShoppingCart':'Search',32)+'<h2>'+(basketPage?'В корзине пока пусто':'Ничего не найдено')+'</h2>'+(basketPage?btn('go','Перейти в каталог','LayoutGrid','primary','data-page="catalog"'):btn('reset','Сбросить фильтры','RotateCcw'))+'</div>':basketPage?basket(rows):view==='grid'?'<div class="grid">'+rows.map(card).join('')+'</div>':table(rows));
}
function refresh(){
 const scroll=$('.scroll'),x=scroll?.scrollLeft,y=scroll?.scrollTop,sideY=$('aside').scrollTop;
 $('aside').innerHTML=side();$('aside').scrollTop=sideY;el('status').innerHTML=status();results();
 if(scroll&&$('.scroll')){$('.scroll').scrollLeft=x;$('.scroll').scrollTop=y;}
}

function openModal(html,cls=''){
 modal.className=cls;modal.innerHTML=html;if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function close(){modal.close();modal.innerHTML='';edit=null;}
function filterDialog(){
 const select=(k,t,arr)=>'<label>'+t+dropdown(k,[['','Все'],...arr],filter[k],t)+'</label>';
 openModal('<div class="dlghead"><h2>Фильтры</h2>'+closeBtn()+'</div><form id="filters">'+select('cat','Категория',cats)+select('site','Площадка',unique('site'))+select('area','Расположение',unique('area'))+select('city','Город',unique('city'))+'<div class="fields"><label>Цена от, ₽<input type="number" min="0" name="min" value="'+filter.min+'"></label><label>Цена до, ₽<input type="number" min="0" name="max" value="'+filter.max+'"></label></div>'+Object.entries({photo:'Только с фото',available:'Скрыть резерв и отсутствующие',missing:'Без цены',chosen:'Уже в корзине',risk:'Требуют проверки'}).map(([k,t])=>'<label class="tick"><input type="checkbox" name="'+k+'" '+(filter[k]?'checked':'')+'>'+t+'</label>').join('')+'<div class="buy">'+btn('reset','Сбросить','','link')+'<button class="primary">Показать товары</button></div></form>');
}
function gallery(r){
 return (r.photos.length?btn('zoom','<img data-file="photo'+r.photos[photo]+'" alt="Фото объявления">','','big','','Увеличить фото'):'<div class="emptyphoto">'+thumb(r)+'</div>')+(r.photos.length>1?'<div class="arrows">'+btn('prev','','ChevronLeft','small','','Предыдущее фото')+(photo+1)+' / '+r.photos.length+btn('next','','ChevronRight','small','','Следующее фото')+'</div>':'');
}
function profile(r){
 const pairs=r.group?items.filter(z=>z.id!==r.id&&z.group===r.group&&z.price!==null&&z.qty===1&&z.price>0).sort((a,b)=>a.price-b.price):[];
 const stats=[['Цена в каталоге',rub(r.price)],['До скидки',r.was!==null?rub(r.was):''],['Состояние',r.condition],['Размеры и объём',r.sizes],['В наличии',r.stock],['Получение',r.ship],['Доставка на фото',r.estimate!=null?'от '+rub(r.estimate):''],['Рейтинг продавца',r.rating?r.rating.toFixed(1).replace('.',',')+(r.reviews?' · отзывов '+r.reviews:''):''],['Номер на Авито',r.itemNo]];
 const av=r.site==='Авито',src=av?(r.photos.length?'Снимок Авито':'Название из ссылки Авито'):(r.photos.length?'Снимок товара':'Ссылка в переписке');
 const body=details[r.id]?.body;
 return '<p class="description">'+esc(r.description)+'</p>'+
 (r.risk||r.note?'<div class="notice">'+(r.risk&&r.risk!=='Без ссылки'?'<b>'+esc(r.risk)+'</b> ':'')+esc(r.note)+'</div>':'')+
 '<section class="facts"><div class="origin">'+esc(src)+' · '+esc(r.date)+'</div><dl>'+stats.filter(([k,v])=>v||av&&['Состояние','Получение','Рейтинг продавца','В наличии'].includes(k)).map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v||'Уточнить')+'</dd></div>').join('')+'</dl><div class="footnote">'+esc(r.terms||'')+(r.estimate!==null?' · Тариф со снимка в сумму не включён':'')+'</div></section>'+
 '<p class="question"><b>Спросить у продавца</b> '+esc(r.ask)+'</p>'+
 (pairs.length?'<div class="compare">'+btn('compare','Сравнить · '+esc(r.group)+' ('+items.filter(a=>a.group===r.group).length+')','List','link',idAttr(r))+'<span>Другие от '+rub(pairs[0].price)+'</span></div>':'')+
 Pickup.product(r)+'<details class="seller"><summary>'+esc(body?'Данные продавца · открыть':'Добавить описание продавца')+'</summary><form id="seller"><label>Сведения из объявления или ответа продавца<textarea rows="5" name="body" placeholder="Например, размеры, дефекты и условия самовывоза" maxlength="3000">'+esc(body)+'</textarea></label><button>Сохранить на устройстве</button></form></details>';
}
function detail(r){
 edit={r,old:{...line(r)}};photo=0;
 const c=edit.old;edit.dv=details[r.id]?.version??null;
 openModal('<div class="gallery">'+gallery(r)+'</div><div class="details"><div class="dlghead"><div class="muted">№ '+r.id+' · '+esc(r.cat)+'</div>'+closeBtn()+'</div><h2>'+esc(r.name)+'</h2><div class="meta">'+link(r,true)+'<span>'+esc([place(r),r.addr].filter(Boolean).join(', '))+'</span></div>'+profile(r)+
 '<form id="edit"><div class="fields three"><label>Цена, ₽<input type="number" inputmode="numeric" name="p" min="0" max="100000000" '+(r.price!==null?'required':'')+' placeholder="Уточнить" value="'+(c.p??'')+'"></label><label>Количество<input required type="number" inputmode="numeric" name="q" min="'+r.qty+'" max="99999" value="'+c.q+'"></label><label>Доставка, ₽<input type="number" inputmode="numeric" name="d" min="0" max="100000000" value="'+c.d+'"></label></div>'+(r.qty>1?'<small>Минимум '+r.qty+' шт.</small>':'')+((r.was!=null||r.estimate!=null)?'<div class="presets">'+(r.was!=null?btn('original','До скидки '+rub(r.was),'','chip')+btn('discount','Из каталога '+rub(r.price),'','chip'):'')+(r.estimate!=null?btn('shipping','Доставка по снимку '+rub(r.estimate),'','chip'):'')+'</div>':'')+'<label>Комментарий к закупке<textarea placeholder="Например, забрать в пятницу" name="note" maxlength="500" rows="2">'+esc(c.note)+'</textarea></label><div class="buy subtotal"><span>Сумма с доставкой</span><strong id="subtotal">'+rub(cost(c))+'</strong></div><div class="actions">'+(c.version===null?'':btn('deleteCurrent','','Trash2','danger','','Убрать из корзины'))+'<button class="primary">'+icon(c.version===null?'ShoppingCart':'Check')+(c.version===null?'В корзину':'Сохранить')+'</button></div></form></div>','product');
}
let sharedKey,storageName,linkCode;
const utf8=new TextEncoder(),txt=new TextDecoder();
const bytesTo64=b=>{let s='';for(let j=0;j<b.length;j+=8192)s+=String.fromCharCode(...b.subarray(j,j+8192));return btoa(s)};
const decode64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const safe64=b=>bytesTo64(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
const unsafe64=s=>decode64(s.replace(/-/g,'+').replace(/_/g,'/'));
const uncompress=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
async function seal(b,purpose){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const buf=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(purpose)},sharedKey,b);
 return new Uint8Array([...iv,...new Uint8Array(buf)]);
}
async function unlock(b,purpose){
 return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:utf8.encode(purpose)},sharedKey,b.slice(12)));
}
async function pack(name,bin=false){
 const r=await fetch('./'+name+'.bin',{referrerPolicy:'no-referrer'});
 if(!r.ok)throw Error('Не удалось загрузить каталог. Проверьте подключение и повторите.');
 const bytes=await unlock(new Uint8Array(await r.arrayBuffer()),name);
 return bin?bytes:JSON.parse(txt.decode(await uncompress(bytes)));
}
const media=new Map();
async function picture(file){
 let [name,key]=file.split(':');
 if(!media.has(name)){
  const fetchImg=name.startsWith('photo')?pack(name,true).then(b=>URL.createObjectURL(new Blob([b],{type:'image/webp'}))):pack(name).then(tbl=>Object.fromEntries(Object.entries(tbl).map(([id,b])=>[id,URL.createObjectURL(new Blob([decode64(b)],{type:'image/webp'}))])));
  media.set(name,fetchImg.catch(e=>{media.delete(name);throw e}));
 }
 const v=await media.get(name);return key?v[key]:v;
}
const images=new IntersectionObserver(events=>events.forEach(async ev=>{
 const img=ev.target;if(!ev.isIntersecting)return;images.unobserve(img);
 try{img.src=await picture(img.dataset.file);}
 catch{img.alt='Обновите страницу для загрузки фото';}
}),{rootMargin:'320px'});
new MutationObserver(events=>{for(let ev of events){
 for(let added of ev.addedNodes)if(added.nodeType===1){
  if(added.matches('img[data-file]'))images.observe(added);
  added.querySelectorAll('img[data-file]').forEach(x=>images.observe(x));
 }
 for(let removed of ev.removedNodes)if(removed.nodeType===1){
  if(removed.matches('img[data-file]'))images.unobserve(removed);
  removed.querySelectorAll('img[data-file]').forEach(x=>images.unobserve(x));
 }
}}).observe(document.body,{subtree:true,childList:true});
function setState(v){
 if(v.revision>revision){cart=v.cart;details=v.details||{};Pickup.restore(v.pickup);revision=v.revision;if(el('results'))refresh();}
}
let memory={cart:{},details:{},revision:0},temporary=false;
async function readCart(){
 if(temporary)return memory;
 let saved;
 try{saved=localStorage.getItem(storageName)}catch{temporary=true;return memory;}
 if(!saved)return memory;
 return JSON.parse(txt.decode(await unlock(unsafe64(saved),'cart')));
}
async function persist(state){
 const encrypted=safe64(await seal(utf8.encode(JSON.stringify(state)),'cart'));
 if(!temporary)try{localStorage.setItem(storageName,encrypted)}catch{temporary=true;}
 memory=state;
 if(temporary)el('disco').hidden=false;
}
const validate=(r,c)=>{
 const int=(k,max=100000000)=>Number.isInteger(k)&&k>=0&&k<=max;
 if(!r||!c||!(int(c.p)||(c.p===null&&r.price===null))||!int(c.q,99999)||c.q<r.qty||!int(c.d)||typeof c.note!=='string'||c.note.length>500)throw Error('Проверьте цену, доставку и количество.');
 return {p:c.p,q:c.q,d:c.d,note:c.note};
};
let incoming=null;
async function apply(data){
 const current=await readCart(),state=JSON.parse(JSON.stringify(current)),{action,id}=data,rev=current.revision+1;
 const r=byId(id),old=state.cart[id];
 const conflict=()=>{setState(current);if(modal.open)close();throw Error('Данные изменились в другой вкладке. Попробуйте ещё раз.')};
 const add=r=>{if(!state.cart[r.id])state.cart[r.id]={q:r.qty,p:r.price,d:0,version:rev,note:''}};
 if(action==='plan'){
  if(data.revision!==current.revision)conflict();state.pickup=data.plan;
 }else if(action==='details'){
  if((state.details[id]?.version??null)!==data.version)conflict();
  state.details[id]={body:data.body.trim().slice(0,3000),version:rev};
 }else if(action==='import'){
  if(current.revision!==data.revision)conflict();
  for(const [k,c] of Object.entries(incoming))state.cart[k]={...validate(byId(k),c),version:rev};
 }else if(action==='kit'){
  for(const n of sets[data.kit].ids)add(items.find(x=>x.n===n));
 }else if(action==='clear'){
  if(current.revision!==data.revision)conflict();state.cart={};
 }else if(action==='add')add(r);
 else if(action==='more'||action==='less'){
  if(!old)conflict();old.q+=action==='more'?1:-1;old.version=rev;
  if(old.q<r.qty)delete state.cart[id];else validate(r,old);
 }else{
  if((old?.version??null)!==data.version)conflict();
  if(action==='save')state.cart[id]={...validate(r,data),version:rev};
  if(action==='remove')delete state.cart[id];
 }
 state.revision=rev;
 await persist(state);setState(state);
}
let queue=Promise.resolve();
function change(data,after){
 queue=queue.then(async()=>{
 if(navigator.locks)await navigator.locks.request(storageName,()=>apply(data));else await apply(data);
 if(after)after();
 }).catch(problem);
 return queue;
}
function problem(e){
 const msg=e.message||'Не удалось выполнить операцию';
 if(modal.open){let fault=$('dialog .fault');if(!fault){fault=document.createElement('div');fault.className='warn fault';modal.append(fault);}fault.textContent=msg;fault.scrollIntoView({block:'nearest'});}
 else toast(msg);
}
async function connect(includeCart=false){
 await queue;
 let link=location.origin+location.pathname+'#'+linkCode;
 if(includeCart&&ids().length){
  const payload=ids().map(id=>{const c=cart[id],r=byId(id);
   return (c.q===r.qty&&c.p===r.price&&!c.d&&!c.note)?+id:[+id,c.q,c.p,c.d,c.note];});
  const body=utf8.encode(JSON.stringify(payload)), compressed=await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  link+='.'+safe64(await seal(new Uint8Array(compressed),'transfer'));
 }
 openModal('<div class="dlghead"><h2>'+(includeCart?'Поделиться корзиной':'Ссылка на каталог')+'</h2>'+closeBtn()+'</div><div id="pairing"><p>'+(includeCart?'По ссылке можно открыть каталог и добавить копию выбранных позиций, включая введённые цены, доставку и комментарии. Домашняя точка и календарь не передаются.':'По ссылке доступны карточки и фото. Домашняя точка не передаётся. Корзина хранится в браузере на этом устройстве.')+'</p><label>Ссылка для другого устройства<input id="pairUrl" readonly value="'+esc(link)+'"></label>'+btn('copy','Скопировать ссылку','Files','primary')+(includeCart&&link.length>2000?'<p>Ссылка длинная. Если мессенджер её обрежет, передайте файлом или используйте Excel.</p>':'')+'</div>');
}
async function acceptBasket(code){
 try{
 const arr=JSON.parse(txt.decode(await uncompress(await unlock(unsafe64(code),'transfer'))));
 if(!Array.isArray(arr)||arr.length>items.length)throw Error();
 incoming={};
 for(const val of arr){
  const [n,q,p,d,note]=Array.isArray(val)?val:[val];
  const r=items.find(r=>r.n===n);
  incoming[r.id]=validate(r,q===undefined?{q:r.qty,p:r.price,d:0,note:''}:{q,p,d,note});
 }
 const picks=Object.keys(incoming);
 openModal('<div class="dlghead"><h2>Корзина по ссылке</h2>'+closeBtn()+'</div><p>Позиций в подборке — '+picks.length+'. Сумма по известным ценам — '+rub(Object.values(incoming).reduce((a,c)=>a+(cost(c)||0),0))+'.</p><p>'+esc(picks.slice(0,3).map(k=>byId(k).name).join(' · '))+(picks.length>3?' и ещё '+(picks.length-3):'')+'</p><p>Совпадающие позиции обновятся. Остальные товары в вашей корзине сохранятся.</p><div class="actions">'+btn('close','Отмена')+btn('accept','Добавить в корзину','Plus','primary','data-revision="'+revision+'"')+'</div>');
 }catch{toast('Не удалось прочитать корзину. Проверьте полноту ссылки.');}
 history.replaceState(null,'',location.pathname+'#'+linkCode);
}
function csv(rows,all=false){
 const quote=x=>{let s=String(x??'');if(/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 const data=[['№','Название','Категория','Площадка','Цена, ₽','Количество','Доставка, ₽','Сумма, ₽','Город','Адрес','Ссылка','Комментарий','Описание','Состояние','Остаток на снимке','Рейтинг','Отзывов','До скидки','Получение','Тариф на снимке','Дата снимка или ссылки','Что уточнить','Данные продавца','Замечания','Проверить','Условия цены','Размеры','Номер на Авито'],...rows.map(r=>{const c=line(r);return [r.id,r.name,r.cat,r.site,c.p,c.q,c.d,cost(c)??'Нет цены',r.city,r.addr,r.url,c.note,r.description,r.condition,r.stock,r.rating,r.reviews,r.was,r.ship,r.estimate,r.date,r.ask,details[r.id]?.body,r.note,r.risk,r.terms,r.sizes,r.itemNo]}),['','Итого по известным ценам','','','','','',sum(rows)]];
 if(all)data.pop();
 return new Blob(['\ufeff'+data.map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
}
async function download(kind){
 await queue;
 const rows=sorted();
 if(!rows.length){toast('Нет позиций для экспорта');return;}
 if(kind!=='listcsv'&&mode!=='cart')return;
 toast('Готовим файл…');
 const file=kind==='listcsv'?csv(rows,true):kind==='csv'?csv(rows):await exportOffice(kind,rows);
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=(kind==='listcsv'?'Каталог ':'Закупка ')+new Date().toLocaleDateString('ru-RU')+'.'+(kind==='listcsv'?'csv':kind);
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);toast('Файл готов');
}
function go(page){
 Pickup.enter(page);
 document.body.classList.remove('drawer');mode=page;render();window.scrollTo(0,0);
}
function ui(d){
 if(d.act.startsWith('ride-')){Pickup.act(d);return;}
 const {act,id,key,index}=d;const r=byId(id);
 switch(act){
 case 'go':go(d.page);return;
 case 'menu':document.body.classList.add('drawer');return;
 case 'hide':document.body.classList.remove('drawer');return;
 case 'connect':connect().catch(problem);return;
 case 'sharecart':connect(true).catch(problem);return;
 case 'accept':change({action:'import',revision:+d.revision},()=>{close();go('cart');});return;
 case 'copy':{const input=el('pairUrl');input.select();input.setSelectionRange(0,input.value.length);
 const done=()=>{$('[data-act="copy"]').textContent='Ссылка скопирована';};
 const fallback=()=>{if(document.execCommand('copy'))done();else input.focus();};
 if(navigator.clipboard)navigator.clipboard.writeText(input.value).then(done,fallback);else fallback();return;}
 case 'cat':filter.cat=d.cat;filter.kit='';filter.group='';go('catalog');return;
 case 'filter':filterDialog();return;
 case 'reset':if(modal.open)close();filter=initial();go('catalog');return;
 case 'drop':filter[key]=initial()[key];render();return;
 case 'grid':case 'table':view=act;render();return;
 case 'sort':{const [k,v]=orders[mode];orders[mode]=[key,k===key?-v:1];if(el('order'))el('order').innerHTML=sortChoice();refresh();return;}
 case 'detail':detail(r);if(d.focus){const input=$('#edit [name="'+d.focus+'"]');input.focus();input.select();input.scrollIntoView({block:'center'});}return;
 case 'compare':close();filter=initial();filter.group=r.group;view='table';orders.catalog=['price',1];go('catalog');return;
 case 'original':case 'discount':case 'shipping':{
 const target=$('#edit').elements[act==='shipping'?'d':'p'];
 target.value=act==='shipping'?edit.r.estimate:act==='discount'?edit.r.price:edit.r.was;
 target.dispatchEvent(new Event('input',{bubbles:true}));return;}
 case 'prev':case 'next':{const n=edit.r.photos.length;photo=(photo+n+(act==='next'?1:-1))%n;$('.gallery').innerHTML=gallery(edit.r);return;}
 case 'zoom':modal.classList.toggle('zoom');return;
 case 'close':close();return;
 case 'more':case 'add':case 'less':change({action:act,id});return;
 case 'remove':change({action:'remove',id,version:cart[id].version});return;
 case 'deleteCurrent':{const current=edit;change({action:'remove',id:edit.r.id,version:edit.old.version},()=>{if(current===edit)close()});return;}
 case 'clear':openModal('<div class="dlghead"><h2>Очистить корзину?</h2>'+closeBtn()+'</div><p>Все '+ids().length+' поз. исчезнут из корзины в этом браузере. Каталог сохранится.</p><div class="actions">'+btn('close','Отмена')+btn('confirm','Очистить','Trash2','primary','data-revision="'+revision+'"')+'</div>');return;
 case 'confirm':change({action:'clear',revision:+d.revision},close);return;
 case 'seeKit':filter=initial();filter.kit=index;go('catalog');return;
 case 'kit':change({action:'kit',kit:+index},()=>toast('Подборка в корзине. Повторные позиции пропущены.'));return;
 case 'listcsv':case 'xlsx':case 'csv':case 'docx':document.body.classList.remove('drawer');download(act).catch(problem);return;
 case 'reload':location.reload();return;
 }
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-act]');
 if(button){ui(button.dataset);return;}
 if(e.target===modal){const box=modal.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close();}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('drawer')});
document.addEventListener('change',e=>{
 if(e.target.name==='basketSort'){const [k,d]=e.target.value.split(':');orders.cart=[k,+d];results();}
 if(e.target.name==='order'){const [k,dir]=e.target.value.split(':');orders.catalog=[k,+dir];results();}
});
document.addEventListener('input',e=>{
 if(e.target.id==='query'){filter.q=e.target.value;results();}
 if(e.target.form?.id==='seller')$('#seller button').textContent='Сохранить на устройстве';
 if(e.target.form?.id==='edit'){
 const {q,p,d}=e.target.form.elements;
 el('subtotal').textContent=rub(p.value===''?null:(+q.value)*(+p.value)+(+d.value));
 }
});
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target.elements;
 if(e.target.id==='seller'){
 const current=edit, id=current.r.id;
 change({action:'details',id,body:f.body.value,version:edit.dv},()=>{if(current===edit){edit.dv=details[id].version;$('#seller button').textContent='Сохранено на устройстве';$('.seller summary').textContent=details[id].body?'Данные продавца · открыть':'Добавить описание продавца';}});
 }else if(e.target.id==='edit'){
 const current=edit;
 change({action:'save',id:edit.r.id,q:+f.q.value,p:f.p.value===''?null:+f.p.value,d:+f.d.value,note:f.note.value,version:edit.old.version},()=>{if(current===edit)close();toast('Корзина сохранена');});
 }else if(e.target.id==='filters'){
 if(f.min.value&&f.max.value&&+f.min.value>+f.max.value){problem(new Error('Минимальная цена выше максимальной.'));return;}
 for(let k of ['cat','site','area','city','min','max'])filter[k]=f[k].value;
 for(let k of ['chosen','photo','available','risk','missing'])filter[k]=f[k].checked;
 close();go('catalog');
 }
});
async function start(){
 try{
 if(!location.hash)throw Error('Для входа нужна полная ссылка, которую вам передал владелец сайта.');
 if(!window.crypto?.subtle||!window.DecompressionStream)throw Error('Откройте ссылку в актуальном Chrome, Safari, Firefox или Edge.');
 const [access,transfer]=location.hash.slice(1).split('.'),[code,ownerKey]=access.split('~');
 linkCode=code;
 const keyBytes=await crypto.subtle.digest('SHA-256',utf8.encode(code));
 sharedKey=await crypto.subtle.importKey('raw',keyBytes,{name:'AES-GCM'},false,['encrypt','decrypt']);
 storageName='studio-v1-'+safe64(new Uint8Array(await crypto.subtle.digest('SHA-256',keyBytes))).slice(0,20);
 const res=await pack('records');
 await Pickup.init(ownerKey).catch(()=>{});items=res.items;cats=res.cats;sets=res.sets;host=true;
 for(const r of items)r.search=norm([r.id,r.name,r.site,r.addr,r.city,r.note,r.group,r.terms,r.area,r.cat,r.kit,r.url,r.description,r.condition,r.ship,r.risk,r.sizes].join(' '));
 const section=new URLSearchParams(location.search).get('tab');
 if(!transfer&&section==='pickup')mode='pickup';
 if(!transfer&&section==='plan'){mode='cart';Pickup.selectPlan();}
 setState(await readCart());render();if(temporary)el('disco').hidden=false;
 window.addEventListener('storage',async ev=>{if(ev.key===storageName)setState(await readCart())});
 document.addEventListener('visibilitychange',async()=>{if(!document.hidden)setState(await readCart())});
 if(transfer)await acceptBasket(transfer);
 }catch(e){
 const message=e.name==='OperationError'?'Ссылка неполная или неверная. Откройте её целиком.':e.message==='Failed to fetch'?'Проверьте соединение и обновите страницу.':e.message;
 el('shell').innerHTML='<div class="blank welcome">'+logo()+'<h2>Доступ к каталогу</h2><p>'+esc(message)+'</p>'+btn('reload','Проверить ещё раз','RefreshCw','primary')+'</div>';
 }
}
window.addEventListener('hashchange',()=>location.reload());
start();
