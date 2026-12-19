// Illustrative only. Receiz owns eligible orders, rates and payment records.
// Price and rate inputs from Receiz app/lib/{premium/pricing,affiliate/program}.
const plans={
 premium:{month:1200,year:9900,base:20},
 business:{month:14900,year:149900,base:25},
 pro:{month:99900,year:999900,base:30}
};
export function illustration(plan,period,signups){
 const offer=plans[plan];
 if(!Object.hasOwn(plans,plan)||!['month','year'].includes(period)||!Number.isInteger(signups)||signups<1||signups>40)throw Error('Invalid illustration');
 const price=offer[period],rate=n=>Math.min(50,offer.base+5*Math.floor(n/5));
 let total=0;
 for(let n=1;n<=signups;n++)total+=Math.round(price*rate(n)/100);
 return {total,price,base:offer.base,last:rate(signups),remaining:5-signups%5};
}
