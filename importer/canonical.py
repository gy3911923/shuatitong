"""统一题目模型（CanonicalQuestion）：所有来源格式先归一到本模型再入库。"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import asdict, dataclass, field
from typing import Any

TYPE_ALIAS = {
    "single": "single", "单选": "single", "单选题": "single", "单项选择": "single",
    "radion": "single", "radio": "single", "选择题": "single",
    "multiple": "multiple", "多选": "multiple", "多选题": "multiple", "多项选择": "multiple",
    "checkbox": "multiple", "不定项": "multiple", "多选/不定项": "multiple",
    "judge": "judge", "判断": "judge", "判断题": "judge", "是非": "judge", "truefalse": "judge",
    "fill": "fill", "填空": "fill", "填空题": "fill",
    "short": "short", "简答": "short", "简答题": "short", "问答": "short",
}
BOOL_TRUE = {"对", "正确", "是", "√", "t", "true", "y", "yes", "1", "a"}
BOOL_FALSE = {"错", "错误", "否", "×", "f", "false", "n", "no", "0", "b"}
OPT_KEYS = "ABCDEFGHIJ"


@dataclass
class CanonicalQuestion:
    uid: str
    source: str                 # 来源文件名
    source_loc: str             # sheet:row / line / item_id
    type: str                   # single | multiple | judge | fill | short
    stem: str
    options: dict[str, str] = field(default_factory=dict)
    answer: list[str] = field(default_factory=list)
    analysis: str = ""
    reference: str = ""
    tags: list[str] = field(default_factory=list)
    score: float | None = None
    difficulty: str = ""
    images: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), ensure_ascii=False)


def clean_text(v: Any) -> str:
    if v is None:
        return ""
    s = str(v)
    s = s.replace("\u3000", " ").replace("\xa0", " ").replace("\r\n", "\n").replace("\r", "\n")
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip()


def normalize_type(v: Any, default: str = "single") -> str:
    s = clean_text(v).lower().replace(" ", "")
    if not s:
        return default
    for k, val in TYPE_ALIAS.items():
        if k in s:
            return val
    return default


def normalize_stem(v: Any) -> str:
    s = clean_text(v)
    s = re.sub(r"^\s*(?:第\s*\d+\s*[题\.、]|\d+\s*[．.、\)）]?\s+(?=[\u4e00-\u9fa5（(]))", "", s)
    s = re.sub(r"[（(]\s*[）)]\s*$", "", s)   # 去掉末尾空括号
    return s.strip()


def normalize_options(raw: Any) -> dict[str, str]:
    """接受 dict / list / 'A．xx　B．yy' 混合串，输出有序 A..J 字典。"""
    out: dict[str, str] = {}
    if raw is None:
        return out
    if isinstance(raw, dict):
        for k, v in raw.items():
            key = clean_text(k).upper().rstrip(".．、)）:")
            key = key[-1] if key and key[-1] in OPT_KEYS else ""
            if key and clean_text(v):
                out[key] = clean_text(v)
        return dict(sorted(out.items()))
    if isinstance(raw, (list, tuple)):
        for idx, item in enumerate(raw):
            if idx < len(OPT_KEYS) and clean_text(item):
                out[OPT_KEYS[idx]] = clean_text(item)
        return out
    s = clean_text(raw)
    # 匹配 A./A．/A、/A) 等选项起点；中文全角字母一并转半角
    s = s.translate(str.maketrans("ＡＢＣＤＥＦＧＨＩＪ", "ABCDEFGHIJ"))
    marks = list(re.finditer(r"(?:^|[\s\u3000])([A-J])\s*[．.、\)）:：]\s*", s))
    if not marks:
        return out
    for i, m in enumerate(marks):
        start = m.end()
        end = marks[i + 1].start() if i + 1 < len(marks) else len(s)
        val = s[start:end].strip()
        # 若尾部粘了答案/依据等字段，由上层先切分，这里仅做安全截断
        val = re.split(r"\s*【(?:答案|解析|依据)", val)[0].strip()
        if val:
            out[m.group(1)] = val
    return out


def normalize_answer(raw: Any, qtype: str) -> list[str]:
    s = clean_text(raw).upper().translate(str.maketrans("ＡＢＣＤＥＦＧＨＩＪ", "ABCDEFGHIJ"))
    if not s:
        return []
    if qtype == "judge":
        low = s.lower()
        if low in BOOL_TRUE:
            return ["A"]
        if low in BOOL_FALSE:
            return ["B"]
    s = re.sub(r"(?:答案|正确答案|参考答案)\s*[:：]?\s*", "", s)
    if qtype == "judge" and s in BOOL_TRUE:
        return ["A"]
    if qtype == "judge" and s in BOOL_FALSE:
        return ["B"]
    letters = re.findall(r"[A-J]", s)
    if letters:
        return sorted(set(letters))
    return [s]


def make_uid(source: str, stem: str, options: dict[str, str]) -> str:
    basis = json.dumps(
        {"stem": normalize_stem(stem), "options": options}, ensure_ascii=False, sort_keys=True
    )
    return hashlib.sha256(basis.encode("utf-8")).hexdigest()[:20]


def build_question(
    *,
    source: str,
    source_loc: str,
    qtype: Any,
    stem: Any,
    options: Any = None,
    answer: Any = None,
    analysis: Any = "",
    reference: Any = "",
    tags: Any = None,
    score: Any = None,
    difficulty: Any = "",
    images: Any = None,
) -> CanonicalQuestion | None:
    stem = normalize_stem(stem)
    if len(stem) < 4:
        return None
    qtype = normalize_type(qtype)
    opts = normalize_options(options)
    ans = normalize_answer(answer, qtype)
    if not ans:
        return None
    if qtype == "judge" and not opts:
        opts = {"A": "正确", "B": "错误"}
    if qtype in ("single", "multiple", "judge"):
        if opts and any(a not in opts for a in ans):
            return None
        if qtype == "single" and len(ans) > 1:
            qtype = "multiple"
    try:
        score_val = float(score) if score not in (None, "") else None
    except (TypeError, ValueError):
        score_val = None
    tag_list = [clean_text(t) for t in tags if clean_text(t)] if isinstance(tags, (list, tuple, set)) else (
        [clean_text(tags)] if clean_text(tags) else []
    )
    img_list = [clean_text(i) for i in images if clean_text(i)] if isinstance(images, (list, tuple, set)) else (
        [clean_text(images)] if clean_text(images) else []
    )
    return CanonicalQuestion(
        uid=make_uid(source, stem, opts),
        source=clean_text(source),
        source_loc=clean_text(source_loc),
        type=qtype,
        stem=stem,
        options=opts,
        answer=ans,
        analysis=clean_text(analysis),
        reference=clean_text(reference),
        tags=tag_list,
        score=score_val,
        difficulty=clean_text(difficulty),
        images=img_list,
    )


def validate(q: CanonicalQuestion) -> list[str]:
    """返回问题列表；空列表表示合格。"""
    errs: list[str] = []
    if len(q.stem) < 4:
        errs.append("题干过短")
    if not q.answer:
        errs.append("缺答案")
    if q.type in ("single", "multiple", "judge"):
        if len(q.options) < 2:
            errs.append("选项不足")
        if any(a not in q.options for a in q.answer):
            errs.append("答案不在选项中")
        if q.type == "single" and len(q.answer) != 1:
            errs.append("单选多答案")
    return errs
