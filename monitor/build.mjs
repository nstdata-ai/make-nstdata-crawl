import {watch} from './watch.mjs';
import {parse} from './parse.mjs';
import {workbook,listHeader} from './sheets.mjs';
export const examples=['B00MNV8E0C','B00O869KJE'].map((asin,i)=>[true,'Sample '+(i+1),'https://www.amazon.co.jp/-/en/dp/'+asin,.10]);
export const columns=['Time UTC','Market','ASIN','Currency','Price','Previous','Change','Threshold','Status','Decision','Product','Brand','Stars','Ratings','Monthly','Availability','Price source','Quoted price','HTTP','URL','Subject','Email preview','Label','Delivery mode','Seller ID','Requested country','Price check','Compared UTC'];
export function pack(r,input) {
  const recipient=String(input.recipient||'').trim();
  const live=input.emailMode==='LIVE' && /^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(recipient) && !/\.(invalid|test|example|localhost)$/i.test(recipient);
  const dispatch=r.alert?(live?'SEND':'PREVIEW'):'SKIP';
  const row=[r.time,r.market,r.asin,r.currency,r.price,r.previous,r.change,r.threshold,r.status,r.decision,r.title,r.brand,r.stars,r.ratings,r.monthly,r.stock,r.source,r.rawPrice,r.http,r.url,r.subject,r.preview,input.label,dispatch,r.seller,r.country,r.proof,r.comparedAt];
  return {...r,dispatch,recipient:dispatch==='SEND'?recipient:'',rowBody:JSON.stringify({values:[row.map(v=>v??'')]})};
}
function scenario(name,flow) {
  return {name,flow,metadata:{instant:false,version:1,scenario:{roundtrips:1,maxErrors:1,autoCommit:true,autoCommitTriggerLast:true,sequential:true,slots:null,confidential:false,dataloss:false,dlq:false,freshVariables:false},designer:{orphans:[]},notes:[]}};
}
function node(id,module,name,mapper,x=id-1,version=1) {
  return {id,module,version,parameters:{},mapper,metadata:{designer:{x:x*300,y:0,name}}};
}
function code(id,name,source,inputs={},x) {
  if(source.includes('{{'))throw Error('Unescaped Make expression');
  return node(id,'code:ExecuteCode',name,{language:'javascript',input:Object.entries(inputs).map(([name,value])=>({name,value})),dependencies:[],inputFormat:'editor',codeEditorJavascript:source},x);
}
const parseInputs={...Object.fromEntries(['html','title','status','truncated'].map(k=>[k==='status'?'scrapeStatus':k,'{{4.'+k+'}}'])),canonical:'{{4.metadata.canonical}}',httpStatus:'{{4.metadata.statusCode}}',
 ...Object.fromEntries(['asin','market','url','label','prior','threshold'].map(k=>[k,'{{3.'+k+'}}']))};
const parseScript=parse.toString()+'\n'+pack.toString()+'\nconst observed=pack(parse(input),input);\n';
const request=(id,name,x,url,body,qs=[])=>node(id,'google-sheets:makeAPICall',name,
  {url,method:body?'POST':'GET',headers:body?[{key:'Content-Type',value:'application/json'}]:[],qs,...(body?{body}:{})},x,2);
export const sheetRequest=()=>workbook(examples,columns);
export function ranges(input,listHeader,historyHeader){
  const body=typeof input.batch==='string'?JSON.parse(input.batch):input.batch;
  const rows=(sheetId,start,title,expected)=>{
    const matched=body?.valueRanges?.filter(r=>r.dataFilters?.some(f=>f.gridRange?.sheetId===sheetId &&
      (f.gridRange.startColumnIndex??0)===start))||[];
    const range=matched[0]?.valueRange,data=range?.values;
    if(matched.length!==1 || range?.range?.split('!')[0].replaceAll("'","")!==title ||
      !Array.isArray(data)||expected.some((s,i)=>data[0]?.[i]!==s))throw Error('Check sheet ID and header row: '+expected[0]);
    return data.slice(1);
  };
  return {list:rows(1,0,'Watchlist',listHeader),history:rows(2,0,'History',historyHeader.slice(0,9)),
    offers:rows(2,24,'History',historyHeader.slice(24))};
}
export function historyPayload(observed){
  // Individual cell types keep website text literal, even when it starts with "=".
  const values=JSON.parse(observed.rowBody).values[0].map((v,i)=>{
    if(v==='')return {};
    const cell={userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}};
    const fmt=[6,7].includes(i)?{type:'PERCENT',pattern:'0.00%'}:[4,5].includes(i)?
      {type:'NUMBER',pattern:observed.currency==='JPY'?'#,##0':'#,##0.00'}:null;
    cell.userEnteredFormat={wrapStrategy:'CLIP',...(fmt?{numberFormat:fmt}:{})};
    return cell;
  });
  return JSON.stringify({requests:[{appendCells:{sheetId:2,rows:[{values}],fields:'userEnteredValue,userEnteredFormat'}}]});
}
export function monitor(){
  const vars={spreadsheetId:'YOUR_SPREADSHEET_ID',emailMode:'PREVIEW',recipient:'alerts@example.invalid'};
  const settings=node(8,'util:SetVariables','Sheet ID · Email off by default',{variables:Object.entries(vars).map(([name,value])=>({name,value})),scope:'roundtrip'},-2);
  settings.metadata.interface=Object.keys(vars).map(name=>({name,label:name,type:'any'}));
  const base='/spreadsheets/{{8.spreadsheetId}}';
  const read=request(1,'Read list, history and sellers',-1,base+'/values:batchGetByDataFilter',JSON.stringify({
    valueRenderOption:'UNFORMATTED_VALUE',majorDimension:'ROWS',
    dataFilters:[[1,0,4],[2,0,9],[2,24,28]].map(([sheetId,startColumnIndex,endColumnIndex])=>({
      gridRange:{sheetId,startRowIndex:0,startColumnIndex,endColumnIndex}
    }))
  }));
  const prepare=code(2,'Validate list and find last valid prices',
    watch.toString()+'\n'+ranges.toString()+'\nreturn watch(ranges(input,'+JSON.stringify(listHeader)+','+JSON.stringify(columns)+'));',
    {batch:'{{1.body}}'},0);
  const iterate=node(3,'builtin:BasicFeeder','One ASIN per bundle',{array:'{{2.result.items}}'},1);
  const submit=node(13,'app#nstdata-crawl:makeApiCall','Nstdata · Request local storefront',{
    method:'POST',url:'/api/v1/crawl/scrape',headers:[{key:'Content-Type',value:'application/json'}],qs:[],body:'{{3.request}}'
  },2);
  const resume=node(14,'builtin:Resume','Continue after failed submission',{},2);
  resume.metadata.designer.y=300;
  submit.onerror=[resume];
  const scrape=node(4,'app#nstdata-crawl:getScrapeResult','Nstdata · Read task result',
    {taskId:'{{13.body.data.id}}',wait:true,resolveRefs:true});
  const resumeResult=node(9,'builtin:Resume','Isolate failed request',{status:'fetch_error'},3);
  resumeResult.metadata.designer.y=300;
  scrape.onerror=[resumeResult];
  const extract=code(5,'Verify, compare and prepare email',
    parseScript+historyPayload.toString()+'\nreturn {...observed,writeBody:historyPayload(observed)};',
    {...parseInputs,emailMode:'{{8.emailMode}}',recipient:'{{8.recipient}}',country:'{{3.country}}',expected:'{{3.expected}}'});
  const append=request(6,'Append observation to History',5,base+':batchUpdate','{{5.result.writeBody}}');
  const mail=node(7,'google-email:sendAnEmail','Gmail · Live alerts only',{
    to:['{{5.result.recipient}}'],subject:'{{5.result.subject}}',content:'{{5.result.message}}',bodyType:'rawHtml'
  },6,4);
  mail.filter={name:'LIVE + verified drop only',conditions:[[
    {a:'{{8.emailMode}}',o:'text:equal',b:'LIVE'},
    {a:'{{5.result.dispatch}}',o:'text:equal',b:'SEND'},
    {a:'{{5.result.decision}}',o:'text:equal',b:'price_drop'}
  ]]};
  return scenario('Nstdata Crawl · Amazon competitor monitor · Sheets + Gmail',
    [settings,read,prepare,iterate,submit,scrape,extract,append,mail]);
}
