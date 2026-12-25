"""从 quiz.db 导出移动端 App 所需的题库与分库元数据。"""
import json
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data/quiz.db"
OUT = ROOT / "app/bank_data.js"

BANK_META = [
    ("bank_liangzhongren", "两种人考试题库 2025·配电", "两种人考试题库2025-配电-v20251223.json", "配电两种人年度考试清洗题库，含单选、多选与判断"),
    ("bank_angui", "配电安规题库（第一批30题）", "配电安规题库_第一批30题（含答案与依据）.xlsx", "含安规依据条款与记忆要点，适合精读与错题复盘"),
    ("bank_baoming", "保命题库·配电两种人", "保命题库-配电两种人-v20251223.json", "保命安规高频考点，考前速刷"),
]


def safe_id(s: str) -> str:
    return "b_" + re.sub(r"[^0-9a-zA-Z]+", "_", s).strip("_").lower()[:24]


def main():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    rows = [dict(r) for r in con.execute("SELECT * FROM question ORDER BY source, uid")]
    con.close()

    source_to_bank = {src: bid for bid, name, src, desc in BANK_META}
    banks = []
    for bid, name, src, desc in BANK_META:
        banks.append({
            "id": bid,
            "name": name,
            "desc": desc,
            "source": src,
            "builtin": True,
            "count": sum(1 for r in rows if r["source"] == src),
        })

    seen = set()
    questions = []
    for r in rows:
        bid = source_to_bank.get(r["source"]) or safe_id(r["source"] or "custom")
        if bid not in {b["id"] for b in banks}:
            banks.append({
                "id": bid, "name": (r["source"] or "自定义题库").rsplit(".", 1)[0],
                "desc": "用户导入题库", "source": r["source"], "builtin": True,
                "count": sum(1 for x in rows if (source_to_bank.get(x["source"]) or safe_id(x["source"] or "custom")) == bid),
            })
        for k in ("options", "answer", "tags", "images"):
            r[k] = json.loads(r[k] or ("[]" if k in ("tags", "images") else "{}"))
        num = 0
        m = re.search(r":(\d+)$", r["source_loc"] or "")
        if m:
            num = int(m.group(1))
        r["bank_id"] = bid
        r["num"] = num or len(questions) + 1
        r.pop("created_at", None)
        questions.append(r)

    # 每库内按原始题号排序并重编连续序号
    for b in banks:
        sub = sorted([q for q in questions if q["bank_id"] == b["id"]], key=lambda x: (x["num"], x["uid"]))
        b["count"] = len(sub)
        for i, q in enumerate(sub, 1):
            q["num"] = i

    # 导出数组必须按「题库顺序 + 题号」排好：前端 qsOfBank/allQuestions 直接按数组顺序出题，
    # 数据库 SELECT 的 uid 哈希序会让顺序练习变成乱序（v5.2 之前的缺陷）
    bank_order = {b["id"]: i for i, b in enumerate(banks)}
    questions.sort(key=lambda q: (bank_order.get(q["bank_id"], len(banks)), q["num"], q["uid"]))

    js = "window.__BANKS__=" + json.dumps(banks, ensure_ascii=False, separators=(",", ":")) + ";\n"
    js += "window.__BANK__=" + json.dumps(questions, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT.write_text(js, encoding="utf-8")
    print("banks:", [(b["id"], b["name"], b["count"]) for b in banks])
    print("questions:", len(questions), "bytes:", OUT.stat().st_size)


if __name__ == "__main__":
    main()
