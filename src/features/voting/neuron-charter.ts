import type {charterTemplates} from './governance-templates';

// Draft text only. The existing register, signer and charter link establish authority.
export const neuronCharter: (typeof charterTemplates)[string] = {
  purpose:'Govern the purchase and sale of Neuron (NEU) through the linked currency pool. Protect holders, disclose backing and keep the rules auditable.',
  membership:'The ratified voter list or the registered holder roll for this decision determines eligibility. Record the qualifying proof and disclose material interests.',
  decisions:'Publish the exact change, the affected currency, the current terms, the impact on holders and the effective date. Record the vote and its evidence before changing settings.',
  representation:'Each eligible signer votes directly. A vote grants no authority over another person’s balance.',
  amendments:'Publish the predecessor, the full proposed revision and the reason for each change. Follow the recorded voting and challenge periods. Prior receipts remain unchanged.',
  appeals:'Cite the disputed transaction or decision by its proof. Publish the objection and response, recuse conflicted reviewers and record any correction as a successor.',
  treasury:'The pool holds purchase backing for outstanding NEU. A vote cannot withdraw this backing or spend a holder’s units. No founder allocation or automatic subsidy.',
  articles:[
    {title:'Issuance',text:'Start with zero units. Each settled purchase creates exactly the purchased quantity once, without a supply cap. Unused paid plan units can enter the pool against verified net payment for their period. An allowance or trial alone creates no transferable NEU.'},
    {title:'Pricing',text:'The $0.01 minimum and maximum fix the issuer reference only. Each market purchase uses the higher of the live Receiz Neuron pulse price and pool backing per outstanding NEU. At zero supply use the pulse price. For each completed reply, the unused part of its $0.002 per unit budget reduces expected cost. That reduction fades linearly to zero over 24 hours. Price at five times the projected cost per unit, rounded up to a millionth of a dollar, with a $0.002 floor and a $0.01 estimate without data. Target an 80% gross margin on inference. Round the order up to whole cents. Add 0.5% to market purchases, rounded to the nearest cent with ties down. Keep the full amount in the pool. No spread on transfers or Twin allocations.'},
    {title:'Twin allocation',text:'Exchange whole units one for one. A paid plan release debits unused personal units. An allocation for inference retires the wallet units, releases backing to fund usage and never also pays cash.'},
    {title:'Ownership',text:'A signed transfer moves the same units to the named recipient. Sending, receiving and holding keep total supply and backing unchanged.'},
    {title:'Sale',text:'Show the wallet proceeds before approval. On settlement retire the sold units and return their proportional backing. A purchase quote or a Twin usage estimate never promises a payout.'},
    {title:'Accounting',text:'Keep the price, quantity, transaction time and proof for each trade. Replaying an accepted transaction cannot credit it twice. A unit already consumed or sold cannot be sent.'},
    {title:'Operations',text:'A recorded decision can pause new purchases under the linked terms. Preserve existing ownership and access to evidence throughout a pause.'},
  ],
  offices:[], approvalPercent:67,minimumSupportPercent:25,voteDays:7,appealDays:3,allowMandates:false,
};
