/* eslint-disable @typescript-eslint/no-explicit-any */
import { FigmaConfig, Icon, LoadingProgress } from "../types";

export class FigmaService {
  private apiKey: string;
  private fileId: string;

  constructor(config: FigmaConfig) {
    this.apiKey = config.apiKey;
    this.fileId = config.fileId;
  }

  async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`https://api.figma.com/v1/files/${this.fileId}?depth=1`, {
        headers: { "X-Figma-Token": this.apiKey },
      });
      return response.ok;
    } catch (error) {
      console.error("[Figma] Connection error:", error);
      return false;
    }
  }

  // Load icons from a frame by name using progressive depth search
  async loadIconsFromFrameByName(frameName: string, onProgress?: (progress: LoadingProgress) => void): Promise<Icon[]> {
    try {
      onProgress?.({ current: 10, total: 100, step: "connecting" });

      let targetFrame: any = null;

      // Progressive depth search — increase depth until frame is found
      for (let currentDepth = 3; currentDepth <= 10; currentDepth++) {
        try {
          const fileResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}?depth=${currentDepth}`, {
            headers: { "X-Figma-Token": this.apiKey },
          });

          if (!fileResponse.ok) {
            throw new Error(`Could not connect to Figma. Check your API key and file ID.`);
          }

          const fileData = (await fileResponse.json()) as any;

          targetFrame = this.findFrameByName(fileData.document, frameName);

          if (targetFrame) {
            break;
          }
        } catch (err) {
          console.error("[Figma] Loading error:", err);
          throw err;
        }
      }

      if (!targetFrame) {
        throw new Error(`Frame "${frameName}" not found. Check the frame name in Figma.`);
      }

      console.log(`[Figma] Frame "${frameName}" found`);

      // Load the complete frame via Nodes API
      onProgress?.({ current: 20, total: 100, step: "fetching" });

      const frameId = targetFrame.id;
      const nodeResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}/nodes?ids=${frameId}`, {
        headers: { "X-Figma-Token": this.apiKey },
      });

      if (!nodeResponse.ok) {
        throw new Error(`Could not load frame details. Check your permissions.`);
      }

      const nodeData = (await nodeResponse.json()) as any;
      const completeFrame = nodeData.nodes[frameId]?.document;

      if (!completeFrame) {
        throw new Error(`Could not load frame details.`);
      }

      targetFrame = completeFrame;

      // Extract icon nodes
      onProgress?.({ current: 30, total: 100, step: "fetching" });

      const iconNodes = this.extractIconNodes(targetFrame);

      if (iconNodes.length === 0) {
        throw new Error(
          `No icons found in frame "${targetFrame.name}". Make sure the frame contains Components or Instances.`,
        );
      }

      // Fetch SVG URLs in batches of 50
      onProgress?.({ current: 50, total: 100, step: "fetching" });

      const BATCH_SIZE = 50;
      const icons: Icon[] = [];
      const allSvgUrls: Record<string, string> = {};

      for (let i = 0; i < iconNodes.length; i += BATCH_SIZE) {
        const batch = iconNodes.slice(i, i + BATCH_SIZE);
        const batchIds = batch.map((node) => node.id);

        // Pause between batches to avoid rate limits
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }

        const svgResponse = await fetch(
          `https://api.figma.com/v1/images/${this.fileId}?ids=${batchIds.join(",")}&format=svg`,
          { headers: { "X-Figma-Token": this.apiKey } },
        );

        if (!svgResponse.ok) {
          if (svgResponse.status === 429) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            i -= BATCH_SIZE;
            continue;
          }
          throw new Error(`Failed to export icons. Please try again.`);
        }

        const svgData = (await svgResponse.json()) as any;
        Object.assign(allSvgUrls, svgData.images);
      }

      // Load component metadata (for descriptions)
      onProgress?.({ current: 55, total: 100, step: "fetching" });

      const componentDescriptions: Record<string, string> = {};
      try {
        const componentsResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}/components`, {
          headers: { "X-Figma-Token": this.apiKey },
        });

        if (componentsResponse.ok) {
          const componentsData = (await componentsResponse.json()) as {
            meta?: { components?: Array<{ node_id: string; description?: string }> };
          };
          if (componentsData.meta?.components) {
            componentsData.meta.components.forEach((comp) => {
              if (comp.description) {
                componentDescriptions[comp.node_id] = comp.description;
              }
            });
          }
        }
      } catch {
        // Descriptions are optional — silent fail
      }

      // Download SVG content
      onProgress?.({ current: 60, total: 100, step: "processing" });

      for (let i = 0; i < iconNodes.length; i++) {
        const node = iconNodes[i];
        const svgUrl = allSvgUrls[node.id];

        if (!svgUrl) {
          continue;
        }

        onProgress?.({
          current: 60 + Math.round((i / iconNodes.length) * 35),
          total: 100,
          currentIcon: node.name,
          step: "processing",
        });

        try {
          const svgContentResponse = await fetch(svgUrl);
          const svgContent = await svgContentResponse.text();

          let description = node.description;

          if (node.type === "COMPONENT" && componentDescriptions[node.id]) {
            description = componentDescriptions[node.id];
          } else if (node.type === "INSTANCE" && node.componentId && componentDescriptions[node.componentId]) {
            description = componentDescriptions[node.componentId];
          }

          icons.push({
            id: node.id,
            name: node.name,
            svg: svgContent,
            width: node.absoluteBoundingBox?.width || 24,
            height: node.absoluteBoundingBox?.height || 24,
            description: description,
          });
        } catch {
          // Silent fail for individual icons
        }
      }

      onProgress?.({ current: 100, total: 100, step: "complete" });

      console.log(`[Figma] ${icons.length} icons loaded successfully`);
      return icons;
    } catch (error) {
      console.error("[Figma] Error:", error);
      throw error;
    }
  }

  // Load icons from a frame (by name or node ID) — deprecated, fallback only
  async loadIconsFromFrame(
    frameName: string,
    nodeId?: string,
    onProgress?: (progress: LoadingProgress) => void,
  ): Promise<Icon[]> {
    try {
      let frameId: string | undefined;
      let targetFrame: any;

      if (nodeId) {
        console.log("[Figma] Using direct node ID:", nodeId);
        onProgress?.({ current: 10, total: 100, step: "connecting" });

        const nodeResponse = await fetch(
          `https://api.figma.com/v1/files/${this.fileId}/nodes?ids=${encodeURIComponent(nodeId)}`,
          { headers: { "X-Figma-Token": this.apiKey } },
        );

        if (!nodeResponse.ok) {
          throw new Error(`Figma API Error: ${nodeResponse.status} — node ID may be invalid`);
        }

        const nodeData = (await nodeResponse.json()) as any;

        targetFrame = nodeData.nodes?.[nodeId]?.document;
        if (!targetFrame) {
          throw new Error(
            `Node with ID "${nodeId}" not found. Check the node ID in the Figma URL (node-id=XXXX-XXXX → use XXXX:XXXX).`,
          );
        }

        frameId = nodeId;
      } else {
        onProgress?.({ current: 0, total: 100, step: "connecting" });

        let foundAtDepth: number | null = null;
        let foundNode: any = null;

        for (let currentDepth = 3; currentDepth <= 10; currentDepth++) {
          try {
            const fileResponse = await fetch(`https://api.figma.com/v1/files/${this.fileId}?depth=${currentDepth}`, {
              headers: { "X-Figma-Token": this.apiKey },
            });

            if (!fileResponse.ok) {
              throw new Error(`Figma API Error: ${fileResponse.status}`);
            }

            const fileData = (await fileResponse.json()) as any;

            foundNode = this.findFrameByName(fileData.document, frameName);

            if (foundNode) {
              foundAtDepth = currentDepth;
              frameId = foundNode.id;
              targetFrame = foundNode;
              break;
            } else {
              if (currentDepth === 3) {
                const availableFrames = this.getAllFrames(fileData.document);
                console.log(
                  `[Figma] Available frames (first ${availableFrames.slice(0, 10).length}):`,
                  availableFrames.slice(0, 10),
                );
              }
            }
          } catch (error) {
            console.error(`[Figma] Error at depth=${currentDepth}:`, error);
            throw error;
          }
        }

        if (!foundNode || !frameId) {
          throw new Error(
            `Frame "${frameName}" not found (searched up to depth=10).\n\nTip: Use the node ID from the Figma URL instead.`,
          );
        }

        console.log(`[Figma] Frame "${frameName}" found at depth=${foundAtDepth}, ID: ${frameId}`);
      }

      if (!targetFrame) {
        throw new Error("Could not load frame data");
      }

      onProgress?.({ current: 40, total: 100, step: "fetching" });
      const iconNodes = this.extractIconNodes(targetFrame);

      if (iconNodes.length === 0) {
        throw new Error(`No icons in frame "${frameName}"`);
      }

      onProgress?.({ current: 50, total: 100, step: "fetching" });
      const iconIds = iconNodes.map((n) => n.id);

      const svgResponse = await fetch(
        `https://api.figma.com/v1/images/${this.fileId}?ids=${iconIds.join(",")}&format=svg`,
        { headers: { "X-Figma-Token": this.apiKey } },
      );

      if (!svgResponse.ok) {
        throw new Error(`SVG Export Error: ${svgResponse.status}`);
      }

      const svgData = (await svgResponse.json()) as any;

      onProgress?.({ current: 60, total: 100, step: "processing" });
      const icons: Icon[] = iconNodes
        .map((node) => ({
          id: node.id,
          name: node.name,
          svg: svgData.images[node.id] || "",
          width: node.absoluteBoundingBox?.width || 24,
          height: node.absoluteBoundingBox?.height || 24,
          description: node.description,
        }))
        .filter((icon) => icon.svg);

      const iconsWithSvg = await Promise.all(
        icons.map(async (icon, index) => {
          try {
            onProgress?.({
              current: 60 + Math.round((index / icons.length) * 35),
              total: 100,
              currentIcon: icon.name,
              step: "processing",
            });

            const svgResponse = await fetch(icon.svg);
            if (!svgResponse.ok) return null;

            const svgContent = await svgResponse.text();

            return { ...icon, svg: svgContent };
          } catch {
            console.warn(`[Figma] SVG error for ${icon.name}`);
            return null;
          }
        }),
      );

      const validIcons = iconsWithSvg.filter((icon): icon is Icon => icon !== null);

      onProgress?.({ current: 100, total: 100, step: "complete" });

      return validIcons;
    } catch (error) {
      console.error("[Figma] Error:", error);
      throw error;
    }
  }

  private findFrameByName(node: any, frameName: string): any {
    if (node.name === frameName) {
      return node;
    }

    if (node.children) {
      for (const child of node.children) {
        const result = this.findFrameByName(child, frameName);
        if (result) return result;
      }
    }

    return null;
  }

  private getAllFrames(node: any, depth = 0): string[] {
    const frames: string[] = [];

    const interestingTypes = ["FRAME", "SECTION", "GROUP", "COMPONENT_SET", "COMPONENT", "PAGE"];
    if (interestingTypes.includes(node.type)) {
      const indent = "  ".repeat(Math.max(0, depth - 1));
      const typeLabel = node.type !== "FRAME" ? ` [${node.type}]` : "";
      frames.push(`${indent}${node.name}${typeLabel}`);
    }

    if (node.children && Array.isArray(node.children)) {
      for (const child of node.children) {
        frames.push(...this.getAllFrames(child, depth + 1));
      }
    }

    return frames;
  }

  private extractIconNodes(node: any): any[] {
    const icons: any[] = [];

    if (node.type === "COMPONENT" || node.type === "INSTANCE") {
      icons.push(node);
    }

    if (node.children) {
      for (const child of node.children) {
        icons.push(...this.extractIconNodes(child));
      }
    }

    return icons;
  }
}
