/**
 * All interface texts, imported statically: the JSON files are small, and a
 * static import needs no loader plugin on the server or on the client.
 */
import deCapture from "./locales/de/capture.json";
import deCommon from "./locales/de/common.json";
import deEnums from "./locales/de/enums.json";
import deHome from "./locales/de/home.json";
import deHousehold from "./locales/de/household.json";
import deLibrary from "./locales/de/library.json";
import deNav from "./locales/de/nav.json";
import dePicks from "./locales/de/picks.json";
import dePlan from "./locales/de/plan.json";
import deRecipe from "./locales/de/recipe.json";
import deRecipeForm from "./locales/de/recipeForm.json";
import deServer from "./locales/de/server.json";
import deShortcut from "./locales/de/shortcut.json";
import deWine from "./locales/de/wine.json";
import enCapture from "./locales/en/capture.json";
import enCommon from "./locales/en/common.json";
import enEnums from "./locales/en/enums.json";
import enHome from "./locales/en/home.json";
import enHousehold from "./locales/en/household.json";
import enLibrary from "./locales/en/library.json";
import enNav from "./locales/en/nav.json";
import enPicks from "./locales/en/picks.json";
import enPlan from "./locales/en/plan.json";
import enRecipe from "./locales/en/recipe.json";
import enRecipeForm from "./locales/en/recipeForm.json";
import enServer from "./locales/en/server.json";
import enShortcut from "./locales/en/shortcut.json";
import enWine from "./locales/en/wine.json";

export const resources = {
  en: {
    common: enCommon,
    nav: enNav,
    enums: enEnums,
    home: enHome,
    library: enLibrary,
    recipe: enRecipe,
    recipeForm: enRecipeForm,
    capture: enCapture,
    plan: enPlan,
    picks: enPicks,
    household: enHousehold,
    shortcut: enShortcut,
    wine: enWine,
    server: enServer,
  },
  de: {
    common: deCommon,
    nav: deNav,
    enums: deEnums,
    home: deHome,
    library: deLibrary,
    recipe: deRecipe,
    recipeForm: deRecipeForm,
    capture: deCapture,
    plan: dePlan,
    picks: dePicks,
    household: deHousehold,
    shortcut: deShortcut,
    wine: deWine,
    server: deServer,
  },
} as const;
