# Starter Packs

Use these presets to bootstrap quickly:

## Direct Auth Pack

1. Copy `.env.example` to `.env`.
2. Keep:
   - `AUTH_PROVIDERS=direct`
   - `TEMPLATE_MODE=true`
   - `VITE_TEMPLATE_MODE=true`
3. Run:
   - `npm run bootstrap`
   - `npm run dev:all`

## OIDC Pack

1. Copy `.env.oidc.example` to `.env`.
2. Fill required OIDC values:
   - `OIDC_DISCOVERY_URL`
   - `OIDC_CLIENT_ID`
   - `OIDC_CLIENT_SECRET` (if confidential client)
3. Run:
   - `npm run bootstrap`
   - `npm run dev:all`

## SAML Pack

1. Copy `.env.saml.example` to `.env`.
2. Fill required SAML values:
   - `SAML_ENTRY_POINT`
   - `SAML_ENTITY_ID`
   - signing or trusted proxy mode settings
3. Run:
   - `npm run bootstrap`
   - `npm run dev:all`
