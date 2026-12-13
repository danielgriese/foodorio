import "i18next";

import type { resources } from "./resources";

// English is the reference: a key that English lacks is a type error.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: (typeof resources)["en"];
  }
}
