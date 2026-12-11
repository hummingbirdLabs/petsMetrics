-- Track the original manuscript file name alongside extracted text.
ALTER TABLE manuscript_text ADD COLUMN source_name TEXT;
