// Read one pair of WebGPU timestamps per browser runtime. A sample is an
// elapsed-time operand only. No timestamp ever establishes an absolute pulse.
async function observe() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter?.features.has("timestamp-query")) return;
  const device = await adapter.requestDevice({ requiredFeatures: ["timestamp-query"] });
  try {
    device.pushErrorScope("validation");
    const querySet = device.createQuerySet({ type: "timestamp", count: 2 });
    const buffer = usage => device.createBuffer({ size: 16, usage });
    const resolved = buffer(GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC);
    const result = buffer(GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
    // Submit a real, small workload. Some drivers omit empty passes entirely.
    const shaderModule = device.createShaderModule({ code:
      "@group(0) @binding(0) var<storage,read_write> out:array<u32>; " +
      "@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3<u32>) { out[id.x] = id.x; }" });
    const pipeline = await device.createComputePipelineAsync({ layout: "auto", compute: { module: shaderModule, entryPoint: "main" } });
    const target = device.createBuffer({ size: 256, usage: GPUBufferUsage.STORAGE });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: target } }] });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass({
      timestampWrites: { querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 },
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.resolveQuerySet(querySet, 0, 2, resolved, 0);
    encoder.copyBufferToBuffer(resolved, 0, result, 0, 16);
    const now = performance.now.bind(performance);
    const before = now();
    device.queue.submit([encoder.finish()]);
    await result.mapAsync(GPUMapMode.READ);
    const after = now();
    const [first, last] = new BigUint64Array(result.getMappedRange());
    result.unmap();
    if (await device.popErrorScope() || !first || !last || last < first || after < before) return;
    // Use the same page-relative counter between captures. No repeated GPU
    // submissions, epoch reads, background timers or accumulated rounded ticks.
    return () => {
      const elapsed = Math.round((now() - after) * 1e6);
      if (Number.isSafeInteger(elapsed) && elapsed >= 0) return last + BigInt(elapsed);
    };
  } finally {
    device.destroy();
  }
}

/** @type {Promise<(() => bigint | undefined) | undefined> | undefined} */
let observation;
export function browserTick() {
  if (typeof window === "undefined") return;
  return observation ??= observe().catch(() => undefined);
}
