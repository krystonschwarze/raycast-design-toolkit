import { Icon } from "../types";

// Parse a Figma URL and extract file ID + node ID
export function parseFigmaUrl(url: string): { fileId: string; nodeId: string } {
  try {
    const urlObj = new URL(url);

    // Extract file ID from path: /design/{fileId}/... or /file/{fileId}/...
    const pathParts = urlObj.pathname.split("/").filter(Boolean);
    const fileIdIndex = pathParts.findIndex((part) => part === "design" || part === "file");

    if (fileIdIndex === -1 || !pathParts[fileIdIndex + 1]) {
      throw new Error("Invalid Figma URL — file ID not found");
    }

    const fileId = pathParts[fileIdIndex + 1];

    // Extract node ID from query param: ?node-id=14234-35608
    const nodeIdParam = urlObj.searchParams.get("node-id");

    if (!nodeIdParam) {
      throw new Error("Invalid Figma URL — node-id parameter missing. Select a frame in Figma and copy the link.");
    }

    // Convert "14234-35608" to "14234:35608" (Figma API format)
    const nodeId = nodeIdParam.replace(/-/g, ":");

    return { fileId, nodeId };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to parse Figma URL: ${error.message}`);
    }
    throw new Error("Invalid Figma URL");
  }
}

// Replace all fill and stroke color attributes with currentColor
export function convertToCurrentColor(svg: string): string {
  return svg
    .replace(/fill=["']#[a-fA-F0-9]{3,8}["']/g, 'fill="currentColor"')
    .replace(/stroke=["']#[a-fA-F0-9]{3,8}["']/g, 'stroke="currentColor"')
    .replace(/fill=["']rgba?\([^)]+\)["']/g, 'fill="currentColor"')
    .replace(/stroke=["']rgba?\([^)]+\)["']/g, 'stroke="currentColor"');
  // fill="none" and stroke="none" are intentionally left untouched
}

// Convert SVG to a base64 data URL for Raycast Grid items
export function svgToDataUrl(svg: string): string {
  const svgWithCurrentColor = convertToCurrentColor(svg);
  const base64 = btoa(unescape(encodeURIComponent(svgWithCurrentColor)));
  return `data:image/svg+xml;base64,${base64}`;
}

export interface IconWithDataUrl extends Icon {
  svgDataUrl: string;
}

export function addDataUrlToIcon(icon: Icon): IconWithDataUrl {
  return {
    ...icon,
    svgDataUrl: svgToDataUrl(icon.svg),
  };
}

export function addDataUrlToIcons(icons: Icon[]): IconWithDataUrl[] {
  return icons.map(addDataUrlToIcon);
}

// Format an icon name for display (kebab-case → Title Case)
export function formatIconName(name: string): string {
  return name.replace(/[-_]/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
}
