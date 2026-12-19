INSERT INTO sources (handle, name, site_url, sitemap_url, sitemap_paths, status) VALUES
    ('anthropic',         'Anthropic',         'https://www.anthropic.com/news', 'https://www.anthropic.com/sitemap.xml', '{/news/,/research/}', 'active'),
    ('thinking-machines', 'Thinking Machines', 'https://thinkingmachines.ai/',   'https://thinkingmachines.ai/sitemap.xml', '{/blog/,/news/}',   'active'),
    ('lmsys',             'LMSYS',             'https://www.lmsys.org/blog/',    'https://www.lmsys.org/sitemap.xml',     '{/blog/}',             'active'),
    ('cohere',            'Cohere',            'https://cohere.com/blog',        'https://cohere.com/sitemap.xml',        '{/blog/}',             'active')
ON CONFLICT (handle) DO NOTHING;
