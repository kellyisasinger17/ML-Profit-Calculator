export const defaults = {client:'', commission:'', materials:'', manufacturing:'', other:'', compensation:'', low:'45', high:'55', tax:'8.8'};
export type Inputs = typeof defaults;
export const usd = (cents:number) => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
// Parse decimal strings directly into hundredths, avoiding binary floating point money arithmetic.
export function hundredths(value:string):number {
  if(value.trim()==='') return 0;
  if(!/^\d+(\.\d{0,2})?$/.test(value)) throw new Error('Use a nonnegative number with up to two decimal places.');
  const [whole, fraction=''] = value.split('.');
  const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(!Number.isSafeInteger(n)||n>1e12) throw new Error('This amount is too large.');
  return n;
}
const roundRatio=(a:bigint,b:number)=>Number((a*2n+BigInt(b))/(2n*BigInt(b)));
export function calculate(v:Inputs) {
  const materials=hundredths(v.materials), manufacturing=hundredths(v.manufacturing), other=hundredths(v.other), compensation=hundredths(v.compensation);
  if(!v.low.trim()||!v.high.trim()||!v.tax.trim()) throw new Error('Enter both target margins and the sales tax rate.');
  const low=hundredths(v.low),high=hundredths(v.high),tax=hundredths(v.tax);
  if(low>=10000||high>=10000) throw new Error('Target margins must be below 100%.');
  if(high<low) throw new Error('High-end margin must be at least the low-end margin.');
  const production=materials+manufacturing+other, cost=production+compensation;
  const option=(margin:number)=>{
    const price=roundRatio(BigInt(cost)*10000n,10000-margin);
    if(!Number.isSafeInteger(price)||price>1e12) throw new Error('Calculated price is too large. Reduce costs or margin.');
    const salesTax=Number((BigInt(price)*BigInt(tax)*2n+10000n)/20000n);
    if(!Number.isSafeInteger(salesTax)||!Number.isSafeInteger(price+salesTax)) throw new Error('Calculated tax is too large. Reduce the tax rate.');
    return {margin:margin/100,price,tax:salesTax,total:price+salesTax,profit:price-cost,actual:price ? (price-cost)/price*100 : null};
  };
  return {materials,manufacturing,other,compensation,production,cost,low:option(low),high:option(high)};
}
export type Results=ReturnType<typeof calculate>;
export type Option=Results['low'];
export function quote(v:Inputs,o:Option) {return `Maison Lançon\nCustom Jewelry Commission\n\nClient: ${v.client || '—'}\nCommission: ${v.commission || '—'}\n\nPre-Tax Price: ${usd(o.price)}\nSales Tax (${Number(v.tax)}%): ${usd(o.tax)}\nTotal: ${usd(o.total)}\n\nWhere artistry meets eternity.`;}
export function csv(v:Inputs,r:Results) {
 const headers=['Client','Commission','Materials','Manufacturing','Other Direct Costs','Production Cost',"Brody’s Compensation",'Total Job Cost','Low-End Target Margin','Low-End Retained Profit','Low-End Pre-Tax Price','Low-End Sales Tax','Low-End Client Total','High-End Target Margin','High-End Retained Profit','High-End Pre-Tax Price','High-End Sales Tax','High-End Client Total'];
 const money=(n:number)=>(n/100).toFixed(2);
 const values=[v.client,v.commission,...[r.materials,r.manufacturing,r.other,r.production,r.compensation,r.cost].map(money),`${r.low.margin}%`,...[r.low.profit,r.low.price,r.low.tax,r.low.total].map(money),`${r.high.margin}%`,...[r.high.profit,r.high.price,r.high.tax,r.high.total].map(money)];
 // Neutralize spreadsheet formula injection in user-entered text.
 const escape=(s:string)=>`"${(/^[\s]*[=+\-@\t\r]/.test(s)?"'"+s:s).replaceAll('"','""')}"`;
 return headers.map(escape).join(',')+'\r\n'+values.map(escape).join(',')+'\r\n';
}
