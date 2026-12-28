// Bundle the app's browser readers directly. Keep the private server, signer,
// local storage writes and unrelated application types out of the package.
import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import ts from "typescript";
const {build}=createRequire(import.meta.resolve("tsx"))("esbuild");
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const out=resolve(root,"packages/receiz-sdk/dist");
const entry=`export {readPortableWorldTwinMindArtifact} from "./app/lib/world/twinMindArtifact";
export {isOwnerTwinThreadKey} from "./app/lib/world/ownerTwinThread";
export {buildLocalTwinMindRegister,mergeLocalTwinMindRegister} from "./app/lib/world/localTwinMindRegister";
export {buildWorldTwinCognitionFrame,verifyWorldTwinCognitionFrame,worldTwinCognitionFramePromptSections} from "./app/lib/world/twinCognitionFrame";`;
await build({absWorkingDir:root,stdin:{contents:entry,resolveDir:root,loader:"ts"},bundle:true,format:"esm",platform:"browser",target:"es2022",outfile:resolve(out,"ownerTwin.js"),legalComments:"inline",external:["@noble/hashes/*"],plugins:[{name:"shared-inflate",setup(b){
 b.onResolve({filter:/receiz-sdk\/src\/(verifier\/boundedInflate|verificationLimits)$/},a=>({external:true,path:"./"+a.path.split("src/")[1]+".js"}));
}}]});
// Emit declarations from the same source. Follow only types referenced by
// the exported reader and register, never package app-wide internal aliases.
const dir=resolve(out,"owner-types");
mkdirSync(dir,{recursive:true});
const names=["world/twinMindArtifact","world/ownerTwinThread","world/localTwinMindRegister","world/twinCharacterProjection","world/twinPortraitAtlas","world/twinCognitionFrame","premium/plan","world/types"];
const files=names.map(n=>resolve(root,"app/lib/"+n+".ts"));
const program=ts.createProgram(files,{baseUrl:root,paths:{"@/*":["*"]},module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,target:ts.ScriptTarget.ES2022,strict:true,skipLibCheck:true,declaration:true,emitDeclarationOnly:true});
for(const file of files){
 const source=program.getSourceFile(file);
 if(!source)throw Error(file);
 program.emit(source,(_,text)=>{
  if(file.endsWith("/types.ts")){
   const tree=ts.createSourceFile("types.d.ts",text,ts.ScriptTarget.Latest,true);
   const needed=new Set(["WorldTwinPromotionSnapshotView","WorldTwinSourceIdentityView"]);
   const deps=new Map(tree.statements.filter(n=>n.name).map(n=>[n.name.text,n]));
   for(const name of needed){
    const node=deps.get(name);
    if(!node)throw Error("MISSING_OWNER_TYPE:"+name);
    function visit(n){if(ts.isIdentifier(n)&&deps.has(n.text))needed.add(n.text);ts.forEachChild(n,visit)}
    visit(node);
   }
   text=Array.from(needed,n=>deps.get(n).getText(tree)).join("\n");
  }
  text=text.replace(/@\/app\/lib\/(?:world|premium)\/(\w+)/g,"./$1.js");
  if(text.includes("@/"))throw Error("OWNER_TWIN_APP_ALIAS:"+file);
  writeFileSync(resolve(dir,file.split("/").at(-1).replace(".ts",".d.ts")),text);
 });
}
writeFileSync(resolve(out,"ownerTwin.d.ts"),entry.replaceAll("./app/lib/world/","./owner-types/").replaceAll('";','.js";')+"\n");
