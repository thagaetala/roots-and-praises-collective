import {
  Album,
  BookHeart,
  CalendarDays,
  CalendarHeart,
  Camera,
  CircleUserRound,
  GitBranch,
  Sparkles,
  UsersRound,
} from "lucide-react";

export const sections = [
  { id: "overview", label: "Our home", icon: Album },
  { id: "tree", label: "Family tree", icon: GitBranch },
  { id: "heritage", label: "Clan & praises", icon: BookHeart },
  { id: "memories", label: "Photos & voices", icon: Camera },
  { id: "timeline", label: "Family timeline", icon: CalendarDays },
  { id: "gatherings", label: "Are Tsebaneng", icon: CalendarHeart },
  { id: "stories", label: "Our stories", icon: Sparkles },
  { id: "relatives", label: "Relatives", icon: UsersRound },
  { id: "profile", label: "My profile", icon: CircleUserRound },
] as const;
export type SectionId = (typeof sections)[number]["id"];
