import { randomUUID } from "node:crypto";
import { mkdir, open, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";

// An existing tab may still be using the previous standalone HTML. Prepare
// all bytes in the same directory and publish them in a single rename.
export async function publishPreview(file, html) {
  await mkdir(dirname(file), { recursive: true });
  const pending = file + "." + randomUUID() + ".tmp";
  const stream = await open(pending, "wx");
  try {
    try {
      await stream.writeFile(html);
    } finally {
      await stream.close();
    }
    await rename(pending, file);
  } catch (error) {
    await unlink(pending).catch(() => {});
    throw error;
  }
}
