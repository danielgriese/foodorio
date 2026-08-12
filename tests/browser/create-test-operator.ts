import config from "@payload-config";
import { getPayload } from "payload";

const payload = await getPayload({ config });

try {
  const operators = await payload.count({ collection: "users" });
  if (operators.totalDocs === 0) {
    await payload.create({
      collection: "users",
      data: {
        email: "browser-operator@example.test",
        password: "browser-operator-test-password",
      },
    });
  }
} finally {
  await payload.destroy();
}
