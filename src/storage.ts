import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/** Write data under dir with a random name and return that name. */
export async function saveFile(dir: string, data: Buffer, ext: string): Promise<string> {
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  // "wx" fails instead of overwriting, in the unlikely case of a name clash.
  await writeFile(path.join(dir, name), data, { flag: "wx" });
  return name;
}
