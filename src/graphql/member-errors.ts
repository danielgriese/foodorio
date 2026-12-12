import { APIError } from "payload";

type Resolver = (...args: never[]) => unknown;

/**
 * Product operations throw plain Errors with member-readable messages.
 * Payload hides the message of any error without a status ("Something went
 * wrong."), so these are re-thrown as 400 errors that keep their message.
 */
export function withMemberErrors<Fields extends Record<string, { resolve: Resolver }>>(
  fields: Fields,
): Fields {
  return Object.fromEntries(
    Object.entries(fields).map(([name, field]) => [
      name,
      {
        ...field,
        resolve: async (...args: never[]) => {
          try {
            return await field.resolve(...args);
          } catch (error) {
            if (error instanceof Error && !("status" in error)) {
              throw new APIError(error.message, 400, undefined, true);
            }
            throw error;
          }
        },
      },
    ]),
  ) as Fields;
}
