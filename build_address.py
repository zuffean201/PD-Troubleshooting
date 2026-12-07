#!/usr/bin/env python3
"""Write address-data.js (used by the web app) from thai_address.xlsx.

Usage: python3 build_address.py thai_address.xlsx address-data.js
"""
import json
import sys

import openpyxl

ws = openpyxl.load_workbook(sys.argv[1], read_only=True)["Address"]
hdr = None
provs = {}
count = 0
for row in ws.iter_rows(values_only=True):
    if hdr is None:
        hdr = list(row)
        continue
    r = dict(zip(hdr, ["" if v is None else str(v).strip() for v in row]))
    if not r.get("Province") or not r.get("Subdistrict"):
        continue
    p = provs.setdefault(r["Province"], {"n": r["Province"], "t": r.get("Province (TH)", ""), "d": {}})
    # District Code keeps two districts with the same English name apart (falls back to the name)
    d = p["d"].setdefault(r.get("District Code") or r["District"], {"n": r["District"], "t": r.get("District (TH)", ""), "s": []})
    d["s"].append([r["Subdistrict"], r["Postcode"], r.get("Subdistrict (TH)", "")])
    count += 1
out = [{"n": p["n"], "t": p["t"], "d": list(p["d"].values())} for p in provs.values()]
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("/* Generated from thai_address.xlsx by build_address.py - do not edit by hand */\n")
    f.write("window.TH_ADDRESS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(count, "subdistricts,", sum(len(p["d"]) for p in out), "districts,", len(out), "provinces ->", sys.argv[2])
