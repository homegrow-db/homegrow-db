import asyncio
import json
import os
import sys
from datetime import date

os.environ["DATABASE_URL"] = "sqlite+aiosqlite://"
os.environ["SECRET_KEY"] = "local-only-synthetic-test"
sys.path.insert(0, "backend")
from httpx import ASGITransport, AsyncClient

from app.auth import create_access_token
from app.database import async_session_factory
from app.main import app, on_startup
from app.models import Grow, Seed, Strain, User


async def run():
    await on_startup()
    async with async_session_factory() as db:
        u = User(
            username="Robin",
            email="robin@example.org",
            hashed_password="-",
            language=sys.argv[1],
            is_superuser=True,
        )
        db.add(u)
        await db.flush()
        s = Strain(name="Demo", user_id=u.id)
        db.add(s)
        await db.flush()
        db.add(Seed(user_id=u.id, strain_id=s.id, quantity=7))
        db.add(Grow(user_id=u.id, strain_id=s.id, name="Archive Demo", start_date=date(2025, 1, 1)))
        await db.commit()
        print(json.dumps([create_access_token(u.id), str(s.id)]), flush=True)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        for line in sys.stdin:
            method, url, body, auth = json.loads(line)
            r = await client.request(
                method,
                url,
                content=body,
                headers={"authorization": auth or "", "content-type": "application/json"},
            )
            print(
                json.dumps(dict(status=r.status_code, body=r.text, contentType="application/json")),
                flush=True,
            )


asyncio.run(run())
