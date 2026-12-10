import { IdentityServiceClient } from "@lovableapis/identity";

import { lovable } from "@/integrations/lovable.server";

let identity: IdentityServiceClient | null = null;

/** Client for removing a person's own login when they delete their account. */
export function getIdentity(): IdentityServiceClient {
  identity ??= new IdentityServiceClient({
    accessTokenProvider: lovable.auth.service.accessTokenProvider({
      resource: "https://identity.lovableapis.com",
      scope: "https://www.lovableapis.com/scope/identity.users",
    }),
  });
  return identity;
}
