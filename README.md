# PD Troubleshooter

เว็บช่วยแก้ปัญหาเครื่องตามอาการ สำหรับตอนลูกค้าโทรเข้ามา

1. กรอกข้อมูลเครื่อง / ลูกค้า (ที่อยู่: Province → District → Subdistrict พิมพ์ค้นหาได้ทุกช่อง แล้วเลือกจากรายการ → Postcode)
2. เลือกอาการโดยพิมพ์ค้นหาในช่อง Symptom (กด **+ Add symptom** เพื่อเพิ่มอาการที่ 2, 3 …, กด × เพื่อลบ)
3. ทำตามขั้นตอนทีละข้อ กดผลลัพธ์ที่อยู่บรรทัดเดียวกับขั้นตอน (กด **+ Note** ถ้าต้องการเขียนหมายเหตุ)
4. ได้ **Case note** ตามฟอร์ม โดยแต่ละอาการขึ้นเป็น `Symptom 1: …` ตามด้วยขั้นตอน, `Symptom 2: …` ตามด้วยขั้นตอน พร้อมปุ่ม Copy (แก้ข้อความใน note เองได้ และข้อมูลที่กรอกต่อหลังแก้ก็ยังเพิ่มเข้า note ต่อเนื่อง กด Regenerate เพื่อล้างที่แก้เองแล้วสร้างใหม่)

ข้อมูลลูกค้าอยู่ในหน้าเว็บเท่านั้น ไม่ถูกบันทึก ไม่ถูกส่งไปที่ไหน (ปุ่ม **New call** ล้างข้อมูลสำหรับสายใหม่)

## ไฟล์ทั้งหมด (วางไว้ชั้นเดียวกันใน repo ไม่ต้องมีโฟลเดอร์ย่อย)

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html`, `style.css`, `app.js` | ตัวเว็บ |
| `troubleshooting.xlsx` | ฐานข้อมูลอาการ + ขั้นตอน (ไม่มีข้อมูลลูกค้า) |
| `guide-data.js`, `build_guide_data.py` | สำเนาของชีท Guide (เนื้อหาอีเมล ไทย/อังกฤษ) และสคริปต์สร้างจาก `troubleshooting.xlsx` |
| `data.js` | สำเนาของ `troubleshooting.xlsx` ฝังในเว็บ ใช้เมื่ออ่าน Excel ไม่ได้ |
| `thai_address.xlsx` | ฐานข้อมูลที่อยู่ไทยภาษาอังกฤษ (77 Province, 928 District, 7,436 Subdistrict + Postcode) |
| `address-data.js` | สำเนาของ `thai_address.xlsx` ที่เว็บใช้จริง |
| `txt_to_xlsx.py` | แปลง `PD .txt` (Notepad++) เป็น `troubleshooting.xlsx` |
| `build_data.py` | สร้าง `data.js` จาก `troubleshooting.xlsx` |
| `build_address.py` | สร้าง `address-data.js` จาก `thai_address.xlsx` |

## ขึ้น GitHub Pages

1. สร้าง repository แล้วอัปโหลดทุกไฟล์ด้านบน (ลากไฟล์ทั้งหมดไปวาง) ให้ `index.html` อยู่ชั้นนอกสุด
2. **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**
3. รอสักครู่ จะได้ลิงก์ `https://<ชื่อผู้ใช้>.github.io/<ชื่อ repo>/`

> ⚠️ เว็บบน GitHub Pages เปิดดูได้ทุกคนที่มีลิงก์ และไฟล์ Excel ดาวน์โหลดได้
> ถ้าขั้นตอนเป็นเอกสารภายในบริษัท ควรใช้ private repo ที่รองรับ Pages แบบ private หรือโฮสต์ภายใน

## ชีทคู่มือสำหรับส่งลูกค้า (Guide)

`troubleshooting.xlsx` มี 2 ชีทเพิ่มเติม เป็นคู่มือภาษาไทยแบบ Step-by-step ของทั้ง 43 อาการ หลังแก้ชีท Guide ให้รัน `python3 build_guide_data.py troubleshooting.xlsx guide-data.js` แล้วอัปโหลดทั้งสองไฟล์

- **Guide**: (เว็บอ่านชีทนี้เพื่อสร้างเนื้อหาในอีเมล) 1 แถวต่อ 1 ขั้นตอน, มีคอลัมน์ภาษาอังกฤษ (EN) เลข Step No ตรงกับชีท Steps (มีแถว Intro / Closing และแถว Audience = Agent สำหรับเจ้าหน้าที่)
- **Guide_FullText**: ข้อความเต็มของแต่ละอาการ 1 ช่อง พร้อมคัดลอกส่งลูกค้า

## แก้ไข / เพิ่มอาการ

เปิด `troubleshooting.xlsx` ชีต **Steps** (1 แถว = 1 ขั้นตอน) ดูชนิดของขั้นตอน (Type) และปุ่มที่ขึ้นได้ในชีต README ของไฟล์
แล้วรัน `python3 build_data.py troubleshooting.xlsx data.js` และอัปโหลด **ทั้งสองไฟล์**
(เว็บอ่าน `troubleshooting.xlsx` ก่อน ถ้าอ่านไม่ได้จะใช้ `data.js`)

| Type | ปุ่มที่แสดง |
|---|---|
| action / command | Works fine, Still persists, No device for test, Not available, Refuse, Monitor |
| question | Yes, No |
| confirm | Confirmed, Not confirmed, Customer ack |
| request | Received, Waiting for customer |
| respond | Respond, Not respond |
| light | ON, OFF |
| done | Done, No function |
| detect | Detect, Not detect |
| input | ช่องกรอกข้อความ |
| note | กล่องเตือน ไม่มีปุ่ม |

ชื่อปุ่มอยู่ที่ `CHOICES` ต้นไฟล์ `app.js`

### การแก้คำและตัวพิมพ์ใหญ่-เล็กอัตโนมัติ
ตอนแสดงผลและสร้าง Case note เว็บแก้คำสะกดผิด (เช่น massage → message) ขยายตัวย่อ (mc → machine, cs → customer,
ag → agent, req → request, DM → Device Manager, LV → Lenovo Vantage) ทำตัวอักษรแรกเป็นพิมพ์ใหญ่ และตัวย่อ
เป็นพิมพ์ใหญ่ (BIOS, USB, Wi-Fi) โดยไม่แก้ไฟล์ Excel ถ้าต้องการเพิ่ม/แก้ ดูรายการ `TYPOS` และ `WORDS` ต้นไฟล์ `app.js`

## แก้ไขข้อมูลที่อยู่

แก้ `thai_address.xlsx` แล้วรัน `python3 build_address.py thai_address.xlsx address-data.js` และอัปโหลดทั้งสองไฟล์
ที่มาข้อมูล: github.com/kongvut/thai-province-data (MIT License)

## แปลงจาก Notepad++ เป็น Excel ใหม่

```
python3 txt_to_xlsx.py "PD .txt" troubleshooting.xlsx
python3 build_data.py troubleshooting.xlsx data.js
```
(ต้องใช้ Python 3 และ `pip install openpyxl`) ⚠️ คำสั่งแรกสร้างไฟล์ Excel ใหม่ทั้งไฟล์ จะทับการแก้ไขที่ทำใน Excel

## แก้ไขเทมเพลต Case note / Email / Links ผ่าน Excel (ไม่ต้องแก้โค้ด)

ทั้งหมดอยู่ใน `troubleshooting.xlsx` — แก้ไฟล์ แล้วอัปโหลดทับบน GitHub (หรือกด **Load Excel…** เพื่อทดลองในหน้าเว็บก่อน) แล้วกด Ctrl+F5

| ชีท | ใช้ทำอะไร |
|---|---|
| **Note templates** | Case note หนึ่งแถว = หนึ่งประเภทใน dropdown (New case / Customer follow up / Agent follow up) **เพิ่มแถวใหม่ = เพิ่มประเภทใหม่** แถวแรกคือค่าเริ่มต้น. ชื่อที่ขึ้นต้นด้วย `(` เป็นค่าตั้ง ไม่ใช่ประเภท (เช่น `(Email phonetic suffix)`) |
| **Email templates** | อีเมลหนึ่งแถว = หนึ่งแบบใน Draft email. คอลัมน์: Template, Language (TH/EN), Subject (ว่าง = ใช้ค่าเริ่มต้น), Body, และ Lead / Step title / Symptom title (ใช้เฉพาะแบบที่มี `{CONTENT}`). แถวชื่อ `Header` / `Footer` (แยกตามภาษา) คือส่วนหัว/ท้ายที่ใช้ร่วมกัน ถูกแทนที่ที่ `{HEADER}` / `{FOOTER}` ใน Body อื่น |
| **Symptom names** | ชื่ออาการภาษาไทยที่ใช้ในอีเมล |
| **Notices** | หัวข้อประกาศ/ข้อควรรู้ (Category, Title, Content) ปุ่ม 📌 Notices กดหัวข้อเพื่อเปิดเนื้อหา มีปุ่ม Copy |
| **Links** | ลิงก์ที่ใช้บ่อย (Category, Title, URL, Note) ปุ่ม 🔗 Links |
| **Guide** | ขั้นตอนที่ส่งให้ลูกค้า (ใช้ที่ `{CONTENT}`) |

Placeholders (พิมพ์ตัวพิมพ์ใหญ่ในวงเล็บปีกกา):
- Case note: `{CHANNEL} {CASE_NO} {TIME} {DATE} {AGENT} {NAME} {PHONE} {ALT} {EMAIL} {ADDRESS} {SERIAL} {MTM} {MODEL} {WARRANTY} {PROBLEM} {TROUBLESHOOT} {K_NAME}`
- Email: `{CASE_NO} {SERIAL} {PROBLEM} {AGENT} {PHONE} {NAME} {DATE} {HEADER} {FOOTER} {CONTENT}`; Step title: `{N} {HEADING}`; Symptom title: `{N} {SYMPTOM}`
- `{DATE}` = วันที่วันนี้ (dd/mm/yyyy)

ขึ้นบรรทัดใหม่ในช่อง Excel: Alt + Enter. ถ้าลบทุกแถวของชีทออก ระบบจะใช้ข้อความเริ่มต้นที่ฝังในโค้ด

สำรองสำหรับเปิดหน้าเว็บจากไฟล์โดยตรง: `extra-data.js` (`python3 build_extra_data.py troubleshooting.xlsx extra-data.js`) — บน GitHub Pages ไม่จำเป็น เพราะเว็บอ่าน Excel โดยตรง

## ใช้ Google Sheets เป็นฐานข้อมูล (ผู้ดูแลแก้ในชีท ไม่ต้องอัปโหลดอะไร)

ทำครั้งเดียวโดยผู้ดูแลระบบ:
1. อัปโหลด `troubleshooting.xlsx` ขึ้น Google Drive → เปิดด้วย Google Sheets → **File → Save as Google Sheets** (ชื่อชีทและหัวคอลัมน์ต้องเหมือนเดิมทุกตัว)
2. **Share** → General access = **Anyone with the link → Viewer** (ผู้ดูแลที่ต้องแก้: เพิ่มอีเมลเป็น **Editor**)
3. คัดลอก **Sheet ID** จากที่อยู่ของชีท `https://docs.google.com/spreadsheets/d/`**`<ID ตรงนี้>`**`/edit`
4. ทดสอบก่อน: เปิดหน้าเว็บแล้วต่อท้าย `?sheet=<ID>` เช่น `https://.../index.html?sheet=<ID>` — แถบสถานะต้องขึ้น **Google Sheets**
5. ใช้ถาวร: แก้ไฟล์ `config.js` บน GitHub ใส่ `sheetId: '<ID>'` แล้ว Commit (ทำครั้งเดียว)

หลังจากนั้นผู้ดูแลแก้ใน Google Sheets ได้เลย มีผลกับทุกคนเมื่อรีเฟรชหน้าเว็บ (อาจช้าได้ราวหนึ่งถึงไม่กี่นาที)

ข้อควรรู้
- ลำดับการอ่าน: Google Sheets → `troubleshooting.xlsx` ใน GitHub → ข้อมูลฝังในโค้ด ถ้า Google อ่านไม่ได้ เว็บจะใช้ไฟล์ใน GitHub แทน (แถบสถานะบอกแหล่งที่ใช้) ควรอัปเดตไฟล์ใน GitHub เป็นครั้งคราวให้ตรงกับชีท
- ชีทที่ไม่มีใน Google (หรือหัวคอลัมน์ไม่ตรง) จะใช้ข้อมูลสำรองของระบบแทน
- ขึ้นบรรทัดใหม่ในช่อง: **Ctrl+Enter** (Mac: Cmd+Enter)
- ห้ามเปลี่ยนชื่อชีท/หัวคอลัมน์ แถวแรก ทุกคนที่มีลิงก์อ่านข้อมูลชีทได้ จึงห้ามใส่ข้อมูลลูกค้าลงในชีท
- ประวัติการแก้ไข: Google Sheets → File → Version history (ย้อนกลับได้)

## ค้นหาที่อยู่เป็นภาษาไทย

ช่อง Subdistrict / District / Province พิมพ์ค้นหาเป็นภาษาไทยได้ (เช่น `ท่าทองใหม่`, `กาญจนดิษฐ์`, `สุราษฎร์`, `กทม`) พิมพ์คำนำหน้า `ตำบล / แขวง / อำเภอ / เขต / จังหวัด / ต. / อ. / จ.` ได้ ระบบข้ามคำนำหน้าให้ รายการยังแสดงชื่อภาษาอังกฤษ (มีชื่อไทยตัวเล็กกำกับ) และ Case note ใช้ภาษาอังกฤษเหมือนเดิม
ข้อมูลชื่อไทยอยู่ในชีท Address ของ `thai_address.xlsx` (คอลัมน์ `... (TH)`) สร้าง `address-data.js` ใหม่ด้วย `python3 build_address.py thai_address.xlsx address-data.js`
