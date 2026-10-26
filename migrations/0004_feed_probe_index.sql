CREATE INDEX sources_probe_due ON sources(json_extract(definition,'$._catalogueRevision'),last_attempt,COALESCE(json_extract(definition,'$._probeAfter'),''));
