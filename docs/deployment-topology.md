# Production Deployment Topology

## Option 1: Single VM (Small Team)

1. Reverse proxy (Nginx/Caddy) terminates TLS.
2. Web app served as static assets.
3. API process runs behind proxy.
4. Sqlite file on persistent disk.

Use when:
- low traffic
- fast setup required

## Option 2: Containerized App + Managed DB (Recommended Default)

1. Web container behind ingress/CDN.
2. API container behind internal load balancer.
3. Managed Postgres or Supabase for data/config/session/audit.
4. Centralized logs + metrics scraping from `/metrics`.

Use when:
- moderate traffic
- production reliability required

## Option 3: HA Multi-Instance API

1. Multiple API replicas behind load balancer.
2. Shared managed database.
3. Sticky sessions not required (session store is DB-backed).
4. Metrics scraped per instance, aggregated centrally.

Use when:
- high availability/SLA requirements

## Security Baseline For All Topologies

1. TLS everywhere (edge and internal where possible).
2. `SESSION_COOKIE_SECURE=true` in production.
3. Keep `ALLOW_CONFIG_WRITES` controlled per environment.
4. Restrict `/metrics` exposure (internal network or monitoring auth layer).
5. Use centralized secret management for IdP and DB credentials.

## QA Runner Placement Decision

1. Current decision: keep QA runner as in-repo plugin through `v1` template release.
2. Extract to separate service/repository only post-`v1`, after operational baseline is stable.
3. During in-repo phase, keep execution guardrails strict and monitor runtime impact with existing observability hooks.
