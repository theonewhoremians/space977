import { FunctionsClient } from "@supabase/functions-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

function createFunctionsClient(baseUrl: string, key: string) {
  // Legacy anon keys are JWTs. Publishable keys belong only in the apikey header.
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_publishable_")) headers.Authorization = "Bearer " + key;
  return new FunctionsClient(baseUrl.replace(/\/+$/, "") + "/functions/v1", { headers });
}

export const functions = url && publishableKey ? createFunctionsClient(url, publishableKey) : null;
