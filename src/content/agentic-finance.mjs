import {intelligenceGuides} from './intelligence-guides.mjs';

export const agenticFinancePage = {
  slug: 'agentic-finance',
  path: '/learn/agentic-finance/',
  group: 'Banking',
  title: 'Agentic finance: Intelligence agents, payments and verifiable receipts',
  headline: ['Agentic finance.', 'Your money. Your call.'],
  description: 'See what you owe, what you’re owed, and what fits your budget. Explore agentic finance with interactive payment reviews and verifiable receipts.',
  intro: 'Know what you owe, what you’re owed, and what fits your budget. Decide when money moves. Keep a record you can check for yourself.',
};

export const agenticFinanceEntrances = Object.freeze(['/agent/', agenticFinancePage.path]);
export const agenticFinanceNavigationPaths = Object.freeze([
  ...agenticFinanceEntrances, ...intelligenceGuides.map(page=>page.path), '/learn/', '/standards/', '/learn/guides/', '/learn/payments/', '/learn/receipts/',
]);

export const agenticFinanceSteps = [
  ['ask', 'Ask', 'Get clear on what needs doing.', 'Find out what is due, whether a payment already arrived, or how a new expense fits alongside upcoming bills. The Intelligence uses the records you have given it permission to see.'],
  ['review', 'Review', 'See the exact action before it happens.', 'Check the resolved recipient, destination, amount and purpose. Compare the proposed payment with the underlying records and resolve any discrepancy before approving.'],
  ['approve', 'Approve', 'Decide when money moves.', 'Your approval applies to the payment you reviewed. See the result in your account once the payment completes.'],
  ['verify', 'Receipt', 'Keep a record you can check.', 'Open the receipt to see who was paid, how much, and when. When the original payment file is available to you, keep it so you can check the evidence behind the receipt yourself.'],
];

export const agenticFinanceQuestions = [
  ['What is agentic finance?', 'Agentic finance uses Intelligence agents to work through financial tasks. An agent can look up records it has permission to see, calculate what is owed, prepare a payment or request, and help you follow the result.'],
  ['Can an Intelligence agent make payments for me?', 'In Bankeiz, the Intelligence can help prepare a supported payment. You review the exact recipient and amount and authorize that payment in your own account.'],
  ['How do I know a payment went through?', 'Open the completed receipt to see who was paid, how much, and when. When you have the original payment file, you can also check the evidence and the funding history it carries.'],
  ['What can I try here?', 'The walkthrough uses actual Bankeiz screens with sample records and scripted outcomes. Ask BJ Klock’s live Intelligence to work through a scenario you bring. Open your own account to work with your records and authorize real payments.'],
];
