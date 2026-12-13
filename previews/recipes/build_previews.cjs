// Run with the path to the checkout's installed js-yaml package.
const { readFileSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

const yaml = require(resolve(process.argv[2]));
const recipes = JSON.parse(readFileSync('catalog.json', 'utf8'));
const projectFiles = {
  'paper-study-bloom': ['config.yaml', 'review.yaml', 'implementation.yaml'],
  'runtime-question-decision': ['config.json'],
  'robot-cell-recovery-decisions': ['stages.json', 'laya.json', 'jev.json', 'openai.json', 'gemini.json'],
  'image-to-ui-verified-lessons': ['harness/learn.yaml', 'harness/generate.yaml', 'harness/repair.yaml', 'followup/learn.yaml'],
};

async function nightShiftConfigs(root) {
  const { runInNewContext } = require('node:vm');
  const ts = require(resolve(process.argv[2], '../typescript'));
  const source = readFileSync(join(root, 'nightShift.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports = {};
  const settings = JSON.parse(readFileSync(join(root, 'decision.json'), 'utf8'));
  const samples = [];
  let choice;
  runInNewContext(compiled, {
    exports,
    require(file) {
      if (file !== './decision.json') throw new Error(`Unexpected import: ${file}`);
      return settings;
    },
    async fetch(url, init) {
      if (url.endsWith('/api/configs/inline') && init) {
        samples.push(JSON.parse(JSON.parse(init.body).yaml));
        return { ok: true, json: async () => ({ id: 'preview' }) };
      }
      if (url.endsWith('/api/run')) {
        return { ok: true, json: async () => ({
          session_id: 'preview',
          status: 'completed',
          result: JSON.stringify({ backend: settings.backend, answers: { action: { choice } } }),
        }) };
      }
      throw new Error(`Unexpected request: ${url}`);
    },
  });
  for (const [role, answer] of [['Dispatcher', 'hold'], ['Quartermaster', 'reserve']]) {
    choice = answer;
    await exports.talk('http://preview.invalid', role, exports.newWorkshop(), 'clinic');
  }
  if (samples.length !== 2) throw new Error('Expected one configuration for each Night Shift role');
  return samples.map(config => ({
    file: `Runtime example · ${config.orchestrator.pipeline.steps[0].name}.json`,
    source: JSON.stringify(config, null, 2) + '\n',
  }));
}

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
}[char]));

function stepLabel(step) {
  return [step.agent || step.name, [
    step.decision?.backend ? `Decision · ${step.decision.backend} · ${Object.keys(step.decision.questions || {}).join(', ')}` : step.name !== step.agent ? step.name : '',
    step.require_tool_call?.tool || '',
  ].filter(Boolean)];
}

function workflowSvg(stages, title, connected, caption) {
  const width = 360;
  const row = 66;
  const height = stages.length * row + 15;
  let markup = `<text x="8" y="15" fill="#486559" font-size="10">${escape(caption)}</text>`;
  for (const [index, stage] of stages.entries()) {
    const y = index * row + 25;
    const segment = width / stage.length;
    if (index > 0 && connected) {
      const previous = stages[index - 1];
      for (let i = 0; i < previous.length; i++) {
        const x1 = (i + 0.5) * width / previous.length;
        for (let j = 0; j < stage.length; j++) {
          const x2 = (j + 0.5) * segment;
          markup += `<path d="M${x1} ${y - 18} V${y - 9} H${x2} V${y}" fill="none" stroke="#82a896" stroke-width="1.6"/>`;
        }
      }
    }
    for (const [i, [label, notes = []]] of stage.entries()) {
      const x = i * segment + 8;
      markup += `<rect x="${x}" y="${y}" width="${segment - 16}" height="48" rx="8" fill="#f5faf7" stroke="#b6cfbf"/>`;
      markup += `<text x="${x + 12}" y="${y + (notes.length ? 20 : 29)}" fill="#163d2d" font-size="13" font-weight="700">${escape(label)}</text>`;
      if (notes.length) markup += `<text x="${x + 12}" y="${y + 36}" fill="#486559" font-size="10">${escape(notes.join(' · '))}</text>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="system-ui, sans-serif"><title>${escape(title)}</title>${markup}</svg>\n`;
}

function stepsFor(source) {
  return yaml.load(source).orchestrator?.pipeline?.steps;
}

async function main() {
  for (const recipe of recipes) {
    const root = join('recipes', recipe.id);
    const files = projectFiles[recipe.id] || ['config.yaml'];
    const night = recipe.id === 'night-shift';
    const robot = recipe.id === 'robot-cell-recovery-decisions';
    const image = recipe.id === 'image-to-ui-verified-lessons';
    const study = recipe.id === 'paper-study-bloom';
    const configs = night ? await nightShiftConfigs(root)
      : files.map(file => ({ file, source: readFileSync(join(root, file), 'utf8') }));
    let stages;
    let caption = 'Rakitsu · Pipeline';
    if (night || robot) {
      caption = night ? 'Rakitsu · one Pipeline per NPC interaction' : 'Rakitsu · four separate Decision configs';
      const pipelines = night ? configs : configs.slice(1);
      stages = pipelines.flatMap(config => stepsFor(config.source).map(step => [stepLabel(step)]));
    } else if (study) {
      caption = 'Rakitsu · three independent orchestrators';
      stages = configs.map(config => {
        const orchestrator = yaml.load(config.source).orchestrator;
        return [[orchestrator.name, [orchestrator.agents[0], config.file]]];
      });
    } else if (image) {
      caption = 'Rakitsu · standalone agent configs';
      stages = configs.flatMap(config => yaml.load(config.source).agents.map(agent =>
        [[agent.name, [config.file]]]));
    } else {
      stages = stepsFor(configs[0].source)
        .map(step => step.type === 'parallel' ? step.steps.map(stepLabel) : [stepLabel(step)]);
    }
    writeFileSync(join(root, 'workflow.svg'), workflowSvg(stages, recipe.title, !night && !robot && !image && !study, caption));
    writeFileSync(join(root, 'settings-preview.json'), JSON.stringify(configs) + '\n');
  }
}

main().catch(error => {
  process.exitCode = 1;
  console.error(error);
});
