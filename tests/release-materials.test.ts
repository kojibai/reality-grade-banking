import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import {expect,it} from 'vitest';

const read=(path:string)=>readFileSync(path,'utf8');
const json=(path:string)=>JSON.parse(read(path));

it('keeps public release facts, source inventory, manuals and machine entry points aligned',async()=>{
 const pkg=json('package.json'),lock=json('package-lock.json'),version=pkg.version;
 const facts=json(`public/releases/${version}.json`),profile=json('institution/receiver-profile.json');
 expect(facts.version).toBe(version);
 expect(lock.version).toBe(version);
 expect(lock.packages[''].version).toBe(version);
 // A published tag keeps its own lock and qualification after a dependency update on main.
 const qualification=read(facts.repositoryPaths.qualification);
 expect(qualification).toContain(facts.lockSha256);
 expect(qualification).toContain(facts.receiz.receizVersion);
 const integration=json('public/integrations/receiz.json');
 expect(integration.applicationVersion).toBe(version);
 expect(integration.sdkSourceCommit).toBe(json('native/manifest.json').sdkSourceCommit);
 const {RECEIZ_CURRENT_APPLICATION_OPERATION_MATRIX_DIGEST,RECEIZ_SDK_VERSION}=await import('@receiz/sdk');
 expect(integration.receiz).toEqual({...facts.receiz,receizVersion:RECEIZ_SDK_VERSION,operationMatrixDigest:RECEIZ_CURRENT_APPLICATION_OPERATION_MATRIX_DIGEST});
 expect(integration.lockSha256).toBe(createHash('sha256').update(read('package-lock.json')).digest('hex'));
 expect(profile).toMatchObject(integration.receiz);
 for(const name of ['sdk','mcp-server','ai-skills'])expect(pkg.dependencies['@receiz/'+name]).toBe(integration.receiz.receizVersion);
 for(const path of Object.values(facts.repositoryPaths) as string[])expect(statSync(path).isFile(),path).toBe(true);
 for(const path of ['README.md','CHANGELOG.md','docs/README.md','docs/releases/README.md','docs-app/articles/developers.mjs','public/llms.txt','src/content/learning-pages.mjs'])expect(read(path),path).toContain(version);
 const manual=read('docs-app/articles/developers.mjs');
 for(const [suffix,label] of [['','release notes'],['-qualification','qualification and limits']]){
  expect(manual).toContain(`source('docs/releases/${version}${suffix}.md','Bankeiz ${version.split('.')[0]} ${label}')`);
 }
 const inventory=json(facts.repositoryPaths.inventory);
 expect(inventory.baseline).toEqual(facts.inventory.publishedBaseline);
 expect(inventory.head).toEqual(facts.inventory.applicationCheckpoint);
 expect(inventory.commitsOldestFirst).toHaveLength(facts.inventory.reachableCommits);
 expect(inventory.commitsOldestFirst.at(-1).sha).toBe(inventory.head.commit);
 expect(inventory.netChangedFiles).toHaveLength(facts.inventory.netChangedFileRecords);
 expect(facts.assessments.adapter.financialActions).toBe(0);
 expect(read(facts.repositoryPaths.qualification)).toContain(facts.assessments.liveBaseline);
});

it('connects every operating chapter and its evidence to the current release',async()=>{
 const {docsArticles,docsOrigin}=await import('../src/content/banking-docs.mjs');
 const facts=json('public/releases/'+json('package.json').version+'.json');
 const coverage=json(facts.repositoryPaths.coverage);
 for(const [key,count] of Object.entries(facts.coverage)){
  expect(coverage[key],key).toHaveLength(Number(count));
 }
 const chapters=new Set<string>();
 for(const domain of facts.domains){
  expect(domain.review.trim().length,domain.name).toBeGreaterThan(0);
  expect(domain.tests.length,domain.name).toBeGreaterThan(0);
  for(const path of domain.tests)expect(statSync(path).isFile(),path).toBe(true);
  for(const url of domain.manual)chapters.add(url);
 }
 expect(chapters).toEqual(new Set(docsArticles.map(article=>docsOrigin+'/'+article.slug+'/')));
});

it('leads with the complete system and uses direct language in public release copy',async()=>{
 const {learningPages}=await import('../src/content/learning-pages.mjs');
 const version=json('package.json').version;
 const {repositoryPaths:paths,title}=json('public/releases/'+version+'.json');
 const page=learningPages.find(p=>p.slug==='releases')!;
 const publicPage=[page.title,page.intro,page.description,...page.sections.flat()].join(' ');
 const copy:Record<string,string>={
  'README.md':read('README.md'),[paths.notes]:read(paths.notes),
  [paths.engineering]:read(paths.engineering),[paths.system]:read(paths.system),[paths.briefing]:read(paths.briefing),
  '/releases/':publicPage,'public/llms.txt':read('public/llms.txt'),
  'CHANGELOG.md':read('CHANGELOG.md').split(/^## /m)[1],
  'release image':json('public/social/manifest.json').images['/releases/'].alt,
 };
 for(const {alt} of Object.values(json('public/social/manifest.json').images) as {alt:string}[]){
  expect(alt).not.toMatch(/[Rr]eality-(?:grade Banking|Grade banking)\b/);
 }
 for(const [path,body] of Object.entries(copy)){
  // Keep literal commands, package names, paths and source URLs intact.
  const prose=body.replace(/```[^]*?```|`[^`]*`|\]\([^)]+\)|https?:\/\/\S+/g,' ');
  expect(prose,path).not.toMatch(/[Rr]eality-(?:grade Banking|Grade banking)\b/);
  expect(prose.match(/\b(?:may|can|should|could|might|would|AI)\b/gi),path).toBeNull();
 }
 for(const path of ['README.md',paths.notes,paths.system,paths.briefing,'/releases/']){
  const opening=copy[path].replace(/\]\([^)]+\)/g,'').slice(0,1400).toLowerCase();
  for(const term of ['identity','money','ownership','commerce','communication','intelligence','govern','independent']){
   expect(opening,path).toContain(term);
  }
 }
 for(const path of ['README.md',paths.notes,paths.briefing,'/releases/','release image']){
  expect(copy[path],path).toContain(title);
 }
});
