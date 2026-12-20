import { Tabs } from "expo-router/js-tabs";
import { TabBar } from "@/components/navigation/TabBar";
import { colors } from "@/theme";

/**
 * Same five tabs as the web app: Discover, Feed, Drape, Wardrobe, Planner. Saved looks and Messages
 * stay tab screens (so their links keep working) but have no tab: they open from the account menu.
 */
export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas }, animation: "fade", lazy: true }}>
      <Tabs.Screen name="discover" />
      <Tabs.Screen name="feed" />
      <Tabs.Screen name="drape" />
      <Tabs.Screen name="wardrobe" />
      <Tabs.Screen name="planner" />
      <Tabs.Screen name="saved" options={{ href: null }} />
      <Tabs.Screen name="messages" options={{ href: null }} />
    </Tabs>
  );
}
