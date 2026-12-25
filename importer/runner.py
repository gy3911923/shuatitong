"""题库多格式导入引擎 CLI：扫描 → 解析 → 校验 → 去重 → 预览 → 入库。"""
from __future__ import annotations

import argparse
import json
import sqlite3
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from adapters import ADAPTERS, IMAGE_EXTS, SUPPORTED  # noqa: E402
from canonical import CanonicalQuestion, validate  # noqa: E402

SCHEMA = """
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS question_bank (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
  source TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS question (
  uid TEXT PRIMARY KEY, bank_id TEXT NOT NULL, type TEXT NOT NULL,
  stem TEXT NOT NULL, options TEXT NOT NULL, answer TEXT NOT NULL,
  analysis TEXT NOT NULL DEFAULT '', reference TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]', score REAL, difficulty TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '', source_loc TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_question_bank ON question(bank_id);
CREATE INDEX IF NOT EXISTS idx_question_type ON question(bank_id, type);
CREATE TABLE IF NOT EXISTS attempt (
  id INTEGER PRIMARY KEY AUTOINCREMENT, question_uid TEXT NOT NULL,
  bank_id TEXT NOT NULL, mode TEXT NOT NULL, chosen TEXT NOT NULL,
  correct INTEGER NOT NULL, duration_ms INTEGER NOT NULL DEFAULT 0,
  exam_id INTEGER, answered_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempt_q ON attempt(question_uid, answered_at);
CREATE TABLE IF NOT EXISTS wrong_item (
  question_uid TEXT PRIMARY KEY, wrong_count INTEGER NOT NULL DEFAULT 0,
  right_streak INTEGER NOT NULL DEFAULT 0, stability REAL NOT NULL DEFAULT 0,
  difficulty REAL NOT NULL DEFAULT 0, elapsed_days REAL NOT NULL DEFAULT 0,
  due_at TEXT, master_state TEXT NOT NULL DEFAULT 'learning',
  note TEXT NOT NULL DEFAULT '', last_wrong_at TEXT
);
CREATE TABLE IF NOT EXISTS exam (
  id INTEGER PRIMARY KEY AUTOINCREMENT, bank_id TEXT NOT NULL, title TEXT,
  config TEXT NOT NULL, total_score REAL, got_score REAL,
  question_count INTEGER, duration_sec INTEGER, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_cache (
  cache_key TEXT PRIMARY KEY, question_uid TEXT NOT NULL,
  provider TEXT NOT NULL, model TEXT NOT NULL, prompt_version TEXT NOT NULL,
  result TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS import_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL,
  parsed INTEGER, accepted INTEGER, rejected INTEGER, duplicates INTEGER,
  message TEXT, imported_at TEXT NOT NULL
);
"""


def collect_files(inputs: list[str]) -> list[Path]:
    files: list[Path] = []
    for raw in inputs:
        p = Path(raw)
        if p.is_file():
            files.append(p)
        elif p.is_dir():
            files.extend(f for f in sorted(p.rglob("*")) if f.is_file())
    return files


def import_files(inputs: list[str], db_path: Path | None, bank_name: str, report_path: Path | None) -> dict:
    now = datetime.now().isoformat(timespec="seconds")
    files = collect_files(inputs)
    seen: dict[str, str] = {}
    accepted: list[CanonicalQuestion] = []
    rejected: list[dict] = []
    pending_answer: list[dict] = []
    per_file = defaultdict(lambda: Counter())
    pending_ocr: list[str] = []
    skipped: list[str] = []

    for f in files:
        ext = f.suffix.lower()
        if ext in IMAGE_EXTS:
            pending_ocr.append(str(f))
            continue
        if ext not in SUPPORTED:
            skipped.append(str(f))
            continue
        try:
            items = ADAPTERS[ext](f)
        except Exception as exc:
            rejected.append({"file": str(f), "reason": f"解析异常: {type(exc).__name__}: {exc}"})
            per_file[f.name]["error"] += 1
            continue
        per_file[f.name]["parsed"] = len(items)
        for q in items:
            errs = validate(q)
            if errs:
                rec = {"file": f.name, "loc": q.source_loc, "stem": q.stem[:80],
                       "options": q.options, "reason": "；".join(errs)}
                if not q.answer:
                    pending_answer.append(rec)
                    per_file[f.name]["pending_answer"] += 1
                else:
                    rejected.append(rec)
                    per_file[f.name]["rejected"] += 1
                continue
            if q.uid in seen:
                per_file[f.name]["duplicates"] += 1
                continue
            seen[q.uid] = q.source
            accepted.append(q)
            per_file[f.name]["accepted"] += 1

    report = {
        "generated_at": now,
        "bank": bank_name,
        "scanned_files": len(files),
        "accepted": len(accepted),
        "type_distribution": dict(Counter(q.type for q in accepted)),
        "per_file": {k: dict(v) for k, v in per_file.items()},
        "samples": [q.to_dict() for q in accepted[:3]],
        "rejected_count": len(rejected),
        "rejected_samples": rejected[:20],
        "pending_answer_count": len(pending_answer),
        "pending_answer_samples": pending_answer[:20],
        "pending_ocr": pending_ocr,
        "skipped": skipped[:20],
        "db": str(db_path) if db_path else None,
    }

    if db_path:
        db_path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(db_path)
        con.executescript(SCHEMA)
        bank_id = bank_name.strip() or "default"
        con.execute(
            "INSERT OR IGNORE INTO question_bank(id,name,source,created_at) VALUES(?,?,?,?)",
            (bank_id, bank_name, ",".join(Path(x).name for x in inputs), now),
        )
        for q in accepted:
            con.execute(
                """INSERT OR IGNORE INTO question
                (uid,bank_id,type,stem,options,answer,analysis,reference,tags,score,difficulty,source,source_loc,images,created_at)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (q.uid, bank_id, q.type, q.stem, json.dumps(q.options, ensure_ascii=False),
                 json.dumps(q.answer, ensure_ascii=False), q.analysis, q.reference,
                 json.dumps(q.tags, ensure_ascii=False), q.score, q.difficulty,
                 q.source, q.source_loc, json.dumps(q.images, ensure_ascii=False), now),
            )
        for fname, cnt in per_file.items():
            con.execute(
                "INSERT INTO import_log(source,parsed,accepted,rejected,duplicates,message,imported_at) VALUES(?,?,?,?,?,?,?)",
                (fname, cnt["parsed"], cnt["accepted"], cnt["rejected"], cnt["duplicates"], "", now),
            )
        con.commit()
        n = con.execute("SELECT COUNT(*) FROM question").fetchone()[0]
        con.close()
        report["db_total_questions"] = n

    if report_path:
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def main() -> None:
    ap = argparse.ArgumentParser(description="多格式题库统一导入引擎")
    ap.add_argument("inputs", nargs="+", help="文件或目录路径")
    ap.add_argument("--db", default=None, help="输出 SQLite 路径；不传只做预览")
    ap.add_argument("--bank", default="配电安规题库", help="题库ID/名称")
    ap.add_argument("--report", default=None, help="JSON 报告路径")
    args = ap.parse_args()
    t0 = time.time()
    rep = import_files(args.inputs, Path(args.db) if args.db else None, args.bank,
                       Path(args.report) if args.report else None)
    print(json.dumps({
        "scanned_files": rep["scanned_files"],
        "accepted": rep["accepted"],
        "type_distribution": rep["type_distribution"],
        "rejected_count": rep["rejected_count"],
        "db_total_questions": rep.get("db_total_questions"),
        "per_file": rep["per_file"],
        "pending_ocr_count": len(rep["pending_ocr"]),
        "elapsed_sec": round(time.time() - t0, 3),
        "report": args.report,
    }, ensure_ascii=False, indent=2))
    if rep["rejected_samples"]:
        print("--- 拒绝样例 ---")
        for r in rep["rejected_samples"][:5]:
            print(json.dumps(r, ensure_ascii=False))


if __name__ == "__main__":
    main()
