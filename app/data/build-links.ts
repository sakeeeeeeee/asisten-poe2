// Fetches the build behind a link that the player pasted. This is the only place where the app uses the internet, and only
// for the sites that say in public which address is for programs. See docs/superpowers/specs/2026-12-28-impor-ekspor-design.md.
import app from "../../package.json" with { type: "json" };
import { AppError } from "../core/errors.ts";

export type BuildLink = { site: string; url: string };

const SITES = [
  { site: "pobb.in", link: /^(?:https?:\/\/)?(?:www\.)?pobb\.in\/((?:u\/[\w.~-]*\w[\w.~-]*\/)?[\w-]+?)(?:\/raw)?\/?(?:[?#].*)?$/i, url: (id: string) => `https://pobb.in/${id}/raw` },
  { site: "poe2db.tw", link: /^(?:https?:\/\/)?(?:www\.)?poe2db\.tw\/(?:[a-z]{2}\/)?pob\/([\w-]+?)(?:\/raw)?\/?(?:[?#].*)?$/i, url: (id: string) => `https://poe2db.tw/pob/${id}/raw` },
];

export const LINK_SITES = SITES.map(({ site }) => site);

/** Both sites ask programs to say who they are and where to reach them. The owner chose this address. */
const USER_AGENT = `asisten-poe2/${app.version} (contact: https://github.com/sakeeeeeeee/asisten-poe2)`;
const TIMEOUT = 15_000;
const MOST_BYTES = 5_000_000;

/** The address to read, or null when the text is no link. The address is made here: nothing else of the text is used.
 * Fails with `unknown_link` for any other site. */
export function findBuildLink(text: string): BuildLink | null {
  const link = text.trim();
  if (/\s/.test(link) || !/^(?:[a-z][a-z\d+.-]*:\/\/|[\w-]+(?:\.[\w-]+)+\/)/i.test(link)) return null;
  for (const site of SITES) {
    const id = site.link.exec(link)?.[1];
    if (id) return { site: site.site, url: site.url(id) };
  }
  throw new AppError("unknown_link", "this site is not known to allow programs");
}

/** What is at the address, which is a code. */
export async function downloadBuild(url: string, fetch = globalThis.fetch): Promise<string> {
  const response = await fetch(url, { redirect: "error", credentials: "omit", headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT) }).catch(unreachable);
  if (response.status === 404 || response.status === 410) throw new AppError("link_missing", `${response.status} for ${url}`);
  if (!response.ok || !response.body) return unreachable(response.status);
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const part of response.body) {
      size += part.length;
      if (size > MOST_BYTES) break;
      parts.push(part);
    }
  } catch (error) {
    return unreachable(error);
  }
  if (size > MOST_BYTES) throw new AppError("not_a_build_code", "far too long for a build");
  return Buffer.concat(parts).toString("utf8");
}

function unreachable(reason: unknown): never {
  throw new AppError("no_internet", String(reason));
}
