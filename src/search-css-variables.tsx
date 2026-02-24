import {
  ActionPanel,
  List,
  Action,
  Icon,
  showToast,
  Toast,
  getPreferenceValues,
  openExtensionPreferences,
  Clipboard,
} from "@raycast/api";
import { useState, useEffect, useMemo } from "react";
import * as fs from "fs";
import { CSSVariable, CSSCacheEntry, CSSVariablesPreferences } from "./types";
import {
  isColorValue,
  colorToHex,
  fetchUrl,
  parseCSSVariables,
  advancedSearch,
  removeDuplicates,
  groupVariablesByCategory,
  getAvailableCategories,
  filterVariablesByCategory,
} from "./lib/css-helpers";

// Simple cache for CSS variables
const cssCache: Map<string, CSSCacheEntry> = new Map();

export default function Command() {
  const preferences = getPreferenceValues<CSSVariablesPreferences>();

  const [cssVariables, setCssVariables] = useState<CSSVariable[]>([]);
  const [filteredVariables, setFilteredVariables] = useState<CSSVariable[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchText, setSearchText] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  // Determine onboarding state immediately (synchronously)
  const hasPreferences = Boolean(preferences.cssFilePath || preferences.cssFileUrl);

  const loadCSSVariables = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Check if at least one source is configured
      if (!preferences.cssFilePath && !preferences.cssFileUrl) {
        throw new Error("Please configure either a CSS file path or a CSS URL in the settings");
      }

      // Prioritize local file over URL
      const useLocalFile = preferences.cssFilePath && preferences.cssFilePath.trim() !== "";
      const useUrl = !useLocalFile && preferences.cssFileUrl && preferences.cssFileUrl.trim() !== "";

      if (useLocalFile) {
        await loadFromLocalFile();
      } else if (useUrl) {
        await loadFromUrl();
      } else {
        throw new Error("Please configure either a CSS file path or a CSS URL in the settings");
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Unknown error";
      setError(errorMessage);

      await showToast({
        style: Toast.Style.Failure,
        title: "Error loading CSS file",
        message: errorMessage,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const loadFromLocalFile = async () => {
    if (!preferences.cssFilePath) {
      throw new Error("CSS file path is not configured");
    }

    // Check if the path exists
    if (!fs.existsSync(preferences.cssFilePath)) {
      throw new Error(`CSS file not found: ${preferences.cssFilePath}`);
    }

    const stats = fs.statSync(preferences.cssFilePath);
    const cachedEntry = cssCache.get(preferences.cssFilePath);

    // Check if cached version is still valid
    if (cachedEntry && !cachedEntry.isUrl && cachedEntry.mtime === stats.mtime.getTime()) {
      setCssVariables(cachedEntry.variables);
      return;
    }

    // Read and parse CSS file
    const cssContent = fs.readFileSync(preferences.cssFilePath, "utf-8");
    const variables = parseCSSVariables(cssContent, preferences.filterPrefix);

    // Update cache
    cssCache.set(preferences.cssFilePath, {
      mtime: stats.mtime.getTime(),
      variables,
      isUrl: false,
    });

    setCssVariables(variables);

    if (variables.length === 0) {
      await showToast({
        style: Toast.Style.Animated,
        title: "No CSS variables found",
        message: "The CSS file does not contain any custom properties (--variables)",
      });
    }
  };

  const loadFromUrl = async () => {
    if (!preferences.cssFileUrl) {
      throw new Error("CSS URL is not configured");
    }

    // Validate URL format
    try {
      new URL(preferences.cssFileUrl);
    } catch {
      throw new Error("Invalid URL format");
    }

    // Check cache
    const cachedEntry = cssCache.get(preferences.cssFileUrl);
    if (cachedEntry && cachedEntry.isUrl) {
      setCssVariables(cachedEntry.variables);
      return;
    }

    // Load and parse CSS from URL
    const cssContent = await fetchUrl(preferences.cssFileUrl);
    const variables = parseCSSVariables(cssContent, preferences.filterPrefix);

    // Update cache
    cssCache.set(preferences.cssFileUrl, {
      mtime: Date.now(),
      variables,
      isUrl: true,
    });

    setCssVariables(variables);

    if (variables.length === 0) {
      await showToast({
        style: Toast.Style.Animated,
        title: "No CSS variables found",
        message: "The CSS file does not contain any custom properties (--variables)",
      });
    }
  };

  const copyToClipboard = async (text: string, successTitle: string, successMessage: string) => {
    try {
      await Clipboard.copy(text);
      await showToast({
        style: Toast.Style.Success,
        title: successTitle,
        message: successMessage,
      });
    } catch {
      await showToast({
        style: Toast.Style.Failure,
        title: "Error copying",
        message: "Could not copy to clipboard",
      });
    }
  };

  const copyVariableName = (variableName: string) =>
    copyToClipboard(variableName, "Variable name copied", variableName);

  const copyVariableNameWithVar = (variableName: string) =>
    copyToClipboard(`var(${variableName})`, "Variable name with var() copied", `var(${variableName})`);

  const copyValue = (value: string, variableName: string) =>
    copyToClipboard(value, "Value copied", `${variableName}: ${value}`);

  // Load CSS variables on mount if preferences are configured
  useEffect(() => {
    if (hasPreferences) {
      loadCSSVariables().finally(() => setInitialized(true));
    } else {
      setIsLoading(false);
      setInitialized(true);
    }
  }, []);

  // Filter variables by category and search text
  useEffect(() => {
    const categoryFiltered = filterVariablesByCategory(cssVariables, selectedCategory);
    const searchFiltered = advancedSearch(categoryFiltered, searchText);
    setFilteredVariables(searchFiltered);
  }, [cssVariables, selectedCategory, searchText]);

  // Memoize available categories to avoid recalculation
  const availableCategories = useMemo(() => getAvailableCategories(cssVariables), [cssVariables]);

  // Memoize grouped variables to avoid recalculation on every render
  const groupedVariables = useMemo(() => {
    const uniqueVariables = removeDuplicates(filteredVariables);
    const grouped = groupVariablesByCategory(uniqueVariables);

    // Sort categories alphabetically, but "All" and "Other" at the end
    const sortedCategories = Object.keys(grouped).sort((a, b) => {
      if (a === "All") return 1;
      if (b === "All") return -1;
      if (a === "Other") return 1;
      if (b === "Other") return -1;
      return a.localeCompare(b);
    });

    return { grouped, sortedCategories };
  }, [filteredVariables]);

  // Show loading until initialized
  if (!initialized) {
    return <List isLoading={true} />;
  }

  // Show onboarding screen if no configuration
  if (!hasPreferences) {
    return (
      <List>
        <List.EmptyView
          icon={Icon.Document}
          title="Welcome to CSS Variables Searcher"
          description="Configure your CSS file source to get started. After saving the settings, reopen the extension."
          actions={
            <ActionPanel>
              <Action
                title="Open Settings"
                icon={Icon.Gear}
                onAction={() => {
                  openExtensionPreferences();
                }}
              />
            </ActionPanel>
          }
        />
      </List>
    );
  }

  if (error) {
    return (
      <List>
        <List.Item
          icon={Icon.ExclamationMark}
          title="Error loading CSS file"
          subtitle={error}
          actions={
            <ActionPanel>
              <Action title="Open Settings" icon={Icon.Gear} onAction={openExtensionPreferences} />
              <Action title="Retry" icon={Icon.ArrowClockwise} onAction={loadCSSVariables} />
            </ActionPanel>
          }
        />
      </List>
    );
  }

  return (
    <List
      isLoading={isLoading || !initialized}
      searchBarPlaceholder="Search CSS variables... (e.g. 'foreground primary', 'background color')"
      onSearchTextChange={setSearchText}
      searchBarAccessory={
        <List.Dropdown tooltip="Filter by category" value={selectedCategory} onChange={setSelectedCategory}>
          {availableCategories.map((category) => (
            <List.Dropdown.Item key={category} title={category} value={category} />
          ))}
        </List.Dropdown>
      }
    >
      {groupedVariables.sortedCategories.map((category) => (
        <List.Section key={category} title={category}>
          {groupedVariables.grouped[category].map((variable, index) => {
            const isColor = isColorValue(variable.value);
            const colorHex = isColor ? colorToHex(variable.value, cssVariables) : null;
            const shouldShowColorPreview = preferences.showColorPreview && isColor;

            return (
              <List.Item
                key={`${variable.name}-${index}`}
                icon={shouldShowColorPreview ? { source: Icon.CircleFilled, tintColor: colorHex } : Icon.Code}
                title={variable.name}
                subtitle={variable.value}
                keywords={[variable.name, variable.value]}
                actions={
                  <ActionPanel>
                    <Action
                      title="Copy Variable Name"
                      icon={Icon.Clipboard}
                      onAction={() => copyVariableName(variable.name)}
                    />
                    <Action
                      title="Copy Variable Name with Var()"
                      icon={Icon.Clipboard}
                      onAction={() => copyVariableNameWithVar(variable.name)}
                      shortcut={{ modifiers: ["shift"], key: "enter" }}
                    />
                    <Action
                      title="Copy Value"
                      icon={Icon.Clipboard}
                      onAction={() => copyValue(variable.value, variable.name)}
                      shortcut={{ modifiers: ["cmd", "shift"], key: "enter" }}
                    />
                    <Action title="Open Settings" icon={Icon.Gear} onAction={openExtensionPreferences} />
                    <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={loadCSSVariables} />
                  </ActionPanel>
                }
              />
            );
          })}
        </List.Section>
      ))}
    </List>
  );
}
