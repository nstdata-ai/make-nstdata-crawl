// Serialized into Make Code. All input comes from the saved scenario and Sheets.
// Input columns: enabled, label, product URL, threshold fraction.
export function watch(input) {
  const list = input.list, history = input.history;
  if (!Array.isArray(list) || !Array.isArray(history)) throw Error('Missing Watchlist or History range.');
  const known = new Map(), items=[], skipped=[], seen=new Set();
  const markets={'amazon.co.jp':['jp','JPY'],'amazon.com':['us','USD'],'amazon.ca':['ca','CAD'],
    'amazon.com.au':['au','AUD'],'amazon.co.uk':['gb','GBP'],'amazon.in':['in','INR'],
    ...Object.fromEntries(['de','fr','es','it','nl'].map(cc=>['amazon.'+cc,[cc,'EUR']]))};
  for (const [i,r] of history.entries()) {
    const [time,market,asin,currency,price,,,,state]=r;
    if (state!=='ok' || !/^[A-Z]{3}$/.test(currency) || typeof price!=='number' || !Number.isFinite(price) ||
        price<=0 || price>1e9 || !/^\d{4}-\d\d-\d\dT/.test(time)) continue;
    const [seller,country,proof]=input.offers?.[i]||[];
    if(input.offers && (!/^[A-Z0-9]{5,32}$/.test(seller||'') || country!==markets[market]?.[0]?.toUpperCase() ||
        currency!==markets[market]?.[1] || !['matched','buybox_verified','main_only'].includes(proof)))continue;
    const key=market+'/'+asin;
    if(!known.has(key))known.set(key,new Map());
    const prices=known.get(key);
    const t=Date.parse(time);
    const offer=input.offers?currency+'@'+country+'@'+seller:currency;
    const last=prices.get(offer);
    if (!Number.isFinite(t) || t>Date.now()+60000 || (last?.t ?? -1)>t) continue;
    if(last?.t===t && last.price!==price){last.conflict=true;continue}
    prices.set(offer,{t,price,time});
  }
  for(const [i,r] of list.entries()) {
    if(!/^(1|true|yes|on|是)$/i.test(String(r[0]).trim())) continue;
    const label=String(r[1]||'').slice(0,90);
    const source=String(r[2]||'').trim();
    const pattern=/^https:\/\/(?:www\.)?(amazon\.(?:com|co\.jp|co\.uk|de|fr|ca|es|it|com\.au|in|nl))\/(?:[^?#\s]*?\/)?(?:dp|gp\/product)\/([0-9a-z]{10})(?:[\/?#]|$)/i;
    const match=source.match(pattern);
    const n=String(r[3]??'').trim();
    const threshold=n==='' ? 0.1 : !/^(?:\d+(?:\.\d+)?|\.\d+)%?$/.test(n) ? NaN :
        n.endsWith('%') ? Number(n.slice(0,-1))/100 : Number(n);
    if(!match || threshold<=0 || threshold>1 || !Number.isFinite(threshold)) {
      skipped.push({row:i+2,reason:match?'threshold':'url'});continue;
    }
    const market=match[1].toLowerCase(),asin=match[2].toUpperCase(),key=market+'/'+asin;
    if(seen.has(key)){skipped.push({row:i+2,reason:'duplicate'});continue}
    seen.add(key);
    const prior={};
    for(const [offer,found] of known.get(key)??[]){
      if(!found.conflict)prior[offer]=input.offers?{price:found.price,time:found.time}:found.price;
    }
    const [country,expected]=markets[market];
    const url='https://www.'+market+(market==='amazon.co.jp'?'/-/en':'')+'/dp/'+asin;
    const request=JSON.stringify({url,formats:['html'],onlyMainContent:false,proxy:{country},
      removeSelectors:['script','style','noscript','template','svg']});
    items.push({market,asin,url,label,threshold,country:country.toUpperCase(),expected,request,prior:JSON.stringify(prior)});
  }
  return {items,skipped,activeCount:items.length};
}
