// @vitest-environment happy-dom
import {afterEach,expect,it,vi} from "vitest";

const key="receiz.neurons.days.v1";
const day="2026-12-14";
const row={day:"2026-12-13",messages:1,attempts:2,incomplete:0,units:"5",cost:"9000"};
afterEach(()=>{
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.removeItem(key);
  vi.resetModules();
});

it("shares an unfinished read and restores completed days before any network on cold reopen",async()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date(day));
  let release!:(r:Response)=>void;
  const network=vi.fn(()=>new Promise<Response>(resolve=>{release=resolve;}));
  vi.stubGlobal("fetch",network);
  const store=await import("../src/features/messages/neuron-days");
  const first=store.readDays(day);
  expect(store.readDays(day)).toBe(first);
  const changed=vi.fn(),unsubscribe=store.subscribeDays(changed);
  release(Response.json({day,rows:[{...row,extra:"discard"}]}));
  await first;
  unsubscribe();
  expect(changed).toHaveBeenCalledOnce();
  vi.resetModules();
  const reopened=await import("../src/features/messages/neuron-days");
  expect(reopened.knownDays()).toEqual({day,rows:[row]});
  await reopened.readDays(day);
  expect(network).toHaveBeenCalledOnce();
  vi.setSystemTime(new Date("2026-12-15"));
  network.mockRejectedValueOnce(Error("offline"));
  await expect(reopened.readDays(reopened.utcDay())).rejects.toThrow("offline");
  expect(reopened.knownDays()?.rows).toEqual([row]);
  const next={day:reopened.utcDay(),rows:[row,{...row,day}]};
  network.mockResolvedValueOnce(Response.json(next));
  await reopened.readDays(next.day);
  expect(reopened.knownDays()).toEqual(next);
});

it("rejects a corrupt saved series and duplicate days without replacing good history",async()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date(day));
  localStorage.setItem(key,JSON.stringify({day,rows:[{...row,cost:"-1"}]}));
  const store=await import("../src/features/messages/neuron-days");
  expect(store.knownDays()).toBeUndefined();
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(Response.json({day,rows:[row]}))
    .mockResolvedValueOnce(Response.json({day:"2026-12-15",rows:[row,row]})));
  await store.readDays(day);
  vi.setSystemTime(new Date("2026-12-15"));
  await expect(store.readDays(store.utcDay())).rejects.toThrow("Invalid day");
  expect(store.knownDays()).toEqual({day,rows:[row]});
});
