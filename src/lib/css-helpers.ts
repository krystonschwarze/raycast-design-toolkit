import * as https from "https";
import * as http from "http";
import { CSSVariable } from "../types";

// Helper function to detect categories based on prefix
export const detectCategory = (variableName: string, filterPrefix: string): string => {
  if (!filterPrefix || filterPrefix.trim() === "") {
    return "All";
  }

  const prefix = filterPrefix.trim();

  // Check if the variable name starts with the prefix
  if (variableName.startsWith(prefix)) {
    // Extract the part after the prefix
    const afterPrefix = variableName.substring(prefix.length);

    // Find the first word after the prefix (until the first dash or end)
    const firstWordMatch = afterPrefix.match(/^([a-zA-Z0-9]+)/);
    if (firstWordMatch) {
      const category = firstWordMatch[1];
      return category.charAt(0).toUpperCase() + category.slice(1);
    }
  }

  return "Other";
};

// Helper function to check if a value is a color
export const isColorValue = (value: string): boolean => {
  const trimmedValue = value.trim();

  // Hex colors (#fff, #ffffff)
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmedValue)) return true;

  // RGB/RGBA colors
  if (/^rgba?\(/.test(trimmedValue)) return true;

  // HSL/HSLA colors
  if (/^hsla?\(/.test(trimmedValue)) return true;

  // Named colors (only basic colors)
  const namedColors = [
    "red",
    "green",
    "blue",
    "yellow",
    "orange",
    "purple",
    "pink",
    "brown",
    "black",
    "white",
    "gray",
    "grey",
    "transparent",
    "currentColor",
  ];
  if (namedColors.includes(trimmedValue.toLowerCase())) return true;

  // CSS variables that reference colors (aliases)
  if (/^var\(--/.test(trimmedValue)) return true;

  return false;
};

// Named colors to hex mapping
export const COLOR_MAP: { [key: string]: string } = {
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  yellow: "#ffff00",
  orange: "#ffa500",
  purple: "#800080",
  pink: "#ffc0cb",
  brown: "#a52a2a",
  black: "#000000",
  white: "#ffffff",
  gray: "#808080",
  grey: "#808080",
  transparent: "transparent",
  currentcolor: "currentColor",
};

// Helper function to convert a color to a hex value
export const colorToHex = (value: string, cssVariables?: CSSVariable[]): string => {
  const trimmedValue = value.trim();

  // CSS variable alias (var(--variable-name))
  if (/^var\(--/.test(trimmedValue)) {
    const varMatch = trimmedValue.match(/var\(--([^)]+)\)/);
    if (varMatch && cssVariables) {
      const varName = `--${varMatch[1]}`;
      const referencedVar = cssVariables.find((v) => v.name === varName);
      if (referencedVar) {
        return colorToHex(referencedVar.value, cssVariables);
      }
    }
    return "#000000";
  }

  // Already hex color
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmedValue)) {
    // Convert 3-digit hex to 6-digit
    if (trimmedValue.length === 4) {
      return `#${trimmedValue[1]}${trimmedValue[1]}${trimmedValue[2]}${trimmedValue[2]}${trimmedValue[3]}${trimmedValue[3]}`;
    }
    return trimmedValue.toLowerCase();
  }

  // RGB to hex
  const rgbMatch = trimmedValue.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1]);
    const g = parseInt(rgbMatch[2]);
    const b = parseInt(rgbMatch[3]);
    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
  }

  // HSL to hex
  const hslMatch = trimmedValue.match(/^hsla?\((\d+),\s*(\d+)%,\s*(\d+)%/);
  if (hslMatch) {
    const h = parseInt(hslMatch[1]);
    const s = parseInt(hslMatch[2]);
    const l = parseInt(hslMatch[3]);
    const c = ((1 - Math.abs((2 * l) / 100 - 1)) * s) / 100;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l / 100 - c / 2;
    let r, g, b;

    if (h < 60) {
      [r, g, b] = [c, x, 0];
    } else if (h < 120) {
      [r, g, b] = [x, c, 0];
    } else if (h < 180) {
      [r, g, b] = [0, c, x];
    } else if (h < 240) {
      [r, g, b] = [0, x, c];
    } else if (h < 300) {
      [r, g, b] = [x, 0, c];
    } else {
      [r, g, b] = [c, 0, x];
    }

    r = Math.round((r + m) * 255);
    g = Math.round((g + m) * 255);
    b = Math.round((b + m) * 255);

    return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
  }

  // Named colors
  return COLOR_MAP[trimmedValue.toLowerCase()] || "#000000";
};

// Helper function to load URLs
export const fetchUrl = (url: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    try {
      const urlObj = new URL(url);
      const isHttps = urlObj.protocol === "https:";
      const client = isHttps ? https : http;

      const options: https.RequestOptions | http.RequestOptions = {
        hostname: urlObj.hostname,
        port: urlObj.port || (isHttps ? 443 : 80),
        path: urlObj.pathname + urlObj.search,
        method: "GET",
        headers: {
          "User-Agent": "CSS Variables Searcher/1.0",
          Accept: "text/css,text/plain,*/*",
        },
      };

      // For HTTPS, add SSL options
      if (isHttps) {
        (options as https.RequestOptions).rejectUnauthorized = true;
      }

      const req = client.request(options, (res) => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          let data = "";
          res.on("data", (chunk) => {
            data += chunk;
          });
          res.on("end", () => {
            if (data.length === 0) {
              reject(new Error("Empty response from server"));
            } else {
              resolve(data);
            }
          });
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage || "Unknown error"}`));
        }
      });

      req.on("error", (err) => {
        const errorMsg = err instanceof Error ? err.message : String(err);
        reject(new Error(`Network error: ${errorMsg}`));
      });

      req.setTimeout(15000, () => {
        req.destroy();
        reject(new Error("Request timeout after 15 seconds"));
      });

      req.end();
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      reject(new Error(`Invalid URL or connection error: ${errorMsg}`));
    }
  });
};

// Parse CSS content and extract variables
export const parseCSSVariables = (cssContent: string, filterPrefix: string): CSSVariable[] => {
  const variables: CSSVariable[] = [];

  const cssRegex = /(?:(--[a-zA-Z0-9-]+)\s*:\s*([^;]+);?)/g;
  let match;

  while ((match = cssRegex.exec(cssContent)) !== null) {
    const name = match[1].trim();
    const value = match[2].trim();
    const category = detectCategory(name, filterPrefix);
    variables.push({ name, value, category });
  }

  return variables;
};

// Advanced search function with multiple search terms
export const advancedSearch = (variables: CSSVariable[], searchQuery: string): CSSVariable[] => {
  if (!searchQuery || searchQuery.trim() === "") {
    return variables;
  }

  const searchTerms = searchQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);

  return variables.filter((variable) => {
    const searchableText = `${variable.name} ${variable.value}`.toLowerCase();
    return searchTerms.every((term) => searchableText.includes(term));
  });
};

// Remove duplicates based on variable names
export const removeDuplicates = (variables: CSSVariable[]): CSSVariable[] => {
  const seen = new Set<string>();
  return variables.filter((variable) => {
    if (seen.has(variable.name)) {
      return false;
    }
    seen.add(variable.name);
    return true;
  });
};

// Group variables by categories for sections
export const groupVariablesByCategory = (variables: CSSVariable[]): { [category: string]: CSSVariable[] } => {
  const grouped: { [category: string]: CSSVariable[] } = {};

  variables.forEach((variable) => {
    const category = variable.category || "Other";
    if (!grouped[category]) {
      grouped[category] = [];
    }
    grouped[category].push(variable);
  });

  return grouped;
};

// Function to extract available categories
export const getAvailableCategories = (variables: CSSVariable[]): string[] => {
  const categories = new Set<string>();
  categories.add("All");
  variables.forEach((variable) => {
    if (variable.category && variable.category !== "All") {
      categories.add(variable.category);
    }
  });
  return Array.from(categories).sort();
};

// Function to filter variables by category
export const filterVariablesByCategory = (variables: CSSVariable[], category: string): CSSVariable[] => {
  if (category === "All") {
    return variables;
  }
  return variables.filter((variable) => variable.category === category);
};
