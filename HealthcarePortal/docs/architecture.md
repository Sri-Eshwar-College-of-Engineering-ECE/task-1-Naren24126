# Modular Healthcare Patient Portal — Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CLIENT LAYER                                 │
│   Web Browser (React)          Mobile App (React Native)            │
└───────────────────────────┬─────────────────────────────────────────┘
                            │ HTTPS
┌───────────────────────────▼─────────────────────────────────────────┐
│                      API GATEWAY (Kong / AWS API GW)                │
│   Rate Limiting │ Auth Middleware │ SSL Termination │ Load Balancer  │
└──┬──────────┬──────────┬──────────┬──────────┬──────────────────────┘
   │          │          │          │          │
┌──▼──┐  ┌───▼──┐  ┌────▼──┐  ┌───▼──┐  ┌────▼──────┐
│Auth │  │Patient│  │Appt  │  │EHR   │  │Notification│
│Svc  │  │Svc   │  │Svc   │  │Svc   │  │Svc         │
└──┬──┘  └───┬──┘  └────┬──┘  └───┬──┘  └────┬───────┘
   │          │          │          │          │
┌──▼──────────▼──────────▼──────────▼──────────▼───────┐
│                  Message Broker (RabbitMQ / SQS)      │
└───────────────────────────────────────────────────────┘
   │          │          │          │
┌──▼──┐  ┌───▼──┐  ┌────▼──┐  ┌───▼──┐
│Auth │  │Patient│  │Appt  │  │EHR   │
│DB   │  │DB    │  │DB    │  │DB    │
│(PG) │  │(PG)  │  │(PG)  │  │(Mongo│
└─────┘  └──────┘  └──────┘  └──────┘
```

## Modules

| Module              | Responsibility                              | Tech Stack              |
|---------------------|---------------------------------------------|-------------------------|
| Auth Service        | Login, JWT, MFA, RBAC                       | Node.js, PostgreSQL     |
| Patient Service     | Profile, demographics, insurance            | Node.js, PostgreSQL     |
| Appointment Service | Scheduling, slots, reminders                | Node.js, PostgreSQL     |
| EHR Service         | Medical records, prescriptions, lab results | Node.js, MongoDB        |
| Notification Service| Email/SMS/Push alerts                       | Node.js, Redis, SES/SNS |
| API Gateway         | Routing, auth, rate limiting                | Kong / AWS API Gateway  |
| Frontend            | Patient-facing UI                           | React, TypeScript       |

## Security & Compliance
- HIPAA-compliant data handling
- AES-256 encryption at rest, TLS 1.3 in transit
- JWT + Refresh Token rotation
- Role-Based Access Control (Patient, Doctor, Admin)
- Audit logging on all PHI access
