import { useEffect, useState } from "react";
import type { Opened } from "./model";

type Preview = { html?: string; text?: string; image?: string; paths?: string[]; binary?: boolean };
const plain = /\.(?:txt|md|markdown|jsonl?|ya?ml|xml|svg|toml|log|ini|env|py|rb|sh|m?js|cjs|[jt]sx?|css|sql|rs|c|h|cpp|java|go|tex|diff|patch|license)$/i;
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob: data:; worker-src blob:; style-src 'unsafe-inline' data:; img-src blob: data:; media-src blob: data:; font-src data:; connect-src blob: data:; base-uri 'none'; form-action 'none'"><meta name="referrer" content="no-referrer"><script>try{void navigator.serviceWorker}catch{delete Navigator.prototype.serviceWorker}</script>`;

export function FilePreview({original}: { original: Opened }) {
  const [preview, display] = useState<Preview>();
  const [source, showSource] = useState(false);
  useEffect(() => {
    let live = true, image = "";
    async function inspect(): Promise<Preview> {
      const {payload, type, name} = original;
      const html = /\.html?$/i.test(name) || /^text\/html\b/.test(type);
      if (html) return {html: await payload.text()};
      const header = new Uint8Array(await payload.slice(0,4).arrayBuffer());
      if (header[0] === 80 && header[1] === 75 && header[2] === 3 && header[3] === 4) {
        const { previewArchive } = await import("./native");
        const {paths, thumbnail} = await previewArchive(payload);
        if (live && thumbnail) image = URL.createObjectURL(new Blob([new Uint8Array(thumbnail)],{type:"image/png"}));
        return {paths, image};
      }
      const gzip = header[0] === 31 && header[1] === 139;
      const body = gzip ? await new Response(payload.stream().pipeThrough(new DecompressionStream("gzip"))).blob() : payload;
      const bytes = new Uint8Array(await body.slice(0, 512 * 1024).arrayBuffer());
      if (plain.test(name) || type.startsWith("text/") || !bytes.includes(0)) {
        try {
          const text = new TextDecoder("utf-8",{fatal:true}).decode(bytes,{stream:bytes.length<body.size});
          return {text: text + (body.size > bytes.length ? "\n… Preview limited to 512 KB" : "")};
        } catch { /* Show inspectable bytes when no renderer is available. */ }
      }
      return {binary:true,text:Array.from(bytes.subarray(0,512),b=>b.toString(16).padStart(2,"0")).join(" ")};
    }
    void inspect().then(result => { if(live)display(result); }).catch(()=>{if(live)display({});});
    return () => { live = false; if(image) URL.revokeObjectURL(image); };
  },[original]);
  if (!preview) return <p role="status">Opening preview…</p>;
  if (preview.html !== undefined) return <div className="dv-html">
    <button type="button" onClick={()=>showSource(!source)}>{source ? "Run page" : "View source"}</button>
    {source ? <pre className="dv-code">{preview.html.slice(0,512*1024)}</pre> :
      <iframe sandbox="allow-scripts" referrerPolicy="no-referrer" title={original.name}
        allow="camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'"
        srcDoc={"<!doctype html>"+policy+preview.html}/>}
  </div>;
  if (preview.paths) return <>
    {preview.image && <img className="dv-picture" alt="Embedded preview" src={preview.image}/>}
    <details open={!preview.image}><summary>{preview.paths.length} archive entries</summary>
      <pre className="dv-code">{preview.paths.join("\n")}</pre>
    </details>
  </>;
  if (preview.text !== undefined) return <>
    {preview.binary && <p>Binary preview · First 512 bytes</p>}
    <pre className={/\.(txt|md|markdown)$/i.test(original.name) ? "dv-reading" : "dv-code"}>{preview.text}</pre>
  </>;
  return <p>Preview unavailable for this file format.</p>;
}
