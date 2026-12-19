-- Share of the icon's side taken by a transparent margin around a filled tile; clients zoom it away.
ALTER TABLE sources ADD COLUMN icon_inset real NOT NULL DEFAULT 0 CHECK (icon_inset >= 0 AND icon_inset <= 0.25);
