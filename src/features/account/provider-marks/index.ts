import type {Provider} from '../../../receiz/connections';
import gmail from './gmail.svg?inline';
import calendar from './calendar.svg?inline';
import salesforce from './salesforce.svg?inline';
import stripe from './stripe.svg?inline';
import square from './square.svg?inline';
import paypal from './paypal.svg?inline';
import shopify from './shopify.svg?inline';
import openai from './openai.svg?inline';
import anthropic from './anthropic.svg?inline';
import gemini from './gemini.svg?inline';
import quickbooks from './quickbooks.svg?inline';
import hubspot from './hubspot.svg?inline';

// SVG data travels only with the lazy Connections view, including offline.
type BrandedProvider=Exclude<Provider,'file'|'webhook'|'custom'>;
export const marks={gmail,calendar,salesforce,stripe,square,paypal,shopify,openai,anthropic,gemini,quickbooks,hubspot} satisfies Record<BrandedProvider,string>;
