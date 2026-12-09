-- CreateEnum
CREATE TYPE "contact_request_source" AS ENUM ('header', 'hero', 'solution', 'other', 'contact-section', 'dentistry');

-- CreateEnum
CREATE TYPE "contact_request_status" AS ENUM ('new', 'in_progress', 'closed');

-- CreateTable
CREATE TABLE "contact_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "whatsapp" VARCHAR(14) NOT NULL,
    "email" VARCHAR(160),
    "subject" VARCHAR(100) NOT NULL,
    "message" VARCHAR(600),
    "source" "contact_request_source" NOT NULL,
    "service" VARCHAR(64),
    "status" "contact_request_status" NOT NULL DEFAULT 'new',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_requests_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "contact_requests"
    ADD CONSTRAINT "contact_requests_name_not_blank"
        CHECK (char_length(btrim("name")) >= 2),
    ADD CONSTRAINT "contact_requests_whatsapp_br_e164"
        CHECK ("whatsapp" ~ '^\+55([1-9][1-9]|[2-9][0-9])[0-9]{8,9}$'),
    ADD CONSTRAINT "contact_requests_email_not_blank"
        CHECK ("email" IS NULL OR btrim("email") <> ''),
    ADD CONSTRAINT "contact_requests_subject_not_blank"
        CHECK (btrim("subject") <> ''),
    ADD CONSTRAINT "contact_requests_message_not_blank"
        CHECK ("message" IS NULL OR btrim("message") <> '');
