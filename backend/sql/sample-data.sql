-- KAJIPharm seed data (Dar es Salaam, Tanzania)
-- Users are seeded via: npm run seed:users (creates real bcrypt hashes)
-- Default password: Password123!

BEGIN;

INSERT INTO medicines (name, generic_name, form, strength, barcode, reorder_level) VALUES
  ('Panadol',          'Paracetamol',      'Tablet',  '500mg',  '8901234500011', 50),
  ('Amoxicillin',      'Amoxicillin',      'Capsule', '500mg',  '8901234500028', 20),
  ('ORS Sachet',       'Oral Rehydration', 'Sachet',  '20.5g',  '8901234500035', 100),
  ('Cough Syrup',      'Diphenhydramine',  'Syrup',   '100ml',  '8901234500042', 15),
  ('Metformin',        'Metformin HCl',    'Tablet',  '500mg',  '8901234500059', 30),
  ('Azithromycin',     'Azithromycin',     'Tablet',  '500mg',  '8901234500066', 20),
  ('Ibuprofen',        'Ibuprofen',        'Tablet',  '400mg',  '8901234500073', 40),
  ('Vitamin C',        'Ascorbic Acid',    'Tablet',  '100mg',  '8901234500080', 30),
  ('Artemether/Lumef.', 'ALu',             'Tablet',  '20/120mg','8901234500097',25),
  ('Zinc Sulfate',     'Zinc',             'Tablet',  '20mg',   '8901234500103', 40)
ON CONFLICT (barcode) DO NOTHING;

-- Batches (mix of healthy, near-expiry, expired for demo)
-- Assumes medicine IDs 1..10 in order above on a fresh DB.
INSERT INTO batches (medicine_id, batch_number, expiry_date, buying_price, selling_price, quantity, received_at) VALUES
  (1,  'PAN-2401', '2027-10-10',  200,   500,  120, '2026-01-10'),
  (1,  'PAN-2310', '2026-06-15',  180,   500,   30, '2025-11-01'),
  (2,  'AMX-2402', '2026-05-25', 2000,  3000,   18, '2026-02-01'), -- near expiry / low
  (2,  'AMX-2406', '2027-01-15', 2000,  3000,   60, '2026-04-01'),
  (3,  'ORS-2401', '2028-01-01',  300,   600,  200, '2026-01-05'),
  (4,  'CSY-2301', '2026-04-10', 3500,  6000,    8, '2025-06-01'), -- expired (demo)
  (4,  'CSY-2405', '2027-03-20', 3800,  6500,   24, '2026-03-01'),
  (5,  'MET-2403', '2027-08-30',  400,   800,   90, '2026-02-15'),
  (6,  'AZI-2401', '2026-06-05', 2500,  4500,   12, '2026-01-20'), -- near expiry
  (7,  'IBU-2404', '2027-12-01',  250,   600,   70, '2026-03-10'),
  (8,  'VTC-2402', '2027-05-01',  150,   400,    6, '2026-02-01'), -- low stock
  (9,  'ALU-2401', '2026-12-01', 1500,  3500,   45, '2026-01-10'),
  (10, 'ZNC-2312', '2026-05-30',  200,   500,    0, '2025-12-01'); -- out of stock

COMMIT;

UPDATE medicines m SET buying_price = b.buying_price, selling_price = b.selling_price
  FROM (SELECT DISTINCT ON (medicine_id) medicine_id, buying_price, selling_price
          FROM batches ORDER BY medicine_id, expiry_date DESC) b
 WHERE b.medicine_id = m.id AND m.selling_price = 0;
