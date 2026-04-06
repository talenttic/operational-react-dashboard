# Clone Configure Deploy

## 1. Clone

```bash
git clone <your-template-repo>
cd refine-react-dashboard
```

## 2. Configure

1. Choose starter pack:
   - Direct: `.env.example`
   - OIDC: `.env.oidc.example`
   - SAML: `.env.saml.example`
2. Copy chosen file to `.env`.
3. Set required auth/database values.
4. Keep `TEMPLATE_MODE=true` and `VITE_TEMPLATE_MODE=true` for clean baseline.

## 3. Bootstrap

```bash
npm run bootstrap
```

## 4. Validate

```bash
npm run lint
npm run typecheck
npm run test -w @enterprise/api
npm run test -w @enterprise/web
```

## 5. Deploy

1. Build artifacts:
```bash
npm run build
```
2. Deploy web and API using your selected topology.
3. Ensure production security settings:
   - `SESSION_COOKIE_SECURE=true`
   - TLS at ingress
   - internal-only access for `/metrics` when possible

## Docker Compose (Production Baseline)

```bash
cp .env.example .env
docker compose -f docker-compose.prod.yml up --build
```

Default local URLs:
- API: `http://localhost:4301`
- Web: `http://localhost:4373`
