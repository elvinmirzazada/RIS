import sharp from "sharp";

const COLOURS: Record<string, string> = {
  charcoal: "#3b3f46",
  camel: "#b98b52",
  navy: "#1f2d4d",
  cream: "#efe6d0",
  yellow: "#e6b800",
  black: "#1c1c1e",
  indigo: "#2e3f6e",
  white: "#f4f4f2",
  forest: "#2f5d3a",
  sand: "#d6c29a",
  terracotta: "#c0583a",
  grey: "#8a8d93",
  olive: "#6b6b34",
  khaki: "#a89a6a",
  orange: "#e0661c",
  blue: "#3a6ea5",
  oat: "#d9cdb4",
};

const SHAPES = {
  top: "M300 140 L380 110 Q400 150 440 150 Q480 150 500 110 L580 140 L690 300 L610 350 L570 300 L570 860 L230 860 L230 300 L190 350 L110 300 Z",
  coat: "M300 120 L380 90 Q400 140 440 140 Q480 140 500 90 L580 120 L700 330 L620 380 L590 330 L600 930 L200 930 L210 330 L180 380 L100 330 Z",
  trousers: "M230 120 L570 120 L610 900 L450 900 L400 380 L350 900 L190 900 Z",
  dress: "M330 100 L370 100 Q400 160 430 100 L470 100 L520 330 L610 900 L190 900 L280 330 Z",
} as const;

type Shape = keyof typeof SHAPES;

function shapeFor(title: string): Shape {
  const t = title.toLowerCase();
  if (/dress|skirt/.test(t)) return "dress";
  if (/jeans|trouser|pants/.test(t)) return "trousers";
  if (/coat|parka|jacket|vest/.test(t)) return "coat";
  return "top";
}

const hexFor = (colour: string | null) => COLOURS[(colour ?? "").toLowerCase()] ?? "#7a7f87";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function isDark(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum < 110;
}

export async function catalogImage(title: string, colour: string | null): Promise<Buffer> {
  const hex = hexFor(colour);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
<rect width="800" height="1000" fill="#eef0f3"/>
<g transform="translate(0 20)"><path d="${SHAPES[shapeFor(title)]}" fill="${hex}" stroke="${isDark(hex) ? "#00000055" : "#00000033"}" stroke-width="4"/></g>
<text x="400" y="960" font-family="Helvetica, Arial, sans-serif" font-size="38" text-anchor="middle" fill="#2a2d33">${esc(title)}${colour ? ` - ${esc(colour)}` : ""}</text>
</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 70 }).toBuffer();
}

const SHOT_TINTS: Record<string, string> = {
  tag_label: "#fff3cd",
  front: "#d9ecff",
  back: "#e3f5e1",
  flaw: "#ffdcd6",
};

const SHOT_TITLES: Record<string, string> = {
  tag_label: "TAG AND LABEL",
  front: "FRONT",
  back: "BACK",
  flaw: "FLAW CLOSE-UP",
};

export async function inspectionImage(input: {
  shot: string;
  sku: string;
  title: string;
  colour: string | null;
  flaw?: string;
}): Promise<Buffer> {
  const tint = SHOT_TINTS[input.shot] ?? "#eeeeee";
  const hex = hexFor(input.colour);
  const scale = input.shot === "flaw" ? 0.8 : input.shot === "tag_label" ? 0.45 : 0.7;
  const flawMark =
    input.shot === "flaw"
      ? `<circle cx="780" cy="470" r="110" fill="none" stroke="#c0392b" stroke-width="10"/><circle cx="780" cy="470" r="55" fill="#00000030"/>`
      : "";
  const tagCard =
    input.shot === "tag_label"
      ? `<g transform="translate(700 300) rotate(-8)"><rect width="260" height="330" rx="14" fill="#fff" stroke="#444" stroke-width="4"/><circle cx="130" cy="40" r="14" fill="#bbb"/><text x="130" y="130" font-family="Helvetica, Arial, sans-serif" font-size="30" text-anchor="middle" fill="#222">${esc(input.sku)}</text><text x="130" y="190" font-family="Helvetica, Arial, sans-serif" font-size="24" text-anchor="middle" fill="#555">care / size label</text></g>`
      : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
<rect width="1200" height="900" fill="${tint}"/>
<g transform="translate(${input.shot === "flaw" ? 450 : input.shot === "tag_label" ? 560 : 520} 20) scale(${scale})"><path d="${SHAPES[shapeFor(input.title)]}" fill="${hex}" stroke="#00000055" stroke-width="5"/></g>
${flawMark}${tagCard}
<text x="190" y="130" font-family="Helvetica, Arial, sans-serif" font-size="56" font-weight="bold" fill="#1f2933">${SHOT_TITLES[input.shot] ?? esc(input.shot)}</text>
<text x="190" y="200" font-family="Helvetica, Arial, sans-serif" font-size="38" fill="#323f4b">${esc(input.sku)}</text>
<text x="190" y="250" font-family="Helvetica, Arial, sans-serif" font-size="28" fill="#52606d">${esc(input.title)}${input.colour ? ` - ${esc(input.colour)}` : ""}</text>
${input.flaw ? `<text x="190" y="780" font-family="Helvetica, Arial, sans-serif" font-size="50" font-weight="bold" fill="#b42318">Flaw: ${esc(input.flaw)}</text>` : ""}
<text x="190" y="850" font-family="Helvetica, Arial, sans-serif" font-size="24" fill="#7b8794">Demo photo, generated locally</text>
</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
}
