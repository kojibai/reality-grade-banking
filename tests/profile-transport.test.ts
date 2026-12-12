import {it,expect,vi} from 'vitest';
import {relayNativeAccount} from '../server/native-account';
import {permittedNativePath} from '../src/receiz/native-transport';
it('permits only the existing same-account profile update and a bounded username availability read',()=>{
 expect(permittedNativePath('/api/receiz/identity/profile','PATCH')).toBe(true);expect(permittedNativePath('/api/profile/username/availability?username=alexmorgan','GET')).toBe(true);
 for(const [url,method]of [['/api/receiz/identity/profile?userId=another','PATCH'],['/api/receiz/identity/profile','POST'],['https://foreign.example/api/receiz/identity/profile','PATCH'],['/api/profile/username/availability?username=alex&username=other','GET'],['/api/profile/username/availability?username=alex&extra=1','GET'],['/api/profile/username/availability?username=../other','GET']])expect(permittedNativePath(url,method)).toBe(false);
});
it('allows the existing profile photo route only as an exact POST',()=>{
 expect(permittedNativePath('/api/profile/me/media','POST')).toBe(true);for(const [url,method]of [['/api/profile/me/media?userId=foreign','POST'],['/api/profile/me/media','GET'],['/api/profile/foreign/media','POST']])expect(permittedNativePath(url,method)).toBe(false);
});

it('rejects reserved and invalid username selections locally at the existing owner relay',async()=>{
 const upstream=vi.fn<typeof fetch>(async()=>Response.json({ok:true}));
 vi.stubGlobal('fetch',upstream);
 try{
  const endpoint='https://bankeiz.com/api/bank/native';
  const profile=(body:string)=>relayNativeAccount(new Request(endpoint+'/api/receiz/identity/profile',{
   method:'PATCH',headers:{authorization:'Bearer profile-fixture',origin:'https://bankeiz.com','content-type':'application/json'},body,
  }));
  for(const username of ['source','matter','oembed','schemas','for','vault','read','invoice','shop','shares','embed','app']){
   const check=await relayNativeAccount(new Request(endpoint+'/api/profile/username/availability?username='+username));
   expect(check.status).toBe(200);
   expect(await check.json()).toEqual({ok:true,availability:{normalized:username,available:false,isCurrent:false,reason:'invalid',suggestions:[]}});
   for(const body of [JSON.stringify({profile:{username}}),JSON.stringify({username})]){
    const outcome=await profile(body);
    expect(outcome.status).toBe(400);
    expect(await outcome.json()).toEqual({ok:false,error:'username_reserved'});
   }
  }
  for(const value of ['a__b','_alex','alex_','Alex',' alex','alex\n','art/studio','sоurce',null,42]){
   const outcome=await profile(JSON.stringify({profile:{username:value}}));
   expect(outcome.status).toBe(400);
   expect(await outcome.json()).toEqual({ok:false,error:'username_invalid'});
  }
  for(const payload of ['null','[]','{"profile":null}','{"profile":']){
   const outcome=await profile(payload);
   expect(outcome.status).toBe(400);
   expect(await outcome.json()).toEqual({ok:false,error:'invalid_payload'});
  }
  expect(upstream).not.toHaveBeenCalled();

  const permitted=JSON.stringify({profile:{username:'alex_studio'}});
  expect((await profile(permitted)).status).toBe(200);
  expect(upstream).toHaveBeenCalledOnce();
  expect(upstream.mock.calls[0][0]).toBe('https://receiz.com/api/receiz/identity/profile');
  expect(upstream.mock.calls[0][1]).toMatchObject({method:'PATCH',body:permitted,credentials:'omit',redirect:'error'});
  expect(new Headers(upstream.mock.calls[0][1]?.headers).get('authorization')).toBe('Bearer profile-fixture');
  const heldEdit=JSON.stringify({profile:{displayName:'Existing account'}});
  expect((await profile(heldEdit)).status).toBe(200);
  expect(upstream.mock.calls[1][1]).toMatchObject({method:'PATCH',body:heldEdit});
  const ordinary=await relayNativeAccount(new Request(endpoint+'/api/profile/username/availability?username=alex_studio'));
  expect(ordinary.status).toBe(200);
  expect(upstream.mock.calls[2][0]).toBe('https://receiz.com/api/profile/username/availability?username=alex_studio');
  expect(upstream).toHaveBeenCalledTimes(3);
 }finally{vi.unstubAllGlobals();}
});
