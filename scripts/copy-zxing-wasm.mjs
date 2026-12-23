import { copyFileSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";

const detector = realpathSync(join("node_modules", "barcode-detector"));
const source = join(dirname(detector), "zxing-wasm", "dist", "reader", "zxing_reader.wasm");
const target = join("public", "vendor", "zxing_reader.wasm");

mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
