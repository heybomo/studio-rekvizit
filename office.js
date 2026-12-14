'use strict';
function officeZip(parts,type){
 const chunks=[],directory=[],table=Array.from({length:256},(_,i)=>{let r=i;for(let j=0;j<8;j++)r=r&1?0xedb88320^(r>>>1):r>>>1;return r>>>0});
 function header(size,values16,values32){
  let b=new Uint8Array(size),v=new DataView(b.buffer);
  for(let k in values16)v.setUint16(+k,values16[k],true);
  for(let k in values32)v.setUint32(+k,values32[k],true);
  return b;
 }
 let size=0,dirs=0;
 for(const [path,data]of Object.entries(parts)){
  const name=utf8.encode(path),n=data.length;
  let crc=-1;for(let x of data)crc=(crc>>>8)^table[(crc^x)&255];crc=(crc^-1)>>>0;
  chunks.push(header(30,{4:20,6:2048,12:33,26:name.length},{0:0x04034b50,14:crc,18:n,22:n}),name,data);
  directory.push(header(46,{4:20,6:20,8:2048,14:33,28:name.length},{0:0x02014b50,16:crc,20:n,24:n,42:size}),name);
  size+=30+name.length+n;dirs+=46+name.length;
 }
 let count=directory.length/2;
 return new Blob([...chunks,...directory,header(22,{8:count,10:count},{0:0x06054b50,12:dirs,16:size})],{type:'application/vnd.openxmlformats-officedocument.'+type});
}
function unpackParts(p){return Object.fromEntries(Object.entries(p).map(([k,v])=>[k,decode64(v)]))}
function remarks(x,c){
 const meta=[x.condition,x.stock,x.ship];
 if(x.rating)meta.push('Рейтинг '+x.rating.toFixed(1).replace('.',',')+(x.reviews?' ('+x.reviews+' отз.)':''));
 if(x.was!=null)meta.push('До скидки '+rub(x.was));
 if(x.estimate!=null)meta.push('Доставка на снимке от '+rub(x.estimate));
 return [c.note,details[x.id]?.body,x.description,[...meta,x.date].filter(Boolean).join(' · '),x.ask].filter(Boolean);
}
async function exportOffice(fmt,rows){
 const ordered=rows.slice(),snap=structuredClone(cart);
 const values=r=>snap[r.id]||{p:r.price,q:r.qty,d:0,note:''},total=rs=>rs.reduce((n,r)=>n+(cost(values(r))??0),0),unknown=rs=>rs.filter(x=>values(x).p===null).length;
 const count=ordered.length,amt=total(ordered),m=unknown(ordered);
 if(fmt==='xlsx'){
  const parts=unpackParts(await pack('workbook'));
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const parse=path=>new DOMParser().parseFromString(txt.decode(parts[path]),'application/xml');
  const save=(path,d)=>parts[path]=utf8.encode(new XMLSerializer().serializeToString(d));
  function sheet(i){
   const path='xl/worksheets/sheet'+i+'.xml',doc=parse(path),cells=Object.fromEntries(Array.from(doc.getElementsByTagNameNS(ns,'c'),e=>[e.getAttribute('r'),e]));
   function put(address,value){
    const c=cells[address];c.setAttribute('t',typeof value==='number'?'n':'str');
    let node=c.getElementsByTagNameNS(ns,'v')[0]||c.appendChild(doc.createElementNS(ns,'x:v'));node.textContent=String(value);
   }
   return {doc,cells,put,commit:()=>save(path,doc)};
  }
  const main=sheet(2);
  for(const col of main.doc.getElementsByTagNameNS(ns,'col'))if(col.getAttribute('min')==='23'&&col.getAttribute('max')==='23')col.setAttribute('width','58');
  items.forEach((r,j)=>{
   const i=j+6,c=snap[r.id],tr=main.cells['B'+i].parentElement;
   if(!c){tr.setAttribute('hidden','1');return;}
   const sum=cost(c)??'Нет цены',memo=remarks(r,c);
   tr.setAttribute('ht',String(Math.min(405,Math.max(60,memo.reduce((h,s)=>h+Math.ceil(s.length/48)*16,12)))));
   for(let [k,v]of Object.entries({F:'Купить',H:c.q,J:c.d,K:sum,Y:sum,W:memo.join('\n')}))main.put(k+i,v);
   if(c.p!==r.price&&c.p!==null)main.put('I'+i,c.p);
  });
  main.commit();
  const tp='xl/tables/table1.xml',table=parse(tp),filter=table.getElementsByTagNameNS(ns,'autoFilter')[0];
  const add=(target,name)=>target.appendChild(table.createElementNS(ns,'x:'+name));
  const fc=add(filter,'filterColumn');fc.setAttribute('colId','4');add(add(fc,'filters'),'filter').setAttribute('val','Купить');save(tp,table);
  const a=sheet(1);
  for(let i of [6,8]){a.put('C'+i,count);a.put('D'+i,m);a.put('E'+i,amt)}
  a.put('F11',count);a.put('F12',amt);
  [...cats,''].forEach((cat,j)=>{
   const all=items.filter(x=>!cat||x.cat===cat),cs=all.filter(x=>snap[x.id]);
   [unknown(all),total(all),cs.length,total(cs)].forEach((v,l)=>a.put('DEFG'[l]+(15+j),v));
  });
  sets.forEach((kit,i)=>{const a1=items.filter(r=>kit.ids.includes(r.n));a.put('D'+(36+i),unknown(a1));a.put('E'+(36+i),total(a1))});
  a.put('F6','На листе «Закупка» видны товары из корзины.');a.put('F7','Для всех товаров снимите фильтр статуса в F.');a.commit();
  return officeZip(parts,'spreadsheetml.sheet');
 }
 const {parts:p,images}=await pack('document'),parts=unpackParts(p);
 const clean=s=>esc(String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')).replace(/\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
 const run=(s,b=false,sz=22)=>'<w:r><w:rPr>'+(b?'<w:b/>':'')+'<w:sz w:val="'+sz+'"/></w:rPr><w:t xml:space="preserve">'+clean(s)+'</w:t></w:r>';
 const para=(s,b,sz)=>'<w:p>'+run(s,b,sz)+'</w:p>';
 const widths=[1020,3910,1430,1390,1610],cell=(j,s,head=false)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[j]+'" w:type="dxa"/>'+(head?'<w:shd w:fill="E6E7F9"/>':'')+'</w:tcPr>'+s+'</w:tc>';
 let body=para('Закупка реквизита для студии',true,36)+para(new Date().toLocaleDateString('ru-RU')+'   ·   Позиций '+count+'   ·   С учётом введённой доставки '+rub(amt),true,24);
 if(m)body+=para('По '+m+' поз. нет цены. Их стоимость и доставка пока исключены из суммы.');
 body+='<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="D5D9E3"/>').join('')+'</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+widths.map(v=>'<w:gridCol w:w="'+v+'"/>').join('')+'</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>'+['Фото','Предмет и ссылка','Кол-во × цена','Доставка','Итого'].map((h,i)=>cell(i,para(h,true,20),true)).join('')+'</w:tr>';
 let rels='';
 const rel=(id,t,target,ext)=>{rels+='<Relationship Id="'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/'+t+'" Target="'+esc(target)+'"'+(ext?' TargetMode="External"':'')+'/>'};
 for(let x of ordered){
  const c=snap[x.id],n=x.n;
  let picture='<w:p/>';
  if(images[n]){
   const file='media/item'+n+'.jpg';parts['word/'+file]=decode64(images[n]);rel('pic'+n,'image',file);
   picture='<w:p><w:r><w:drawing><wp:inline><wp:extent cx="493776" cy="375699"/><wp:docPr id="'+n+'" name="Фото '+n+'"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'+n+'" name="item.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="pic'+n+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="493776" cy="375699"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  }
  let label=para('№'+x.id+' '+x.name,true);
  if(x.url){
   rel('url'+n,'hyperlink',x.url,true);
   label+='<w:p><w:hyperlink r:id="url'+n+'"><w:r><w:rPr><w:color w:val="3B419D"/><w:u w:val="single"/></w:rPr><w:t>'+clean(x.site)+'</w:t></w:r></w:hyperlink></w:p>';
  }
  for(const v of [[x.city,x.addr].filter(Boolean).join(', '),x.risk?x.note:'',...remarks(x,c)].filter(Boolean))label+=para(v,false,20);
  body+='<w:tr>'+(label.length<1750?'<w:trPr><w:cantSplit/></w:trPr>':'')+cell(0,picture)+cell(1,label)+cell(2,para(c.q+' ×\n'+rub(c.p),false,21))+cell(3,para(c.d?rub(c.d):'—',false,21))+cell(4,para(rub(cost(c)),true,21))+'</w:tr>';
 }
 body+='</w:tbl>';
 function insert(path,where,what){let raw=txt.decode(parts[path]);if(!raw.includes(where))throw Error('Не удалось подготовить документ');parts[path]=utf8.encode(raw.replace(where,()=>what+where));}
 insert('word/document.xml','<w:sectPr',body);
 insert('word/_rels/document.xml.rels','</Relationships>',rels);
 if(!txt.decode(parts['[Content_Types].xml']).includes('Extension="jpg"'))insert('[Content_Types].xml','</Types>','<Default Extension="jpg" ContentType="image/jpeg"/>');
 return officeZip(parts,'wordprocessingml.document');
}
