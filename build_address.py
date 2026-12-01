#!/usr/bin/env python3
"""Write address-data.js (used by the web app) from thai_address.xlsx.

Usage: python3 build_address.py thai_address.xlsx address-data.js
"""
import json
import sys

import openpyxl

ws = openpyxl.load_workbook(sys.argv[1], read_only=True)["Address"]
hdr = None
prov = {}  # name -> {"n", "e", "d": {name: {...}}}
count = 0
for row in ws.iter_rows(values_only=True):
    if hdr is None:
        hdr = list(row)
        continue
    r = dict(zip(hdr, ["" if v is None else str(v).strip() for v in row]))
    if not r["Province (EN)"] or not r["Subdistrict (EN)"]:
        continue
    p = prov.setdefault(r["Province (EN)"], {"n": r["Province (EN)"], "e": r["Province (EN)"], "d": {}})
    d = p["d"].setdefault(r["District (EN)"], {"n": r["District (EN)"], "t": r["District Type"],
                                               "st": r["Subdistrict Type"], "s": []})
    d["s"].append([r["Subdistrict (EN)"], r["Postcode"]])
    count += 1
out = [{"n": p["n"], "e": p["e"], "d": list(p["d"].values())} for p in prov.values()]
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("/* Generated from thai_address.xlsx by build_address.py - do not edit by hand */\n")
    f.write("window.TH_ADDRESS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(count, "subdistricts,", len(out), "provinces ->", sys.argv[2])
