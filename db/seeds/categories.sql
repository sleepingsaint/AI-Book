UPDATE sources SET category = 'lab' WHERE handle IN (
    'openai', 'anthropic', 'deepmind', 'google-research', 'microsoft-research', 'apple-ml', 'amazon-science',
    'mistral', 'cohere', 'thinking-machines', 'ai2', 'eleutherai', 'epoch-ai', 'lmsys');
UPDATE sources SET category = 'academia' WHERE handle IN ('bair', 'ml-cmu', 'distill', 'mit-news-ai');
UPDATE sources SET category = 'people' WHERE handle IN (
    'lilian-weng', 'karpathy', 'ahead-of-ai', 'sander-dieleman', 'eugene-yan', 'hamel', 'simon-willison', 'kipply',
    'yi-tay', 'interconnects', 'one-useful-thing', 'language-models-co', 'hunch-net', 'koaning', 'dragan-rocks',
    'depends-on-the-definition', 'chip-huyen');
UPDATE sources SET category = 'engineering' WHERE handle IN (
    'huggingface', 'nvidia-dev', 'pytorch', 'together-ai', 'aws-ml', 'langchain', 'wandb', 'roboflow', 'answer-ai',
    'fast-ai', 'jarvislabs', 'neptune-ai');
UPDATE sources SET category = 'news' WHERE handle IN (
    'marktechpost', 'analytics-vidhya', 'ml-mastery', 'towards-ai', 'oreilly-radar-ai', 'the-gradient', 'latent-space');
