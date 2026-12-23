// One native spreadsheets.create request. Never clear or replace existing spreadsheets.
export const listHeader=['Enabled','Label','Product URL','Drop threshold'];
const color=(r,g,b)=>({red:r/255,green:g/255,blue:b/255});
const ink=color(23,47,67),blue=color(24,78,167),teal=color(15,112,106);
const header={backgroundColor:ink,textFormat:{bold:true,foregroundColor:color(255,255,255)},verticalAlignment:'MIDDLE',horizontalAlignment:'LEFT'};
const percent={type:'PERCENT',pattern:'0.00%'};
const text=s=>({userEnteredValue:{stringValue:s}});
function tab(sheetId,title,columns,widths,rows,count=2000){
  const data=[{startRow:0,startColumn:0,
    columnMetadata:widths.map(pixelSize=>({pixelSize})),rowMetadata:[{pixelSize:34}],
    rowData:[{values:columns.map(name=>({...text(name),userEnteredFormat:header}))},...rows.map(values=>({values}))]}];
  return {properties:{title,sheetId,gridProperties:{columnCount:columns.length,rowCount:count,frozenRowCount:1,frozenColumnCount:2},
    tabColorStyle:{rgbColor:sheetId===1?blue:sheetId===2?ink:teal}},data};
}
export function workbook(examples,columns){
  const list=tab(1,'Watchlist',listHeader,[115,180,430,155],examples.map(([enabled,label,url,threshold])=>[
    {userEnteredValue:{boolValue:enabled},dataValidation:{condition:{type:'BOOLEAN'},strict:true,showCustomUi:true}},
    text(label),text(url),{userEnteredValue:{numberValue:threshold},note:'0.10 = 10%. Defaults to 10% when blank.'}
  ]),200);
  const edit={textFormat:{foregroundColor:blue}};
  list.data[0].rowData.slice(1).forEach(row=>row.values.forEach((cell,index)=>{
    cell.userEnteredFormat=index===3?{...edit,numberFormat:percent}:edit;
  }));
  const history=tab(2,'History',columns,[216,143,135,93,91,94,93,101,185,151,325,193,71,97,190,177,345,160,65,270,251,430,145,137,175,170,157,222],[]);
  list.basicFilter={range:{sheetId:1,startRowIndex:0,startColumnIndex:0,endColumnIndex:4}};
  history.basicFilter={range:{sheetId:2,startRowIndex:0,startColumnIndex:0,endColumnIndex:columns.length}};
  history.conditionalFormats=[
    ['J','price_drop',color(209,244,226),'='],['I','ok',color(255,238,206),'<>']
  ].map(([col,target,backgroundColor,op])=>({ranges:[{sheetId:2,startRowIndex:1,startColumnIndex:3,endColumnIndex:10}],
    booleanRule:{condition:{type:'CUSTOM_FORMULA',values:[{userEnteredValue:'=AND($A2<>"",$'+col+'2'+op+'"'+target+'")'}]},format:{backgroundColor}}}));
  const alerts=tab(3,'Alerts',['Time UTC','Market','ASIN','Currency','Price','Previous','Change (%)','Delivery mode','Subject','Email preview','URL'],[220,143,138,98,94,98,100,142,285,470,350],
    [[{userEnteredValue:{formulaValue:'=IFNA(FILTER({History!A2:F,TEXT(History!G2:G,"0.00%"),History!X2:X,History!U2:V,History!T2:T},History!J2:J="price_drop"),"No price drops yet")'}}]]);
  return {properties:{title:'Nstdata · Amazon Competitor Monitor',locale:'en_US',timeZone:'Etc/UTC'},sheets:[list,history,alerts]};
}
