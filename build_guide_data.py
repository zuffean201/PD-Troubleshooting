#!/usr/bin/env python3
"""Write guide-data.js (built-in copy of the Guide sheet) from troubleshooting.xlsx.

The web app reads the Guide sheet of troubleshooting.xlsx first (for the e-mail draft);
guide-data.js is the copy it falls back to.

Usage: python3 build_guide_data.py troubleshooting.xlsx guide-data.js
"""
import json
import sys

import openpyxl

ws = openpyxl.load_workbook(sys.argv[1])["Guide"]
hdr = [c.value for c in ws[1]]
rows = [dict(zip(hdr, ["" if v is None else v for v in r])) for r in ws.iter_rows(min_row=2, values_only=True)]
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("/* Generated from the Guide sheet of troubleshooting.xlsx by build_guide_data.py - do not edit by hand */\n")
    f.write("window.PD_GUIDE = " + json.dumps(rows, ensure_ascii=False) + ";\n")
print(len(rows), "rows ->", sys.argv[2])
