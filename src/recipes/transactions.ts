import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from "payload";

const TRANSACTION_ATTEMPTS = 6;
const recipeLifecycleQueues = new Map<number, Promise<void>>();

function isBusyTransaction(error: unknown): boolean {
  return error instanceof Error && error.message.includes("SQLITE_BUSY");
}

export async function initRecipeLifecycleTransaction(
  req: PayloadRequest,
): Promise<boolean> {
  for (let attempt = 0; attempt < TRANSACTION_ATTEMPTS; attempt += 1) {
    try {
      return await initTransaction(req);
    } catch (error) {
      delete req.transactionID;

      if (!isBusyTransaction(error) || attempt === TRANSACTION_ATTEMPTS - 1) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)));
    }
  }

  throw new Error("Could not begin Recipe lifecycle transaction.");
}

export async function withRecipeLifecycleTransaction<Result>(
  req: PayloadRequest,
  recipeId: number,
  operation: () => Promise<Result>,
): Promise<Result> {
  const previous = recipeLifecycleQueues.get(recipeId) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queued = previous.then(() => current);

  recipeLifecycleQueues.set(recipeId, queued);
  await previous;

  try {
    const ownsTransaction = await initRecipeLifecycleTransaction(req);

    try {
      const result = await operation();

      if (ownsTransaction) {
        await commitTransaction(req);
      }

      return result;
    } catch (error) {
      await killTransaction(req);
      throw error;
    }
  } finally {
    release();
    if (recipeLifecycleQueues.get(recipeId) === queued) {
      recipeLifecycleQueues.delete(recipeId);
    }
  }
}
