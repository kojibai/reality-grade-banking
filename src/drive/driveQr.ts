import { bankMarkPaths } from "../../branding/bank-mark.mjs";
import { shortLinkQr } from "../receiz/payment-qr";

// Render at export time alongside the existing archive work. No link or
// file data leaves the device. The four-module quiet zone stays clear.
export async function driveQr(link: string) {
  const matrix = shortLinkQr(link);
  const n = matrix.length, edge = n + 8, middle = n / 2;
  const side = n <= 37 ? 150 : 188;
  const dots: string[] = [];
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (!dark || (y < 7 && (x < 7 || x >= n - 7)) || (y >= n - 7 && x < 7)) return;
    dots.push(`<rect x="${x}" y="${y}" width="1" height="1" rx=".22"/>`);
  }));
  const paper = "#e9f6fa", ink = "#0a213c";
  const finder = (x: number, y: number) => `<g transform="translate(${x} ${y})">
    <rect width="7" height="7" rx="1.6"/>
    <rect x="1" y="1" width="5" height="5" rx="1" fill="${paper}"/>
    <rect x="2" y="2" width="3" height="3" rx=".75" fill="#095074"/>
  </g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="-5 -5 ${edge+2} ${edge+2}" fill="${ink}">
    <rect x="-4.85" y="-4.85" width="${edge+1.7}" height="${edge+1.7}" rx="5.5" stroke="#87c7d7" stroke-width=".3"/>
    <rect x="-4" y="-4" width="${edge}" height="${edge}" rx="4.7" fill="${paper}"/>
    ${dots.join("")}
    ${finder(0,0)}${finder(n-7,0)}${finder(0,n-7)}
    <g transform="translate(${middle} ${middle})">
      <rect x="-4.5" y="-4.5" width="9" height="9" rx="2.3" fill="${paper}"/>
      <rect x="-3.8" y="-3.8" width="7.6" height="7.6" rx="1.8" fill="#143657"/>
      <svg x="-3" y="-3" width="6" height="6" viewBox="112 112 288 288" fill="#d2fcfa">${bankMarkPaths}</svg>
    </g>
  </svg>`;
  const image = new Image();
  image.src = "data:image/svg+xml;base64," + btoa(svg);
  await image.decode();
  return image;
}
