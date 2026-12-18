# StrainYard Documentation

Start here, depending on what you need:

- **[UX overview](ux-overview.md)** — plain English, no technical jargon. What the site should feel like and why the data model is shaped the way it is.
- **[Design decisions](decisions.md)** — the locked choices, open questions, and deliberately deferred work.
- **[Data model](data-model.md)** — table-by-table intent, invariants, relationships, and retention.
- **[Session handoff](HANDOFF.md)** — where the build currently stands, what the finder is made of, and what to do next.
- **[Schema](../db/migrations/)** — the executable PostgreSQL schema, applied in order.
- **[Catalog importer](../../strainyard-importer/README.md)** — how the GrowDiaries source database populates the catalog/legacy opinions, and how to run or schedule it.

The schema is the source of truth for columns and constraints. The documents explain intent and are updated when a decision changes.
