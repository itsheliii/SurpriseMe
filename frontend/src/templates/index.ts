// One place to get a template by the surprise's eventType: getTemplate(surprise.eventType)

import type { EventType } from "@surpriseme/shared";
import { anniversary } from "./anniversary";
import { birthday } from "./birthday";
import { farewell } from "./farewell";
import { getWellSoon } from "./get-well-soon";
import { goodLuck } from "./good-luck";
import { graduation } from "./graduation";
import { justBecause } from "./just-because";
import { newBaby } from "./new-baby";
import { sorry } from "./sorry";
import { thankYou } from "./thank-you";
import { wedding } from "./wedding";
import type { EventTemplate } from "./types";

export type { EventTemplate } from "./types";

const templates: Record<EventType, EventTemplate> = {
  birthday: birthday,
  anniversary: anniversary,
  wedding: wedding,
  graduation: graduation,
  "thank-you": thankYou,
  "just-because": justBecause,
  "get-well-soon": getWellSoon,
  "new-baby": newBaby,
  farewell: farewell,
  sorry: sorry,
  "good-luck": goodLuck,
};

export function getTemplate(eventType: EventType): EventTemplate {
  return templates[eventType];
}

export const ALL_TEMPLATES = Object.values(templates);
