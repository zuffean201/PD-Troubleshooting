# PD Troubleshooter

เว็บช่วยแก้ปัญหาเครื่องตามอาการ สำหรับตอนลูกค้าโทรเข้ามา

1. กรอกข้อมูลลูกค้า / เครื่อง (Customer detail, Machine detail)
2. เลือกอาการ (ค้นหาได้)
3. ทำตามขั้นตอนทีละข้อ กด **Works fine** / **Still persists** (หรือ Yes/No, กรอกค่า เช่น BIOS version)
4. ได้ **Case note** ตามฟอร์มเดิม พร้อมปุ่ม Copy

- ฐานข้อมูลคือไฟล์ `data/troubleshooting.xlsx` (ไม่มีข้อมูลลูกค้าในไฟล์)
- ข้อมูลลูกค้าที่กรอกอยู่ในหน้าเว็บเท่านั้น ไม่ถูกบันทึก ไม่ถูกส่งไปที่ไหน ปิดหรือรีเฟรชหน้าก็หาย (ปุ่ม **New call** ล้างข้อมูลสำหรับสายใหม่)

## ไฟล์ในโปรเจกต์

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html`, `style.css`, `app.js` | ตัวเว็บ |
| `data/troubleshooting.xlsx` | ฐานข้อมูลอาการ + ขั้นตอน |
| `data.js` | ข้อมูลชุดเดียวกับ Excel ฝังไว้ในเว็บ ใช้เมื่อโหลด Excel ไม่ได้ ทำให้เว็บแสดงข้อมูลเองโดยไม่ต้องกดอะไร |
| `tools/txt_to_xlsx.py` | สคริปต์แปลง `PD .txt` (Notepad++) เป็น Excel |
| `tools/build_data.py` | สร้าง `data.js` จาก Excel |

## ขึ้น GitHub Pages

1. สร้าง repository ใหม่บน GitHub แล้วอัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้ (ให้ `index.html` อยู่ที่ root)
2. ไปที่ **Settings → Pages**
3. Source: **Deploy from a branch** → Branch: `main` / `(root)` → Save
4. รอสักครู่ จะได้ลิงก์ `https://<ชื่อผู้ใช้>.github.io/<ชื่อ repo>/`

> ⚠️ เว็บบน GitHub Pages เปิดดูได้ทุกคนที่มีลิงก์ และไฟล์ Excel ก็ดาวน์โหลดได้
> ถ้าขั้นตอนเหล่านี้เป็นเอกสารภายในบริษัท ควรใช้ private repo ที่รองรับ Pages แบบ private
> (ต้องใช้แพ็กเกจ GitHub ที่รองรับ) หรือโฮสต์ในเครือข่ายภายใน

เปิด `index.html` ตรง ๆ จากโฟลเดอร์ (file://) เบราว์เซอร์จะไม่ยอมอ่าน Excel อัตโนมัติ
ให้กดปุ่ม **Load Excel…** เลือกไฟล์เอง หรือรันเซิร์ฟเวอร์ในเครื่อง:
`python -m http.server` แล้วเปิด http://localhost:8000

เว็บโหลดตัวอ่าน Excel (SheetJS) จาก cdnjs จึงต้องมีอินเทอร์เน็ตตอนเปิดหน้าเว็บ

## แก้ไข / เพิ่มอาการ

เปิด `data/troubleshooting.xlsx` ชีต **Steps** — 1 แถว = 1 ขั้นตอน

| Column | ความหมาย |
|---|---|
| Symptom | ชื่ออาการ (แถวที่ชื่อเดียวกันรวมเป็นอาการเดียว) |
| Step No | ลำดับขั้นตอน |
| Step | ข้อความขั้นตอน |
| Type | `action` `question` `confirm` `input` `command` `request` `note` (ดูชีต README ในไฟล์) |
| Detail (commands / settings) | คำสั่งหรือค่าที่ต้องตั้ง 1 บรรทัดต่อ 1 คำสั่ง (มีปุ่ม Copy) |
| Note | คำอธิบายวิธีทำเพิ่มเติม แสดงใต้ขั้นตอน |

แก้เสร็จ commit ไฟล์ขึ้น GitHub ทับไฟล์เดิม เว็บจะใช้ข้อมูลใหม่ทันที

เว็บอ่าน `data/troubleshooting.xlsx` ก่อน ถ้าอ่านไม่ได้ (ไม่มีอินเทอร์เน็ต/เครือข่ายบล็อก/ไม่พบไฟล์) จะใช้ข้อมูลฝังใน `data.js` แทนอัตโนมัติ
เพื่อให้ `data.js` ตรงกับ Excel ล่าสุด ให้รัน
`python3 tools/build_data.py data/troubleshooting.xlsx data.js` แล้วอัปโหลดทั้งสองไฟล์

## แปลงจาก Notepad++ เป็น Excel ใหม่

```
python3 tools/txt_to_xlsx.py "PD .txt" data/troubleshooting.xlsx
```

รูปแบบที่สคริปต์อ่านได้: `---------- ชื่ออาการ` (ขีดตั้งแต่ 20 ตัวขึ้นไป) ขึ้นอาการใหม่,
`- ขั้นตอน` คือหนึ่งขั้นตอน, `---> คำสั่ง` คือคำสั่งของขั้นตอนด้านบน
(ต้องใช้ Python 3 และ `pip install openpyxl`)
