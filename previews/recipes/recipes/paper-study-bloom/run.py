"""Run three independent Rakitsu orchestrators and save the study artifacts."""
import ast
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from textwrap import dedent, indent

ROOT = Path(__file__).resolve().parent
PIN = 'v0.4.0-alpha.1'
BINARY = os.environ.get('RAKITSU_BIN', 'rakitsu')


def contribute(config, step, prompt):
    # Each call gets its own Rakitsu run and checkpoint directory.
    with TemporaryDirectory() as sessions:
        result = subprocess.run(
            [BINARY, 'run', '--no-hub', '--timeout', '180', '--sessions-dir', sessions,
             str(ROOT / config), prompt],
            cwd=ROOT, capture_output=True, text=True,
        )
        if result.returncode:
            raise SystemExit(f'{config}: {result.stderr.strip() or "Rakitsu run failed."}')
        checkpoints = list(Path(sessions).glob('*.checkpoint.json'))
        if len(checkpoints) != 1:
            raise SystemExit(f'{config}: expected one checkpoint.')
        data = json.loads(checkpoints[0].read_text())
        answer = data['results'].get(step, {}).get('output', '').strip()
        if not answer:
            raise SystemExit(f'{config}: {step} returned no contribution.')
        return answer


version = subprocess.check_output([BINARY, 'version'], text=True).splitlines()[0]
if version != f'rakitsu version {PIN}':
    raise SystemExit(f'Use Rakitsu {PIN}.')
notes = (ROOT / 'paper-notes.md').read_text()
opening = contribute('config.yaml', 'paper_notes', notes + '\nExplain the paper and name one implementation risk.')
critique = contribute('review.yaml', 'review', f'{notes}\nPaperReader says:\n{opening}')
reply = contribute('config.yaml', 'paper_notes',
                   f'{notes}\nYour opening:\n{opening}\nDesignReviewer replies:\n{critique}\nAnswer the critique.')
discussion = f'## PaperReader opening\n\n{opening}\n\n## DesignReviewer critique\n\n{critique}\n\n## PaperReader reply\n\n{reply}\n'
starter = (ROOT / 'starter.py').read_text()
candidate = contribute('implementation.yaml', 'implementation',
                       f'{discussion}\n{(ROOT / "input.txt").read_text()}\nStarter code:\n{starter}')
blocks = re.findall(r'```(?:python|py)[ \t]*\n(.*?)```', candidate, re.S)
if len(blocks) > 1 or (not blocks and '```' in candidate):
    raise SystemExit('Expected one Python code block.')
methods = dedent(blocks[0] if blocks else candidate).strip()
parsed = ast.parse(methods)
if ([node.name for node in parsed.body if isinstance(node, ast.FunctionDef)] !=
        ['might_contain', 'confirm'] or len(parsed.body) != 2):
    raise SystemExit('Expected only the two requested methods.')
code = starter.rstrip() + '\n\n' + indent(methods, '    ') + '\n'
compile(code, 'bloom_precheck.py', 'exec')
output = ROOT / 'output'
output.mkdir(exist_ok=True)
(output / 'bloom_precheck.py').write_text(code)
(output / 'discussion.md').write_text(discussion)
print('Saved the three discussion turns and generated module. Review the module before running the tests.')
