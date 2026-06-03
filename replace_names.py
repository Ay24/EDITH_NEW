import os
import re

search_dir = r"F:\EDITH_NEW\IRIS-AI"
patterns = [
    (re.compile(r'Abhay M', re.IGNORECASE), 'Abhay M'),
    (re.compile(r'AbhayM', re.IGNORECASE), 'AbhayM'),
    (re.compile(r'AbhayM', re.IGNORECASE), 'AbhayM'),
    (re.compile(r'\bHarshs\b', re.IGNORECASE), 'Abhays'),
    (re.compile(r'\bHarsh\b', re.IGNORECASE), 'Abhay'),
    (re.compile(r'gamerpandeyharsh@gmail\.com', re.IGNORECASE), 'abhay@example.com')
]

for root, dirs, files in os.walk(search_dir):
    if 'node_modules' in root or '.git' in root or '.venv' in root or 'venv' in root:
        continue
    for file in files:
        filepath = os.path.join(root, file)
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
