import { afterEach, expect, it, vi } from "vitest";
import { relayNativeAccount } from "../server/native-account";
const origin = "https://bankeiz.com";
const path = origin + "/api/bank/native/email-drive/";
const share = "10000000-0000-4000-8000-000000000004",
  uid = "10000000-0000-4000-8000-000000000002";
const url = path + "start?share=" + share + "&token=synthetic";
const post = (cookie: string, scope = share) =>
  new Request(path + "open?share=" + scope, { method: "POST", headers: { cookie, origin } });
afterEach(() => vi.unstubAllGlobals());
it("does not redeem a token on GET, prefetch or a mismatched invitation", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await relayNativeAccount(new Request(url, { headers: { purpose: "prefetch" } }))).status).toBe(403);
  const r = await relayNativeAccount(new Request(url));
  expect(r.status).toBe(303);
  expect(r.headers.get("Location")).toBe("/drive?share=" + share + "&invitation=1");
  const cookie = r.headers.getSetCookie()[0];
  expect(cookie).toContain("Secure; HttpOnly; SameSite=Strict");
  expect((await relayNativeAccount(post(cookie.split(";")[0], uid))).status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
it("requires recipient verification before enabling the PBI transport", async () => {
  const token =
    "e30." +
    Buffer.from(
      JSON.stringify({
        iat: Math.floor(Date.now() / 1000),
        uid,
        email: "person@example.test",
        iss: "receiz",
        aud: "receiz-web",
      }),
    ).toString("base64url") +
    ".signature";
  let admitted = false;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit) => {
    if (String(input).startsWith("https://receiz.com/auth/verify?"))
      return new Response(null, {
        status: 307,
        headers: {
          location: "https://receiz.com/account",
          "set-cookie": "receiz_session=" + token + "; HttpOnly; Secure; Path=/",
        },
      });
    expect(input).toBe("https://receiz.com/api/drive");
    expect(JSON.parse(String(init.body))).toEqual({ op: "recipient", share });
    return admitted ? Response.json({ uid }) : new Response(null, { status: 403 });
  });
  const cookie = (await relayNativeAccount(new Request(url))).headers.getSetCookie()[0].split(";")[0];
  expect((await relayNativeAccount(post(cookie))).headers.getSetCookie()).toEqual([]);
  admitted = true;
  const response = await relayNativeAccount(post(cookie));
  expect(await response.json()).toEqual({ uid });
  expect(response.headers.getSetCookie().some((c) => c.includes("Path=/api/bank/native/pbi;"))).toBe(true);
});

import {driveMessageBody,driveMessageLink} from '../src/receiz/driveLink';
it('opens a canonical share in the reading app without carrying a token or following a substituted domain',()=>{
 for(const brand of ['Receiz','Bankeiz'] as const){
  const body=driveMessageBody(brand,share);
  expect(driveMessageLink(body)).toBe('/drive?share='+share);
  expect(driveMessageLink(body+'&token=extra')).toBeNull();
  expect(driveMessageLink(body.replace('.com','.com.example'))).toBeNull();
 }
});
