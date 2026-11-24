import { apiRequest } from "@/lib/api/client";
import { ENDPOINTS } from "@/lib/api/endpoints";

// Same shapes as the web app's features/creator/api.ts.

export type CollabKind = "DRAPE_LOOK" | "UNBOXING" | "LAUNCH_PROMO";
export type CollabStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "DONE" | "CANCELLED";
export type CreatorCollab = {
  id: string;
  kind: CollabKind;
  brief: string;
  fee: number | null;
  status: CollabStatus;
  code: string;
  linkPath: string;
  deliverableUrl: string | null;
  creatorNote: string | null;
  createdAt: string;
  completedAt: string | null;
  brand: { name: string; slug: string; logoUrl: string | null };
  pieces: { id: string; title: string; image: string | null; price: number }[];
  drop: { id: string; name: string; launchDate: string } | null;
  stats: { visits: number; visitors: number; drapes: number; clicks: number; follows: number; lookViews: number } | null;
};

export type CreatorStatus = "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED" | null;

/** A verified stylist's collab requests from brands. */
export const creatorApi = {
  async status(token: string) {
    return (await apiRequest<{ status: CreatorStatus }>(ENDPOINTS.creator.status, { token })).data;
  },
  async collabs(token: string) {
    return (await apiRequest<CreatorCollab[]>(ENDPOINTS.creator.collabs, { token })).data ?? [];
  },
  async respond(token: string, id: string, accept: boolean) {
    await apiRequest(ENDPOINTS.creator.respond(id), { method: "POST", token, body: { accept } });
  },
  async deliver(token: string, id: string, body: { url?: string; note?: string }) {
    await apiRequest(ENDPOINTS.creator.deliver(id), { method: "POST", token, body });
  },
};
