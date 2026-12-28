// Public ESM entry; the exact same portable runtime is consumed by VS Code.
import engine from "./railway-engine.cjs";
export const {defineRailway,parseRailway,MAX_SOURCE}=engine;
