-- Refine default dosage forms and count-based units of measurement cleanly.
-- Preserves any older option already referenced by an existing medicine.

DELETE FROM "MasterOption"
WHERE "kind" = 'dosageForm'
  AND "name" IN ('Cream / Ointment', 'Drops (Eye / Ear / Nasal)', 'Powder / Sachet')
  AND NOT EXISTS (
    SELECT 1 FROM "Medicine" m WHERE lower(m."dosageForm") = lower("MasterOption"."name")
  );

DELETE FROM "MasterOption"
WHERE "kind" = 'unit'
  AND "name" IN (
    'Piece / Single',
    'Strip (14s)',
    'Strip (30s)',
    'Box (20s)',
    'Box (100s)',
    'Pack (6s)',
    'Pack (3s)',
    'Bottle (60ml)',
    'Bottle (100ml)',
    'Bottle (200ml)',
    'Dropper Bottle (10ml)',
    'Tube (15g)',
    'Tube (30g)',
    'Tube (20s)',
    'Inhaler / Canister',
    'Bottle / Jar'
  )
  AND NOT EXISTS (
    SELECT 1 FROM "Medicine" m WHERE lower(m."unit") = lower("MasterOption"."name")
  );

INSERT OR IGNORE INTO "Category" ("id", "name", "description", "active")
SELECT lower(hex(randomblob(12))), 'Medical Supplies', 'Bandages, syringes, diagnostics, and consumables', 1
WHERE EXISTS (SELECT 1 FROM "Category");

INSERT OR IGNORE INTO "MasterOption" ("id", "kind", "name", "description", "active") VALUES
  (lower(hex(randomblob(12))), 'dosageForm', 'Tablet', 'Oral compressed tablets', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Capsule', 'Hard or soft gelatin capsules', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Syrup', 'Oral liquid syrups', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Suspension', 'Reconstitutable or liquid oral suspensions', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Injection', 'Sterile injectable vials and ampoules', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Cream', 'Topical medicated creams', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Ointment', 'Oil-based topical ointments', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Gel', 'Topical medicated gels', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Lotion', 'Liquid topical emulsions and washes', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Eye Drops', 'Ophthalmic dropper preparations', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Ear Drops', 'Otic dropper preparations', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Nasal Spray', 'Metered nasal spray preparations', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Inhaler (MDI / DPI)', 'Metered-dose and dry-powder inhalers', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Spray', 'Topical or throat spray preparations', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Suppository', 'Rectal suppositories', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Pessary', 'Vaginal pessaries', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Oral Powder', 'Oral rehydration salts and soluble powders', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Solution', 'Oral, antiseptic, or nebulizer solutions', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Lozenge', 'Medicated throat lozenges', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Effervescent', 'Dissolvable oral tablets', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'Patch', 'Transdermal medicated patches', 1),
  (lower(hex(randomblob(12))), 'dosageForm', 'N/A (Non-Drug)', 'Medical devices, consumables, and sundries', 1),
  (lower(hex(randomblob(12))), 'unit', 'Piece', 'Individual single item, device, or dose', 1),
  (lower(hex(randomblob(12))), 'unit', 'Tablet', 'Individual loose tablet', 1),
  (lower(hex(randomblob(12))), 'unit', 'Capsule', 'Individual loose capsule', 1),
  (lower(hex(randomblob(12))), 'unit', 'Strip', 'Blister strip of tablets or capsules', 1),
  (lower(hex(randomblob(12))), 'unit', 'Strip (10s)', 'Standard blister strip of 10 units', 1),
  (lower(hex(randomblob(12))), 'unit', 'Pack', 'Retail treatment pack or multi-pack', 1),
  (lower(hex(randomblob(12))), 'unit', 'Box', 'Retail or bulk dispensing box', 1),
  (lower(hex(randomblob(12))), 'unit', 'Bottle', 'Oral liquid, syrup, or tablet bottle', 1),
  (lower(hex(randomblob(12))), 'unit', 'Dropper Bottle', 'Eye, ear, or nasal dropper bottle', 1),
  (lower(hex(randomblob(12))), 'unit', 'Tube', 'Topical cream, gel, or ointment tube', 1),
  (lower(hex(randomblob(12))), 'unit', 'Jar', 'Ointment or bulk tablet jar', 1),
  (lower(hex(randomblob(12))), 'unit', 'Sachet', 'Single-dose powder or oral granules sachet', 1),
  (lower(hex(randomblob(12))), 'unit', 'Vial', 'Sterile injectable or multi-dose vial', 1),
  (lower(hex(randomblob(12))), 'unit', 'Ampoule', 'Single-dose glass injectable ampoule', 1),
  (lower(hex(randomblob(12))), 'unit', 'Canister', 'Metered-dose inhaler canister', 1),
  (lower(hex(randomblob(12))), 'unit', 'Syringe', 'Pre-filled or disposable syringe', 1),
  (lower(hex(randomblob(12))), 'unit', 'Pair', 'Paired item (e.g. examination gloves)', 1),
  (lower(hex(randomblob(12))), 'unit', 'Roll', 'Bandage, gauze, or adhesive plaster roll', 1),
  (lower(hex(randomblob(12))), 'unit', 'Kit', 'Complete diagnostic or treatment kit', 1);
