-- ============================================================
-- PORTIFY — Supabase (PostgreSQL) Schema
-- Run this in the Supabase SQL Editor to recreate all tables
-- ============================================================

-- ── Helper: UUID generation ──────────────────────────────────
-- Requires pgcrypto extension (enabled by default on Supabase)
-- gen_random_uuid() is used as default for all UUID PKs


-- ── 1. student ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS student (
    "studentID"     TEXT PRIMARY KEY,
    "fName"         TEXT NOT NULL,
    "mName"         TEXT,
    "lName"         TEXT NOT NULL,
    "course"        TEXT NOT NULL,
    "year"          TEXT NOT NULL,
    "section"       TEXT NOT NULL,
    "email"         TEXT NOT NULL UNIQUE,
    "password"      TEXT NOT NULL DEFAULT 'supabase_auth',
    "bio"           TEXT,
    "skills"        TEXT,
    "github_url"    TEXT,
    "linkedin_url"  TEXT,
    "phone"         TEXT,
    "avatar_url"    TEXT,
    "date_created"  TIMESTAMPTZ,
    "created_at"    TIMESTAMPTZ DEFAULT now()
);


-- ── 2. organizer ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS organizer (
    "organizerID"   TEXT PRIMARY KEY DEFAULT ('ORG' || to_char(now(), 'DDMMYYYY') || floor(random()*90+10)::TEXT),
    "fName"         TEXT NOT NULL,
    "mName"         TEXT,
    "lName"         TEXT NOT NULL,
    "email"         TEXT NOT NULL UNIQUE,
    "organization"  TEXT NOT NULL,
    "password"      TEXT NOT NULL DEFAULT 'supabase_auth',
    "status"        TEXT NOT NULL DEFAULT 'active',
    "date_created"  TIMESTAMPTZ DEFAULT now()
);


-- ── 3. admin ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin (
    "adminID"   TEXT PRIMARY KEY,
    "fName"     TEXT NOT NULL,
    "mName"     TEXT,
    "lName"     TEXT NOT NULL,
    "email"     TEXT NOT NULL UNIQUE,
    "password"  TEXT NOT NULL DEFAULT 'supabase_auth'
);


-- ── 4. event ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS event (
    "eventID"           TEXT PRIMARY KEY,
    "eventName"         TEXT NOT NULL,
    "eventDescription"  TEXT,
    "dateEvent"         TIMESTAMPTZ NOT NULL,
    "venue"             TEXT NOT NULL,
    "eventStatus"       TEXT NOT NULL DEFAULT 'upcoming',
    "organizerID"       TEXT REFERENCES organizer("organizerID") ON DELETE SET NULL,
    "hostOrg"           TEXT,
    "imagePath"         TEXT,
    "targetYearLevels"  JSONB DEFAULT '["all"]',
    "targetSections"    JSONB DEFAULT '["all"]',
    "targetCourses"     JSONB DEFAULT '["all"]',
    "created_at"        TIMESTAMPTZ DEFAULT now()
);


-- ── 5. event_participation ───────────────────────────────────
CREATE TABLE IF NOT EXISTS event_participation (
    "participationID"   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "eventID"           TEXT NOT NULL REFERENCES event("eventID") ON DELETE CASCADE,
    "studentID"         TEXT NOT NULL REFERENCES student("studentID") ON DELETE CASCADE,
    "role"              TEXT NOT NULL DEFAULT 'participant',
    "attendance_time"   TIMESTAMPTZ DEFAULT now(),
    UNIQUE ("eventID", "studentID")
);


-- ── 6. certificate ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS certificate (
    "certificateID"     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "studentID"         TEXT NOT NULL REFERENCES student("studentID") ON DELETE CASCADE,
    "certificateName"   TEXT,
    "hostOrg"           TEXT,
    "issueDate"         DATE,
    "certificateFile"   TEXT,
    "status"            TEXT NOT NULL DEFAULT 'pending',
    "rejectionReason"   TEXT,
    "submitted_at"      TIMESTAMPTZ DEFAULT now()
);


-- ── 7. audit_trail ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_trail (
    "logID"       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "actorID"     TEXT NOT NULL,
    "actorType"   TEXT NOT NULL DEFAULT 'admin',
    "action"      TEXT NOT NULL,
    "description" TEXT,
    "ipAddress"   TEXT,
    "created_at"  TIMESTAMPTZ DEFAULT now()
);


-- ── 8. event_implementation_plan ─────────────────────────────
CREATE TABLE IF NOT EXISTS event_implementation_plan (
    "planID"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "eventID"         TEXT UNIQUE NOT NULL REFERENCES event("eventID") ON DELETE CASCADE,
    "objectives"      TEXT,
    "notes"           TEXT,
    "timeline"        JSONB DEFAULT '[]',
    "committees"      JSONB DEFAULT '[]',
    "budgetEstimate"  JSONB DEFAULT '[]',
    "programFlow"     JSONB DEFAULT '[]',
    "attachmentPath"  TEXT,
    "updated_at"      TIMESTAMPTZ DEFAULT now()
);


-- ── 9. feedback ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS feedback (
    "feedbackID"  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "studentID"   TEXT NOT NULL REFERENCES student("studentID") ON DELETE CASCADE,
    "eventID"     TEXT NOT NULL REFERENCES event("eventID") ON DELETE CASCADE,
    "rating"      INT CHECK (rating BETWEEN 1 AND 5),
    "comments"    TEXT,
    "created_at"  TIMESTAMPTZ DEFAULT now()
);


-- ============================================================
-- RLS Policies
-- Run after creating tables
-- ============================================================

-- Enable RLS
ALTER TABLE student                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizer                ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE event                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_participation      ENABLE ROW LEVEL SECURITY;
ALTER TABLE certificate              ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_trail              ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_implementation_plan ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback                 ENABLE ROW LEVEL SECURITY;

-- Helper functions
CREATE OR REPLACE FUNCTION get_student_id()
RETURNS TEXT AS $$
  SELECT "studentID" FROM student WHERE email = auth.email() LIMIT 1;
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION get_organizer_id()
RETURNS TEXT AS $$
  SELECT "organizerID" FROM organizer WHERE email = auth.email() LIMIT 1;
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM admin WHERE email = auth.email());
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- student
CREATE POLICY "anon_read_student"      ON student FOR SELECT USING (true);
CREATE POLICY "student_insert_anon"    ON student FOR INSERT WITH CHECK (true);
CREATE POLICY "student_update_own"     ON student FOR UPDATE USING ("studentID" = get_student_id());
CREATE POLICY "admin_all_student"      ON student FOR ALL USING (is_admin());

-- organizer
CREATE POLICY "anon_read_organizer"    ON organizer FOR SELECT USING (true);
CREATE POLICY "organizer_update_own"   ON organizer FOR UPDATE USING ("organizerID" = get_organizer_id());
CREATE POLICY "admin_all_organizer"    ON organizer FOR ALL USING (is_admin());

-- admin
CREATE POLICY "anon_read_admin"        ON admin FOR SELECT USING (true);
CREATE POLICY "admin_write_admin"      ON admin FOR ALL USING (is_admin());

-- event
CREATE POLICY "public_read_event"      ON event FOR SELECT USING (true);
CREATE POLICY "organizer_insert_event" ON event FOR INSERT WITH CHECK ("organizerID" = get_organizer_id());
CREATE POLICY "organizer_modify_event" ON event FOR UPDATE USING ("organizerID" = get_organizer_id());
CREATE POLICY "organizer_delete_event" ON event FOR DELETE USING ("organizerID" = get_organizer_id());
CREATE POLICY "admin_all_event"        ON event FOR ALL USING (is_admin());

-- event_participation
CREATE POLICY "student_read_own_participation"  ON event_participation FOR SELECT USING ("studentID" = get_student_id());
CREATE POLICY "organizer_read_participation"    ON event_participation FOR SELECT USING (EXISTS (SELECT 1 FROM event WHERE event."eventID" = event_participation."eventID" AND event."organizerID" = get_organizer_id()));
CREATE POLICY "auth_insert_participation"       ON event_participation FOR INSERT WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "admin_all_participation"         ON event_participation FOR ALL USING (is_admin());

-- certificate
CREATE POLICY "student_read_own_cert"  ON certificate FOR SELECT USING ("studentID" = get_student_id());
CREATE POLICY "student_insert_cert"    ON certificate FOR INSERT WITH CHECK ("studentID" = get_student_id());
CREATE POLICY "admin_all_cert"         ON certificate FOR ALL USING (is_admin());

-- audit_trail
CREATE POLICY "admin_read_audit"       ON audit_trail FOR SELECT USING (is_admin());
CREATE POLICY "auth_insert_audit"      ON audit_trail FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- event_implementation_plan
CREATE POLICY "organizer_own_plan"     ON event_implementation_plan FOR ALL USING (EXISTS (SELECT 1 FROM event WHERE event."eventID" = event_implementation_plan."eventID" AND event."organizerID" = get_organizer_id()));
CREATE POLICY "admin_all_plan"         ON event_implementation_plan FOR ALL USING (is_admin());
