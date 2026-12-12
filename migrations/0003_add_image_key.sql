-- Migration number: 0003 	 2026-12-12T00:00:00.000Z

-- 음식 사진(R2 객체) 키를 기록에 연결합니다.
ALTER TABLE activity_logs ADD COLUMN image_key TEXT;
