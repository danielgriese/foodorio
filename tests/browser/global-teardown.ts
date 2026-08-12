import { unlink } from "node:fs/promises";
import path from "node:path";

export default async function globalTeardown() {
  const databasePath = path.resolve("foodorio-browser-test.db");

  await Promise.all(
    [databasePath, `${databasePath}-shm`, `${databasePath}-wal`].map((file) =>
      unlink(file).catch(() => undefined),
    ),
  );
}
