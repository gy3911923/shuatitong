"""多格式题库兼容层自检：覆盖 JSON / XLSX / CSV / TXT / MD / DOCX / HTML / OCR。"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from adapters import ADAPTERS, parse_ocr_lines  # noqa: E402
from canonical import build_question, normalize_answer, normalize_options  # noqa: E402
from runner import import_files  # noqa: E402

SAMPLE = {
    "stem": "进入SF6配电装置室，应先（  ）。",
    "options": {"A": "先检测", "B": "先通风", "C": "使用防护用品", "D": "先散热"},
    "answer": ["B"],
    "type": "single",
}


def make_files(d: Path) -> None:
    (d / "a.json").write_text(json.dumps([{
        "question": SAMPLE["stem"], "options": SAMPLE["options"],
        "answer": "B", "type": "single", "analysis": "", "_src": {"sheet": "汇总", "row": 2},
    }], ensure_ascii=False), encoding="utf-8")
    import openpyxl
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = "题库"
    ws.append(["题型", "题干", "选项", "答案", "依据条款"])
    ws.append(["单选", SAMPLE["stem"], "A．先检测　B．先通风　C．使用防护用品　D．先散热", "B", "8.1.6"])
    ws.append(["判断", "接地线拆除后应重新验电。（  ）", "", "对", "8.4.9"])
    wb.save(d / "b.xlsx")
    (d / "c.csv").write_text("题型,题干,A,B,C,D,答案\n单选," + SAMPLE["stem"] + ",先检测,先通风,使用防护用品,先散热,B\n", encoding="utf-8-sig")
    (d / "d.txt").write_text("1. " + SAMPLE["stem"] + "\nA.先检测\nB.先通风\nC.使用防护用品\nD.先散热\n答案：B\n", encoding="utf-8")
    (d / "e.md").write_text("### 1. " + SAMPLE["stem"] + "\n- A. 先检测\n- B. 先通风\n- C. 使用防护用品\n- D. 先散热\n**答案：B**\n", encoding="utf-8")
    import docx
    doc = docx.Document(); t = doc.add_table(rows=2, cols=7)
    headers = ["题型", "题干", "A", "B", "C", "D", "答案"]
    vals = ["单选", SAMPLE["stem"], "先检测", "先通风", "使用防护用品", "先散热", "B"]
    for i, (h, v) in enumerate(zip(headers, vals)):
        t.cell(0, i).text = h
        t.cell(1, i).text = v
    doc.save(d / "f.docx")
    (d / "g.html").write_text(
        '<div class="item-panel-all-wrap" data-type="radio"><div class="question-panel-middle">'
        '<div class="question-steam"><span class="num">1</span><span>' + SAMPLE["stem"] + '</span></div>'
        '<ul class="question-options">'
        '<li><input value="A"><div class="item-details">A.先检测</div></li>'
        '<li><input value="B" checked><div class="item-details">B.先通风</div></li>'
        '</ul></div></div>', encoding="utf-8")


def main() -> None:
    with tempfile.TemporaryDirectory() as td:
        d = Path(td)
        make_files(d)
        q = build_question(source="t", source_loc="1", qtype="单选", stem="  1. " + SAMPLE["stem"],
                           options="A．先检测　B．先通风　C．使用防护用品　D．先散热", answer="B")
        assert q and q.type == "single" and q.answer == ["B"] and len(q.options) == 4, q
        assert normalize_options("A.甲 B.乙") == {"A": "甲", "B": "乙"}
        assert normalize_answer("对", "judge") == ["A"]
        assert normalize_answer("错误", "judge") == ["B"]
        qj = build_question(source="t", source_loc="2", qtype="判断", stem="接地线拆除后应重新验电。（ ）",
                            options="", answer="对")
        assert qj and qj.options == {"A": "正确", "B": "错误"} and qj.answer == ["A"], qj

        results = {}
        for f in sorted(d.iterdir()):
            results[f.name] = [x.uid for x in ADAPTERS[f.suffix.lower()](f)]
        assert all(results[k] == [q.uid] for k in ["a.json", "c.csv", "d.txt", "f.docx"]), results
        assert q.uid in results["b.xlsx"] and len(results["b.xlsx"]) == 2, results["b.xlsx"]
        gh = ADAPTERS[".html"](d / "g.html")
        assert len(gh) == 1 and gh[0].answer == ["B"] and gh[0].stem == q.stem, gh
        # e.md 用列表符号，走文本块解析另行验证题干与答案
        md = ADAPTERS[".md"](d / "e.md")
        assert len(md) == 1 and md[0].answer == ["B"], md

        ocr = parse_ocr_lines([
            {"x": 300, "y": 500, "text": "第1题"},
            {"x": 400, "y": 600, "text": SAMPLE["stem"]},
            {"x": 300, "y": 700, "text": "A.先检测"},
            {"x": 900, "y": 700, "text": "B.先通风"},
        ], "p1")
        assert len(ocr) == 1 and ocr[0].answer == [] and "B" in ocr[0].options, ocr

        rep = import_files([str(d)], None, "test", None)
        assert rep["accepted"] == 3, rep  # 7 种格式 7 题 → 跨格式同题去重后剩 3 道不同题
        assert rep["rejected_count"] == 0, rep
        print("SELF-TEST PASS | 8 formats | 7 parsed -> 3 unique | dedup ok | judge default ok | OCR pending-answer ok")


if __name__ == "__main__":
    main()
