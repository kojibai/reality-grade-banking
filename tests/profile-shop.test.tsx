// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {ProfileShop} from '../src/public-explorer/ProfileShop';
import {parsePublicProfile} from '../src/receiz/public-profile';
import {profileFixture} from './fixtures/public-profile';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const mounts:Array<()=>void>=[];
afterEach(()=>{for(const dispose of mounts.splice(0))dispose();vi.unstubAllGlobals();});

function mount(username:string,userId:string,websiteUrl:string|null=null){
 const profile={...parsePublicProfile(profileFixture(),'alexmorgan'),username,userId,websiteUrl};
 const host=document.createElement('div');
 document.body.append(host);
 const root=createRoot(host);
 mounts.push(()=>{act(()=>root.unmount());host.remove();});
 act(()=>root.render(<ProfileShop profile={profile} active/>));
 return host;
}

it('shows the verified published shop without a read on profile opening and opens only the matching owner listing on tap',async()=>{
 const ownerUid='eecb99a0-9c6a-4e89-813b-f76331ea9c41',username='bjklock';
 const fetcher=vi.fn(async()=>Response.json({
  ok:true,kind:'store',ownerUid,username,seller:'BJ Klock',bio:'',avatarUrl:null,bannerUrl:null,nextCursor:null,
  offers:[{linkId:'f158ad61-110c-4cd8-8499-a3d7fe31c0b6',itemId:'coherent',name:'Coherent SDK',category:'Technology Licenses',variantName:'',amountUsdCents:'250000',available:true,image:null}],
 }));
 vi.stubGlobal('fetch',fetcher);
 const host=mount(username,ownerUid);
 const button=host.querySelector<HTMLButtonElement>('button[title="Shop"]')!;
 expect(button).not.toBeNull();
 expect(fetcher).not.toHaveBeenCalled();
 await act(async()=>button.click());
 await vi.waitFor(()=>expect(host.querySelector('dialog')?.textContent).toContain('Coherent SDK'));
 expect(fetcher).toHaveBeenCalledOnce();
 expect(fetcher.mock.calls[0]).toBeDefined();
});

it('refuses a different shop owner and leaves an unlinked profile alone',async()=>{
 const ownerUid='11111111-1111-4111-8111-111111111111';
 const fetcher=vi.fn(async()=>Response.json({
  ok:true,kind:'store',ownerUid:'22222222-2222-4222-8222-222222222222',username:'alexmorgan',seller:'Other owner',bio:'',avatarUrl:null,bannerUrl:null,offers:[],nextCursor:null,
 }));
 vi.stubGlobal('fetch',fetcher);
 expect(mount('alexmorgan',ownerUid).querySelector('button[title="Shop"]')).toBeNull();
 expect(fetcher).not.toHaveBeenCalled();
 const linked=mount('alexmorgan',ownerUid,'https://bankeiz.com/shop/alexmorgan/');
 await act(async()=>linked.querySelector<HTMLButtonElement>('button[title="Shop"]')!.click());
 await vi.waitFor(()=>expect(linked.querySelector('dialog')?.textContent).toContain('This shop could not be opened.'));
 expect(linked.querySelector('dialog')?.textContent).not.toContain('Other owner');
 expect(fetcher).toHaveBeenCalledOnce();
});
