import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import {expect,it} from 'vitest';

const read=(path:string)=>readFileSync(path,'utf8');
const json=(path:string)=>JSON.parse(read(path));

it('keeps public release facts, source inventory, manuals and machine entry points aligned',()=>{
 const pkg=json('package.json'),lock=json('package-lock.json'),version=pkg.version;
 const facts=json(`public/releases/${version}.json`),profile=json('institution/receiver-profile.json');
 expect(facts.version).toBe(version);
 expect(lock.version).toBe(version);
 expect(lock.packages[''].version).toBe(version);
 expect(facts.lockSha256).toBe(createHash('sha256').update(read('package-lock.json')).digest('hex'));
 expect(profile).toMatchObject(facts.receiz);
 for(const name of ['sdk','mcp-server','ai-skills'])expect(pkg.dependencies['@receiz/'+name]).toBe(facts.receiz.receizVersion);
 for(const path of Object.values(facts.repositoryPaths) as string[])expect(statSync(path).isFile(),path).toBe(true);
 for(const path of ['README.md','CHANGELOG.md','docs/README.md','docs/releases/README.md','docs-app/articles/developers.mjs','public/llms.txt','src/content/learning-pages.mjs'])expect(read(path),path).toContain(version);
 const inventory=json(facts.repositoryPaths.inventory);
 expect(inventory.baseline).toEqual(facts.inventory.publishedBaseline);
 expect(inventory.head).toEqual(facts.inventory.applicationCheckpoint);
 expect(inventory.commitsOldestFirst).toHaveLength(facts.inventory.reachableCommits);
 expect(inventory.commitsOldestFirst.at(-1).sha).toBe(inventory.head.commit);
 expect(inventory.netChangedFiles).toHaveLength(facts.inventory.netChangedFileRecords);
 expect(facts.assessments.adapter.financialActions).toBe(0);
 expect(read(facts.repositoryPaths.qualification)).toContain(facts.assessments.liveBaseline);
});
