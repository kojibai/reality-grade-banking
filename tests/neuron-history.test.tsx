// @vitest-environment happy-dom
import {afterEach,expect,it,vi} from "vitest";

it("replays the sealed 64-reply rate through a quiet Kai step without a fetch or a second projection",async()=>{
  const {displayedNeuronPlot}=await import("../src/features/messages/neuron-pulse");
  const network=vi.fn();vi.stubGlobal("fetch",network);
  const held=[{samplePulse:15656922,pulse:15684620,price:9796,cost:"1021052",units:"539",
    attempts:66,messages:64,savingsMicrosMs:"1904488012039"}];
  const first=displayedNeuronPlot(held,15684621);
  expect(first.at(-1)).toMatchObject({price:9798,savingsMicrosMs:"1885818028276"});
  expect(displayedNeuronPlot(held,15684621)).toBe(first);
  expect(displayedNeuronPlot(held,15684631).at(-1)?.price).toBe(9818);
  expect(displayedNeuronPlot(held,15684632).at(-1)?.price).toBe(9816);
  expect(displayedNeuronPlot(held,15706922).at(-1)?.price).toBe(9876);
  expect(displayedNeuronPlot(held,15706923).at(-1)?.price).toBe(9874);
  expect(held[0].price).toBe(9796);
  expect(network).not.toHaveBeenCalled();
});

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

it("shows the last measured day when the rolling window is empty and switches back on a new measurement",async()=>{
  const today=new Date().toISOString().slice(0,10);
  const prior=new Date(Date.parse(today)-2*86400000).toISOString().slice(0,10);
  localStorage.setItem(key,JSON.stringify({day:today,rows:[
    {...row,day:prior,messages:16,attempts:16,cost:"230870",units:"123"},
    {...row,day:new Date(Date.parse(today)-86400000).toISOString().slice(0,10),messages:0,attempts:0,units:"0",cost:"0"}
  ]}));
  const {createRoot}=await import("react-dom/client"),{act}=await import("react");
  const {NeuronGraph}=await import("../src/features/messages/NeuronPrice");
  const host=document.createElement("div"),root=createRoot(host);
  const network=vi.fn();vi.stubGlobal("fetch",network);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const show=(messages:number)=>act(async()=>root.render(<NeuronGraph active={false} order visible offline={false} unavailable={false} pulse={100}
    series={[{pulse:100,price:10000,cost:messages?"10000":"0",units:messages?"5":"0",messages,attempts:messages}]}/>));
  try{
    await show(0);
    expect(host.textContent).toContain("$0.014429");
    expect(host.textContent).toContain("16 replies · Last measured day");
    expect(host.textContent).not.toContain("No measured replies");
    await show(1);
    expect(host.textContent).toContain("24h avg");
    expect(host.textContent).not.toContain("Last measured day");
    expect(network).not.toHaveBeenCalled();
  }finally{await act(async()=>root.unmount());}
});

it("shows the same dated one-day rate and change in Ledger and Market without reading funding",async()=>{
  const today=new Date().toISOString().slice(0,10);
  const last=15680738;
  localStorage.setItem(key,JSON.stringify({day:today,refreshed:Date.now(),rows:[],prices:[[last-18000,9200],[last-13000,9885],[last,10000]]}));
  const network=vi.fn();vi.stubGlobal("fetch",network);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const observed:Element[]=[];
  vi.stubGlobal("IntersectionObserver",class {observe(target:Element){observed.push(target);} disconnect(){}});
  const {createRoot}=await import("react-dom/client"),{act}=await import("react");
  const {CurrencyMarketPrice}=await import("../src/features/market/CurrencyMarketPrice");
  const {neuronAssetId}=await import("../src/receiz/public-asset-page");
  const market={assetId:neuronAssetId,sealedAt:null,currency:{symbol:"NEU",supplyMicro:"0",priceUsdCentsPerUnit:"1",issueOnPurchase:true as const}};
  const host=document.createElement("div"),root=createRoot(host);
  try{
    await act(async()=>root.render(<><CurrencyMarketPrice {...market} className="row-value"/><CurrencyMarketPrice {...market} listing/></>));
    expect(host.querySelector('.row-value')?.textContent).toBe("$0.010000+1.16%");
    expect(host.querySelectorAll('.positive')).toHaveLength(2);
    expect(observed).toEqual(Array.from(host.querySelectorAll('strong')));
    expect(host.textContent).not.toContain("Live quote");
    expect(network).not.toHaveBeenCalled();
  }finally{await act(async()=>root.unmount());}
});

it("restores the Kai rate without a request, and never treats the plot as a pool",async()=>{
  const {createRoot}=await import("react-dom/client"),{act}=await import("react");
  const {NeuronPrice}=await import("../src/features/messages/NeuronPrice");
  const key="receiz.neurons.plot.v1";
  const p={samplePulse:20000,pulse:20000,price:9472,cost:"1021052",units:"539",
    attempts:64,messages:64,savingsMicrosMs:String((2000n*539n-1021052n)*86400000n)};
  const host=document.createElement("div"),root=createRoot(host);
  const network=vi.fn();vi.stubGlobal("fetch",network);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  localStorage.setItem(key,JSON.stringify([p]));
  try{
    await act(async()=>root.render(<NeuronPrice active={false}/>));
    expect(host.textContent).toContain("$0.009472");
    expect(host.textContent).toContain("64 replies");
    expect(host.textContent).not.toContain("24h avg");
    expect(host.textContent).not.toContain("Purchase rate");
    expect(network).not.toHaveBeenCalled();
  }finally{await act(async()=>root.unmount());localStorage.removeItem(key);}
});

it("rejects a restored price with a substituted Kai sample pulse",async()=>{
  const {createRoot}=await import("react-dom/client"),{act}=await import("react");
  const {NeuronPrice}=await import("../src/features/messages/NeuronPrice");
  const key="receiz.neurons.plot.v1";
  localStorage.setItem(key,JSON.stringify([{samplePulse:1,pulse:20000,price:9750,cost:"39000",
    units:"20",attempts:2,messages:2,savingsMicrosMs:"86400000000"}]));
  const host=document.createElement("div"),root=createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  try{
    await act(async()=>root.render(<NeuronPrice active={false}/>));
    expect(host.textContent).not.toContain("$0.009750");
  }finally{await act(async()=>root.unmount());localStorage.removeItem(key);}
});

it("joins one new Kai reading to the saved plot, shares the request and retires earlier pool terms",async()=>{
  let pulse=100;
  vi.doMock("../src/components/useKaiKlok",()=>({useKaiKlok:()=>({visible:true,pulse,readPulseMotion:()=>({pulse})})}));
  vi.doMock("../src/core/useDeviceOffline",()=>({useDeviceOffline:()=>false}));
  const {act}=await import("react"),{createRoot}=await import("react-dom/client");
  const {useNeuronMarket}=await import("../src/features/messages/neuron-pulse");
  const key="receiz.neurons.plot.v1";
  const point=(p:number)=>({samplePulse:p,pulse:p,price:7500,cost:"3000",units:"2",
    attempts:1,messages:1,savingsMicrosMs:"86400000000"});
  localStorage.setItem(key,JSON.stringify(Array.from({length:60},(_,i)=>point(i+40))));
  const network=vi.fn(async()=>Response.json([{...point(pulse),pool:{assetId:"a".repeat(64),units:"2",poolCents:"1",paused:false}}]));
  vi.stubGlobal("fetch",network);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const root=createRoot(document.createElement("div"));
  let plot:ReturnType<typeof useNeuronMarket>["series"]=[];
  function Chart(){plot=useNeuronMarket(true).series;return null;}
  const render=()=>act(async()=>root.render(<><Chart/><Chart/></>));
  try{
    await render();
    expect(plot).toHaveLength(60);
    expect(plot[0].pulse).toBe(41);
    const first=plot[1];
    pulse++;
    await render();
    expect(plot[0]).toBe(first);
    expect(plot.at(-1)?.pulse).toBe(101);
    expect(plot.at(-1)?.pool?.poolCents).toBe("1");
    expect(plot.at(-2)?.pool).toBeUndefined();
    expect(network).toHaveBeenCalledTimes(2);
  }finally{
    await act(async()=>root.unmount());
    localStorage.removeItem(key);
    vi.doUnmock("../src/components/useKaiKlok");
    vi.doUnmock("../src/core/useDeviceOffline");
  }
});

it("advances a cold held sample offline once per Kai pulse without changing checkout",async()=>{
  let pulse=50100;
  vi.doMock("../src/components/useKaiKlok",()=>({useKaiKlok:()=>({visible:true,pulse,readPulseMotion:()=>({pulse})})}));
  vi.doMock("../src/core/useDeviceOffline",()=>({useDeviceOffline:()=>true}));
  const {act}=await import("react"),{createRoot}=await import("react-dom/client");
  const {useNeuronMarket,useDisplayedPulses,knownNeuronPoint}=await import("../src/features/messages/neuron-pulse");
  const key="receiz.neurons.plot.v1",network=vi.fn();
  const held=JSON.stringify([{samplePulse:100,pulse:100,price:7500,cost:"3000",units:"2",
    attempts:1,messages:1,savingsMicrosMs:"86400000000"}]);
  localStorage.setItem(key,held);
  vi.stubGlobal("fetch",network);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const root=createRoot(document.createElement("div"));
  const plots:ReturnType<typeof useDisplayedPulses>[]=[];
  function Panel({id}:{id:number}){
    const market=useNeuronMarket(true);
    plots[id]=useDisplayedPulses(market.series,true,market.pulse);
    return null;
  }
  const render=()=>act(async()=>root.render(<><Panel id={0}/><Panel id={1}/></>));
  try{
    await render();
    expect(plots[0]).toBe(plots[1]);
    const first=plots[0];
    expect(first.at(-1)).toMatchObject({samplePulse:100,pulse:50100,price:9353});
    pulse+=10000;
    await render();
    expect(plots[0]).toBe(plots[1]);
    expect(plots[0]).toHaveLength(2);
    expect(plots[0].at(-1)!.price).toBeGreaterThan(first.at(-1)!.price);
    expect(knownNeuronPoint()).toBeUndefined();
    expect(localStorage.getItem(key)).toBe(held);
    expect(network).not.toHaveBeenCalled();
  }finally{
    await act(async()=>root.unmount());
    localStorage.removeItem(key);
    vi.doUnmock("../src/components/useKaiKlok");
    vi.doUnmock("../src/core/useDeviceOffline");
  }
});

it('retains every archived price between sparse live readings after reconnect',async()=>{
 const {priceTimeline}=await import('../src/features/messages/neuron-days');
 expect(priceTimeline([[1,8000],[3,9100],[5,9900],[7,7500]],[{pulse:3,price:9300},{pulse:6,price:9999}]))
  .toEqual([[1,8000],[3,9300],[5,9900],[6,9999],[7,7500]]);
});

it('keeps both ends and interior prices across a sparse UTC rollover and a cold offline reopen',async()=>{
  vi.useFakeTimers();
  const tomorrow='2026-12-15';
  vi.setSystemTime(new Date(tomorrow));
  localStorage.setItem(key,JSON.stringify({day,rows:[row],prices:[[1,8100],[2,8200],[3,8300],[5,8500]]}));
  const network=vi.fn().mockResolvedValueOnce(Response.json({day:tomorrow,rows:[row],prices:[[2,8250],[4,8400],[6,8600]]}));
  vi.stubGlobal('fetch',network);
  const store=await import('../src/features/messages/neuron-days');
  const expected=[[1,8100],[2,8250],[3,8300],[4,8400],[5,8500],[6,8600]];
  expect((await store.readDays(tomorrow,true)).prices).toEqual(expected);
  vi.resetModules();
  expect((await import('../src/features/messages/neuron-days')).knownDays()?.prices).toEqual(expected);
  expect(network).toHaveBeenCalledOnce();
});
