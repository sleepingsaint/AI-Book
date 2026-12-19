-- T3.9: posts visited before the enrich step read descriptions get one more visit.
UPDATE posts SET page_checked_at = NULL WHERE summary IS NULL;
