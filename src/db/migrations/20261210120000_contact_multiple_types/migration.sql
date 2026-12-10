-- Um contato pode ter mais de um papel (ex.: Cliente e Favorecido ao mesmo
-- tempo): o `contact_type` único vira a lista `contact_types`, com pelo menos
-- um tipo. Cada contato existente fica com o tipo que já tinha.

ALTER TABLE "contacts" ADD COLUMN "contact_types" "contact_type"[] NOT NULL DEFAULT '{}';

UPDATE "contacts" SET "contact_types" = ARRAY["contact_type"];

ALTER TABLE "contacts" ALTER COLUMN "contact_types" DROP DEFAULT;
ALTER TABLE "contacts"
  ADD CONSTRAINT "contacts_contact_types_not_empty" CHECK (cardinality("contact_types") > 0);

ALTER TABLE "contacts" DROP COLUMN "contact_type";
