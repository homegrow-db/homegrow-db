from pathlib import Path

from sqlalchemy import inspect, text
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.grow_migration import add_grow_start_flag, add_week_entry_date
from app.database import Base, engine
from app.routers import collection, provenance, chemical_profiles, compounds, assertions, sources, auth, backup, grows, search, seeds, strains

app = FastAPI(
    title="Cannabis Grow & Seed Tracker",
    description="API für die Verwaltung von Cannabis-Strains, Samen und Grow-Dokumentation",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(provenance.router)
app.include_router(collection.router)
app.include_router(compounds.router)
app.include_router(sources.router)
app.include_router(assertions.router)
app.include_router(backup.router)
app.include_router(chemical_profiles.router)
app.include_router(strains.router)
app.include_router(seeds.router)
app.include_router(grows.router)
app.include_router(search.router)


@app.on_event("startup")
async def on_startup():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(add_grow_start_flag)
        await conn.run_sync(add_week_entry_date)
        # Docker installations also start directly without running Alembic.
        columns = await conn.run_sync(lambda db: inspect(db).get_columns("strains"))
        if not any(column["name"] == "flowering_type" for column in columns):
            await conn.execute(text("ALTER TABLE strains ADD COLUMN flowering_type VARCHAR(16)"))


@app.get("/")
async def root():
    return {
        "app": "Cannabis Grow & Seed Tracker",
        "version": "0.1.0",
        "docs": "http://localhost:8000/docs",
    }


@app.get("/health")
async def health():
    return {"status": "ok"}


frontend_dist = Path(__file__).resolve().parent.parent / "frontend-dist"
if frontend_dist.is_dir():
    app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="frontend")
