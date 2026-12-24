import { parseIsoDate } from "./date-utils";

const OBJECT_ID = /^[a-f\d]{24}$/i;

function isObjectId(value: string | undefined): value is string {
  return value !== undefined && OBJECT_ID.test(value);
}

function isIsoDate(value: string | undefined): value is string {
  return value !== undefined && parseIsoDate(value) !== null;
}

function parsePage(value: string | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export { isObjectId, isIsoDate, parsePage };
