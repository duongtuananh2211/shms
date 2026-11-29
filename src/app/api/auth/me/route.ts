import { route } from "@/server/api";

export const GET = route({}, async ({ user }) => user);
