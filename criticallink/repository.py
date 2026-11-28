"""Append-only local demo repository for reports and decision records."""
from __future__ import annotations

import sqlite3
from contextlib import closing
from pathlib import Path


class DemoRepository:
    def __init__(self, path: Path):
        self.path = path

    def _connect(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.path)
        db.execute("""CREATE TABLE IF NOT EXISTS demo_records (
            kind TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL,
            PRIMARY KEY (kind, id)
        )""")
        return db

    def append(self, kind: str, id: str, payload: str) -> None:
        with closing(self._connect()) as db, db:
            db.execute("INSERT INTO demo_records VALUES (?, ?, ?)", (kind, id, payload))

    def get(self, kind: str, id: str) -> str | None:
        with closing(self._connect()) as db:
            row = db.execute("SELECT payload FROM demo_records WHERE kind = ? AND id = ?",
                             (kind, id)).fetchone()
        return row[0] if row else None

    def list(self, kind: str) -> list[str]:
        with closing(self._connect()) as db:
            return [row[0] for row in db.execute(
                "SELECT payload FROM demo_records WHERE kind = ? ORDER BY rowid", (kind,))]

