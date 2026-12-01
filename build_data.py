#!/usr/bin/env python3
"""Write data.js (embedded copy of the Excel data) from data/troubleshooting.xlsx.

The web app reads data/troubleshooting.xlsx first; data.js is the built-in copy it falls back to,
so the page always shows the database without any button press (also when opened from a folder
or when the Excel reader cannot be downloaded).

Usage: python3 tools/build_data.py data/troubleshooting.xlsx data.js
"""
import json
import sys

import openpyxl

ws = openpyxl.load_workbook(sys.argv[1])["Steps"]
hdr = [c.value for c in ws[1]]
rows = [dict(zip(hdr, ["" if v is None else v for v in r])) for r in ws.iter_rows(min_row=2, values_only=True)]
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("/* Generated from data/troubleshooting.xlsx by tools/build_data.py - do not edit by hand */\n")
    f.write("window.PD_DATA = " + json.dumps(rows, ensure_ascii=False) + ";\n")
print(len(rows), "rows ->", sys.argv[2])
