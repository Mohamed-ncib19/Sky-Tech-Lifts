-- The type of an elevator is one of the known kinds (src/domain/elevator-types.ts):
-- the installation work depends on it, so it is a list, not free text.
-- No elevator had a type when this was written.
ALTER TABLE "elevators" ADD CONSTRAINT "elevators_type_known" CHECK (
  "elevator_type" IS NULL OR "elevator_type" IN (
    'traction_mr', 'traction_mrl', 'hydraulic', 'goods', 'bed', 'dumbwaiter',
    'panoramic', 'home', 'platform', 'car', 'escalator', 'moving_walk', 'other'
  )
);
