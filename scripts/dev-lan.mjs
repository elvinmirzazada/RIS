// Starts the dev server over HTTPS for a phone or tablet on the same network.
// The camera barcode scanner only works on https:// (or localhost), and sign-in
// only works from the origin in BETTER_AUTH_URL, so both are set for this run.
import { spawn, spawnSync } from "node:child_process";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = process.env.PORT ?? "3000";

function lanAddress() {
  if (process.env.DEV_LAN_HOST) return process.env.DEV_LAN_HOST;
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) return net.address;
    }
  }
  return null;
}

const host = lanAddress();
if (!host) {
  console.error("No network address found. Connect to Wi-Fi, or set DEV_LAN_HOST to this computer's address.");
  process.exit(1);
}

spawnSync(process.execPath, [path.join(root, "scripts", "copy-zxing-wasm.mjs")], { stdio: "inherit" });

const origin = `https://${host}:${port}`;
console.log(`\nOpen on the phone or tablet:  ${origin}`);
console.log(`On this computer:             https://localhost:${port}`);
console.log("The first visit shows a certificate warning; choose to continue.\n");

const child = spawn(
  path.join(root, "node_modules", ".bin", "next"),
  ["dev", "--experimental-https", "-H", "0.0.0.0", "-p", port],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      DEV_LAN_HOST: host,
      BETTER_AUTH_URL: origin,
      AUTH_TRUSTED_ORIGINS: `https://localhost:${port}`,
    },
  },
);
child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
