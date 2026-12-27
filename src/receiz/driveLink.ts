export function driveMessageBody(brand: "Bankeiz" | "Receiz", share: string) {
  return "Shared with you in " + brand + " Drive\nhttps://" + brand.toLowerCase() + ".com/drive?share=" + share;
}

// Render only a canonical share. Stay in the reading app and use its active identity.
export function driveMessageLink(body: string) {
  const share = body.slice(-36);
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(share)) return null;
  return body === driveMessageBody("Bankeiz", share) || body === driveMessageBody("Receiz", share)
    ? "/drive?share=" + share
    : null;
}
