"""Parse ALL 1st-year groups from '1-курс с изменениями.pdf' using table cell geometry (pdfplumber).

Layout notes (verified visually on 200/300-dpi renders):
- One wide Excel sheet with days side-by-side was printed page by page, so the
  trailing DEU column(s) of day N spill onto the LEFT edge of page N+1.
  Proof: overflowing glyphs of "D302"/"D 205" continue across page borders in the same row.
- Cells come from drawn table lines, so merged cells keep their full span; a lesson
  is assigned to every group column it covers, plus every group named in its text
  (e.g. "KAZ A2 EIT26-3,4 BMT26-1" -> EIT26-3, EIT26-4, BI26-1).
- DEU columns (A/2, B1/B2) are not tied to a group -> assigned to all groups.
  A DEU cell spanning both level columns becomes two lessons (A2 and B1/B2).

Usage: python scripts/parse_schedule.py "1-курс с изменениями.pdf" public/data/schedule.json
"""
import json, re, sys
from collections import defaultdict
from datetime import date, datetime, timezone
import pdfplumber

PDF, OUT = sys.argv[1], sys.argv[2]
GROUPS = ["EIT26-1", "EIT26-2", "EIT26-3", "EIT26-4", "BI26-1"]
ALIASES = {"BMT26-1": "BI26-1", "ВМТ26-1": "BI26-1"}  # KAZ cells name BI26-1 as BMT26-1
SLOTS = [("08:00", "09:30"), ("10:00", "11:30"), ("12:30", "14:00"), ("14:30", "16:00"), ("16:30", "18:00")]
# DEU columns: (page, x0, x1, level, weekday index of the day they belong to)
DEU_COLS = [
    (1, 636.5, 709.5, "A2", 0), (1, 709.5, 782.5, "B1/B2", 0),
    (2, 652.8, 721.0, "A2", 1), (3, 43.4, 115.3, "B1/B2", 1),
    (3, 716.9, 789.3, "A2", 2), (4, 43.4, 108.6, "B1/B2", 2),
    (4, 725.3, 790.5, "A2", 3), (5, 43.3, 107.2, "B1/B2", 3),
    (6, 43.4, 105.7, "A2", 4), (6, 105.7, 169.9, "B1/B2", 4),
    (6, 653.6, 691.7, "A2", 5), (6, 691.7, 729.9, "B1/B2", 5),
]
DEU_ROOM = {"Лукас": "D205", "Ержигит": "D302"}
HOLIDAYS = {"2026-12-16": "День Независимости"}
DATE_RE = re.compile(r"^(\d{1,2})\.(\d{1,2})\.(\d{4})$")
TIME_TAIL = re.compile(r"\d{1,2}:\d{2}-\d{1,2}:\d{2}$")
HEADER_RE = re.compile(r"^(EIT26-\d|BI26-1|A/2|B1/B2|[А-ЯЁ]+)$")
notes = []


def norm(t):
    t = " ".join(t.split())
    return t.replace("ЕЕ", "EE").replace("А/2", "A/2").replace("В1/В2", "B1/B2").replace("ВМТ", "BMT")


def ovl(a0, a1, b0, b1):
    return max(0.0, min(a1, b1) - max(a0, b0))


def named_groups(t):
    """Groups explicitly listed in cell text: 'EIT26-3,4 BMT26-1' -> {EIT26-3, EIT26-4, BI26-1}."""
    out = set()
    for pre, nums in re.findall(r"(EIT|BMT|BI)-?26-([\d,]+)", t):
        for n in nums.split(","):
            if n:
                out.add(ALIASES.get(f"{pre}26-{n}", f"{pre}26-{n}"))
    return out


def parse_text(t):
    subj = t.split()[0]
    rooms = re.findall(r"(?:[ДDБB]\s?\d{3}|(?<![\d-])\d{3}(?!\d))", t)
    rooms = list(dict.fromkeys(r.replace(" ", "") for r in rooms))
    les = dict(subject=subj, type="class", labGroup=None, level=None, teacher=None, room=rooms[0] if rooms else None)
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
        les["level"] = "A2" if re.search(r"\bA2\b", t) else "B1/B2"
    return les


pdf = pdfplumber.open(PDF)
lessons, days = [], {}

for pi, page in enumerate(pdf.pages, start=1):
    weekday = pi - 1
    cells = []
    for tb in page.find_tables({"vertical_strategy": "lines", "horizontal_strategy": "lines",
                                "snap_tolerance": 3, "join_tolerance": 3, "intersection_tolerance": 4}):
        for x0, top, x1, bot in tb.cells:
            txt = page.crop((x0 + .5, top + .5, x1 - .5, bot - .5)).extract_text() or ""
            cells.append(dict(x0=x0, x1=x1, top=top, bot=bot, t=norm(txt)))
    cols = {}
    for c in cells:
        if c["t"] in GROUPS and c["t"] not in cols:
            cols[c["t"]] = (c["x0"], c["x1"])
    assert set(cols) == set(GROUPS), (pi, cols)
    date_cells = sorted([c for c in cells if DATE_RE.match(c["t"])], key=lambda c: c["top"])
    dx = date_cells[0]["x0"]
    time_cells = [c for c in cells if abs(c["x0"] - dx) < 2 and TIME_TAIL.search(c["t"])]

    for wi, dc in enumerate(date_cells):
        mo, dd, yy = map(int, DATE_RE.match(dc["t"]).groups())
        d = date(yy, mo, dd)
        assert d.weekday() == weekday, (d, weekday)
        nxt = date_cells[wi + 1]["top"] if wi + 1 < len(date_cells) else 1e9
        rows = sorted([c for c in time_cells if dc["bot"] - 1 <= c["top"] < nxt], key=lambda c: c["top"])
        assert len(rows) == 5, (pi, d, len(rows))
        days.setdefault(d.isoformat(), {"week": 13 + wi})
        week_top, week_bot = rows[0]["top"], rows[-1]["bot"]

        for c in cells:
            t = c["t"]
            if not t or c in time_cells or DATE_RE.match(t) or HEADER_RE.match(t): continue
            if c["x0"] < dx:  # left spill columns (DEU of previous day) handled below
                continue
            hit = [si for si, r in enumerate(rows) if ovl(c["top"], c["bot"], r["top"], r["bot"]) >= 3]
            if not hit: continue
            if "DEU" in t or any(n in t for n in DEU_ROOM):
                continue  # DEU handled via column map
            spanned = [g for g, (gx0, gx1) in cols.items() if ovl(c["x0"], c["x1"], gx0, gx1) >= 0.5 * (gx1 - gx0)]
            named = named_groups(t)
            groups = set(spanned) | named
            if named and set(spanned) - named:
                notes.append(f"{d} {SLOTS[hit[0]][0]}: «{t}» стоит в столбцах {spanned}, а в тексте {sorted(named)} → беру объединение")
            if named - set(spanned):
                notes.append(f"{d} {SLOTS[hit[0]][0]}: «{t}» добавлено группам {sorted(named - set(spanned))} по тексту (ячейка вне их столбцов)")
            if len(hit) > 1:
                notes.append(f"{d}: ячейка на несколько строк «{t}» → слоты {[h + 1 for h in hit]}")
            for si in hit:
                les = parse_text(t)
                les.update(date=d.isoformat(), slot=si + 1, groups=[g for g in GROUPS if g in groups], raw=t)
                lessons.append(les)

    # DEU columns on this page (rows are shared across the whole sheet)
    for (p, x0, x1, lvl, wd) in DEU_COLS:
        if p != pi: continue
        for wi, dc in enumerate(date_cells):
            mo, dd, yy = map(int, DATE_RE.match(dc["t"]).groups())
            d = date(yy, mo, dd)
            target = d if wd == weekday else date.fromordinal(d.toordinal() - 1)
            nxt = date_cells[wi + 1]["top"] if wi + 1 < len(date_cells) else 1e9
            rows = sorted([c for c in time_cells if dc["bot"] - 1 <= c["top"] < nxt], key=lambda c: c["top"])
            for si, r in enumerate(rows):
                for c in cells:
                    names = [n for n in DEU_ROOM if n in c["t"]]
                    if len(names) != 1: continue
                    if ovl(c["top"], c["bot"], r["top"], r["bot"]) < 3: continue
                    if ovl(c["x0"], c["x1"], x0, x1) < 0.5 * (x1 - x0): continue
                    if c["x1"] - c["x0"] > 1.6 * (x1 - x0):
                        notes.append(f"{target} {SLOTS[si][0]}: DEU {names[0]} — объединённая ячейка на оба уровня → две записи (A2 и B1/B2)")
                    lessons.append(dict(subject="DEU", type="language", labGroup=None, level=lvl, teacher=names[0],
                                        room=DEU_ROOM[names[0]], date=target.isoformat(), slot=si + 1,
                                        groups=list(GROUPS), raw=f"DEU {names[0]} {DEU_ROOM[names[0]]}"))

# dedupe + ids
seen, final = set(), []
for l in sorted(lessons, key=lambda l: (l["date"], l["slot"], l["subject"], l["level"] or "", l["labGroup"] or "", l["raw"])):
    k = (l["date"], l["slot"], l["raw"], l["level"], tuple(l["groups"]))
    if k in seen: continue
    seen.add(k)
    final.append(l)
for i, l in enumerate(final):
    l["id"] = f"l{i + 1:04d}"

day_list = []
for ds in sorted(days):
    dd = {"date": ds, "week": days[ds]["week"]}
    if ds in HOLIDAYS: dd["holiday"] = HOLIDAYS[ds]
    day_list.append(dd)

data = {
    "meta": {"title": "Anhalt First Year Schedule", "version": 1,
             "updatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
             "source": "1-курс с изменениями.pdf", "timezone": "Asia/Almaty"},
    "groups": GROUPS,
    "slots": [{"n": i + 1, "start": s, "end": e} for i, (s, e) in enumerate(SLOTS)],
    "days": day_list,
    "lessons": [{k: l[k] for k in ("id", "date", "slot", "groups", "subject", "type", "labGroup", "level", "teacher", "room", "raw")} for l in final],
}
json.dump(data, open(OUT, "w"), ensure_ascii=False, indent=1)

# ---------- report ----------
def tag(l):
    x = {"lecture": "лек", "practice": "пр", "lab": f"лаб {l['labGroup']}", "language": l["level"], "class": l["teacher"] or ""}[l["type"]]
    return f"{l['subject']}[{x}] {l['room'] or '—'}"

def clash(a, b):
    """Could one student see both? Different levels of the same language or different lab subgroups never clash."""
    if a["subject"] == b["subject"] and a["level"] and b["level"] and a["level"] != b["level"]: return False
    if a["labGroup"] and b["labGroup"] and a["labGroup"] != b["labGroup"]: return False
    return True

print(f"Всего записей: {len(final)}   (дней: {len(day_list)})\n")
WD = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб"]
for g in GROUPS:
    mine = [l for l in final if g in l["groups"]]
    nodeu = [l for l in mine if l["subject"] != "DEU"]
    print(f"══ {g}: {len(nodeu)} пар без DEU (+{len(mine) - len(nodeu)} DEU) ══")
    for w in range(13, 18):
        wd = [d for d in day_list if d["week"] == w]
        parts = []
        for d in wd:
            n = len({l["slot"] for l in nodeu if l["date"] == d["date"]})
            parts.append(f"{WD[date.fromisoformat(d['date']).weekday()]} {n}" + ("🎉" if d.get("holiday") else ""))
        print(f"  Нед.{w}: " + "  ".join(parts))
    conf = defaultdict(list)
    for l in nodeu:
        conf[(l["date"], l["slot"])].append(l)
    real = [(k, v) for k, v in sorted(conf.items()) if len(v) > 1 and any(clash(a, b) for i, a in enumerate(v) for b in v[i + 1:])]
    alts = [(k, v) for k, v in sorted(conf.items()) if len(v) > 1 and (k, v) not in real]
    for (ds, s), v in real:
        print(f"  ⚠ НАКЛАДКА {ds} {SLOTS[s - 1][0]}: " + " | ".join(tag(l) for l in v))
    print(f"  Параллельные варианты (уровни/подгруппы, не накладки): {len(alts)}")
    print()

print("Накладки DEU (8:00) с другими парами группы — только для изучающих немецкий:")
for g in GROUPS:
    xs = []
    for l in final:
        if l["subject"] != "DEU" or g not in l["groups"]: continue
        others = [o for o in final if g in o["groups"] and o["date"] == l["date"] and o["slot"] == l["slot"] and o["subject"] != "DEU"]
        if others: xs.append(f"{l['date'][5:]} {SLOTS[l['slot'] - 1][0]}→{','.join(tag(o) for o in others)}")
    print(f"  {g}: {len(set(xs))}" + (" — " + "; ".join(sorted(set(xs))) if xs else ""))

if notes:
    print("\nЗамечания парсера:")
    for n in dict.fromkeys(notes):
        print("  •", n)
