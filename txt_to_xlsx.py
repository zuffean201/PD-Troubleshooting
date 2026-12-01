#!/usr/bin/env python3
"""Convert the Notepad++ troubleshooting text (PD .txt) into data/troubleshooting.xlsx.

Usage:
    python3 tools/txt_to_xlsx.py "PD .txt" data/troubleshooting.xlsx

Input format (what the text file already uses):
    ---------------------------------- Symptom name      (>= 20 dashes = new symptom)
    - step text >                                         (a step; trailing ">" is dropped)
    ---> command or setting                               (belongs to the step above)
    ------------ command for solution 1                   (shorter dashes = sub-heading)

No customer data is read or written; the Excel only holds symptoms and steps.
"""
import re
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

THAI = re.compile(r"[฀-๿]")
TYPES = ["action", "question", "confirm", "input", "command", "request", "note"]


def clean(t):
    """Drop the trailing '>' markers and surrounding spaces."""
    return re.sub(r"[\s>]+$", "", t.strip()).strip()


def split_command(raw):
    """Return (command, note) for a '--->' line."""
    t = raw.strip()
    note = ""
    # "cmd > comment"  (e.g. "mbr2gpt /validate /allowFullOS > need validation ...")
    if " > " in t:
        t, note = [p.strip() for p in t.split(" > ", 1)]
    t = clean(t)
    # Thai remark in brackets: "list partition:(มองหา ...)" / "... -Force (ถ้าไม่มี)"
    m = re.match(r"^(.*?):?\s*(\(.*" + THAI.pattern + r".*\))\s*$", t)
    if m:
        t, extra = m.group(1).strip(), m.group(2)
        note = (note + " " + extra).strip()
    if t.startswith("control userpasswords2 and "):
        note = (t[len("control userpasswords2"):].strip() + " " + note).strip()
        t = "control userpasswords2"
    return t, note


def classify(step):
    text = step["text"]
    low = text.lower()
    if step["type"] == "note":
        return "note"
    if step["detail"]:
        return "command"
    if re.match(r"^ag (req|rq)\b", low):
        return "request"
    if "no cid" in low:
        return "confirm"
    if "?" in text:
        return "question"
    # "- who:" is a fill-in field; "- free space Drive C: >" is a normal step
    if step["colon_end"] or low.startswith("bios version"):
        step["text"] = text.rstrip(":").strip()
        return "input"
    return "action"


def parse(path):
    with open(path, encoding="utf-8-sig") as f:
        lines = f.read().splitlines()

    symptoms = []  # [(name, [step dict])]
    cur = None
    step = None

    def new_step(text, type_=""):
        nonlocal step
        step = {"text": text, "type": type_, "detail": [], "note": [], "sub": False,
                "colon_end": False}
        cur[1].append(step)
        return step

    for line in lines:
        s = line.strip()
        if not s:
            continue
        m = re.match(r"^-{20,}\s*(.*)$", s)
        if m:                                   # new symptom (or the closing line)
            title = m.group(1).strip()
            if title:
                cur = (title, [])
                symptoms.append(cur)
                step = None
            continue
        if cur is None:                         # the "PD" title line
            continue
        m = re.match(r"^-{3,19}\s+(.*)$", s)
        if m:                                   # sub-heading, e.g. "command for solution 1"
            label = clean(m.group(1))
            if step and step["text"].lower().startswith("run cmd") and not step["detail"] and not step["sub"]:
                step["text"] = step["text"].rstrip(":").strip() + " – " + label
                step["sub"] = True
            else:
                new_step("run cmd(admin) – " + label).update(sub=True)
            continue
        m = re.match(r"^-+>\s*(.*)$", s)
        if m:                                   # command / setting line
            cmd, note = split_command(m.group(1))
            if step is not None:
                if cmd:
                    step["detail"].append(cmd)
                if note:
                    step["note"].append(note)
            continue
        m = re.match(r"^-\s+(.*)$", s)
        if m:                                   # normal step
            text = m.group(1).strip()
            note = ""
            mm = re.match(r"^(.*?)\s+>\s+(netsh\s.*)$", text)
            if mm:                              # "check wifi signal with cmd > netsh ..."
                st = new_step(clean(mm.group(1)))
                st["detail"].append(clean(mm.group(2)))
                continue
            mm = re.match(r"^(optimize wlan adapter via DM)\s+>\s+(.*)$", text)
            if mm:
                st = new_step(mm.group(1))
                st["note"].append(clean(mm.group(2)).rstrip(":"))
                continue
            new_step(clean(text) if clean(text) else text).update(colon_end=text.endswith(":"))
            continue
        if s.startswith("**"):                  # warning line
            new_step(clean(s.lstrip("*").strip()), "note")
            continue

    for _, steps in symptoms:
        for st in steps:
            st["type"] = classify(st)
    return symptoms


def write_xlsx(symptoms, out):
    wb = Workbook()
    ws = wb.active
    ws.title = "Steps"
    head = ["Symptom", "Step No", "Step", "Type", "Detail (commands / settings)", "Note"]
    ws.append(head)
    for name, steps in symptoms:
        for i, st in enumerate(steps, 1):
            ws.append([name, i, st["text"], st["type"],
                       "\n".join(st["detail"]), " ".join(st["note"])])

    fill = PatternFill("solid", fgColor="1F4E78")
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = fill
        c.alignment = Alignment(vertical="center")
    for col, w in zip("ABCDEF", [34, 9, 60, 11, 48, 46]):
        ws.column_dimensions[col].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical="top")
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    dv = DataValidation(type="list", formula1='"' + ",".join(TYPES) + '"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"D2:D{max(ws.max_row, 2000)}")

    rd = wb.create_sheet("README")
    rows = [
        ["How to edit this database"],
        [""],
        ["Sheet 'Steps': one row = one step. Rows with the same Symptom form one symptom."],
        ["To add a symptom: add rows with a new Symptom name and Step No 1, 2, 3 ..."],
        ["To add a step: add a row (or insert a row) and set Step No to the position."],
        ["Do NOT put customer data in this file."],
        [""],
        ["Type", "What the web app shows"],
        ["action", "Step with buttons: Works fine / Still persists"],
        ["question", "Yes / No buttons"],
        ["confirm", "Confirmed / Not confirmed buttons"],
        ["input", "A text box to fill in (e.g. BIOS version, FRU)"],
        ["command", "Step with a copy-able command / settings list from the Detail column"],
        ["request", "Received / Waiting for customer (asking customer for photo / video)"],
        ["note", "A warning / reminder box, no result needed"],
        [""],
        ["Detail column: one command (or setting) per line. Note column: extra explanation shown under the step."],
    ]
    for r in rows:
        rd.append(r)
    rd["A1"].font = Font(bold=True, size=14)
    rd["A8"].font = rd["B8"].font = Font(bold=True)
    rd.column_dimensions["A"].width = 16
    rd.column_dimensions["B"].width = 90
    wb.save(out)


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    data = parse(src)
    write_xlsx(data, dst)
    print(f"{len(data)} symptoms, {sum(len(s) for _, s in data)} steps -> {dst}")
