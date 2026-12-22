-- 0010_trust (PLAN §5-р шат: үнэлгээ, гомдол, блок, админ)

-- админ, модераторын хоёр шатлалт нэвтрэлт (PLAN §10): TOTP нууц шифрлэгдсэн хэлбэрээр
ALTER TABLE users ADD COLUMN totp_secret TEXT;
ALTER TABLE users ADD COLUMN totp_pending TEXT;               -- тохируулж байх үеийн нууц, баталгаажаагүй
ALTER TABLE users ADD COLUMN totp_enabled_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN blocked_reason TEXT;
-- session-д хоёр дахь алхам хэзээ баталгаажсан
ALTER TABLE sessions ADD COLUMN step_up_at TIMESTAMPTZ;

-- админ хассан үнэлгээ дунджид тооцогдохгүй
ALTER TABLE reviews ADD COLUMN removed_at TIMESTAMPTZ;
CREATE INDEX reviews_offer_idx ON reviews (offer_id);

-- блоклосон хүмүүсийн жагсаалт: шинэ нь эхэнд
CREATE INDEX blocks_user_idx ON blocks (user_id, created_at DESC);

-- гомдлын жагсаалт төлөвөөр
CREATE INDEX reports_status_idx ON reports (status, id DESC);
CREATE INDEX audit_logs_id_idx ON audit_logs (id DESC);
