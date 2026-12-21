# Nila_baby — private personal AI foundation

Nila is a private, phone-friendly personal AI foundation with a Netlify serverless API, Neon PostgreSQL memory/task storage, multiple provider adapters, automatic fallback between configured AI services, a guarded agent loop, validated planning, and bounded persistent task processing.

- Setup: [docs/SETUP.md](docs/SETUP.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Database schema: [db/schema.sql](db/schema.sql)

**Never commit API keys, database URLs, access tokens, or Kaggle credentials.** Configure runtime secrets in Netlify Environment Variables. GitHub Actions secrets are not automatically passed to Netlify functions.

This repository is a foundation, not the complete Android Nila app. See the scope and not-yet-built list in the setup guide.
