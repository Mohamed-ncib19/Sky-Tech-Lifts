-- The company's eight project steps replace the eleven first stages.
-- Each step gets a description, shown on the project page.
ALTER TABLE "project_stages" ADD COLUMN "description" TEXT;

-- Four stages keep their key and become a step (the key "maintenance" still
-- opens the maintenance contract when a project reaches it).
UPDATE "project_stages" AS s SET "label" = v.label, "description" = v.description, "sort_order" = v.sort_order, "is_active" = true
FROM (VALUES
  ('contract_signed', 'Signature du contrat', 'Signature du contrat et encaissement de l''avance.', 10),
  ('delivery', 'Livraison de l''ascenseur', 'Livraison et vérification du matériel sur chantier.', 30),
  ('installation', 'Montage mécanique', 'Installation des rails, moteur, cabine, contrepoids et portes palières.', 40),
  ('testing_commissioning', 'Réception provisoire', 'Essais, vérification des sécurités et signature du PV de réception provisoire.', 70),
  ('maintenance', 'Début de l''entretien mensuel', 'Démarrage du contrat d''entretien et des visites périodiques mensuelles.', 80)
) AS v(key, label, description, sort_order)
WHERE s."key" = v.key;

-- Three steps are new.
INSERT INTO "project_stages" ("key", "label", "description", "sort_order") VALUES
  ('shaft_survey', 'Relevé de gaine', 'Prise des mesures sur chantier et validation des dimensions techniques.', 20),
  ('door_sealing', 'Calfeutrement des portes', 'Réalisation du calfeutrement et des finitions autour des portes palières.', 50),
  ('electrical_installation', 'Montage électrique', 'Installation de l''armoire, câblage, boutons, raccordements et réglages.', 60)
ON CONFLICT ("key") DO NOTHING;

-- The other stages are switched off, not deleted: the history still names them.
CREATE TEMP TABLE "stage_moves" ("from_key" TEXT, "to_key" TEXT);
INSERT INTO "stage_moves" VALUES
  ('initial_request', 'contract_signed'),
  ('quotation', 'contract_signed'),
  ('technical_study', 'shaft_survey'),
  ('procurement', 'delivery'),
  ('manufacturing', 'delivery'),
  ('final_handover', 'testing_commissioning');

-- Projects standing in a switched-off stage move to the matching step; the
-- move is written in their stage history like any other.
INSERT INTO "project_stage_history" ("project_id", "from_stage_id", "to_stage_id", "actor_id", "note")
SELECT p."id", p."stage_id", t."id", NULL, 'Étapes du projet remplacées par les huit étapes de l''entreprise.'
FROM "projects" p
JOIN "project_stages" f ON f."id" = p."stage_id"
JOIN "stage_moves" m ON m."from_key" = f."key"
JOIN "project_stages" t ON t."key" = m."to_key";

UPDATE "projects" AS p SET "stage_id" = t."id", "updated_at" = now()
FROM "project_stages" f, "stage_moves" m, "project_stages" t
WHERE f."id" = p."stage_id" AND m."from_key" = f."key" AND t."key" = m."to_key";

UPDATE "project_stages" SET "is_active" = false
WHERE "key" IN (SELECT "from_key" FROM "stage_moves");

DROP TABLE "stage_moves";
