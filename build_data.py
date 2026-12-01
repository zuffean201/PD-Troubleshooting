#!/usr/bin/env python3
"""Write data.js (embedded copy of the Excel data) from troubleshooting.xlsx.

The web app reads troubleshooting.xlsx first; data.js is the built-in copy it falls back to,
so the page always shows the database without any button press (also when opened from a folder
or when the Excel reader cannot be downloaded).

Usage: python3 build_data.py troubleshooting.xlsx data.js
"""
import json
import sys

import openpyxl

wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
sheet_name = "Steps (EN)" if "Steps (EN)" in wb.sheetnames else "Steps"
ws = wb[sheet_name]
hdr = [c.value for c in ws[1]]

# Prefer "(EN)" columns over "(TH)" if both exist in the same sheet
en_pairs = {}
for h in hdr:
    if isinstance(h, str) and h.endswith(" (EN)"):
        base = h[:-5]
        en_pairs[base] = h

rows = []
for r in ws.iter_rows(min_row=2, values_only=True):
    raw = dict(zip(hdr, ["" if v is None else v for v in r]))
    row_out = {}
    for k, v in raw.items():
        if isinstance(k, str) and k.endswith(" (TH)"):
            base = k[:-5]
            if base in en_pairs:
                continue
        row_out[k] = v
    rows.append(row_out)

with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("/* Generated from troubleshooting.xlsx by tools/build_data.py - do not edit by hand */\n")
    f.write("window.PD_DATA = " + json.dumps(rows, ensure_ascii=False) + ";\n")
print(len(rows), "rows ->", sys.argv[2])
