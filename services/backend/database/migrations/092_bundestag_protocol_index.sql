-- An index of the agenda items in the published plenary protocols, so past debates can
-- be found by topic or speaker without downloading every protocol again. The protocols
-- are public, so the index is shared by every organisation. It fills in the background
-- (newest sittings first) and whenever a protocol is previewed or imported.
CREATE TABLE IF NOT EXISTS bundestag_protocol_index (
    wahlperiode INT NOT NULL,
    sitting_no INT NOT NULL,
    sitting_date DATE,
    source_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'indexed' CHECK (status IN ('indexed', 'failed')),
    indexed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (wahlperiode, sitting_no)
);

CREATE TABLE IF NOT EXISTS bundestag_protocol_items (
    wahlperiode INT NOT NULL,
    sitting_no INT NOT NULL,
    item_key TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT '',
    label TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    speeches INT NOT NULL DEFAULT 0,
    speakers TEXT[] NOT NULL DEFAULT '{}',
    -- Label, title and speakers, lower-cased with umlauts folded (ä → ae), for search.
    search_text TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (wahlperiode, sitting_no, item_key),
    FOREIGN KEY (wahlperiode, sitting_no) REFERENCES bundestag_protocol_index(wahlperiode, sitting_no) ON DELETE CASCADE
);
