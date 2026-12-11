// The strings of each part of the product, in one file per part, merged into
// the dictionary (../dictionaries.ts). Every file exports `en` and `fr`; `fr`
// is typed against `en`, so a missing French string fails the type check.
// Keys are prefixed by their part ("project.", "maint.") so files never clash.

import common from "./common";
import customers from "./customers";
import documents from "./documents";
import elevators from "./elevators";
import field from "./field";
import finance from "./finance";
import forms from "./forms";
import inventory from "./inventory";
import labels from "./labels";
import maintenance from "./maintenance";
import people from "./people";
import portal from "./portal";
import projects from "./projects";
import settings from "./settings";
import site from "./site";
import tasks from "./tasks";

export const MESSAGES_EN = {
  ...common.en,
  ...labels.en,
  ...forms.en,
  ...projects.en,
  ...tasks.en,
  ...maintenance.en,
  ...elevators.en,
  ...customers.en,
  ...people.en,
  ...finance.en,
  ...inventory.en,
  ...settings.en,
  ...field.en,
  ...portal.en,
  ...documents.en,
  ...site.en,
};

export const MESSAGES_FR: Record<keyof typeof MESSAGES_EN, string> = {
  ...common.fr,
  ...labels.fr,
  ...forms.fr,
  ...projects.fr,
  ...tasks.fr,
  ...maintenance.fr,
  ...elevators.fr,
  ...customers.fr,
  ...people.fr,
  ...finance.fr,
  ...inventory.fr,
  ...settings.fr,
  ...field.fr,
  ...portal.fr,
  ...documents.fr,
  ...site.fr,
};
