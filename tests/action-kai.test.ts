import {afterEach,expect,it,vi} from 'vitest';
import {prepareReceizKai} from '@receiz/sdk';
import {prepareActionKai} from '../src/receiz/prepare-kai';
import {restoreTestKai} from './helpers/signed-kai-fixture';

afterEach(()=>vi.unstubAllGlobals());

it('exercises the installed SDK cold path with two transient responses and no asserted coordinate',async()=>{
 vi.stubGlobal('navigator',{onLine:true});
 const network=vi.fn(async (_url:RequestInfo|URL)=>new Response(null,{status:503}));
 vi.stubGlobal('fetch',network);
 await expect(prepareActionKai({prepareReceizKai})).rejects.toMatchObject({
  message:'KAI_RECONNECT_REQUIRED',cause:'KAI_HEAD_TRANSPORT_TRANSIENT'
 });
 expect(network).toHaveBeenCalledTimes(2);
 for(const [url] of network.mock.calls){
  expect(String(url)).toMatch(/^https:\/\/receiz\.com\/api\/kai\/head\?challenge=[a-f0-9]{64}$/);
 }
});

it('retries only a transient online head read and skips preparation with verified held Kai',async()=>{
 const transient=Error('KAI_RECONNECT_REQUIRED',{cause:'KAI_HEAD_TRANSPORT_TRANSIENT'});
 vi.stubGlobal('navigator',{onLine:true});
 const prepareReceizKai=vi.fn<()=>Promise<void>>().mockRejectedValueOnce(transient).mockResolvedValueOnce(undefined);
 await prepareActionKai({prepareReceizKai});
 expect(prepareReceizKai).toHaveBeenCalledTimes(2);
 prepareReceizKai.mockRejectedValueOnce(Error('KAI_RECONNECT_REQUIRED'));
 await expect(prepareActionKai({prepareReceizKai})).rejects.toThrow('KAI_RECONNECT_REQUIRED');
 expect(prepareReceizKai).toHaveBeenCalledTimes(3);
 vi.stubGlobal('navigator',{onLine:false});
 prepareReceizKai.mockRejectedValueOnce(transient);
 await expect(prepareActionKai({prepareReceizKai})).rejects.toBe(transient);
 expect(prepareReceizKai).toHaveBeenCalledTimes(4);
 await restoreTestKai();
 await prepareActionKai({prepareReceizKai});
 expect(prepareReceizKai).toHaveBeenCalledTimes(4);
});
