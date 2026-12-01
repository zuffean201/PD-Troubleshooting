# PD Troubleshooter

เว็บช่วยแก้ปัญหาเครื่องตามอาการ สำหรับตอนลูกค้าโทรเข้ามา

1. กรอกข้อมูลลูกค้า / เครื่อง (ที่อยู่เลือกจาก dropdown: จังหวัด → อำเภอ/เขต → ตำบล/แขวง → รหัสไปรษณีย์)
2. เลือกอาการ (ค้นหาได้)
3. ทำตามขั้นตอนทีละข้อ กด **Works fine** / **Still persists** (หรือ Yes/No, กรอกค่า เช่น BIOS version)
4. ได้ **Case note** ตามฟอร์มเดิม พร้อมปุ่ม Copy

ข้อมูลลูกค้าอยู่ในหน้าเว็บเท่านั้น ไม่ถูกบันทึก ไม่ถูกส่งไปที่ไหน (ปุ่ม **New call** ล้างข้อมูลสำหรับสายใหม่)

## ไฟล์ทั้งหมด (วางไว้ชั้นเดียวกันใน repo ไม่ต้องมีโฟลเดอร์ย่อย)

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html`, `style.css`, `app.js` | ตัวเว็บ |
| `troubleshooting.xlsx` | ฐานข้อมูลอาการ + ขั้นตอน (ไม่มีข้อมูลลูกค้า) |
| `data.js` | สำเนาของ `troubleshooting.xlsx` ฝังในเว็บ ใช้เมื่ออ่าน Excel ไม่ได้ ทำให้เว็บแสดงข้อมูลเองโดยไม่ต้องกดอะไร |
| `thai_address.xlsx` | ฐานข้อมูลที่อยู่ไทย 77 จังหวัด 930 อำเภอ/เขต 7,436 ตำบล/แขวง พร้อมรหัสไปรษณีย์ |
| `address-data.js` | สำเนาของ `thai_address.xlsx` ที่เว็บใช้จริง |
| `txt_to_xlsx.py` | แปลง `PD .txt` (Notepad++) เป็น `troubleshooting.xlsx` |
| `build_data.py` | สร้าง `data.js` จาก `troubleshooting.xlsx` |
| `build_address.py` | สร้าง `address-data.js` จาก `thai_address.xlsx` |

## ขึ้น GitHub Pages

1. สร้าง repository แล้วอัปโหลดทุกไฟล์ด้านบน (ลากไฟล์ทั้งหมดไปวาง ไม่ใช่ลากโฟลเดอร์) ให้ `index.html` อยู่ชั้นนอกสุด
2. **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**
3. รอสักครู่ จะได้ลิงก์ `https://<ชื่อผู้ใช้>.github.io/<ชื่อ repo>/`

> ⚠️ เว็บบน GitHub Pages เปิดดูได้ทุกคนที่มีลิงก์ และไฟล์ Excel ดาวน์โหลดได้
> ถ้าขั้นตอนเป็นเอกสารภายในบริษัท ควรใช้ private repo ที่รองรับ Pages แบบ private หรือโฮสต์ภายใน

## แก้ไข / เพิ่มอาการ

เปิด `troubleshooting.xlsx` ชีต **Steps** (1 แถว = 1 ขั้นตอน) แล้วแก้ตามชีต README ในไฟล์
จากนั้นรัน `python3 build_data.py troubleshooting.xlsx data.js` แล้วอัปโหลด **ทั้งสองไฟล์**
(เว็บอ่าน `troubleshooting.xlsx` ก่อน ถ้าอ่านไม่ได้จะใช้ `data.js`)

## แก้ไขข้อมูลที่อยู่

แก้ `thai_address.xlsx` แล้วรัน `python3 build_address.py thai_address.xlsx address-data.js`
อัปโหลดทั้งสองไฟล์ (เว็บใช้ `address-data.js`)
ที่มาข้อมูล: github.com/kongvut/thai-province-data (MIT License)

## แปลงจาก Notepad++ เป็น Excel ใหม่

```
python3 txt_to_xlsx.py "PD .txt" troubleshooting.xlsx
python3 build_data.py troubleshooting.xlsx data.js
```
(ต้องใช้ Python 3 และ `pip install openpyxl`)
