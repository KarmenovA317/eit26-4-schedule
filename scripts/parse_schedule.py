"""Parse EIT26-4 schedule from '1-курс с изменениями.pdf' using cell geometry (pdfplumber).

Layout notes (verified visually on 200-dpi renders):
- One wide Excel sheet with days side-by-side was printed page by page, so the
  trailing DEU column(s) of day N spill onto the LEFT edge of page N+1.
- Cells are located by drawn table lines, so merged cells keep their full span.
"""
import json, re, sys
from datetime import date
import pdfplumber

PDF, OUT = sys.argv[1], sys.argv[2]
SLOTS = [("08:00", "09:30"), ("10:00", "11:30"), ("12:30", "14:00"), ("14:30", "16:00"), ("16:30", "18:00")]
DAY_NAMES = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"]
# DEU columns: (page, x0, x1, level, weekday index)
DEU_COLS = [
    (1, 636.5, 709.5, "A2", 0), (1, 709.5, 782.5, "B1/B2", 0),
    (2, 652.8, 721.0, "A2", 1), (3, 43.4, 115.3, "B1/B2", 1),
    (3, 716.9, 789.3, "A2", 2), (4, 43.4, 108.6, "B1/B2", 2),
    (4, 725.3, 790.5, "A2", 3), (5, 43.3, 107.2, "B1/B2", 3),
    (6, 43.4, 105.7, "A2", 4), (6, 105.7, 169.9, "B1/B2", 4),
    (6, 653.6, 691.7, "A2", 5), (6, 691.7, 729.9, "B1/B2", 5),
]
DEU_ROOM = {"Лукас": "D205", "Ержигит": "D302"}
SUBJECT_NAMES = {"EE": "Электротехника", "STEM": "STEM", "HIS": "История Казахстана",
                 "KAZ": "Казахский язык", "DEU": "Немецкий язык"}
TIME_RE = re.compile(r"^\d{1,2}:\d{2}-\d{1,2}:\d{2}$")
DATE_RE = re.compile(r"^(\d{1,2})\.(\d{1,2})\.(\d{4})$")
warnings = []

def norm(t):
    t = " ".join(t.split())
    t = t.replace("ЕЕ", "EE").replace("А/2", "A/2").replace("В1/В2", "B1/B2")
    return t

def cells_of(page):
    out = []
    for tb in page.find_tables({"vertical_strategy": "lines", "horizontal_strategy": "lines",
                                "snap_tolerance": 3, "join_tolerance": 3, "intersection_tolerance": 4}):
        for x0, top, x1, bot in tb.cells:
            txt = page.crop((x0 + .5, top + .5, x1 - .5, bot - .5)).extract_text() or ""
            out.append(dict(x0=x0, x1=x1, top=top, bot=bot, t=norm(txt)))
    return out

def ovl(a0, a1, b0, b1):
    return max(0.0, min(a1, b1) - max(a0, b0))

def lists_eit4(t):
    m = re.search(r"EIT26-([\d,]+)", t)
    return bool(m) and "4" in m.group(1).split(",")

def parse_lesson(t):
    toks = t.split()
    subj = toks[0]
    rooms = re.findall(r"(?:[ДDБB]\s?\d{3}|(?<![\d-])\d{3}(?!\d))", t)
    rooms = list(dict.fromkeys(r.replace(" ", "") for r in rooms))
    les = dict(subject=subj, subjectName=SUBJECT_NAMES.get(subj, subj), type="class",
               teacher=None, room=rooms[0] if rooms else None,
               kazLevel=None, deuLevel=None, labGroup=None, groups=None, raw=t)
    if subj == "EE":
        if "лекция" in t: les["type"] = "lecture"
        elif "практика" in t: les["type"] = "practice"
        elif "лаб" in t:
            les["type"] = "lab"
            m = re.search(r"п([12])", t)
            les["labGroup"] = f"p{m.group(1)}" if m else None
    elif subj == "HIS":
        les["type"] = "lecture" if re.search(r"\bL\b", t) else "practice"
    elif subj == "STEM":
        m = re.match(r"STEM\s+(.+?)\s+[ДD]\s?\d{3}", t)
        les["teacher"] = m.group(1) if m else None
    elif subj == "KAZ":
        les["type"] = "language"
        les["kazLevel"] = "A2" if " A2 " in f" {t} " else "B1/B2"
        g = re.search(r"((?:EIT|BMT)26-[\d,]+(?:\s+(?:EIT|BMT)26-[\d,]+)*)", t)
        les["groups"] = g.group(1) if g else None
    return les

TYPE_LABEL = {"lecture": "Лекция", "practice": "Практика", "lab": "Лаб", "language": "Язык", "class": "Занятие"}

pdf = pdfplumber.open(PDF)
days = {}  # date -> day dict
for pi, page in enumerate(pdf.pages, start=1):
    cells = cells_of(page)
    weekday = pi - 1
    # group columns from header cells
    cols = {}
    for c in cells:
        if re.fullmatch(r"(EIT26-[1-4]|BI26-1)", c["t"]) and c["t"] not in cols:
            cols[c["t"]] = (c["x0"], c["x1"])
    e4 = cols["EIT26-4"]
    date_cells = sorted([c for c in cells if DATE_RE.match(c["t"])], key=lambda c: c["top"])
    dx = date_cells[0]["x0"]
    time_cells = [c for c in cells if abs(c["x0"] - dx) < 2 and re.search(r"\d{1,2}:\d{2}-\d{1,2}:\d{2}$", c["t"])]
    for wi, dc in enumerate(date_cells):
        mo, dd, yy = map(int, DATE_RE.match(dc["t"]).groups())
        d = date(yy, mo, dd)
        assert d.weekday() == weekday, (d, weekday)
        nxt = date_cells[wi + 1]["top"] if wi + 1 < len(date_cells) else 1e9
        rows = sorted([c for c in time_cells if dc["bot"] - 1 <= c["top"] < nxt], key=lambda c: c["top"])
        assert len(rows) == 5, (pi, d, len(rows))
        lessons = []
        def add(slot_i, les):
            key = (slot_i + 1, les["raw"], les.get("deuLevel"))
            if any((l["slot"], l["raw"], l.get("deuLevel")) == key for l in lessons): return
            st, en = SLOTS[slot_i]
            les.update(slot=slot_i + 1, start=st, end=en, typeLabel=TYPE_LABEL[les["type"]])
            lessons.append(les)
        for si, r in enumerate(rows):
            for c in cells:
                if not c["t"] or c in rows or c is dc: continue
                if ovl(c["top"], c["bot"], r["top"], r["bot"]) < 3: continue
                if DATE_RE.match(c["t"]) or c in time_cells: continue
                if re.fullmatch(r"(EIT26-\d|BI26-1|A/2|B1/B2|[А-ЯЁ]+)", c["t"]): continue
                spans_rows = sum(ovl(c["top"], c["bot"], rr["top"], rr["bot"]) >= 3 for rr in rows)
                in_e4 = ovl(c["x0"], c["x1"], *e4) >= 0.5 * (e4[1] - e4[0])
                named = lists_eit4(c["t"])
                if in_e4 or named:
                    if spans_rows > 1: warnings.append(f"{d} multi-row cell: {c['t']}")
                    if c["t"].startswith("KAZ") and c["t"].count("EIT26") and not named:
                        warnings.append(f"{d} {SLOTS[si][0]} KAZ in EIT26-4 column without EIT26-4 in text: {c['t']}")
                    if not in_e4:
                        warnings.append(f"{d} {SLOTS[si][0]} included by group name (outside EIT26-4 column): {c['t']}")
                    les = parse_lesson(c["t"])
                    les["columns"] = [g for g, (gx0, gx1) in cols.items()
                                      if ovl(c["x0"], c["x1"], gx0, gx1) >= 0.5 * (gx1 - gx0)]
                    add(si, les)
            # DEU
            for (p, x0, x1, lvl, wd) in DEU_COLS:
                if p != pi: continue
                for c in cells:
                    tnames = [n for n in DEU_ROOM if n in c["t"]]
                    if len(tnames) != 1: continue
                    if ovl(c["top"], c["bot"], r["top"], r["bot"]) < 3: continue
                    if ovl(c["x0"], c["x1"], x0, x1) < 0.5 * (x1 - x0): continue
                    target = d if wd == weekday else None
                    if target is None:  # spilled column from previous day (same week row block)
                        target = date.fromordinal(d.toordinal() - 1)
                    teacher = tnames[0]
                    # merged across both level columns -> both levels
                    both = c["x1"] - c["x0"] > 1.6 * (x1 - x0)
                    les = dict(subject="DEU", subjectName=SUBJECT_NAMES["DEU"], type="language",
                               teacher=teacher, room=DEU_ROOM.get(teacher), kazLevel=None,
                               deuLevel="all" if both else lvl, labGroup=None, groups=None, columns=[],
                               raw=f"DEU {teacher} {DEU_ROOM.get(teacher)}")
                    st, en = SLOTS[si]
                    les.update(slot=si + 1, start=st, end=en, typeLabel="Язык")
                    days.setdefault(target.isoformat(), []).append(les)
        days.setdefault(d.isoformat(), [])
        days[d.isoformat()].extend(lessons)

# dedupe DEU (merged cells seen from two columns)
weeks = []
all_dates = sorted(days)
HOLIDAYS = {"2026-12-16": "День Независимости"}
for wn in range(13, 18):
    ws = all_dates[(wn - 13) * 6:(wn - 12) * 6]
    wk = dict(week=wn, start=ws[0], end=ws[-1], days=[])
    for i, ds in enumerate(ws):
        seen, ls = set(), []
        for l in sorted(days[ds], key=lambda l: (l["slot"], l["subject"], l.get("deuLevel") or "", l.get("kazLevel") or "")):
            k = (l["slot"], l["raw"], l["deuLevel"])
            if k in seen: continue
            seen.add(k); ls.append(l)
        for j, l in enumerate(ls):
            l["id"] = f"{ds}-{l['slot']}-{j}"
        day = dict(date=ds, weekday=i + 1, name=DAY_NAMES[i], lessons=ls)
        if ds in HOLIDAYS: day["holiday"] = HOLIDAYS[ds]
        wk["days"].append(day)
    weeks.append(wk)

data = dict(group="EIT26-4", timezone="Asia/Almaty", source="1-курс с изменениями.pdf",
            slots=[dict(n=i + 1, start=s, end=e) for i, (s, e) in enumerate(SLOTS)], weeks=weeks)
json.dump(data, open(OUT, "w"), ensure_ascii=False, indent=1)

# ---- summary ----
def short(l):
    tag = {"lecture": "лек", "practice": "пр", "lab": f"лаб {l['labGroup'] or ''}".strip(), "language": l.get("kazLevel") or l.get("deuLevel") or "", "class": l.get("teacher") or ""}[l["type"]]
    return f"{l['subject']}[{tag}] {l['room'] or '—'}"
total = 0
for wk in weeks:
    n = sum(len(d["lessons"]) for d in wk["days"])
    total += n
    print(f"\n=== Неделя {wk['week']} ({wk['start']} — {wk['end']}) · {n} пар ===")
    for d in wk["days"]:
        if d.get("holiday"): print(f"  {d['name'][:2]} {d['date'][5:]}: 🎉 {d['holiday']} — пар нет"); continue
        if not d["lessons"]: print(f"  {d['name'][:2]} {d['date'][5:]}: — пар нет"); continue
        print(f"  {d['name'][:2]} {d['date'][5:]}:")
        for slot in range(1, 6):
            ls = [l for l in d["lessons"] if l["slot"] == slot]
            if ls: print(f"     {SLOTS[slot-1][0]}  " + "  |  ".join(short(l) for l in ls))
print(f"\nВсего записей: {total}")
if warnings:
    print("\nЗамечания парсера:")
    for w in dict.fromkeys(warnings): print("  •", w)
