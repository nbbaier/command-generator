// Transform operation handler using Handlebars

import Handlebars from "handlebars";
import { TransformConfig } from "../../../types/command-spec";

// Create a dedicated Handlebars instance and register custom helpers
const hbs = Handlebars.create();

// Comparison helpers
hbs.registerHelper("eq", (a, b) => a === b);
hbs.registerHelper("neq", (a, b) => a !== b);
hbs.registerHelper("gt", (a, b) => a > b);
hbs.registerHelper("gte", (a, b) => a >= b);
hbs.registerHelper("lt", (a, b) => a < b);
hbs.registerHelper("lte", (a, b) => a <= b);

// Logical helpers
hbs.registerHelper("and", (a, b) => a && b);
hbs.registerHelper("or", (a, b) => a || b);
hbs.registerHelper("not", (a) => !a);

// Math helpers
hbs.registerHelper("add", (a, b) => Number(a) + Number(b));
hbs.registerHelper("subtract", (a, b) => Number(a) - Number(b));
hbs.registerHelper("multiply", (a, b) => Number(a) * Number(b));
hbs.registerHelper("divide", (a, b) => (Number(b) !== 0 ? Number(a) / Number(b) : 0));
hbs.registerHelper("mod", (a, b) => Number(a) % Number(b));
hbs.registerHelper("round", (a) => Math.round(Number(a)));
hbs.registerHelper("floor", (a) => Math.floor(Number(a)));
hbs.registerHelper("ceil", (a) => Math.ceil(Number(a)));
hbs.registerHelper("abs", (a) => Math.abs(Number(a)));

// String helpers
hbs.registerHelper("lowercase", (str) => (typeof str === "string" ? str.toLowerCase() : str));
hbs.registerHelper("uppercase", (str) => (typeof str === "string" ? str.toUpperCase() : str));
hbs.registerHelper("capitalize", (str) =>
  typeof str === "string" ? str.charAt(0).toUpperCase() + str.slice(1) : str
);
hbs.registerHelper("trim", (str) => (typeof str === "string" ? str.trim() : str));
hbs.registerHelper("truncate", (str, len) =>
  typeof str === "string" && str.length > len ? str.substring(0, len) + "..." : str
);
hbs.registerHelper("replace", (str, find, replace) =>
  typeof str === "string" ? str.replace(new RegExp(find, "g"), replace) : str
);
hbs.registerHelper("split", (str, delimiter) => (typeof str === "string" ? str.split(delimiter) : []));
hbs.registerHelper("join", (arr, delimiter) => (Array.isArray(arr) ? arr.join(delimiter) : arr));
hbs.registerHelper("substring", (str, start, end) =>
  typeof str === "string" ? str.substring(start, end) : str
);
hbs.registerHelper("length", (val) => (Array.isArray(val) ? val.length : typeof val === "string" ? val.length : 0));
hbs.registerHelper("includes", (str, search) =>
  typeof str === "string" ? str.includes(search) : Array.isArray(str) ? str.includes(search) : false
);

// Date helpers
hbs.registerHelper("now", () => new Date().toISOString());
hbs.registerHelper("dateFormat", (dateStr, format) => {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;

  const pad = (n: number) => n.toString().padStart(2, "0");
  const replacements: Record<string, string> = {
    YYYY: date.getFullYear().toString(),
    MM: pad(date.getMonth() + 1),
    DD: pad(date.getDate()),
    HH: pad(date.getHours()),
    mm: pad(date.getMinutes()),
    ss: pad(date.getSeconds()),
  };

  let result = format;
  for (const [key, value] of Object.entries(replacements)) {
    result = result.replace(key, value);
  }
  return result;
});
hbs.registerHelper("relativeTime", (dateStr) => {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;

  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString();
});

// Array helpers
hbs.registerHelper("first", (arr) => (Array.isArray(arr) && arr.length > 0 ? arr[0] : null));
hbs.registerHelper("last", (arr) => (Array.isArray(arr) && arr.length > 0 ? arr[arr.length - 1] : null));
hbs.registerHelper("slice", (arr, start, end) => (Array.isArray(arr) ? arr.slice(start, end) : arr));
hbs.registerHelper("reverse", (arr) => (Array.isArray(arr) ? [...arr].reverse() : arr));
hbs.registerHelper("sort", (arr) => (Array.isArray(arr) ? [...arr].sort() : arr));
hbs.registerHelper("at", (arr, index) => (Array.isArray(arr) ? arr[index] : undefined));

// JSON helpers
hbs.registerHelper("json", (obj) => JSON.stringify(obj, null, 2));
hbs.registerHelper("jsonParse", (str) => {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
});

// Conditional helpers
hbs.registerHelper("default", (val, defaultVal) => val ?? defaultVal);
hbs.registerHelper("coalesce", (...args) => {
  for (let i = 0; i < args.length - 1; i++) {
    if (args[i] != null) return args[i];
  }
  return null;
});

export async function executeTransform(config: TransformConfig): Promise<string> {
  const template = hbs.compile(config.template);
  return template(config.data);
}
