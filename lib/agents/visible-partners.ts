// Which partner chats Studio shows. Hidden ones keep their code, conversations and direct
// links; to bring one back, add its id here. Kept apart from partners.ts so client
// components don't load the partners' instructions.
import type { PartnerId } from "./partners";

export const PARTNER_NAV: { id: PartnerId; name: string }[] = [
  { id: "story", name: "Storybuilder" },
  { id: "world", name: "World Builder" },
  { id: "dialogue", name: "Dialogue partner" },
  { id: "shots", name: "Shot Builder" },
  { id: "design", name: "Design partner" },
];

export const VISIBLE_PARTNERS: readonly PartnerId[] = ["story"];

export const isPartnerVisible = (id: PartnerId) => VISIBLE_PARTNERS.includes(id);
export const visiblePartners = () => PARTNER_NAV.filter((p) => isPartnerVisible(p.id));
export const hiddenPartners = () => PARTNER_NAV.filter((p) => !isPartnerVisible(p.id));
