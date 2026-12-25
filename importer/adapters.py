"""多格式题库适配器：JSON / XLSX / XLS / CSV / TXT / MD / DOCX / HTML快照 / OCR图片。"""
from __future__ import annotations

import csv
import json
import re
from pathlib import Path
from typing import Any, Callable

from canonical import CanonicalQuestion, build_question, clean_text, normalize_answer, normalize_options

SUPPORTED = {".json", ".xlsx", ".xls", ".csv", ".tsv", ".txt", ".md", ".docx", ".html", ".htm"}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _as_list(v: Any) -> list[Any]:
    if v is None:
        return []
    if isinstance(v, list):
        return v
    if isinstance(v, dict):
        for k in ("questions", "items", "data", "list", "题目", "题库"):
            if k in v and isinstance(v[k], list):
                return v[k]
        return [v]
    return []


def parse_ocr_lines(items: list[dict], source: str) -> list[CanonicalQuestion]:
    """RapidOCR/PaddleOCR 行框结果 [{x,y,text,score}] → 按 y 聚行 → 按“第N题”切块。"""
    if not items or not all(isinstance(i, dict) and "text" in i and "y" in i for i in items):
        return []
    rows: list[tuple[int, str]] = []
    for item in sorted(items, key=lambda d: (d.get("y", 0), d.get("x", 0))):
        y, x, txt = int(item.get("y", 0)), int(item.get("x", 0)), clean_text(item.get("text"))
        if not txt:
            continue
        # 聚类：相近 y 合并成同一行
        placed = False
        for idx, (ry, rtxt) in enumerate(rows):
            if abs(ry - y) <= 28:
                rows[idx] = (ry, rtxt + " " + txt)
                placed = True
                break
        if not placed:
            rows.append((y, txt))
    text = "\n".join(line for _, line in rows)
    blocks = re.split(r"(?=第\s*\d+\s*题)", text)
    out: list[CanonicalQuestion] = []
    for idx, b in enumerate(blocks, 1):
        m = re.match(r"第\s*(\d+)\s*题", b)
        if not m:
            continue
        b = re.sub(r"^第\s*\d+\s*题\s*", "", b)
        b = re.sub(r"本小题\s*[\d.]+\s*分[（(]?答[案室]不确定[）)]?", "", b)
        opts = normalize_options(b)
        stem_raw = re.split(r"(?:^|\s)[A-D]\s*[．.、\)）]", b)[0]
        stem = clean_text(re.sub(r"第\s*\d+\s*题", "", stem_raw))
        if len(stem) < 6:
            continue
        out.append(CanonicalQuestion(
            uid="", source=source + "(OCR)", source_loc=f"ocr:第{m.group(1)}题",
            type="single", stem=stem, options=opts, answer=[],
        ))
    return out


def parse_json(path: Path) -> list[CanonicalQuestion]:
    raw = json.loads(path.read_text(encoding="utf-8-sig"))
    if isinstance(raw, list) and raw and isinstance(raw[0], dict) and "text" in raw[0] and "y" in raw[0]:
        return parse_ocr_lines(raw, path.name)
    out: list[CanonicalQuestion] = []
    for idx, item in enumerate(_as_list(raw), 1):
        if not isinstance(item, dict):
            continue
        src = item.get("_src") or {}
        loc = f"{src.get('sheet', '')}:{src.get('row', idx)}" if isinstance(src, dict) else f"#{idx}"
        q = build_question(
            source=path.name, source_loc=loc,
            qtype=item.get("type") or item.get("题型"),
            stem=item.get("question") or item.get("stem") or item.get("题干"),
            options=item.get("options"),
            answer=item.get("answer") or item.get("答案"),
            analysis=item.get("analysis") or item.get("解析"),
            reference=item.get("reference") or item.get("依据") or item.get("依据条款"),
            tags=item.get("tags") or item.get("知识点"),
            score=item.get("score") or item.get("分值"),
            difficulty=item.get("difficulty") or item.get("把握度"),
        )
        if q:
            out.append(q)
    return out


HEADER_ALIASES = {
    "type": ("题型", "题目类型", "type"),
    "stem": ("题干", "题目", "问题", "question", "stem", "内容"),
    "options": ("选项", "options", "备选"),
    "answer": ("答案", "正确答案", "参考答案", "answer"),
    "analysis": ("解析", "答案解析", "analysis", "解释"),
    "reference": ("依据", "依据条款", "标准条款", "reference"),
    "tags": ("知识点", "标签", "tags", "分类"),
    "score": ("分值", "分数", "score"),
    "difficulty": ("把握度", "难度", "difficulty"),
    "opin": ("记忆要点", "要点", "备注"),
}


def _map_header(cols: list[Any]) -> dict[str, int]:
    norm = [clean_text(c).lower().replace(" ", "") for c in cols]
    mapping: dict[str, int] = {}
    for field, aliases in HEADER_ALIASES.items():
        for i, h in enumerate(norm):
            if not h:
                continue
            if any(h == a.lower() or a.lower() in h for a in aliases):
                if field == "opin" and "解析" in h:
                    continue
                if field not in mapping:
                    mapping[field] = i
                break
    # 支持 A/B/C/D 独立列
    opt_cols = {c.upper(): i for i, c in enumerate(norm) if len(c) == 1 and c.upper() in "ABCDEFGHIJ"}
    if opt_cols:
        mapping["opt_cols"] = opt_cols  # type: ignore[assignment]
    return mapping


def _row_to_question(row: list[Any], mapping: dict[str, int], source: str, loc: str) -> CanonicalQuestion | None:
    def get(key: str) -> Any:
        i = mapping.get(key)
        return row[i] if i is not None and i < len(row) else None

    opts: Any = get("options")
    if "opt_cols" in mapping:
        opts = {k: row[i] for k, i in mapping["opt_cols"].items() if i < len(row) and clean_text(row[i])}
    analysis = clean_text(get("analysis"))
    opinion = clean_text(get("opin"))
    if opinion:
        analysis = (analysis + "\n记忆要点：" + opinion).strip()
    return build_question(
        source=source, source_loc=loc,
        qtype=get("type") or ("判断" if str(get("options") or "").strip() in ("", "对/错", "正确/错误") else None),
        stem=get("stem"),
        options=opts,
        answer=get("answer"),
        analysis=analysis,
        reference=get("reference"),
        tags=get("tags"),
        score=get("score"),
        difficulty=get("difficulty"),
    )


def parse_xlsx(path: Path) -> list[CanonicalQuestion]:
    out: list[CanonicalQuestion] = []
    if path.suffix.lower() == ".xls":
        import xlrd
        book = xlrd.open_workbook(str(path))
        for ws in book.sheets():
            rows = [ws.row_values(r) for r in range(ws.nrows)]
            if not rows:
                continue
            mapping = _map_header(rows[0])
            if "stem" not in mapping or "answer" not in mapping:
                continue
            for idx, row in enumerate(rows[1:], 2):
                q = _row_to_question(row, mapping, path.name, f"{ws.name}:{idx}")
                if q:
                    out.append(q)
        return out
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    for ws in wb.worksheets:
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            continue
        mapping = _map_header(list(rows[0]))
        if "stem" not in mapping or "answer" not in mapping:
            continue
        for idx, row in enumerate(rows[1:], 2):
            q = _row_to_question(list(row), mapping, path.name, f"{ws.title}:{idx}")
            if q:
                out.append(q)
    wb.close()
    return out


def parse_delimited(path: Path) -> list[CanonicalQuestion]:
    text = path.read_text(encoding="utf-8-sig")
    dialect = "excel-tab" if path.suffix.lower() == ".tsv" else "excel"
    rows = list(csv.reader(text.splitlines(), dialect=dialect))
    if not rows:
        return []
    mapping = _map_header(rows[0])
    if "stem" not in mapping or "answer" not in mapping:
        return []
    return [q for i, r in enumerate(rows[1:], 2)
            if (q := _row_to_question(r, mapping, path.name, f"line:{i}"))]


def parse_text_blocks(text: str, source: str) -> list[CanonicalQuestion]:
    """解析 A./B./C./D. + 答案：X 的通用文本块（TXT / MD / DOCX 兜底）。"""
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.I)
    blocks = re.split(r"\n\s*(?=第?\s*\d+\s*[．.、\)）]\s*|\d+\s*[．.、]\s*)", text)
    out: list[CanonicalQuestion] = []
    for idx, b in enumerate(blocks, 1):
        lines = [clean_text(x) for x in b.splitlines() if clean_text(x)]
        if not lines:
            continue
        stem_line = re.sub(r"^#+\s*", "", lines[0]).strip()
        opt_map: dict[str, str] = {}
        answer = ""
        qtype = ""
        analysis = ""
        reference = ""
        for raw_line in lines[1:]:
            line = re.sub(r"^#+\s*", "", raw_line).replace("**", "")
            line = re.sub(r"^[\-*•]\s+", "", line).strip()
            m_opt = re.match(r"^([A-Ja-j])\s*[．.、\)）:：]\s*(.+)$", line)
            m_ans = re.match(r"^(?:正确)?答案\s*[:：]\s*(.+)$", line)
            m_type = re.match(r"^题型\s*[:：]\s*(.+)$", line)
            m_ref = re.match(r"^(?:依据|标准条款)\s*[:：]\s*(.+)$", line)
            m_ana = re.match(r"^解析\s*[:：]\s*(.+)$", line)
            if m_opt:
                opt_map[m_opt.group(1).upper()] = m_opt.group(2).strip()
            elif m_ans:
                answer = m_ans.group(1).strip()
            elif m_type:
                qtype = m_type.group(1).strip()
            elif m_ref:
                reference = m_ref.group(1).strip()
            elif m_ana:
                analysis = m_ana.group(1).strip()
        if not answer:
            continue
        if not qtype:
            qtype = "多选" if len(normalize_answer(answer, "single")) > 1 else "单选"
        q = build_question(
            source=source, source_loc=f"block:{idx}", qtype=qtype,
            stem=stem_line, options=opt_map, answer=answer,
            analysis=analysis, reference=reference,
        )
        if q:
            out.append(q)
    return out


def parse_txt_or_md(path: Path) -> list[CanonicalQuestion]:
    return parse_text_blocks(path.read_text(encoding="utf-8-sig"), path.name)


def parse_docx(path: Path) -> list[CanonicalQuestion]:
    import docx
    doc = docx.Document(path)
    out: list[CanonicalQuestion] = []
    for ti, table in enumerate(doc.tables, 1):
        rows = [[c.text for c in r.cells] for r in table.rows]
        if len(rows) < 2:
            continue
        mapping = _map_header(rows[0])
        if "stem" in mapping and "answer" in mapping:
            for ri, row in enumerate(rows[1:], 2):
                q = _row_to_question(row, mapping, path.name, f"table{ti}:{ri}")
                if q:
                    out.append(q)
    if not out:
        out = parse_text_blocks("\n".join(p.text for p in doc.paragraphs), path.name)
    return out


def parse_html(path: Path) -> list[CanonicalQuestion]:
    """支持 eLearning(item-panel-all-wrap) / 国网题库(TMTitle) / 通用 DOM。"""
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(path.read_bytes(), "lxml")
    out: list[CanonicalQuestion] = []
    panels = soup.select(".question-panel-middle")
    for idx, p in enumerate(panels, 1):
        steam = p.select_one(".question-steam")
        stem = clean_text(steam.get_text(" ", strip=True)) if steam else ""
        stem = re.sub(r"^\s*\d+\s*[．.、]\s*", "", stem)
        stem = re.sub(r"[（(]\s*[\d.]+\s*分\s*[）)]\s*$", "", stem).strip()
        opts: dict[str, str] = {}
        for li in p.select(".question-options li"):
            inp = li.find("input")
            label = li.select_one(".item-details")
            letter = clean_text(inp.get("value")) if inp else ""
            val = clean_text(label.get_text(" ", strip=True)) if label else clean_text(li.get_text(" ", strip=True))
            val = re.sub(r"^[A-J]\s*[．.、\)）:：]\s*", "", val)
            if letter and val:
                opts[letter.upper()] = val
        ans = ""
        for inp in p.select("input[checked], input.selected-no.checked"):
            ans += clean_text(inp.get("value"))
        wrap = p.find_parent(class_="item-panel-all-wrap")
        dtype = clean_text(wrap.get("data-type")) if wrap else ""
        qtype = {"radio": "单选", "checkbox": "多选"}.get(dtype, "单选")
        q = build_question(
            source=path.name, source_loc=f"item:{idx}", qtype=qtype,
            stem=stem, options=opts, answer=ans,
        )
        if q:
            out.append(q)
        elif stem and opts:
            out.append(CanonicalQuestion(
                uid="", source=path.name, source_loc=f"item:{idx}",
                type="single", stem=stem, options=opts, answer=[],
            ))
    if not out:
        for idx, title in enumerate(soup.select("[id^='iTMTitle_']"), 1):
            key = title.get("id", "").replace("iTMTitle_", "")
            stem = clean_text(title.get_text(" ", strip=True))
            content = soup.find(id=f"iTMContent_{key}") or soup.find(id=f"TMContent_{key}")
            opts = normalize_options(clean_text(content.get_text(" ", strip=True))) if content else {}
            # 国网页面答案通常藏在脚本或后续页面；此处仅记录缺答案项，不臆造
            out.append(build_question(
                source=path.name, source_loc=f"TMTitle:{key}", qtype="单选",
                stem=stem, options=opts, answer="",
            ) or CanonicalQuestion(
                uid="", source=path.name, source_loc=f"TMTitle:{key}",
                type="single", stem=stem, options=opts, answer=[],
            ))
    return out


ADAPTERS: dict[str, Callable[[Path], list[CanonicalQuestion]]] = {
    ".json": parse_json,
    ".xlsx": parse_xlsx,
    ".xls": parse_xlsx,
    ".csv": parse_delimited,
    ".tsv": parse_delimited,
    ".txt": parse_txt_or_md,
    ".md": parse_txt_or_md,
    ".docx": parse_docx,
    ".html": parse_html,
    ".htm": parse_html,
}
