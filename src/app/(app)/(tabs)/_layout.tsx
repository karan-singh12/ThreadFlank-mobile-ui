import { Tabs } from "expo-router/js-tabs";
import { TabBar } from "@/components/navigation/TabBar";
import { colors } from "@/theme";

// Same five tabs as the web; Saved and Messages stay screens without a tab so their links still work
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
