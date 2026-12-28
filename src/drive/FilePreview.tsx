import { connectHtmlCamera } from "./htmlCamera";
import { useCallback, useEffect, useState } from "react";
import type { Opened } from "./model";

type Preview = { text?: string; image?: string; paths?: string[]; binary?: boolean };
const plain = /\.(?:txt|md|markdown|jsonl?|ya?ml|xml|svg|toml|log|ini|env|py|rb|sh|m?js|cjs|[jt]sx?|css|sql|rs|c|h|cpp|java|go|tex|diff|patch|license)$/i;
const permissions = "camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'";

function runPage(frame: HTMLIFrameElement, html: string) {
  const host = frame.ownerDocument.defaultView!;
  let disconnect: (() => void) | undefined;
  function receive(event: MessageEvent) {
    if (event.source !== frame.contentWindow || event.origin !== "null" ||
        event.data !== "drive-html-preview" || event.ports.length !== 1) return;
    dispose();
    event.ports[0].postMessage(html);
    disconnect = connectHtmlCamera(frame, event.ports[0]);
  }
  const dispose = () => host.removeEventListener("message", receive);
  host.addEventListener("message", receive);
  frame.setAttribute("sandbox", "allow-scripts");
  frame.referrerPolicy = "no-referrer";
  frame.allow = permissions;
  frame.src = new URL("/drive-assets/preview.html", location.origin).href;
  return () => { dispose(); disconnect?.(); };
}

function HtmlPreview({html, name}: {html: string; name: string}) {
  const [source, showSource] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const mount = useCallback((frame: HTMLIFrameElement | null) => {
    if (frame) return runPage(frame, html);
  }, [html]);
  function openTab() {
    const tab = window.open("", "_blank");
    setBlocked(!tab);
    if (!tab) return;
    tab.opener = null;
    tab.document.title = name;
    const viewport = tab.document.createElement("meta");
    viewport.name = "viewport";
    viewport.content = "width=device-width, initial-scale=1";
    tab.document.head.append(viewport);
    const frame = tab.document.createElement("iframe");
    frame.title = name;
    tab.document.body.style.cssText = "margin:0;height:100dvh;display:flex;flex-direction:column";
    frame.style.cssText = "width:100%;flex:1;min-height:0;border:0";
    runPage(frame, html);
    tab.document.body.append(frame);
  }
  return <div className="dv-html">
    <div className="dv-html-tools">
      <button type="button" onClick={openTab}>Open in new tab</button>
      <button type="button" onClick={()=>showSource(!source)}>{source ? "Run page" : "View source"}</button>
    </div>
    {blocked && <p role="alert">Allow pop-ups to open this page in a new tab.</p>}
    {source ? <pre className="dv-code">{html.slice(0,512*1024)}</pre> :
      <iframe ref={mount} title={name}/>}
  </div>;
}

export async function textPreview(original: Opened) {
  if (!plain.test(original.name) || /\.(json|csv)$/i.test(original.name)) return;
  const body = original.payload;
  const bytes = new Uint8Array(await body.slice(0, 512 * 1024).arrayBuffer());
  if ((bytes[0] === 31 && bytes[1] === 139) || (bytes[0] === 80 && bytes[1] === 75)) return;
  try {
    const text = new TextDecoder("utf-8", {fatal:true}).decode(bytes, {stream:bytes.length < body.size});
    return text + (bytes.length < body.size ? "\n… Preview limited to 512 KB" : "");
  } catch { return; }
}
export function FilePreview({original, html, text}: { original: Opened; html?: string; text?: string }) {
  const [preview, display] = useState<Preview>();
  useEffect(() => {
    if (html !== undefined || text !== undefined) return;
    let live = true, image = "";
    async function inspect(): Promise<Preview> {
      const {payload, type, name} = original;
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
  },[original, html, text]);
  if (html !== undefined) return <HtmlPreview name={original.name} html={html}/>;
  if (text !== undefined) return <pre className={/\.(txt|md|markdown)$/i.test(original.name) ? "dv-reading" : "dv-code"}>{text}</pre>;
  if (!preview) return <p role="status">Opening preview…</p>;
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
