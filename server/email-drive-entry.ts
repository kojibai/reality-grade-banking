import { temporaryPbiSessionCookie } from "./pbi-account-transport.js";
const path = "/api/bank/native/email-drive/";
const name = "__Secure-bankeiz-drive";
const share = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const link = /^[a-zA-Z0-9_-]{1,200}$/;
const privateHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};
const cookie = (value: string, age: number) =>
  name + "=" + value + "; Secure; HttpOnly; SameSite=Strict; Path=" + path + "; Max-Age=" + age;
// Never redeem on GET, email scanning, or prefetch. The normal Receiz verifier
// consumes the sign-in token. Require the exact private recipient before PBI.
export async function emailDriveEntry(req: Request) {
  const url = new URL(req.url),
    id = url.searchParams.get("share") || "";
  const fail = () => Response.json({ ok: false }, { status: 403, headers: privateHeaders });
  if (
    !["https://bankeiz.com", "https://www.bankeiz.com"].includes(url.origin) ||
    !share.test(id) ||
    /prefetch|prerender/i.test((req.headers.get("purpose") || "") + (req.headers.get("sec-purpose") || ""))
  )
    return fail();
  if (req.method === "GET" && url.pathname === path + "start") {
    const token = url.searchParams.get("token") || "";
    if (!link.test(token) || url.searchParams.size !== 2) return fail();
    return new Response(null, {
      status: 303,
      headers: {
        ...privateHeaders,
        Location: "/drive?share=" + id + "&invitation=1",
        "Set-Cookie": cookie(id + "." + token, 300),
      },
    });
  }
  if (
    req.method !== "POST" ||
    url.pathname !== path + "open" ||
    req.headers.get("origin") !== url.origin ||
    url.searchParams.size !== 1
  )
    return fail();
  const cookies = (req.headers.get("cookie") || "")
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.startsWith(name + "="));
  const [scope, token, extra] = cookies[0]?.slice(name.length + 1).split(".") || [];
  if (cookies.length !== 1 || scope !== id || !token || !link.test(token) || extra !== undefined) return fail();
  try {
    const init = {
      credentials: "omit",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(45000)]),
    } as const;
    const sign = await fetch("https://receiz.com/auth/verify?token=" + token + "&next=/account", init);
    await sign.body?.cancel();
    const values = sign.headers.getSetCookie().filter((c) => c.startsWith("receiz_session="));
    if (
      ![302, 303, 307].includes(sign.status) ||
      values.length !== 1 ||
      !values[0].includes("HttpOnly") ||
      !values[0].includes("Secure")
    )
      return fail();
    const session = /^receiz_session=([-_a-zA-Z0-9.]+);/.exec(values[0])?.[1];
    if (!session) return fail();
    const pbi = temporaryPbiSessionCookie(session);
    const response = await fetch("https://receiz.com/api/drive", {
      ...init,
      method: "POST",
      headers: { Cookie: "receiz_session=" + session, "Content-Type": "application/json" },
      body: JSON.stringify({ op: "recipient", share: id }),
    });
    if (!response.ok) return fail();
    const { uid } = await response.json();
    if (!share.test(uid)) return fail();
    const headers = new Headers(privateHeaders);
    headers.append("Set-Cookie", cookie("", 0));
    headers.append("Set-Cookie", pbi);
    return Response.json({ uid }, { headers });
  } catch {
    return fail();
  }
}
