// Where an assistant finds the sign-in for /connect/mcp. All of it lives under /connect, so that nobody who asks about
// /mcp finds it: Cursor ignores a pasted token as soon as a server offers a sign-in.
const site = () => process.env.APP_URL!;
export const issuer = () => `${site()}/connect`;
export const resource = () => `${site()}/connect/mcp`;
export const resourceMetadata = () => `${site()}/.well-known/oauth-protected-resource/connect/mcp`;
/** There is one kind of access: to use the shop as this person. */
export const SCOPE = 'shop';

const DOCUMENTS: Record<string, () => object> = {
  '/.well-known/oauth-protected-resource/connect/mcp': () => ({
    resource: resource(),
    resource_name: 'Twiggy',
    authorization_servers: [issuer()],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
  }),
  '/.well-known/oauth-authorization-server/connect': () => ({
    issuer: issuer(),
    authorization_endpoint: `${issuer()}/authorize`,
    token_endpoint: `${issuer()}/token`,
    registration_endpoint: `${issuer()}/register`,
    revocation_endpoint: `${issuer()}/revoke`,
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [SCOPE],
  }),
};

/** The document at this address, or undefined. */
export const documentAt = (path: string) => (Object.hasOwn(DOCUMENTS, path) ? DOCUMENTS[path]!() : undefined);
