import { useCallback, useState } from "react";
import type { LayoutChangeEvent } from "react-native";

// Explicit tile sizes: on RN 0.88 a % width with aspectRatio collapses in a wrapping row
// `ratio` is width / height
export function useGridTiles(columns: number, gap: number, ratio: number) {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width), []);
  const tileWidth = width > 0 ? Math.floor((width - gap * (columns - 1)) / columns) : 0;
  return { onLayout, ready: tileWidth > 0, tile: { width: tileWidth, height: Math.round(tileWidth / ratio) } };
}
