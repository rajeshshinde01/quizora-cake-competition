# Quizora

Quizora is an independent, local-first cake and baking competition platform. It includes participant registration and verification, 10 random questions from a 200-question bank, a server-enforced 120-second limit, automatic scoring, ranking, and a protected organiser dashboard.

## Run locally with Docker

1. From this folder, optionally copy `.env.example` to `.env` and replace the sample admin password and JWT secret.
2. Run `docker compose up --build`.
3. Open [http://localhost:3000](http://localhost:3000).

The first startup creates PostgreSQL tables and the organiser account. The question seed runs once after the database is available:

```sh
docker compose exec app npm run seed
```

Local development shows the verification code directly in the verification screen. In production, replace that development-only behaviour with your preferred email or SMS provider.

Default local admin credentials are the values in `.env.example`:

- Email: `admin@quizora.local`
- Password: `ChangeThisBeforeUse`

To reset all local competition data, run `docker compose down -v`.

## Security notes

- Participant passwords are not collected.
- Verification codes and organiser passwords are bcrypt-hashed.
- Participant quiz data never includes correct answers or rewards.
- Scores are calculated only on the server.
- Admin routes require a signed session token.
# quizora-cake-competition
