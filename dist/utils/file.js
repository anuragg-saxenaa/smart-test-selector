import { mkdir, writeFile } from "fs/promises";
import { dirname } from "path";
export async function ensureFile(filePath, content) {
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content, "utf-8");
}
