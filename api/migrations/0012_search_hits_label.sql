-- The words as people typed them (lower case, spaces tidied): search_hits.term is the folded form that groups
-- «дугуй» and «dugui»; the screen shows the most typed label, Cyrillic first.
ALTER TABLE search_hits ADD COLUMN label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 40);
