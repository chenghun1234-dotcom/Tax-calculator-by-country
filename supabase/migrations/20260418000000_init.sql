-- US Tax Index Table
CREATE TABLE IF NOT EXISTS us_tax_index (
  zip_code VARCHAR(10) PRIMARY KEY,
  state_code CHAR(2),
  combined_rate NUMERIC(5, 4), -- e.g., 0.0950
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Global Tax Configuration Table (KR, JP)
CREATE TABLE IF NOT EXISTS global_tax_config (
  country_code CHAR(2) PRIMARY KEY,
  standard_rate NUMERIC(5, 4),
  reduced_rate NUMERIC(5, 4),
  tax_name TEXT,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Seed Initial Global Data
INSERT INTO global_tax_config (country_code, standard_rate, reduced_rate, tax_name)
VALUES 
  ('KR', 0.10, NULL, 'VAT'),
  ('JP', 0.10, 0.08, 'Consumption Tax')
ON CONFLICT (country_code) DO UPDATE 
SET standard_rate = EXCLUDED.standard_rate, 
    reduced_rate = EXCLUDED.reduced_rate, 
    tax_name = EXCLUDED.tax_name;

-- Standardized Tax Calculation Log (Optional for audit)
CREATE TABLE IF NOT EXISTS tax_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code CHAR(2),
  base_amount NUMERIC(15, 2),
  tax_amount NUMERIC(15, 2),
  total_amount NUMERIC(15, 2),
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_us_tax_zip ON us_tax_index (zip_code);
