-- The stages switched off by 20261211120000_project_steps go after the eight
-- steps in the settings list, in their old order.
UPDATE "project_stages" SET "sort_order" = 1000 + "sort_order"
WHERE "key" IN ('initial_request', 'quotation', 'technical_study', 'procurement', 'manufacturing', 'final_handover')
  AND "is_active" = false AND "sort_order" < 1000;
