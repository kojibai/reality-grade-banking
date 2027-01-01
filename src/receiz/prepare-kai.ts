import {prepareSealKai} from '../../node_modules/@receiz/sdk/dist/kaiRecovery.js';
import {readRecoveredExecutionKai} from '../../node_modules/@receiz/sdk/dist/v124Kai.js';

// Current-time operations share the SDK's verified issuer. Checking its
// existing observation consumes no tick and starts no background transport.
export function prepareActionKai(sdk:{prepareReceizKai():Promise<void>}) {
  // Retry only the SDK's transient, online head preparation. No review,
  // signature, payment or submission is ever passed into the retry.
  if(readRecoveredExecutionKai()===undefined)return prepareSealKai(()=>sdk.prepareReceizKai());
}
