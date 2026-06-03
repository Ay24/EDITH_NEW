import os
import re

search_dir = r"F:\EDITH_NEW\IRIS-AI"
patterns = [
    (re.compile(r'\bIRIS-AI\b', re.IGNORECASE), 'EDITH'),
    (re.compile(r'\bIRIS AI\b', re.IGNORECASE), 'EDITH'),
    (re.compile(r'\bIRIS\b', re.IGNORECASE), 'EDITH'),
    (re.compile(r'\bIris\b', re.IGNORECASE), 'Edith'),
    (re.compile(r'\biris\b', re.IGNORECASE), 'edith')
]

for root, dirs, files in os.walk(search_dir):
    if 'node_modules' in root or '.git' in root or '.venv' in root or 'venv' in root or 'edith_docs_compiled' in root:
        continue
    for file in files:
        filepath = os.path.join(root, file)
        if file.endswith(('.md', '.txt', '.json', '.yml', '.ts', '.tsx', '.html', 'LICENSE-APACHE', 'LICENSE-MIT')):
            try:
                with open(filepath, 'r', encoding='utf-8') as f:
                    content = f.read()
                
                new_content = content
                for pattern, replacement in patterns:
                    new_content = pattern.sub(replacement, new_content)
                
                if new_content != content:
                    with open(filepath, 'w', encoding='utf-8') as f:
                        f.write(new_content)
                    print(f"Updated {filepath}")
            except Exception as e:
                pass
