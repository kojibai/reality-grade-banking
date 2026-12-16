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

it('keeps the first quote on cold reopen, joins the live tail once and rejects invented price rows',async()=>{
 vi.useFakeTimers();
 vi.setSystemTime(new Date(day));
 const archive={day,rows:[row],prices:[[10,5000],[18,7000],[44,8000]]};
 const network=vi.fn().mockResolvedValueOnce(Response.json(archive))
  .mockResolvedValueOnce(Response.json({...archive,prices:[[9,8000],[9,0]]}));
 vi.stubGlobal("fetch",network);
 await (await import("../src/features/messages/neuron-days")).readDays(day);
 vi.resetModules();
 const store=await import("../src/features/messages/neuron-days");
 const held=await store.readDays(day);
 expect(network).toHaveBeenCalledOnce();
 expect(store.priceTimeline(held.prices,[{pulse:44,price:8000},{pulse:48,price:9900}]))
   .toEqual([...archive.prices,[48,9900]]);
 vi.advanceTimersByTime(241000);
 await expect(store.readDays(day)).rejects.toThrow('Invalid price history');
 expect(store.knownDays()).toEqual(archive);
});

it("refreshes an older cost-only snapshot once for the full price chart",async()=>{
 vi.useFakeTimers();
 vi.setSystemTime(new Date(day));
 localStorage.setItem(key,JSON.stringify({day,rows:[row]}));
 const store=await import("../src/features/messages/neuron-days");
 const network=vi.fn().mockResolvedValue(Response.json({day,rows:[row],prices:[[10,5000]]}));
 vi.stubGlobal("fetch",network);
 expect(store.knownDays()?.rows).toEqual([row]);
 await Promise.all([store.readDays(day,true),store.readDays(day,true)]);
 expect(store.knownDays()?.prices).toEqual([[10,5000]]);
 expect(network).toHaveBeenCalledOnce();
});

it("coalesces repeated automatic failures while keeping manual Retry immediate",async()=>{
  vi.useFakeTimers();
  vi.setSystemTime(new Date(day));
  const network=vi.fn().mockRejectedValue(Error("offline"));
  vi.stubGlobal("fetch",network);
  const {readDays}=await import("../src/features/messages/neuron-days");
  for(let i=0;i<100;i++)await expect(readDays(day,true,true)).rejects.toThrow('offline');
  expect(network).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(30001);
  await expect(readDays(day,true,true)).rejects.toThrow('offline');
  network.mockResolvedValueOnce(Response.json({day,rows:[row]}));
  expect((await readDays(day,true)).rows).toEqual([row]);
  await readDays(day,true,true);
  expect(network).toHaveBeenCalledTimes(3);
});
