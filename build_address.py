#!/usr/bin/env python3
"""Write address-data.js (used by the web app) from thai_address.xlsx.

Usage: python3 build_address.py thai_address.xlsx address-data.js
"""
import json
import sys

import openpyxl

DISTRICT_TYPE_EN = {
    "เขต": "Khet",
    "อำเภอ": "Amphoe",
}

SUBDISTRICT_TYPE_EN = {
    "แขวง": "Khwaeng",
    "ตำบล": "Tambon",
}

ws = openpyxl.load_workbook(sys.argv[1], read_only=True)["Address"]
hdr = None
prov = {}  # name -> {"n", "e", "d": {name: {...}}}
count = 0
for row in ws.iter_rows(values_only=True):
    if hdr is None:
        hdr = list(row)
        continue
    r = dict(zip(hdr, ["" if v is None else str(v).strip() for v in row]))
    prov_en = r.get("Province (EN)") or r.get("Province", "")
    dist_en = r.get("District (EN)") or r.get("District", "")
    subdist_en = r.get("Subdistrict (EN)") or r.get("Subdistrict", "")
    if not prov_en or not subdist_en:
        continue
    dist_type = DISTRICT_TYPE_EN.get(r.get("District Type", ""), r.get("District Type", ""))
    subdist_type = SUBDISTRICT_TYPE_EN.get(r.get("Subdistrict Type", ""), r.get("Subdistrict Type", ""))
    p = prov.setdefault(prov_en, {"n": prov_en, "e": prov_en, "d": {}})
    d = p["d"].setdefault(dist_en, {"n": dist_en, "t": dist_type, "st": subdist_type, "s": []})
    d["s"].append([subdist_en, r.get("Postcode", "")])
    count += 1
out = [{"n": p["n"], "e": p["e"], "d": list(p["d"].values())} for p in prov.values()]
with open(sys.argv[2], "w", encoding="utf-8") as f:
    f.write("/* Generated from thai_address.xlsx by build_address.py - do not edit by hand */\n")
    f.write("window.TH_ADDRESS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(count, "subdistricts,", len(out), "provinces ->", sys.argv[2])
