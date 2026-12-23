// One-time upgrade of a 24-column QA workbook, never part of a scheduled run.
import { bootstrap, monitor, save } from './build.mjs';
import {pathToFileURL} from 'node:url';
export function extend(input,extra) {
  const body=typeof input.meta==='string'?JSON.parse(input.meta):input.meta;
  const history=body.sheets.find(s=>s.properties.sheetId===2);
  if(history?.properties?.title!=='History'||history?.properties?.gridProperties?.columnCount!==24||
    !body.sheets.some(s=>s.properties.sheetId===1&&s.properties.title==='Watchlist')||
    !body.sheets.some(s=>s.properties.sheetId===3&&s.properties.title==='Alerts'))throw Error('Expected 24-column QA history. No migration applied.');
  const requests=[
    {appendDimension:{sheetId:2,dimension:'COLUMNS',length:4}},
    {updateCells:{start:{sheetId:2,rowIndex:0,columnIndex:24},rows:[{values:extra.values}],fields:'userEnteredValue,userEnteredFormat'}},
    ...extra.widths.map((pixelSize,i)=>({updateDimensionProperties:{range:{sheetId:2,dimension:'COLUMNS',startIndex:24+i,endIndex:25+i},properties:{pixelSize},fields:'pixelSize'}}))
  ];
  if(history.basicFilter?.range?.endColumnIndex===24&&!history.basicFilter.sortSpecs&&!history.basicFilter.criteria&&!history.basicFilter.filterSpecs) {
    requests.push({setBasicFilter:{filter:{range:{...history.basicFilter.range,endColumnIndex:28}}}});
  }
  return {body:JSON.stringify({requests})};
}
export function upgrade(){
  const plan=monitor(false);
  const [config,read,prepare]=plan.flow,write=plan.flow.find(m=>m.id===6);
  const grid=JSON.parse(bootstrap.flow[0].mapper.body).sheets[1].data[0];
  const extra={values:grid.rowData[0].values.slice(24),widths:grid.columnMetadata.slice(24).map(c=>c.pixelSize)};
  read.mapper={method:'GET',url:'/spreadsheets/{{8.spreadsheetId}}',headers:[],qs:[{key:'fields',value:'sheets(properties(sheetId,title,gridProperties(columnCount)),basicFilter)'}]};
  read.metadata.designer.name='Inspect QA tab dimensions';
  prepare.mapper.input=[{name:'meta',value:'{{1.body}}'}];
  prepare.mapper.codeEditorJavascript=extend.toString()+'\nreturn extend(input,'+JSON.stringify(extra)+');';
  prepare.metadata.designer.name='Require original 24 columns';
  write.mapper.body='{{2.result.body}}';
  write.metadata.designer={x:300,y:0,name:'Extend History only · Y to AB'};
  plan.flow=[config,read,prepare,write];
  return plan;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)save(upgrade(),process.argv[2],'ExtendQA');
