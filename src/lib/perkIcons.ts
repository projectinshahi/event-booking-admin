// The perk icon catalogue, shared by the admin's icon picker and the public pass cards. The two apps
// build separately, so this file exists twice, byte for byte: event-booking-admin/src/lib/perkIcons.ts and
// event-booking-frontend/src/lib/perkIcons.ts. Edit one and copy it over; `npm run check` in either app
// fails while they differ. The backend stores only the key: "" is a text-only perk.
import {
  Armchair,
  Award,
  BadgeCheck,
  BookOpen,
  Brain,
  Briefcase,
  CakeSlice,
  CalendarCheck,
  Camera,
  Check,
  CircleCheck,
  Clock,
  Coffee,
  Compass,
  Crown,
  CupSoda,
  DoorOpen,
  Drama,
  Feather,
  Flame,
  Flower2,
  Gem,
  Gift,
  Heart,
  HeartHandshake,
  Leaf,
  MapPin,
  MessageCircleHeart,
  MessagesSquare,
  Mic,
  Moon,
  NotebookPen,
  Palette,
  PenTool,
  ShieldCheck,
  Sofa,
  Sparkles,
  Star,
  Sun,
  Ticket,
  UserCheck,
  Users,
  Utensils,
  Wine,
  type LucideIcon,
} from "lucide-react";

export type PerkIconOption = { key: string; label: string; Icon: LucideIcon };

/** One stroke for perk icons everywhere, so a pick in the admin looks the same on the live cards. */
export const PERK_ICON_STROKE = 1.6;

export const PERK_ICON_GROUPS: { title: string; icons: PerkIconOption[] }[] = [
  {
    title: "Workshop & Learning",
    icons: [
      { key: "drama", label: "Theatre", Icon: Drama },
      { key: "sparkles", label: "Special", Icon: Sparkles },
      { key: "brain", label: "Mindset", Icon: Brain },
      { key: "heart-handshake", label: "Connection", Icon: HeartHandshake },
      { key: "compass", label: "Direction", Icon: Compass },
      { key: "feather", label: "Lightness", Icon: Feather },
      { key: "flower-2", label: "Bloom", Icon: Flower2 },
      { key: "sun", label: "Morning", Icon: Sun },
      { key: "moon", label: "Evening", Icon: Moon },
      { key: "leaf", label: "Nature", Icon: Leaf },
      { key: "book-open", label: "Workbook", Icon: BookOpen },
      { key: "notebook-pen", label: "Journal", Icon: NotebookPen },
      { key: "pen-tool", label: "Creative tools", Icon: PenTool },
      { key: "palette", label: "Art", Icon: Palette },
      { key: "briefcase", label: "Learning kit", Icon: Briefcase },
      { key: "mic", label: "Talk", Icon: Mic },
      { key: "message-circle-heart", label: "Sharing circle", Icon: MessageCircleHeart },
      { key: "messages-square", label: "Conversation", Icon: MessagesSquare },
    ],
  },
  {
    title: "Experience & Hospitality",
    icons: [
      { key: "clock", label: "Full day", Icon: Clock },
      { key: "armchair", label: "Seat", Icon: Armchair },
      { key: "sofa", label: "Premium seat", Icon: Sofa },
      { key: "coffee", label: "Tea & coffee", Icon: Coffee },
      { key: "utensils", label: "Meals", Icon: Utensils },
      { key: "wine", label: "Drinks", Icon: Wine },
      { key: "cup-soda", label: "Refreshments", Icon: CupSoda },
      { key: "cake-slice", label: "Dessert", Icon: CakeSlice },
      { key: "gift", label: "Gift", Icon: Gift },
      { key: "award", label: "Certificate", Icon: Award },
      { key: "gem", label: "Keepsake", Icon: Gem },
      { key: "crown", label: "VIP", Icon: Crown },
      { key: "star", label: "Star", Icon: Star },
      { key: "flame", label: "Highlight", Icon: Flame },
      { key: "heart", label: "Wellbeing", Icon: Heart },
      { key: "camera", label: "Photos", Icon: Camera },
    ],
  },
  {
    title: "Access & Essentials",
    icons: [
      { key: "ticket", label: "Ticket", Icon: Ticket },
      { key: "badge-check", label: "Verified", Icon: BadgeCheck },
      { key: "shield-check", label: "Assured", Icon: ShieldCheck },
      { key: "users", label: "Group", Icon: Users },
      { key: "user-check", label: "Personal attention", Icon: UserCheck },
      { key: "calendar-check", label: "Date reserved", Icon: CalendarCheck },
      { key: "map-pin", label: "Venue", Icon: MapPin },
      { key: "door-open", label: "Priority entry", Icon: DoorOpen },
      { key: "check", label: "Check", Icon: Check },
      { key: "circle-check", label: "Included", Icon: CircleCheck },
    ],
  },
];

const BY_KEY = new Map(PERK_ICON_GROUPS.flatMap((g) => g.icons.map((i) => [i.key, i] as const)));

/** The icon for a stored key: null for "" (a text-only perk); a check mark for a key this copy doesn't know yet. */
export const perkIcon = (key: string | null | undefined): PerkIconOption | null => (key ? (BY_KEY.get(key) ?? BY_KEY.get("check")!) : null);
