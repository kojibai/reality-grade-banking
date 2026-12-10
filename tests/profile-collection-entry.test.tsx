// @vitest-environment happy-dom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,expect,it,vi} from 'vitest';
import {PublicProfilePage} from '../src/public-explorer/PublicProfilePage';
import {parsePublicProfile,forgetPublicProfile} from '../src/receiz/public-profile';
import {profileFixture} from './fixtures/public-profile';

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
afterEach(()=>{vi.restoreAllMocks();forgetPublicProfile('alexmorgan');});

it('shows Shop as its own profile action alongside Calendar, with public assets retained and no startup read',async()=>{
 const parsed=parsePublicProfile(profileFixture(),'alexmorgan');
 const profile={...parsed,bookingEnabled:true,links:[{label:'Shop',url:'https://bankeiz.com/shop/alexmorgan/'}],
  socialLinks:[{label:'GitHub',url:'https://github.com/alexmorgan'}]};
 const host=document.createElement('div');
 document.body.append(host);
 const root=createRoot(host);
 const fetcher=vi.spyOn(globalThis,'fetch');
 const source={catalog:null,status:'ready',pulse:15000000} as unknown as React.ComponentProps<typeof PublicProfilePage>['source'];
 try{
  await act(async()=>root.render(<PublicProfilePage username="alexmorgan" source={source} initialProfile={profile} active/>));
  expect(host.querySelector('.profile-hero > .profile-shop-icon')).not.toBeNull();
  expect(host.querySelector('.profile-hero > .profile-booking-icon')).not.toBeNull();
  expect(host.querySelector('.profile-collection-icon')).toBeNull();
  const secondaryTools=host.querySelector('.profile-secondary-tools');
  expect(secondaryTools?.querySelectorAll('.profile-social-links a')).toHaveLength(1);
  expect(secondaryTools?.querySelectorAll('.profile-activity-tools button')).toHaveLength(2);
  expect(host.querySelector('.profile-tabs')?.textContent).toContain('Assets');
  expect(host.querySelector('.profile-tabs')?.textContent).toContain('Public Activity');
  expect(fetcher).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());host.remove();}
});
