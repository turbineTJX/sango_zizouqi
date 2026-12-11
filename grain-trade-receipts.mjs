// Trade moves existing stocks. Only purchased grain and net sale proceeds
// are income. Returning an advance reverses a charge made at the start.
function incoming(key,amount){
 return amount>0?{resourceCredit:{gold:0,grain:0,manpower:0,[key]:amount}}:{};
}
export function purchaseReceipt(actual,prepaid,refund){
 return {actual,prepaid,refund,...incoming('grain',actual)};
}
export function saleReceipt(actual,saleGross,fee){
 return {actual,saleGross,...incoming('gold',saleGross-fee)};
}

const amount=n=>Number.isSafeInteger(n)&&n>=0;
export function validGrainTradeReceipt(node){
 const r=node.result,buy=node.key==='buy';
 if(node.category!=='domestic'||!['complete','failure','cancel'].includes(node.phase)||!['buy','sell'].includes(node.key))return r.prepaid===undefined&&r.saleGross===undefined;
 if(!amount(r.actual)||!amount(r.spent)||node.phase==='cancel'&&r.actual!==0)return false;
 if(buy){
  if(r.saleGross!==undefined||!amount(r.prepaid)||!amount(r.refund)||r.prepaid-r.refund!==r.spent)return false;
 }else{
  if(r.prepaid!==undefined||r.refund!==undefined&&r.refund!==0)return false;
  if(!amount(r.saleGross)||r.spent>r.saleGross||!r.actual&&r.saleGross!==0)return false;
 }
 const credit=r.resourceCredit,gold=buy?0:r.saleGross-r.spent,grain=buy?r.actual:0;
 return credit?credit.gold===gold&&credit.grain===grain&&credit.manpower===0:gold===0&&grain===0;
}
