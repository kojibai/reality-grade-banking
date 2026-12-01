import {readFile} from 'node:fs/promises';

const DIGEST = /^[a-f0-9]{64}$/;
let renderBuild: Promise<string> | undefined;

export function publicRenderBuild(): Promise<string> {
  return renderBuild ??= readFile('server/profile-runtime/public-market-render-build.json', 'utf8').then(text => {
    const value = JSON.parse(text);
    if (value.schema !== 'bank.public-market.render-build.v1' || !DIGEST.test(value.sha256)) {
      throw Error('PUBLIC_MARKET_RENDER_BUILD_REQUIRED');
    }
    return value.sha256 as string;
  }).catch(error => {
    renderBuild = undefined;
    throw error;
  });
}
