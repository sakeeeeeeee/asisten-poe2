import { deflateSync, inflateSync } from "node:zlib";
import { AppError } from "./errors.ts";

/** Far more than any build. A code of a few letters could otherwise fill the memory. */
const MOST_BYTES = 20_000_000;

/** The code of a build, as "Generate" in PoB makes it. */
export const encodeBuildCode = (xml: string): string => deflateSync(xml, { level: 9 }).toString("base64url");

/** The build file in a code from "Generate" in PoB. */
export function decodeBuildCode(code: string): string {
  let xml = "";
  try {
    xml = inflateSync(Buffer.from(code.replace(/\s/g, ""), "base64url"), { maxOutputLength: MOST_BYTES }).toString("utf8");
  } catch {
    // The check below reports it.
  }
  return checkBuild(xml);
}

/** The build file in what the player pasted or opened: a code, or the build file itself. */
export function readBuildText(text: string): string {
  const plain = text.replace(/^\uFEFF/, "");
  return plain.trimStart().startsWith("<") ? checkBuild(plain) : decodeBuildCode(plain);
}

function checkBuild(xml: string): string {
  if (xml.includes("<PathOfBuilding2")) return xml;
  if (xml.includes("<PathOfBuilding>")) throw new AppError("poe1_build", "a build of the first game");
  throw new AppError("not_a_build_code", "the text is not a build of PoB for PoE2");
}
