-- «Хямдарсан» (price dropped): when the owner lowers the price, the higher one is kept (the first of a run of drops)
-- with the time; raising it back to that or clearing the price ends it. Shown for 30 days after the last drop.
ALTER TABLE listings
  ADD COLUMN price_before BIGINT CHECK (price_before > 0),
  ADD COLUMN price_dropped_at TIMESTAMPTZ;
CREATE INDEX listings_dropped_idx ON listings (price_dropped_at DESC) WHERE status = 'active' AND price_dropped_at IS NOT NULL;
