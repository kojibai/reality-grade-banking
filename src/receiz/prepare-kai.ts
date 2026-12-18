import {readRecoveredExecutionKai} from '../../node_modules/@receiz/sdk/dist/v124Kai.js';

// Current-time operations share the SDK's verified issuer. Checking its
// existing observation consumes no tick and starts no background transport.
export function prepareActionKai(sdk:{prepareReceizKai():Promise<void>}) {
  return readRecoveredExecutionKai()===undefined ? sdk.prepareReceizKai() : undefined;
}
