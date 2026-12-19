import {expect,it} from 'vitest';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {sourceInventory} from '../scripts/source-files.mjs';

it('archives the payment build inputs without local order databases or journals',async()=>{
 const directory=await mkdtemp('integrations/payments/private-example-');
 try{
  for(const name of ['orders.sqlite','orders.sqlite-wal','orders.sqlite-shm','unrelated.txt']){
   await writeFile(join(directory,name),'synthetic private sentinel');
  }
  const files=await sourceInventory();
  const paths=files.map((file:{path:string})=>file.path).filter((path:string)=>path.startsWith('integrations/payments/'));
  expect(paths.some((path:string)=>path.startsWith(directory))).toBe(false);
  for(const name of ['embedded','index','sqlite','types','webhook']){
   expect(paths).toContain(`integrations/payments/src/${name}.ts`);
  }
 }finally{await rm(directory,{recursive:true,force:true});}
});
