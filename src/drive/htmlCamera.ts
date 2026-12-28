// Only the trusted Drive window can request a device. Give the sandbox video
// frames over a private port, never the device track, credentials or device IDs.
export function connectHtmlCamera(frame: HTMLIFrameElement, port: MessagePort) {
  const doc = frame.ownerDocument;
  const host = doc.defaultView!;
  let release: (() => void) | undefined;
  const stop = () => release?.();
  const visibility = () => { if (doc.hidden) stop(); };

  port.onmessage = async ({data, ports}) => {
    const [reply] = ports;
    if (!reply) return;
    if (release || doc.hidden || !frame.isConnected || !host.navigator.userActivation?.isActive ||
        (data !== "environment" && data !== "user") ||
        !host.confirm(`Allow “${frame.title}” to see live camera video for this session? Only allow files you trust. The microphone stays off.`)) {
      reply.postMessage("NotAllowedError");
      reply.close();
      return;
    }

    if (!host.navigator.mediaDevices?.getUserMedia || !host.createImageBitmap) {
      reply.postMessage("NotSupportedError");
      reply.close();
      return;
    }
    const video = doc.createElement("video");
    video.muted = true;
    video.playsInline = true;
    const button = doc.createElement("button");
    button.type = "button";
    button.textContent = "Stop camera";
    button.style.cssText = "display:block;margin:4px auto;padding:8px 16px;border:0;border-radius:24px;background:#a21d32;color:white;font:600 14px system-ui;cursor:pointer";
    const finish = (reason = "AbortError") => {
      if (release !== cancel) return;
      release = undefined;
      for (const track of (video.srcObject as MediaStream | null)?.getTracks() ?? []) track.stop();
      video.srcObject = null;
      button.remove();
      reply.postMessage(reason);
      reply.close();
    };
    const cancel = () => finish();
    release = cancel;
    button.onclick = cancel;
    frame.before(button);

    // The receiver acknowledges each draw. Never queue stale frames.
    let pending = false;
    function next() {
      if (release !== cancel || pending) return;
      pending = true;
      video.requestVideoFrameCallback(async () => {
        if (release !== cancel) return;
        try {
          const bitmap = await host.createImageBitmap(video);
          if (release !== cancel) return bitmap.close();
          reply.postMessage(bitmap, [bitmap]);
          pending = false;
        } catch { finish("NotReadableError"); }
      });
    }
    reply.onmessage = ({data}) => data === "drawn" ? next() : cancel();
    try {
      if (!video.requestVideoFrameCallback) return finish("NotSupportedError");
      const stream = await host.navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: {ideal: data}, width: {ideal:1920}, height: {ideal:1080}, frameRate: {ideal:30,max:30} },
      });
      if (release !== cancel || doc.hidden || !frame.isConnected) {
        stream.getTracks().forEach(track => track.stop());
        return cancel();
      }
      video.srcObject = stream;
      stream.getVideoTracks()[0].addEventListener("ended", cancel, {once:true});
      await video.play();
      next();
    } catch (error) {
      finish(error instanceof Error ? error.name : "NotAllowedError");
    }
  };
  doc.addEventListener("visibilitychange", visibility);
  host.addEventListener("pagehide", stop);
  frame.addEventListener("load", stop);
  return () => {
    stop();
    port.close();
    doc.removeEventListener("visibilitychange", visibility);
    host.removeEventListener("pagehide", stop);
    frame.removeEventListener("load", stop);
  };
}
