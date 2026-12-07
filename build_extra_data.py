#!/usr/bin/env python3
"""Write extra-data.js (built-in copy of the Note templates, Email templates, Symptom names and Links sheets) from troubleshooting.xlsx.

The web app reads those sheets from troubleshooting.xlsx first; extra-data.js is the copy it falls back to
(e.g. when the page is opened from a file, where the browser cannot fetch the Excel).

Usage: python3 build_extra_data.py troubleshooting.xlsx extra-data.js
"""
import json
import sys

import openpyxl

wb = openpyxl.load_workbook(sys.argv[1])


def rows(name):
    if name not in wb.sheetnames:
        return []
    ws = wb[name]
    hdr = [c.value for c in ws[1]]
    return [dict(zip(hdr, ["" if v is None else v for v in r])) for r in ws.iter_rows(min_row=2, values_only=True)]


data = {"notes": rows("Note templates"), "emails": rows("Email templates"), "names": rows("Symptom names"), "notices": rows("Notices"), "links": rows("Links")}
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("/* Generated from troubleshooting.xlsx by build_extra_data.py - do not edit by hand */\n")
    f.write("window.PD_EXTRA = " + json.dumps(data, ensure_ascii=False) + ";\n")
print({k: len(v) for k, v in data.items()}, "->", sys.argv[2])
