import { BottomNav } from "../components/BottomNav";
import { routeHash } from "../core/routes";
import { useEffect, useState } from "react";
import { restoreNativeIdentity, type OpenIdentity } from "../receiz/native-identity";
import { nativeFetch } from "../receiz/native-transport";
import { type Host, uuid } from "./model";
import Drive from "./Drive";
export default function BankDrive() {
  const [host, setHost] = useState<Host>(),
    [message, setMessage] = useState("");
  useEffect(() => {
    let live = true,
      identity: OpenIdentity | null = null;
    const params = new URLSearchParams(location.search),
      id = params.get("share") || "";
    async function start() {
      if (!live) return;
      if (params.has("invitation") && uuid.test(id)) {
        if (document.visibilityState !== "visible") {
          document.addEventListener("visibilitychange", begin, { once: true });
          return;
        }
        const r = await fetch("/api/bank/native/email-drive/open?share=" + id, {
          method: "POST",
          cache: "no-store",
          redirect: "error",
        });
        if (!r.ok) throw Error("Use the original invitation to open this shared item.");
        const { uid } = await r.json();
        identity = await (await import("../receiz/pbi-account")).openVerifiedEmailAccount(uid);
        history.replaceState(null, "", "/drive?share=" + id);
      } else identity = await restoreNativeIdentity();
      if (!live) {
        identity?.dispose();
        return;
      }
      if (identity?.drive) {
        const host = await identity.drive();
        if (live) setHost(host);
        return;
      }
      if (!id) throw Error("Open your Bankeiz account to use Drive.");
      const deny = (): never => {
        throw Error("Open your account first.");
      };
      setHost({
        uid: "",
        brand: "Bankeiz",
        owner: deny,
        seal: deny,
        request: (body) =>
          nativeFetch("https://receiz.com/api/drive", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }),
      });
    }
    const begin = () => {
      void start().catch(() => {
        if (live)
          setMessage(
            !id
              ? "Open your Bankeiz account to use Drive."
              : "Open the invited account or use the original email.",
          );
      });
    };
    queueMicrotask(begin);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", begin);
      identity?.dispose();
    };
  }, []);
  if (host)
    return (
      <>
        <Drive key={host.uid} host={host} />
        {host.uid && (
          <BottomNav
            panel={null}
            onNavigate={(panel) => location.assign("/" + routeHash(panel))}
            onDeposit={() => location.assign("/" + routeHash("account", { kind: "deposit" }))}
          />
        )}
      </>
    );
  return (
    <main className="dv" data-brand="Bankeiz">
      <div className="dv-inner">
        <h1>Drive</h1>
        {message && (
          <>
            <p>{message}</p>
            <a href="/">Open Bankeiz</a>
          </>
        )}
      </div>
    </main>
  );
}
