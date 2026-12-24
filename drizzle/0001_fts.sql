CREATE VIRTUAL TABLE chunks_fts USING fts5(content, tokenize='trigram');
CREATE TRIGGER ins AFTER INSERT ON chunks BEGIN INSERT INTO chunks_fts(rowid,content) VALUES(new.rowid,new.content); END;
CREATE TRIGGER del AFTER DELETE ON chunks BEGIN DELETE FROM chunks_fts WHERE rowid=old.rowid; END;
CREATE TRIGGER upd AFTER UPDATE OF content ON chunks BEGIN UPDATE chunks_fts SET content=new.content WHERE rowid=new.rowid; END;
CREATE INDEX by_kb ON chunks(kb_id);
CREATE INDEX by_app ON usage_logs(app_id);
