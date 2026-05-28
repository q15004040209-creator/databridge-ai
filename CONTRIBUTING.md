# Contributing to DataBridge AI

Thank you for your interest in contributing!

## Development Setup

```bash
git clone <repo-url>
cd databridge-ai
npm install
docker-compose -f docker/docker-compose.yml up -d
npm run dev
```

## Environment Variables

Copy `.env.example` to `.env` and fill in:
- `DB_PASSWORD` — PostgreSQL password
- `JWT_SECRET` — JWT signing secret (min 64 chars for production)
- `ENCRYPTION_KEY` — 32-byte AES-256 encryption key

## Architecture

```
Browser → Next.js Dashboard → Express API Gateway → SQL-Guard → MCP-Proxy → Target DB
                                          ↓
                                    PostgreSQL (metadata)
```

## Key Modules

| Path | Responsibility |
|---|---|
| `src/core/sql-guard.ts` | AST-based SQL interceptor |
| `src/core/mcp-proxy.ts` | Docker container lifecycle |
| `src/core/crypto.ts` | Connection string encryption |
| `src/api/server.ts` | REST API + middleware |

## Submitting Changes

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes
4. Push and open a Pull Request

## Security

If you find a security vulnerability, please do NOT open a public issue. Contact the maintainers privately.