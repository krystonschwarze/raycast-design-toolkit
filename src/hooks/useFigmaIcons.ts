import { useState, useEffect, useCallback } from "react";
import { showToast, Toast, Cache } from "@raycast/api";
import { Icon, FigmaConfig, LoadingState, LoadingProgress } from "../types";
import { FigmaService } from "../lib/figma";

const cache = new Cache();
const CACHE_KEY = "figma-icons";
const CACHE_CONFIG_KEY = "figma-config-hash";

function configHash(config: FigmaConfig): string {
  return `${config.apiKey}-${config.fileId}-${config.frameName}`;
}

export function useFigmaIcons(config: FigmaConfig) {
  const [icons, setIcons] = useState<Icon[]>([]);
  const [loadingState, setLoadingState] = useState<LoadingState>("idle");
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  // Load icons from cache on startup
  useEffect(() => {
    const cachedIcons = cache.get(CACHE_KEY);
    const cachedConfigHash = cache.get(CACHE_CONFIG_KEY);
    const currentConfigHash = configHash(config);

    if (cachedIcons && cachedConfigHash === currentConfigHash) {
      try {
        const parsed = JSON.parse(cachedIcons);
        setIcons(parsed);
        setLoadingState("success");
      } catch (error) {
        console.error("Cache error:", error);
        cache.remove(CACHE_KEY);
        cache.remove(CACHE_CONFIG_KEY);
      }
    }

    setIsInitialLoad(false);
  }, []);

  const handleProgress = useCallback((progress: LoadingProgress) => {
    const stepMessages = {
      connecting: "Connecting to Figma...",
      fetching: "Loading icon data...",
      processing: "Processing icons...",
      complete: "Done!",
    };

    showToast({
      style: Toast.Style.Animated,
      title: stepMessages[progress.step],
      message: progress.currentIcon ? `${progress.current}% - ${progress.currentIcon}` : `${progress.current}%`,
    });
  }, []);

  const loadIcons = useCallback(
    async (forceReload = false) => {
      if (!config.apiKey || !config.fileId || !config.frameName) {
        await showToast({
          style: Toast.Style.Failure,
          title: "Incomplete configuration",
          message: "Please set up API key, file ID and frame name in the settings",
        });
        return;
      }

      setLoadingState("loading");

      try {
        const figmaService = new FigmaService(config);

        const connectionOk = await figmaService.testConnection();

        if (!connectionOk) {
          throw new Error(
            "Could not connect to Figma. Check your API key and file ID — the file may not exist or you may not have access.",
          );
        }

        const loadedIcons = await figmaService.loadIconsFromFrameByName(config.frameName, handleProgress);

        cache.set(CACHE_KEY, JSON.stringify(loadedIcons));
        cache.set(CACHE_CONFIG_KEY, configHash(config));

        setIcons(loadedIcons);
        setLoadingState("success");

        await showToast({
          style: Toast.Style.Success,
          title: forceReload ? "Icons refreshed!" : "Icons loaded!",
          message: `${loadedIcons.length} icons ${forceReload ? "refreshed" : "loaded"} successfully`,
        });
      } catch (error) {
        let errorTitle = "Failed to load";
        let errorMessage = "Unknown error";

        if (error instanceof Error) {
          errorMessage = error.message;

          if (error.message.includes("Failed to fetch") || error.message.includes("Network")) {
            errorTitle = "Network error";
            errorMessage = "Lost connection to Figma. Check your internet connection.";
          } else if (error.message.includes("401") || error.message.includes("403")) {
            errorTitle = "Authentication error";
            errorMessage = "Invalid API key or no access to this file.";
          } else if (error.message.includes("404")) {
            errorTitle = "File not found";
            errorMessage = "No Figma file exists with this ID.";
          } else if (error.message.includes("Frame") && error.message.includes("not found")) {
            errorTitle = "Frame not found";
            errorMessage = error.message;
          }
        }

        setLoadingState("error");

        await showToast({
          style: Toast.Style.Failure,
          title: errorTitle,
          message: errorMessage,
        });
      }
    },
    [config, handleProgress],
  );

  const reloadIcons = useCallback(async () => {
    cache.remove(CACHE_KEY);
    cache.remove(CACHE_CONFIG_KEY);
    await loadIcons(true);
  }, [loadIcons]);

  return {
    icons,
    loadingState,
    isInitialLoad,
    loadIcons,
    reloadIcons,
  };
}
