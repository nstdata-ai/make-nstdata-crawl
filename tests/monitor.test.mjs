import test from 'node:test';
import assert from 'node:assert/strict';
import {watch} from '../monitor/watch.mjs';
import {parse} from '../monitor/parse.mjs';
import {pack,historyPayload,monitor,qa,bootstrap,examples,columns} from '../monitor/build.mjs';

const asin='B00O869KJE',market='amazon.co.jp',url=examples[1][2];
const amount=(s,cls='apex-pricetopay-value')=>'<span class="a-price '+cls+'"><span class="a-offscreen">'+s+'</span></span>';
const html=(s,extra='')=>'<span>Delivery ¥50</span>'+amount('¥399')+'<span id="productTitle">=A &amp; &lt;B&gt;</span>'+
  '<input id="ASIN" value="'+asin+'"><a id="bylineInfo">Visit the ABC Store</a><span id="acrPopover" title="4.3 out of 5 stars"></span>'+
  '<span id="acrCustomerReviewText">911,433 ratings</span><div id="corePrice_feature_div" data-csa-c-asin="'+asin+'">'+
  amount('¥999','a-text-price')+amount('¥81','unitPrice')+amount(s)+extra+'</div>';
const mock=(v='¥648',over={})=>({asin,url,canonical:url,market,httpStatus:200,html:html(v),threshold:0.1,prior:{JPY:720},...over});
const history=(time,price,status='ok',curr='JPY',product=asin,site=market)=>['2024-01-0'+time+'T00:00:00Z',site,product,curr,price,'','',.1,status];
test('batch validation removes duplicates, off-site URLs, paused rows, bad thresholds and trackers',()=>{
 const r=watch({list:[[false,'',url],...examples,[1,'d',url+'?tag=affiliate'],[true,'t',url,10],[true,'offsite',url.replace('jp','jp.attacker.test')]],history:[]});
 assert.equal(r.activeCount,2);assert.deepEqual(r.skipped.map(t=>t.reason),['duplicate','threshold','url']);
 assert.deepEqual(r.items.map(t=>t.url),examples.map(r=>r[2]));
 assert.deepEqual(r.items.map(t=>JSON.parse(t.request).proxy.country),['jp','jp']);
});
test('use newest valid price per ASIN, market and currency even if history order changed',()=>{
 const r=watch({list:[[true,'AA',url,'10%']],history:[history(3,720),history(1,555),history(4,180,'blocked'),history(6,0),history(7,900,'ok','JPY','B00MNV8E0C'),history(7,880,'ok','JPY',asin,'amazon.com'),history(5,137.83,'ok','THB'),history(8,'9999')]});
 assert.deepEqual(JSON.parse(r.items[0].prior),{JPY:720,THB:137.83});assert.equal(r.items[0].threshold,.1);
});
test('real-world THB variant never compared with Japan yen; reuse its own price on next run',()=>{
 const fx=parse(mock('THB137.83',{prior:{JPY:648}}));
 assert.deepEqual([fx.currency,fx.price,fx.previous,fx.alert,fx.decision],['THB',137.83,null,false,'new_currency']);
 const repeat=parse(mock('฿137.83',{prior:{JPY:648,THB:137.83}}));assert.equal(repeat.change,0);
});
test('main price only, review count and rating are distinct, exact threshold qualifies',()=>{
 const r=parse(mock());assert.deepEqual([r.price,r.brand,r.stars,r.ratings,r.change,r.alert],[648,'ABC',4.3,911433,-.1,true]);
 assert.equal(r.source,'corePrice_feature_div');
 assert.equal(parse(mock('¥649')).alert,false);assert.equal(parse(mock('¥720')).alert,false);
 assert.equal(parse(mock('¥810')).alert,false);
 assert.equal(parse(mock('¥648',{prior:{}})).decision,'baseline');
});
test('localized decimal and grouping',()=>{
 for(const [raw,currency,n] of [['￥2,028','JPY',2028],['1.099,99 €','EUR',1099.99],['US$1,299.90','USD',1299.9],['£19.99','GBP',19.99]]){
   const r=parse(mock(raw));assert.deepEqual([r.currency,r.price],[currency,n]);
 }
});
for (const [reason,over] of Object.entries({
 blocked:{title:'Robot Check'},http_or_metadata:{httpStatus:503},fetch_error:{scrapeStatus:'fetch_error'},
 incomplete_html:{truncated:true},unverified:{canonical:''},market_changed:{canonical:url.replace('co.jp','com')},
 asin_changed:{canonical:examples[0][2]},variant_changed:{html:html('¥99').replace(asin,examples[0][2].split('/').at(-1))},
 no_product:{html:amount('¥90')},unavailable:{html:html('¥1')+'<span id="availability">Currently unavailable</span>'},
 delivery_restricted:{html:html('¥99')+'<div id="buybox">This item cannot be shipped to your selected delivery location. Please choose a different delivery location.</div>'},
 no_main_price:{html:html('').replace(amount(''),'')},unsupported_price:{html:html('XYZ123')},
 conflicting_prices:{html:html('¥600',amount('¥200'))}
})) test('no alert on '+reason,()=>{
 const r=parse(mock('¥99',over));assert.deepEqual([r.status,r.price,r.alert,r.subject],[reason,null,false,'']);
});
test('mail is opt-in only and text is escaped for Gmail and Sheets',()=>{
 const r=parse(mock());assert.match(r.message,/=A &amp; &lt;B&gt;/);
 for(const config of [{},{emailMode:'PREVIEW',recipient:'a@example.org'},{emailMode:'LIVE',recipient:'alerts@example.invalid'},{emailMode:'LIVE',recipient:'a@test.net\nBcc:foo@test.net'}]){
  const out=pack(r,config);assert.equal(out.dispatch,'PREVIEW');assert.equal(out.recipient,'');
 }
 assert.equal(pack(r,{emailMode:'LIVE',recipient:'a@example.org'}).dispatch,'SEND');
 const row=JSON.parse(historyPayload(pack(r,{}))).requests[0].appendCells.rows[0].values;
 assert.equal(row.length,columns.length);assert.deepEqual(row[10].userEnteredValue,{stringValue:'=A & <B>'});
 assert.equal(row[4].userEnteredValue.numberValue,648);assert.equal(row[6].userEnteredFormat.numberFormat.type,'PERCENT');
});
test('imported scripts run with Google response shapes and typed history, mismatches fail closed',()=>{
 const live=monitor();const run=(id,input)=>new Function('input',live.flow.find(m=>m.id===id).mapper.codeEditorJavascript)(input);
 const spec=JSON.parse(bootstrap.flow[0].mapper.body);
 const headers=spec.sheets.map(s=>s.data[0].rowData[0].values.map(c=>c.userEnteredValue.stringValue));
 const block=(sheetId,startColumnIndex,range,values)=>({dataFilters:[{gridRange:{sheetId,startColumnIndex}}],valueRange:{range,values}});
 const rows=[block(2,24,'History!Y1:AB',[headers[1].slice(24),['AN1VRQENFRJN5','JP','matched']]),
   block(1,0,'Watchlist!A1:D',[headers[0],examples[1]]),block(2,0,'History!A1:I',[headers[1].slice(0,9),history(1,720)])];
 const payload={batch:JSON.stringify({valueRanges:rows})};
 const [item]=run(2,payload).items;const result=run(5,{...mock(),html:html('¥648')+box(),...item,emailMode:'PREVIEW'});
 assert.equal(result.dispatch,'PREVIEW');assert.equal(result.change,-.1);
 assert.equal(JSON.parse(result.writeBody).requests[0].appendCells.sheetId,spec.sheets[1].properties.sheetId);
 assert.throws(()=>run(2,{batch:{valueRanges:rows.slice(1)}}),/header/);
 assert.equal(result.comparedAt,history(1,720)[0]);
 assert.equal(result.proof,'matched');
 assert.equal(live.flow.at(-1).filter.conditions[0].length,3);
 assert.equal(live.flow[0].mapper.variables[1].value,'PREVIEW');
 assert.equal(monitor(false).flow.some(m=>m.module.includes('google-email')),false);
 for(const bp of [live,qa,bootstrap]){
  assert.equal(JSON.stringify(bp).includes('__IMTCONN__'),false);
  for(const m of bp.flow.filter(m=>m.module==='google-sheets:makeAPICall')){
   assert.match(m.mapper.url,/^\/spreadsheets(?:\/|$)/);
  }
  for(const mod of bp.flow)if(mod.module==='code:ExecuteCode')assert.ok(!mod.mapper.codeEditorJavascript.includes('{{'));
 }
});
test('QA-only proof uses separate sheet, authentic price row, no delivery and a preview check',async()=>{
 const {diagnostic}=await import('../monitor/verification.mjs');
 const q=diagnostic();const code=q.flow.find(m=>m.id===5).mapper.codeEditorJavascript;
 assert.equal(code.includes('{{'),false);
 assert.equal(q.flow.some(m=>m.module.includes('google-email')),false);
 const v=new Function('input',code)(mock('¥648',{prior:{JPY:648},emailMode:'PREVIEW'}));
 assert.equal(v.dispatch,'SKIP');assert.equal(v.simulation.dispatch,'PREVIEW');
 assert.match(v.simulation.subject,/SIMULATION.*20\.00%/);
 const append=s=>JSON.parse(s).requests[0].appendCells;
 assert.equal(append(v.writeBody).sheetId,2);assert.equal(append(v.testBody).sheetId,4);
 assert.equal(append(v.writeBody).rows[0].values[5].userEnteredValue.numberValue,648);
 assert.equal(append(v.testBody).rows[0].values[5].userEnteredValue.numberValue,810);
 assert.equal(append(v.testBody).rows[0].values[9].userEnteredValue.stringValue,'SKIP');
});
function box(seller='AN1VRQENFRJN5',price='648.0',display='¥648',currency='JPY'){
 const entries=[['merchantID',seller],['ASIN',asin],...[['amount',price],['currencyCode',currency],['displayString',display]].map(([k,v])=>['items[0.base][customerVisiblePrice]['+k+']',v])];
 return '<div id="buybox">'+entries.map(([k,v])=>'<input id="'+k+'" value="'+v+'">').join('')+'</div>';
}
const offer=(details={})=>parse(mock('¥648',{country:'JP',expected:'JPY',html:html('¥648')+box(),prior:{'JPY@JP@AN1VRQENFRJN5':{price:720,time:'2024-01-01T00:00:00Z'}},...details}));
test('merchant and region never inherit a different seller, legacy price or another country',()=>{
 for (const prior of [{JPY:888},{'JPY@JP@OTHER':{price:1000}},{'JPY@US@AN1VRQENFRJN5':{price:880}}]){
  const out=offer({prior});assert.equal(out.previous,null);assert.equal(out.alert,false);
 }
 assert.equal(offer({html:html('¥648')}).status,'unverified_offer');
 assert.equal(offer({html:html('EUR3.75')+box(undefined,'3.75','EUR3.75','EUR')}).status,'currency_mismatch');
});
test('customer-visible amount, ISO code and display agree with the primary quote',()=>{
 assert.equal(offer().proof,'matched');assert.equal(offer().alert,true);
 for(const alt of [box(undefined,'500','¥500'),box(undefined,'648','¥699'),box(undefined,'648','USD648','USD'),box(undefined,'','¥648')]){
  const r=offer({html:html('¥648')+alt});assert.equal(r.status,'conflicting_prices');assert.equal(r.alert,false);
 }
});
test('buybox fallback requires selected ASIN and consistent amount, code and display',()=>{
 const minimal='<span id="productTitle">Battery</span>';
 assert.equal(offer({html:minimal+box()}).proof,'buybox_verified');
 assert.equal(offer({html:minimal+box().replace('id="ASIN"','id="other"')}).price,null);
 assert.equal(offer({html:minimal+box().replace(asin,'B00MNV8E0C')}).status,'variant_changed');
 assert.equal(offer({html:html('¥648')+box()+box('OTHER01')}).status,'conflicting_offers');
});
test('same-price repeat skips and new old-format history cannot reset location-aware baseline',()=>{
 const prev=offer(),old=JSON.parse(pack(prev,{}).rowBody).values[0];
 const loaded=watch({list:[examples[1]],history:[old,history(2,880)],offers:[old.slice(24),[]]}).items[0];
 const r=offer({prior:loaded.prior});assert.equal(r.change,0);assert.equal(r.alert,false);
});
test('time ties with contradictory quotes and malformed threshold text fail closed',()=>{
 const a=watch({list:[examples[1],[true,'',examples[0][2],'0x1']],history:[history(2,720),history(2,830)]});
 assert.equal(a.items[0].prior,'{}');assert.equal(a.skipped[0].reason,'threshold');
});
test('incomplete scrape cannot be mistaken for an offer and Japanese robot product names are allowed',()=>{
 assert.equal(offer({scrapeStatus:'processing'}).status,'task_incomplete');
 assert.equal(offer({title:'Amazon Japan: ロボット掃除機'}).status,'ok');
});
test('one-time upgrade only appends four columns and never rewrites old rows',async()=>{
 const {upgrade}=await import('../monitor/upgrade.mjs');
 const q=upgrade(),run=new Function('input',q.flow[2].mapper.codeEditorJavascript);
 const meta=JSON.parse(bootstrap.flow[0].mapper.body);assert.throws(()=>run({meta}),/24-column/);
 meta.sheets[1].properties.gridProperties.columnCount=24;
 const req=JSON.parse(run({meta}).body).requests;
 assert.equal(req[0].appendDimension.length,4);assert.equal(req[1].updateCells.start.columnIndex,24);
 assert.equal(req[1].updateCells.rows.length,1);assert.equal(req[1].updateCells.rows[0].values.length,4);
});
test('new localized preview path compares both JP samples with controlled same-seller prices, then skips repeats',()=>{
 for(const [actual,before] of [[648,810],[2028,2535]]) {
  const selected=actual===2028?'B00MNV8E0C':asin, canonical=examples.find(r=>r[2].endsWith(selected))[2];
  const raw='¥'+actual.toLocaleString('en-US');
  const source=(html(raw)+box(undefined,actual+'.0',raw)).replaceAll(asin,selected);
  const sample=mock(raw,{html:source,asin:selected,url:canonical,canonical,country:'JP',expected:'JPY',emailMode:'PREVIEW'});
  const run=prior=>new Function('input',monitor(false).flow.find(m=>m.id===5).mapper.codeEditorJavascript)({...sample,prior:{'JPY@JP@AN1VRQENFRJN5':{price:prior,time:'2024-02-10T02:00:00Z'}}});
  const drop=run(before);assert.equal(drop.proof,'matched');assert.equal(drop.dispatch,'PREVIEW');assert.equal(drop.change,-.2);
  assert.match(drop.preview,/AN1VRQENFRJN5/);assert.match(drop.preview,/2024-02-10/);assert.equal(run(actual).dispatch,'SKIP');
 }
});
test('the preview flow has no recipient input and only reads needed history columns',()=>{
 const flow=monitor(false).flow;
 const params=flow.find(m=>m.id===5).mapper.input;
 assert.equal(params.find(p=>p.name==='emailMode').value,'PREVIEW');assert.equal(params.some(p=>p.name==='recipient'),false);
 assert.equal(flow.filter(m=>m.module==='google-sheets:makeAPICall').length,2);
 const bounds=JSON.parse(flow[1].mapper.body).dataFilters.map(({gridRange:r})=>[r.sheetId,r.startColumnIndex,r.endColumnIndex]);
 assert.deepEqual(bounds,[[1,0,4],[2,0,9],[2,24,28]]);
});
