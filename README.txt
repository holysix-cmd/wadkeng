วาดเก่ง — วิธีติดตั้ง
===================

1) Deploy ขึ้น Netlify (ต้องใช้วิธีที่ build ฟังก์ชันได้ คือ GitHub หรือ Netlify CLI)
   - แตก zip เอาทั้งโฟลเดอร์ขึ้น GitHub repo ใหม่ (เช่น wadkeng) แล้วไปที่ Netlify > Add new site > Import from GitHub
     หรือใช้ CLI:  netlify deploy --prod   (สั่งในโฟลเดอร์นี้)
   - Netlify > Site configuration > Environment variables > เพิ่ม  GEMINI_API_KEY = (key ของคุณ)
     (ถ้าอยากเปลี่ยนรุ่น ให้เพิ่ม GEMINI_MODEL เช่น gemini-3.6-flash)
   * ถ้าลาก-วางโฟลเดอร์ขึ้น Netlify (drag & drop) ฟังก์ชัน AI จะไม่ทำงาน
     -> ให้ใส่ Gemini key ในหน้า ⚙︎ ตั้งค่าของแอปบน iPad แทน (เก็บไว้ในเครื่องนั้นเท่านั้น)

2) แข่งออนไลน์ (Firebase Realtime Database — ใช้โปรเจกต์เดียวกับ Block Battle ได้)
   - Firebase Console > Project settings > Your apps > คัดลอก firebaseConfig (ต้องมี databaseURL)
   - วางในแอป: ⚙︎ ตั้งค่า > Firebase config   (ทำทุกเครื่องที่จะแข่ง)
     หรือแก้บรรทัด  const FIREBASE_CONFIG = null;  ใน index.html แล้ว deploy ใหม่ (ไม่ต้องวางทุกเครื่อง)
   - Realtime Database > Rules: เพิ่ม drawrace เข้าไปใน rules เดิม เช่น
       {
         "rules": {
           "drawrace": { ".read": true, ".write": true },
           ...rules เดิมของ Block Battle...
         }
       }

3) บน iPad
   - เปิดเว็บใน Safari > ปุ่มแชร์ > "เพิ่มไปยังหน้าจอโฮม" จะได้ไอคอนวาดเก่งและเปิดแบบเต็มจอ
   - วาดด้วย Apple Pencil / ใช้ 2 นิ้วซูมและเลื่อน / ปุ่ม ⤢ คืนขนาดเดิม
