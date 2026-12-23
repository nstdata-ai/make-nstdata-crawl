// Scoped HTML extraction. Never evaluate scripts or use product content as code.
export function parse(input) {
  const {asin,market,url}=input;
  const titleTag=String(input.title||'');
  const raw=String(input.html||'');
  const status=Number(input.httpStatus)||0;
  const threshold=Number(input.threshold);
  const prior=typeof input.prior==='string'?JSON.parse(input.prior||'{}'):input.prior||{};
  const iso=new Date().toISOString();
  const result={time:iso,market,asin,url,threshold,status:'review',reason:'',title:'',brand:'',stars:null,ratings:null,monthly:'',stock:'',http:status,source:'',rawPrice:'',price:null,currency:'',previous:null,change:null,alert:false,subject:'',message:'',preview:'',decision:'review'};
  Object.assign(result,{seller:'',country:input.country||'',proof:'',comparedAt:''});
  const reject=reason=>({...result,status:reason,reason,price:null,previous:null,change:null,alert:false,decision:'review'});
  if(input.scrapeStatus==='fetch_error')return reject('fetch_error');
  if(input.scrapeStatus && input.scrapeStatus!=='completed')return reject('task_incomplete');
  if (/just a moment|robot check|captcha|verify (?:you|that)|access denied|continue shopping|人間である|ロボットではない|ご迷惑をおかけ|automated access/i.test(titleTag) ||
      /<form\b[^>]{0,500}(?:validateCaptcha|challenge-platform)|id=["']captchacharacters|click the button below to continue shopping/i.test(raw.slice(0,120000))) return reject('blocked');
  if (status!==200) return reject('http_or_metadata');
  if (!raw || input.truncated===true || String(input.truncated)==='true') return reject('incomplete_html');
  if(!/^[A-Z0-9]{10}$/.test(asin) || !/^amazon\.[a-z.]+$/.test(market) || !Number.isFinite(threshold)||threshold<=0||threshold>1)return reject('invalid_input');
  const canonical=String(input.canonical||'').match(/^https:\/\/(?:www\.)?(amazon\.[a-z.]+)\/(?:[^?#\s]*?\/)?(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[\/?#]|$)/i);
  if(!canonical)return reject('unverified');
  if(canonical[1].toLowerCase()!==market)return reject('market_changed');
  if(canonical[2].toUpperCase()!==asin)return reject('asin_changed');
  const doc=raw.replace(/<!--[\s\S]*?-->|<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
  const attrs=(tag,name)=>tag?.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(["\\x27])([^"\\x27]*)\\1','i'))?.[2]||'';
  const plain=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/ig,(_,entity)=>{
    const code=entity[0]==='#'?parseInt(entity.slice(entity[1]==='x'?2:1),entity[1]==='x'?16:10):NaN;
    if(Number.isInteger(code)&&code>0&&code<=1114111)return String.fromCodePoint(code);
    return ({nbsp:' ',yen:'¥',amp:'&',lt:'<',gt:'>',pound:'£',euro:'€',quot:'"',apos:"'"})[entity.toLowerCase()]||_;
  }).replace(/[\s\u200b\u200e\u200f]+/g,' ').trim();
  // Limit the search to a known product element and stop at its closing tag.
  function element(scope,id) {
    const head=new RegExp('<([a-z][a-z0-9]*)\\b[^<>]*?\\sid=["\\x27]'+id+'["\\x27][^<>]*>','i').exec(scope);
    if(!head)return null;
    const tag=head[1].toLowerCase(),from=head.index+head[0].length;
    if(['input','meta','link','img'].includes(tag))return {head:head[0],body:''};
    const tags=new RegExp('<(/?)'+tag+'(?:\\s[^<>]*?)?>','ig');
    tags.lastIndex=from;
    let depth=1,m;
    while((m=tags.exec(scope))&&m.index-from<400000) {
      if(m[1])depth--;else if(!m[0].endsWith('/>'))depth++;
      if(depth===0)return {head:head[0],body:scope.slice(from,m.index)};
    }
    return null;
  }
  const byId=id=>element(doc,id);
  const val=id=>plain(byId(id)?.body);
  if(/<[^<>]*\sid=["']buybox["'][^<>]*>[\s\S]*<[^<>]*\sid=["']buybox["']/i.test(doc))return reject('conflicting_offers');
  const box=byId('buybox')?.body || byId('desktop_buybox')?.body || '';
  const inputs=new Map();
  for(const [tag] of box.matchAll(/<input\b[^<>]{0,1500}>/ig)){
    const id=attrs(tag,'id');
    if(!['merchantID','ASIN'].includes(id)&&!id.startsWith('items[0.base][customerVisiblePrice]'))continue;
    const v=attrs(tag,'value').trim();
    if(!v)continue;
    if(inputs.has(id)&&inputs.get(id)!==v)return reject('conflicting_offers');
    inputs.set(id,v);
  }
  const selected=inputs.get('ASIN')||attrs(byId('ASIN')?.head,'value');
  if(selected && selected.toUpperCase()!==asin)return reject('variant_changed');
  const merchant=inputs.get('merchantID')||'';
  if(/^[A-Z0-9]{5,32}$/.test(merchant))result.seller=merchant;
  result.title=val('productTitle').slice(0,350);
  if(!result.title)return reject('no_product');
  result.brand=val('bylineInfo').replace(/^Visit the (.+) Store$/i,'$1').replace(/^(?:Brand|ブランド|Marke|Marca)\s*[:：]\s*/i,'').replace(/のストアを表示$/,'').slice(0,110);
  const pop=byId('acrPopover');
  const rate=attrs(pop?.head,'title')||plain(pop?.body);
  const rating=rate.match(/(?:うち|von 5 Sternen\s*[:：]?)\s*(\d(?:[.,]\d)?)/i)?.[1]||rate.match(/(?:^|\s)([0-5](?:[.,]\d)?)\s*(?:out of 5|von 5|sur 5|de 5|\/\s*5)/i)?.[1];
  if(rating&&Number(rating.replace(',','.'))<=5)result.stars=Number(rating.replace(',','.'));
  const count=val('acrCustomerReviewText').match(/^\s*\(?([0-9]{1,3}(?:[,\. ]\d{3})+|[0-9]+)\)?(?:\s*(?:ratings?|reviews?|個の評価|件|Bewertungen|évaluations))?$/i);
  if(count)result.ratings=Number(count[1].replace(/\D/g,''));
  result.monthly=val('socialProofingAsinFaceout_feature_div').slice(0,110);
  result.stock=val('availability').slice(0,100);
  const delivery=(plain(box)+' '+result.stock+' '+val('deliveryBlockMessage')).match(
    /(?:this item |this product )?(?:cannot|can['’]t) be (?:shipped|delivered) to (?:your |the )?(?:selected )?(?:delivery )?(?:location|address)|この商品は[^。]{0,60}お届けできません/i);
  if(delivery){
    result.stock=delivery[0];
    return reject('delivery_restricted');
  }
  if(/unavailable|out of stock|temporarily out|在庫切れ|在庫がありません|nicht verfügbar|indisponible/i.test(result.stock))return reject('unavailable');
  function money(s) {
    const text=plain(s).replace(/[\s\u00a0]/g,'').replace(/￥/g,'¥');
    const match=text.match(/^(US\$|CA\$|A\$|[A-Z]{3}|[$¥£€₹฿])?([0-9][0-9.,]*)([A-Z]{3}|€|£|¥|円|₹|฿)?$/i);
    if(!match || !!match[1]===!!match[3])return null;
    const sym=(match[1]||match[3]).toUpperCase().replace('฿','THB');
    const currency=({'US$':'USD','CA$':'CAD','A$':'AUD','€':'EUR','£':'GBP','円':'JPY','₹':'INR','¥':market==='amazon.co.jp'?'JPY':'','$':({'amazon.com':'USD','amazon.ca':'CAD','amazon.com.au':'AUD'})[market]||''})[sym]??sym;
    if(!/^(USD|JPY|EUR|GBP|CAD|AUD|INR|THB|SGD|HKD|NZD|CNY|TWD|KRW|BRL|MXN|AED|SAR|CHF|PLN|SEK|DKK|NOK|TRY|ZAR|ILS|PHP|MYR|IDR|VND)$/.test(currency))return null;
    let q=match[2];
    if(/^\d{1,3}(,\d{3})+(\.\d{2})?$/.test(q))q=q.replace(/,/g,'');
    else if(/^\d{1,3}(\.\d{3})+(,\d{2})?$/.test(q))q=q.replace(/\./g,'').replace(',','.');
    else if(/^\d+(?:[.,]\d{2})?$/.test(q))q=q.replace(',','.');
    else return null;
    const price=Number(q);
    if(!Number.isFinite(price)||price<=0||price>1e9||(/^(JPY|KRW|VND)$/.test(currency)&&!Number.isInteger(price)))return null;
    return {currency,price,rawPrice:plain(s)};
  }
  const prices=[],evidence=[];
  function add(text,source) {
    const m=money(text);
    if(m){prices.push(m);evidence.push(source)}
    else if(plain(text)){result.rawPrice=plain(text).slice(0,80);result.source=source}
  }
  for(const id of ['corePrice_feature_div','corePriceDisplay_desktop_feature_div','apex_desktop','price_inside_buybox','priceblock_dealprice','priceblock_ourprice']) {
    const block=byId(id);if(!block)continue;
    const target=attrs(block.head,'data-csa-c-asin');
    if(target&&target!==asin)return reject('variant_changed');
    if(id.startsWith('price')){add(block.body,id);continue}
    for(const m of block.body.matchAll(/<span\b([^<>]{0,650})>\s*<span\b[^<>]*class=["'][^"']*\ba-offscreen\b[^"']*["'][^<>]*>([^<>]{1,64})<\/span>/ig)) {
      const cl=attrs(m[1],'class');
      if(!/\ba-price\b/i.test(cl)||/a-text-price|basisprice|listprice|unitprice|perunit|savings|aok-hidden/i.test(cl))continue;
      if(/priceToPay|apex-pricetopay-value|reinventPricePriceToPayMargin/i.test(cl))add(m[2],id);
    }
  }
  // Only use the purchase form for the selected item, never another offer or a carousel.
  const field=k=>inputs.get('items[0.base][customerVisiblePrice]['+k+']')||'';
  const amount=field('amount'),currency=field('currencyCode'),display=field('displayString');
  const shown=money(display);
  if(amount||currency||display){
    const numeric=/^\d{1,10}(?:\.\d{1,6})?$/.test(amount)?Number(amount):NaN;
    const disagree=shown && ((currency&&shown.currency!==currency)||shown.price!==numeric);
    if(disagree || prices.some(p=>(currency&&p.currency!==currency) ||
      (amount&&p.price!==numeric) || (shown&&(shown.currency!==p.currency||shown.price!==p.price)))){
      result.rawPrice=[prices[0]?.rawPrice,display,currency+' '+amount].filter(Boolean).join(' / ').slice(0,160);
      result.source=[evidence[0],'customerVisiblePrice'].filter(Boolean).join(' + ');
      return reject('conflicting_prices');
    }
    if(selected && result.seller && shown && numeric===shown.price && shown.currency===currency){
      result.proof=prices.length?'matched':'buybox_verified';
      prices.push(shown);
      evidence.push('customerVisiblePrice');
    }
  }
  if(!prices.length)return reject(result.rawPrice?'unsupported_price':'no_main_price');
  if(result.rawPrice || new Set(prices.map(p=>p.currency+'|'+p.price)).size!==1){
    result.rawPrice=[...new Set([...prices.map(p=>p.rawPrice),result.rawPrice].filter(Boolean))].join(' / ').slice(0,160);
    result.source=[...new Set([...evidence,result.source].filter(Boolean))].join(', ');
    return reject('conflicting_prices');
  }
  Object.assign(result,prices[0],{status:'ok',source:[...new Set(evidence)].join(', '),decision:'baseline'});
  if(!result.proof)result.proof='main_only';
  if(result.country){
    if(result.currency!==input.expected)return reject('currency_mismatch');
    if(!selected || !result.seller)return reject('unverified_offer');
  }
  const reference=result.country?prior[result.currency+'@'+result.country+'@'+result.seller]:prior[result.currency];
  const before=Number(result.country?reference?.price:reference);
  if(!Number.isFinite(before)||before<=0) {
    if(Object.keys(prior).length)result.decision=result.country?'new_offer':'new_currency';
    return result;
  }
  result.comparedAt=reference?.time||'';
  result.previous=before;
  result.change=Number(((result.price-before)/before).toFixed(10));
  const unit=/^(JPY|KRW|VND)$/.test(result.currency)?1:100;
  const previousUnits=Math.round(before*unit),currentUnits=Math.round(result.price*unit);
  result.alert=previousUnits>currentUnits && (previousUnits-currentUnits)/previousUnits>=threshold;
  result.decision=result.alert?'price_drop':'recorded';
  if(result.alert){
    const amount=x=>result.currency+' '+x.toFixed(/^(JPY|KRW|VND)$/.test(result.currency)?0:2);
    const discount=(-100*result.change).toFixed(2)+'%';
    const subject='[Amazon] '+asin+' 降价 '+discount;
    const lines=[result.title,market+' / '+asin,result.seller?'卖家 '+result.seller+' · '+result.country:'',
      '上次报价 '+amount(before),result.comparedAt?'上次时间 '+result.comparedAt:'','本次报价 '+amount(result.price),'降幅 '+discount,'采集时间 '+iso,url].filter(Boolean);
    const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
    result.subject=subject;
    result.preview=lines.join(' | ');
    result.message=lines.map(v=>'<p>'+esc(v)+'</p>').join('');
  }
  return result;
}
