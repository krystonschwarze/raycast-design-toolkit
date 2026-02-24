import { Grid, getPreferenceValues, ActionPanel, Action, Detail, Icon as RaycastIcon, Color } from "@raycast/api";
import { useState, useEffect } from "react";
import { useFigmaIcons } from "./hooks/useFigmaIcons";
import { addDataUrlToIcons, formatIconName, convertToCurrentColor } from "./lib/utils";
import { IconSearchPreferences, FigmaConfig } from "./types";

export default function Command() {
  const preferences = getPreferenceValues<IconSearchPreferences>();

  const config: FigmaConfig = {
    apiKey: preferences.apiKey,
    fileId: preferences.fileId,
    frameName: preferences.frameName,
  };

  const { icons, loadingState, isInitialLoad, loadIcons, reloadIcons } = useFigmaIcons(config);
  const [searchText, setSearchText] = useState("");

  // Auto-load on first launch when cache is empty
  useEffect(() => {
    if (!isInitialLoad && icons.length === 0 && loadingState === "idle") {
      loadIcons();
    }
  }, [isInitialLoad, icons.length, loadingState]);

  // Filter icons by search text
  const filteredIcons = icons.filter((icon) => {
    const searchLower = searchText.toLowerCase();
    const nameMatch = icon.name.toLowerCase().includes(searchLower);
    const descriptionMatch = icon.description?.toLowerCase().includes(searchLower) || false;
    return nameMatch || descriptionMatch;
  });

  const iconsWithDataUrl = addDataUrlToIcons(filteredIcons);

  if (loadingState === "error") {
    return (
      <Detail
        markdown={`# Failed to load icons

Please check your settings in the Raycast Preferences.

## Possible causes

- **Invalid API key** — Create a new token in your Figma settings
- **File not found** — Check the file ID in the Figma URL
- **Frame not found** — Make sure the frame name is spelled correctly
- **No permission** — Make sure you have access to the file

## Next steps

1. Open the extension settings
2. Check all three fields
3. Try again`}
        actions={
          <ActionPanel>
            <Action
              title="Open Settings"
              icon={RaycastIcon.Gear}
              shortcut={{ modifiers: ["cmd"], key: "," }}
              onAction={() => {
                // Open preferences — Raycast handles this automatically
              }}
            />
            <Action title="Try Again" icon={RaycastIcon.ArrowClockwise} onAction={loadIcons} />
          </ActionPanel>
        }
      />
    );
  }

  return (
    <Grid
      columns={8}
      inset={Grid.Inset.Large}
      isLoading={loadingState === "loading"}
      searchBarPlaceholder="Search icons..."
      onSearchTextChange={setSearchText}
      throttle
    >
      {iconsWithDataUrl.length === 0 && loadingState !== "loading" && (
        <Grid.EmptyView
          icon={{
            source: searchText ? RaycastIcon.MagnifyingGlass : RaycastIcon.Gear,
            tintColor: searchText ? Color.SecondaryText : Color.Blue,
          }}
          title={searchText ? "No icons found" : "Welcome to Icon Search!"}
          description={
            searchText
              ? `No results for "${searchText}"`
              : "Set up your Figma connection in the extension settings first."
          }
          actions={
            !searchText && (
              <ActionPanel>
                <Action
                  title="Open Settings"
                  icon={RaycastIcon.Gear}
                  shortcut={{ modifiers: ["cmd"], key: "," }}
                  onAction={() => {
                    // Open preferences — Raycast handles this automatically
                  }}
                />
                <Action title="Load Icons" icon={RaycastIcon.Download} onAction={() => loadIcons()} />
              </ActionPanel>
            )
          }
        />
      )}

      {iconsWithDataUrl.map((icon) => (
        <Grid.Item
          key={icon.id}
          content={{ source: icon.svgDataUrl }}
          title={icon.name}
          subtitle={icon.description}
          actions={
            <ActionPanel>
              <ActionPanel.Section title="Copy">
                <Action.CopyToClipboard
                  title="Copy SVG Code"
                  content={convertToCurrentColor(icon.svg)}
                  shortcut={{ modifiers: [], key: "return" }}
                />
                <Action.CopyToClipboard
                  title="Copy as Data URL"
                  content={icon.svgDataUrl}
                  shortcut={{ modifiers: ["cmd"], key: "d" }}
                />
                <Action.CopyToClipboard
                  title="Copy Icon Name"
                  content={icon.name}
                  shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                />
              </ActionPanel.Section>

              <ActionPanel.Section title="View">
                <Action.Push
                  title="Show Details"
                  icon={RaycastIcon.Info}
                  shortcut={{ modifiers: ["cmd"], key: "i" }}
                  target={<IconDetailView icon={icon} />}
                />
              </ActionPanel.Section>

              <ActionPanel.Section title="Icons">
                <Action
                  title="Reload Icons"
                  icon={RaycastIcon.ArrowClockwise}
                  shortcut={{ modifiers: ["cmd"], key: "r" }}
                  onAction={reloadIcons}
                />
              </ActionPanel.Section>
            </ActionPanel>
          }
        />
      ))}

      {iconsWithDataUrl.length > 0 && (
        <Grid.Section title={`${iconsWithDataUrl.length} ${iconsWithDataUrl.length === 1 ? "Icon" : "Icons"}`}>
          {/* Section title only */}
        </Grid.Section>
      )}
    </Grid>
  );
}

function IconDetailView({
  icon,
}: {
  icon: { name: string; description?: string; width: number; height: number; svg: string; svgDataUrl: string };
}) {
  const svgWithCurrentColor = convertToCurrentColor(icon.svg);

  const markdown = `
# ${formatIconName(icon.name)}

${icon.description || "_No description_"}

---

## Info

- **Name:** \`${icon.name}\`
- **Size:** ${icon.width} × ${icon.height}px

---

## Preview

![${icon.name}](${icon.svgDataUrl})

---

## SVG Code (with currentColor)

\`\`\`svg
${svgWithCurrentColor}
\`\`\`
  `;

  return (
    <Detail
      markdown={markdown}
      actions={
        <ActionPanel>
          <Action.CopyToClipboard
            title="Copy SVG Code"
            content={svgWithCurrentColor}
            shortcut={{ modifiers: [], key: "return" }}
          />
          <Action.CopyToClipboard
            title="Copy as Data URL"
            content={icon.svgDataUrl}
            shortcut={{ modifiers: ["cmd"], key: "d" }}
          />
          <Action.CopyToClipboard
            title="Copy Icon Name"
            content={icon.name}
            shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
          />
        </ActionPanel>
      }
    />
  );
}
