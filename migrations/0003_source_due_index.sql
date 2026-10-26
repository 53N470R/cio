-- Bounded scheduler selection; older catalogue revisions remain as history only.
CREATE INDEX sources_due_revision ON sources(json_extract(definition,'$._catalogueRevision'),COALESCE(next_fetch,''),id);
