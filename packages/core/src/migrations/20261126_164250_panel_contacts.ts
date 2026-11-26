import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

import { backfillContacts } from '../collections/Contacts/backfill.js'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_contacts_history_from" AS ENUM('new', 'contacted', 'quoted', 'won', 'lost');
  CREATE TYPE "public"."enum_contacts_history_to" AS ENUM('new', 'contacted', 'quoted', 'won', 'lost');
  CREATE TYPE "public"."enum_contacts_channel" AS ENUM('form', 'phone', 'whatsapp', 'email', 'other');
  CREATE TYPE "public"."enum_contacts_status" AS ENUM('new', 'contacted', 'quoted', 'won', 'lost');
  CREATE TABLE "contacts_notes" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"body" varchar NOT NULL,
  	"author_id" integer,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "contacts_history" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"from" "enum_contacts_history_from",
  	"to" "enum_contacts_history_to" NOT NULL,
  	"by_id" integer,
  	"at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "contacts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"email" varchar,
  	"phone" varchar,
  	"subject" varchar,
  	"channel" "enum_contacts_channel" NOT NULL,
  	"message" varchar,
  	"status" "enum_contacts_status" DEFAULT 'new' NOT NULL,
  	"follow_up_on" timestamp(3) with time zone,
  	"assignee_id" integer,
  	"submission_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "contacts_id" integer;
  ALTER TABLE "contacts_notes" ADD CONSTRAINT "contacts_notes_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "contacts_notes" ADD CONSTRAINT "contacts_notes_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contacts_history" ADD CONSTRAINT "contacts_history_by_id_users_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "contacts_history" ADD CONSTRAINT "contacts_history_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "contacts" ADD CONSTRAINT "contacts_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "contacts" ADD CONSTRAINT "contacts_submission_id_form_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."form_submissions"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "contacts_notes_order_idx" ON "contacts_notes" USING btree ("_order");
  CREATE INDEX "contacts_notes_parent_id_idx" ON "contacts_notes" USING btree ("_parent_id");
  CREATE INDEX "contacts_notes_author_idx" ON "contacts_notes" USING btree ("author_id");
  CREATE INDEX "contacts_history_order_idx" ON "contacts_history" USING btree ("_order");
  CREATE INDEX "contacts_history_parent_id_idx" ON "contacts_history" USING btree ("_parent_id");
  CREATE INDEX "contacts_history_by_idx" ON "contacts_history" USING btree ("by_id");
  CREATE INDEX "contacts_assignee_idx" ON "contacts" USING btree ("assignee_id");
  CREATE UNIQUE INDEX "contacts_submission_idx" ON "contacts" USING btree ("submission_id");
  CREATE INDEX "contacts_updated_at_idx" ON "contacts" USING btree ("updated_at");
  CREATE INDEX "contacts_created_at_idx" ON "contacts" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_contacts_fk" FOREIGN KEY ("contacts_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_contacts_id_idx" ON "payload_locked_documents_rels" USING btree ("contacts_id");`)

  // The requests received before contacts existed become contacts already handled.
  const { localization } = payload.config
  await backfillContacts(db, localization ? localization.defaultLocale : undefined)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "contacts_notes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "contacts_history" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "contacts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "contacts_notes" CASCADE;
  DROP TABLE "contacts_history" CASCADE;
  DROP TABLE "contacts" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_contacts_fk";
  
  DROP INDEX "payload_locked_documents_rels_contacts_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "contacts_id";
  DROP TYPE "public"."enum_contacts_history_from";
  DROP TYPE "public"."enum_contacts_history_to";
  DROP TYPE "public"."enum_contacts_channel";
  DROP TYPE "public"."enum_contacts_status";`)
}
