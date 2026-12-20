import { Screen } from "@/components/layout/Screen";
import { AppHeader } from "@/features/app/AppHeader";
import { OccasionPlanner } from "@/features/wardrobe/components/OccasionPlanner";
import { useWardrobe } from "@/features/workspace/hooks";

/** Planner tab: the web's /planner page (User-Panel/src/features/wardrobe/OccasionPlannerView.tsx). */
export default function PlannerScreen() {
  const wardrobe = useWardrobe();
  return (
    <Screen header={<AppHeader />} tabBar keyboard>
      <OccasionPlanner items={wardrobe.data ?? []} />
    </Screen>
  );
}
