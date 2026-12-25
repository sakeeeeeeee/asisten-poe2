import { inflateSync } from "node:zlib";
import { AppError } from "./errors.ts";

/** The build file in a code from "Generate" in PoB. */
export function decodeBuildCode(code: string): string {
  let xml = "";
  try {
    xml = inflateSync(Buffer.from(code.replace(/\s/g, ""), "base64url")).toString("utf8");
  } catch {
    // The check below reports it.
  }
  if (!xml.includes("<PathOfBuilding2")) throw new AppError("not_a_build_code", "the text is not a build code of PoB for PoE2");
  return xml;
}
