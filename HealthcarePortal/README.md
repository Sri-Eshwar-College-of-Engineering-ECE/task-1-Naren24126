# Modular Healthcare Patient Portal

A HIPAA-aware microservices-based patient portal built with Node.js, PostgreSQL, MongoDB, RabbitMQ, and React.

## Services

| Service | Port | Description |
|---|---|---|
| API Gateway | 3000 | JWT auth, rate limiting, routing |
| Auth Service | 3001 | Register, login, refresh token |
| Patient Service | 3002 | Patient profile management |
| Appointment Service | 3003 | Slot booking, cancellation |
| EHR Service | 3004 | Medical records (MongoDB) |
| Notification Service | — | Email/SMS via AWS SES/SNS |

## Quick Start

```bash
# 1. Copy and fill environment variables
cp .env.example .env

# 2. Start all services
docker-compose up --build
```

## Environment Variables

See `.env.example` for all required variables. Never commit `.env`.

For production, store secrets in **AWS Secrets Manager** and inject at runtime.

## Security

- JWT (15min) + HttpOnly SameSite cookie refresh tokens (CSRF mitigation)
- `helmet` on every service (secure HTTP headers)
- Per-route input validation via `express-validator`
- UUID + ObjectId validation to prevent injection attacks
- RBAC enforced at service level via gateway-forwarded headers
- Rate limiting: 100 req/15min global, 10 req/15min on auth routes
- Global error handlers — no stack traces leaked to clients

## Architecture

See `docs/architecture.md` for the full system diagram.
