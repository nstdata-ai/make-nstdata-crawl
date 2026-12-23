// One-time integration check. Never deliver mail or put simulated history into History.
import { monitor, save } from './build.mjs';
import { pathToFileURL } from 'node:url';

export function proofScript(input, observed, parse, pack) {
  const cells=['SIMULATION ONLY', observed.time, observed.asin, observed.currency, observed.price ?? ''];
  let preview={decision:'review',dispatch:'SKIP',subject:'',preview:''};
  if(observed.status==='ok') {
    const decimals=['JPY','VND','KRW'].includes(observed.currency)?0:2;
    const higher=Number((observed.price*1.25).toFixed(decimals));
    function simulate(value) {
      const key=observed.country?[observed.currency,observed.country,observed.seller].join('@'):observed.currency;
      const fixture={...input,emailMode:'PREVIEW',recipient:'',prior:{[key]:observed.country?{price:value}:value}};
      return pack(parse(fixture),fixture);
    }
    const equal=simulate(observed.price);
    const drop=simulate(higher);
    if(equal.dispatch!=='SKIP'||drop.dispatch!=='PREVIEW'||!drop.subject||!drop.message)throw Error('Alert assertion failed');
    preview={decision:drop.decision,dispatch:drop.dispatch,subject:'[SIMULATION] '+drop.subject,preview:'[SIMULATION] '+drop.preview};
    cells.push(higher,drop.change,observed.threshold,drop.dispatch,equal.dispatch,preview.subject,preview.preview);
  } else cells.push('','','',observed.status,'SKIP','','');
  const values=cells.map((v,i)=>({
    userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:v},
    userEnteredFormat:{wrapStrategy:i===11?'WRAP':'CLIP',verticalAlignment:'MIDDLE',...([6,7].includes(i)?{numberFormat:{type:'PERCENT',pattern:'0.00%'}}:{})}
  }));
  const testBody=JSON.stringify({requests:[{appendCells:{sheetId:4,rows:[{values}],fields:'userEnteredValue,userEnteredFormat'}}]});
  return {testBody,simulation:preview};
}

export function diagnostic() {
  const check=monitor(false);
  const at=id=>check.flow.find(m=>m.id===id);
  const tab=structuredClone(at(6));
  tab.id=11;
  const fields=['Test only','Captured UTC','ASIN','Currency','Actual price','Mock previous','Change','Threshold','Drop decision','If unchanged','Subject · simulation','Email preview · not sent'];
  const widths=[171,217,137,98,113,136,91,95,134,134,335,485];
  tab.metadata.designer={x:450,y:-210,name:'Isolated test sheet · once'};
  const requests=[{addSheet:{properties:{sheetId:4,title:'QA Preview',gridProperties:{rowCount:30,columnCount:12,frozenRowCount:1,frozenColumnCount:1},tabColorStyle:{rgbColor:{red:.91,green:.53,blue:.1}}}}},
    {updateCells:{start:{sheetId:4,rowIndex:0,columnIndex:0},rows:[{values:fields.map(v=>({userEnteredValue:{stringValue:v},userEnteredFormat:{backgroundColor:{red:.47,green:.23,blue:.08},textFormat:{bold:true,foregroundColor:{red:1,green:1,blue:1}}}}))}],fields:'userEnteredValue,userEnteredFormat'}},
    ...widths.map((pixelSize,i)=>({updateDimensionProperties:{range:{sheetId:4,dimension:'COLUMNS',startIndex:i,endIndex:i+1},properties:{pixelSize},fields:'pixelSize'}})),
    {updateDimensionProperties:{range:{sheetId:4,dimension:'ROWS',startIndex:0,endIndex:1},properties:{pixelSize:34},fields:'pixelSize'}}];
  tab.mapper.body=JSON.stringify({requests});
  check.flow.splice(check.flow.indexOf(at(3)),0,tab);
  const code=at(5).mapper;
  code.codeEditorJavascript=code.codeEditorJavascript.replace('return {...observed,writeBody:historyPayload(observed)};',
    proofScript.toString()+'\nreturn {...observed,writeBody:historyPayload(observed),...proofScript(input,observed,parse,pack)};');
  const log=structuredClone(at(6));
  log.id=12;log.mapper.body='{{5.result.testBody}}';log.metadata.designer={x:1650,y:-210,name:'QA only · record simulation'};
  check.flow.splice(-1,0,log);
  const preview=at(7);
  preview.metadata.designer.name='SIMULATION · never deliver';
  for(const cond of preview.filter.conditions[0])cond.a=cond.a.replace('5.result.','5.result.simulation.');
  for(const v of preview.mapper.variables)v.value=v.value.replace('5.result.','5.result.simulation.');
  return check;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)save(diagnostic(),process.argv[2],'AlertCheck');
