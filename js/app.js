/* Eclipse·AI IDE v2.0 — Application Logic */

// ─── State ─────────────────────────────────────────────────────
const state = {
  apiKey: '',
  contents: { spec: '', code: '', tests: '', review: '', analyze: '', convert: '', deploy: '' },
  uploadedFiles: { analyze: [], convert: [] },  // { name, content }
  totalTokens: 0,
  projectName: 'MyProject',
};
let activeTab = 'prompt';

// ─── API Key ────────────────────────────────────────────────────
function connectAPI() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key || !key.startsWith('sk-')) {
    alert('Please enter a valid Anthropic API key (starts with sk-)');
    return;
  }
  state.apiKey = key;
  document.getElementById('apiKeyModal').classList.add('hidden');
  document.getElementById('ideShell').classList.remove('hidden');
  addLog('info', 'Connected to Claude API successfully.');
  addLog('info', 'Eclipse·AI v2.0 ready. Use the tabs above to get started.');
}

function changeApiKey() {
  state.apiKey = '';
  document.getElementById('apiKeyModal').classList.remove('hidden');
  document.getElementById('ideShell').classList.add('hidden');
}

// ─── Tab Management ─────────────────────────────────────────────
function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const tabEl = document.getElementById('tab-' + tab);
  const panelEl = document.getElementById('panel-' + tab);
  if (tabEl) tabEl.classList.add('active');
  if (panelEl) panelEl.classList.add('active');
  document.getElementById('sbFile').textContent = getTabLabel(tab);
  updateLineNumbers(tab);

  // If switching to converter's "From Analyzer" tab, refresh preview
  if (tab === 'convert') refreshAnalyzedSourcePreview();
}

function getTabLabel(tab) {
  const labels = {
    prompt: '💬 Prompt', spec: '📋 specification.md', code: '⚙️ main.js',
    tests: '🧪 tests.spec.js', review: '🔍 code-review.md',
    analyze: '🔬 Project Analyzer', convert: '🔄 Tech Stack Converter',
    deploy: '🚀 Deploy to Platform'
  };
  return labels[tab] || tab;
}

function handleRunClick() {
  if (activeTab === 'analyze') analyzeProject();
  else if (activeTab === 'convert') convertProject();
  else if (activeTab === 'deploy') generateDeployment();
  else runGenerate(activeTab);
}

// ─── DOMContentLoaded ───────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Prompt char count
  const ta = document.getElementById('promptInput');
  if (ta) ta.addEventListener('input', () => {
    document.getElementById('charCount').textContent = ta.value.length + ' characters';
  });
  // Enter key in API modal
  const inp = document.getElementById('apiKeyInput');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') connectAPI(); });
});

// ─── Helpers ────────────────────────────────────────────────────
function updateProjectName(val) {
  state.projectName = val || 'MyProject';
  document.getElementById('projectName').textContent = state.projectName;
}

function loadExample() {
  const examples = [
    `Build a user authentication system with:
- JWT access tokens (15min expiry) and refresh tokens (7 day expiry)
- Refresh token rotation and revocation
- Email/password registration with email verification
- OAuth2 integration (Google, GitHub)
- Password reset via email with secure tokens
- Rate limiting (5 failed attempts → 15min lockout)
- Session management with device tracking
- Role-based access control (admin, user, moderator)
- Audit logging for all auth events`,

    `Create a real-time collaborative document editor with:
- WebSocket-based live collaboration using Operational Transforms
- User presence indicators and cursor positions
- Document versioning with full history
- Comments and suggestions mode
- Export to PDF, DOCX, Markdown
- Access control (owner, editor, viewer)
- Offline editing with conflict resolution
- Full-text search across all documents`,

    `Develop a product catalog microservice with:
- RESTful API with OpenAPI 3.0 documentation
- Product CRUD with nested categories and attributes
- Elasticsearch-powered full-text search with facets
- Image upload to S3 with thumbnail generation
- Redis caching with cache invalidation
- Inventory tracking with low-stock alerts
- Bulk import/export via CSV
- Webhooks for inventory events`
  ];
  const ex = examples[Math.floor(Math.random() * examples.length)];
  document.getElementById('promptInput').value = ex;
  document.getElementById('charCount').textContent = ex.length + ' characters';
}

// ─── Claude API ─────────────────────────────────────────────────
async function callClaude(systemPrompt, userMessage, label) {
  const model = document.getElementById('modelSelect').value;
  addLog('working', `Starting: ${label}...`);
  showLoading(label);

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': state.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 8096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || 'API Error ' + response.status);
  }

  const data = await response.json();
  const text = data.content.map(b => b.text || '').join('');
  state.totalTokens += (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0);
  document.getElementById('statTokens').textContent = state.totalTokens.toLocaleString();
  return text;
}

// ─── Original Generate Handlers ─────────────────────────────────
async function runGenerate(type) {
  if (!state.apiKey) { alert('Please connect your API key first.'); return; }
  const prompt = document.getElementById('promptInput').value.trim();
  const lang = document.getElementById('langSelect').value;
  const arch = document.getElementById('archSelect').value;
  const projectName = document.getElementById('projectNameInput').value || 'MyProject';
  try {
    if (type === 'spec') await generateSpec(prompt, lang, arch, projectName);
    else if (type === 'code') await generateCode(lang, arch, projectName);
    else if (type === 'tests') await generateTests(lang, projectName);
    else if (type === 'review') await generateReview(lang);
  } catch (err) {
    hideLoading();
    addLog('error', 'Error: ' + err.message);
  }
}

async function generateSpec(prompt, lang, arch, projectName) {
  if (!prompt) { alert('Please enter a prompt first.'); hideLoading(); return; }
  const sys = `You are a senior software architect creating comprehensive technical specifications. Use Markdown with proper headings, tables, and code snippets.`;
  const msg = `Create a detailed technical specification for:

PROJECT NAME: ${projectName}
LANGUAGE/FRAMEWORK: ${lang}
ARCHITECTURE: ${arch}

DESCRIPTION:
${prompt}

Include:
1. Executive Summary
2. Technical Requirements (Functional & Non-Functional)
3. System Architecture & Design Patterns
4. Data Models & Database Schema (field types, constraints, relationships)
5. API Endpoints / Interface Contracts (method, path, request/response schemas)
6. Authentication & Authorization Design
7. Error Handling Strategy
8. Performance Requirements & SLAs
9. Security Considerations
10. Scalability & Infrastructure Notes
11. Dependencies & Third-Party Integrations
12. Implementation Phases & Milestones
13. Acceptance Criteria & Definition of Done`;

  const result = await callClaude(sys, msg, 'Generating Specification');
  state.contents.spec = result;
  setEditorContent('spec', result);
  markDone('spec');
  switchTab('spec');
  updateOutline(result);
  document.getElementById('statSpec').textContent = countLines(result);
  addLog('success', `✓ Specification generated (${countLines(result)} lines)`);
  hideLoading();
}

async function generateCode(lang, arch, projectName) {
  if (!state.contents.spec) { addLog('error', 'Generate a specification first!'); hideLoading(); return; }
  const sys = `You are an expert ${lang} developer. Write complete, production-grade implementations with proper error handling, comments, and SOLID principles.`;
  const msg = `Based on this specification, write a complete production-ready implementation.

LANGUAGE/FRAMEWORK: ${lang}
ARCHITECTURE: ${arch}
PROJECT: ${projectName}

SPECIFICATION:
${state.contents.spec}

Requirements:
- Write complete runnable code (not pseudocode)
- Include all imports and a package.json/requirements.txt/pom.xml at the top as a comment block
- Implement ALL endpoints/functions from spec
- Proper error handling with meaningful messages
- JSDoc/docstrings/type hints throughout
- Structure code in logical modules (indicate paths: // === FILE: src/routes/auth.js ===)
- Include middleware (logging, rate limiting, auth)
- Configuration via environment variables`;

  const result = await callClaude(sys, msg, 'Generating Code');
  state.contents.code = result;
  setEditorContent('code', result);
  markDone('code');
  switchTab('code');
  updateCodeMeta(lang);
  document.getElementById('statCode').textContent = countLines(result);
  addLog('success', `✓ Code generated (${countLines(result)} lines)`);
  hideLoading();
}

async function generateTests(lang, projectName) {
  if (!state.contents.spec && !state.contents.code) { addLog('error', 'Generate spec/code first!'); hideLoading(); return; }
  const sys = `You are a QA engineer. Write comprehensive test suites covering unit, integration, E2E, edge cases, error scenarios, performance, and security.`;
  const msg = `Write a comprehensive E2E test suite.

LANGUAGE: ${lang} | PROJECT: ${projectName}

SPECIFICATION:
${state.contents.spec}

IMPLEMENTATION (excerpt):
${(state.contents.code || '').substring(0, 3500)}

Generate:
1. UNIT TESTS — Each function/method with mocks
2. INTEGRATION TESTS — Component interactions & DB
3. API/E2E TESTS — Full request/response cycle for all endpoints
4. EDGE CASES — Boundary values, empty inputs, malformed data
5. ERROR SCENARIOS — Network failures, invalid auth, rate limits
6. PERFORMANCE TESTS — Load, concurrency, timeouts
7. SECURITY TESTS — Injection, XSS, auth bypass

Use the right framework (Jest/Mocha for JS, pytest for Python, JUnit for Java…)
Include setup/teardown, DB seeding, descriptive Given-When-Then names.`;

  const result = await callClaude(sys, msg, 'Generating Test Suite');
  state.contents.tests = result;
  setEditorContent('tests', result);
  markDone('tests');
  switchTab('tests');
  const tc = countTestCases(result);
  document.getElementById('statTests').textContent = tc;
  addLog('success', `✓ Tests generated (${tc} test cases)`);
  hideLoading();
}

async function generateReview(lang) {
  if (!state.contents.code) { addLog('error', 'Generate code first!'); hideLoading(); return; }
  const sys = `You are a senior engineering leader doing thorough code reviews. Give specific, actionable feedback by category and severity with concrete code examples.`;
  const msg = `Conduct a comprehensive code review.

LANGUAGE: ${lang}

CODE:
${state.contents.code}

Provide:
## 🔴 Critical Issues (Must Fix)
## 🟡 Warnings (Should Fix)
## 🟢 Suggestions (Nice to Have)
## 📊 Code Quality Scorecard (rate 1-10: Readability, Error Handling, Security, Performance, Testability, Maintainability, Documentation)
## 🏗 Architecture Assessment
## 🔒 Security Analysis (OWASP Top 10)
## ⚡ Performance Optimization
## ✅ Summary & Top 5 Next Steps`;

  const result = await callClaude(sys, msg, 'Running Code Review');
  state.contents.review = result;
  setEditorContent('review', result);
  markDone('review');
  switchTab('review');
  addLog('success', '✓ Code review complete');
  hideLoading();
}

async function runAll() {
  const prompt = document.getElementById('promptInput').value.trim();
  if (!prompt) { alert('Please enter a prompt first!'); return; }
  if (!state.apiKey) { alert('Please connect your API key first.'); return; }
  const lang = document.getElementById('langSelect').value;
  const arch = document.getElementById('archSelect').value;
  const projectName = document.getElementById('projectNameInput').value || 'MyProject';
  try {
    await generateSpec(prompt, lang, arch, projectName);
    await generateCode(lang, arch, projectName);
    await generateTests(lang, projectName);
    await generateReview(lang);
    addLog('success', '⚡ Full pipeline complete!');
    switchTab('spec');
  } catch (err) {
    hideLoading();
    addLog('error', 'Pipeline error: ' + err.message);
  }
}

// ══════════════════════════════════════════════════════════════════
// ─── PROJECT ANALYZER ─────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════

// File upload handler
function handleFileUpload(event, context) {
  const files = Array.from(event.target.files);
  if (!files.length) return;
  readFilesIntoState(files, context);
}

function readFilesIntoState(files, context) {
  let loaded = 0;
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = (e) => {
      state.uploadedFiles[context].push({ name: file.name, content: e.target.result, size: file.size });
      loaded++;
      if (loaded === files.length) renderFileChips(context);
    };
    reader.readAsText(file);
  });
}

function renderFileChips(context) {
  const files = state.uploadedFiles[context];
  const listId = context === 'analyze' ? 'uploadedFilesList' : 'convUploadedFilesList';
  const listEl = document.getElementById(listId);
  if (!listEl) return;
  if (files.length === 0) {
    listEl.classList.add('hidden');
    listEl.innerHTML = '';
    return;
  }
  listEl.classList.remove('hidden');
  listEl.innerHTML = files.map((f, i) =>
    `<div class="file-chip">
      <span>${escapeHtml(f.name)}</span>
      <span style="color:var(--text-muted);font-size:10px">(${Math.round(f.size/1024)}KB)</span>
      <span class="file-chip-remove" onclick="removeFile('${context}',${i})">✕</span>
    </div>`
  ).join('');
  addLog('info', `${files.length} file(s) loaded for ${context === 'analyze' ? 'analysis' : 'conversion'}.`);
}

function removeFile(context, idx) {
  state.uploadedFiles[context].splice(idx, 1);
  renderFileChips(context);
}

// Drag and drop
function onDragOver(e) { e.preventDefault(); e.currentTarget.classList.add('drag-over'); }
function onDrop(e, context) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  const files = Array.from(e.dataTransfer.files);
  readFilesIntoState(files, context);
}

// Build combined source string from uploads + paste
function buildSourceCode(context) {
  const files = state.uploadedFiles[context];
  const pasteId = context === 'analyze' ? 'pasteCodeInput' : 'convertSourceCode';
  const pasted = (document.getElementById(pasteId)?.value || '').trim();
  let combined = '';
  if (files.length > 0) {
    combined = files.map(f => `// === FILE: ${f.name} ===\n${f.content}`).join('\n\n');
  }
  if (pasted) {
    combined = combined ? combined + '\n\n' + pasted : pasted;
  }
  return combined;
}

async function analyzeProject() {
  if (!state.apiKey) { alert('Please connect your API key first.'); return; }

  const sourceCode = buildSourceCode('analyze');
  if (!sourceCode.trim()) {
    alert('Please upload files or paste code to analyze.');
    return;
  }

  const depth = document.getElementById('analysisDepth').value;
  const format = document.getElementById('analysisFormat').value;
  const context = document.getElementById('analysisContext').value.trim();

  const depthInstructions = {
    full: `Generate a FULL analysis covering: Executive Summary, Tech Stack Detection, System Architecture, Data Models & Schema, API Endpoints & Contracts, Authentication & Authorization, Business Logic Flows, External Integrations, Configuration & Environment, Error Handling Patterns, Performance Characteristics, Security Assessment, Test Coverage Analysis, Code Quality Observations, Dependency Inventory.`,
    spec: `Generate a SPECIFICATION focusing on: what the project does, its purpose and domain, key features and capabilities, user-facing functionality, business rules and workflows.`,
    arch: `Generate an ARCHITECTURE ANALYSIS covering: overall architectural style, design patterns used, component structure and responsibilities, data flow, coupling and cohesion, scalability considerations, technology choices.`,
    api: `Generate an API CONTRACTS document covering: all endpoints/functions (method, path, parameters, request/response schemas), authentication requirements per endpoint, error responses, rate limits if present.`,
    data: `Generate a DATA MODEL document covering: all entities/models, fields with types and constraints, relationships (one-to-one, one-to-many, many-to-many), indexes, validation rules, migration patterns.`
  };

  const formatInstructions = {
    markdown: 'Use rich Markdown with headers (##, ###), tables, and code blocks (```language).',
    openapi: 'Output valid OpenAPI 3.0 YAML format.',
    wiki: 'Use Confluence/Wiki style with sections, subsections, and callout boxes in Markdown.',
    readme: 'Output as a comprehensive README.md with badges, table of contents, and all standard README sections.'
  };

  const sys = `You are an expert software archaeologist and technical documentation specialist.
You analyze existing codebases and produce precise, comprehensive technical documentation.
You are skilled at detecting patterns, frameworks, architectural decisions, and business logic from source code.
${formatInstructions[format] || formatInstructions.markdown}`;

  const userMsg = `Analyze the following project codebase and generate detailed documentation.

${context ? `CONTEXT FROM USER: ${context}\n` : ''}
ANALYSIS TYPE: ${depthInstructions[depth]}

SOURCE CODE:
\`\`\`
${sourceCode.substring(0, 24000)}
\`\`\`

${sourceCode.length > 24000 ? `[Note: Code was truncated to 24,000 chars. Full length: ${sourceCode.length} chars]` : ''}

Be extremely thorough. Infer intent from code patterns. Document every endpoint, model, function signature, and flow you find. Highlight any security concerns, technical debt, or noteworthy implementation decisions.`;

  try {
    document.getElementById('analyzeStatus').textContent = 'Analyzing...';
    document.getElementById('analyzeStatus').className = 'split-col-badge active';
    const result = await callClaude(sys, userMsg, 'Analyzing Project');
    state.contents.analyze = result;
    setEditorContent('analyze', result);
    markDone('analyze');
    document.getElementById('analyzeStatus').textContent = `✓ Done — ${countLines(result)} lines`;
    document.getElementById('statAnalyze').textContent = countLines(result);
    updateOutline(result);
    addLog('success', `✓ Project analyzed (${countLines(result)} lines of documentation)`);
    hideLoading();
    // Refresh converter preview
    refreshAnalyzedSourcePreview();
  } catch (err) {
    hideLoading();
    document.getElementById('analyzeStatus').textContent = 'Error';
    addLog('error', 'Analysis error: ' + err.message);
  }
}

function useAnalyzedSpec() {
  if (!state.contents.analyze) { addLog('error', 'No analysis yet. Run the analyzer first.'); return; }
  state.contents.spec = state.contents.analyze;
  setEditorContent('spec', state.contents.analyze);
  markDone('spec');
  document.getElementById('statSpec').textContent = countLines(state.contents.analyze);
  updateOutline(state.contents.analyze);
  switchTab('spec');
  addLog('success', '✓ Analysis promoted to Specification tab. You can now generate code from it.');
}

// ══════════════════════════════════════════════════════════════════
// ─── TECH STACK CONVERTER ─────────────────────────────────────
// ══════════════════════════════════════════════════════════════════

function switchConvInput(mode) {
  ['paste', 'upload', 'analyzed'].forEach(m => {
    document.getElementById('convInput' + m.charAt(0).toUpperCase() + m.slice(1)).classList.toggle('hidden', m !== mode);
    document.getElementById('convTab' + m.charAt(0).toUpperCase() + m.slice(1)).classList.toggle('active', m === mode);
  });
}

function refreshAnalyzedSourcePreview() {
  const preview = document.getElementById('analyzedSourcePreview');
  if (!preview) return;
  if (state.contents.analyze || state.uploadedFiles.analyze.length > 0 || state.contents.spec) {
    const src = state.contents.analyze || state.contents.spec || '';
    const excerpt = src.substring(0, 400);
    preview.innerHTML = `<div style="font-size:11px;color:var(--text-secondary);line-height:1.5">
      <div style="color:var(--teal);font-weight:600;margin-bottom:6px">✓ Analyzed project available</div>
      <div style="color:var(--text-muted);font-size:10px">${escapeHtml(excerpt)}${src.length > 400 ? '...' : ''}</div>
    </div>`;
  }
}

async function convertProject() {
  if (!state.apiKey) { alert('Please connect your API key first.'); return; }

  // Determine source code based on active input tab
  let sourceCode = '';
  const activeConvInput = document.querySelector('.conv-tab.active')?.id;

  if (activeConvInput === 'convTabPaste') {
    sourceCode = document.getElementById('convertSourceCode').value.trim();
  } else if (activeConvInput === 'convTabUpload') {
    sourceCode = buildSourceCode('convert');
  } else if (activeConvInput === 'convTabAnalyzed') {
    sourceCode = state.uploadedFiles.analyze.map(f => `// === FILE: ${f.name} ===\n${f.content}`).join('\n\n')
      || document.getElementById('pasteCodeInput')?.value || '';
    if (!sourceCode) {
      alert('No analyzed project available. Go to the Analyzer tab first and upload/paste your project.');
      return;
    }
  }

  if (!sourceCode.trim()) {
    alert('Please provide source code to convert (paste, upload, or use an analyzed project).');
    return;
  }

  const fromLang = document.getElementById('convertFromLang').value;
  const toLang = document.getElementById('convertToLang').value;
  const mode = document.getElementById('conversionMode').value;
  const include = document.getElementById('conversionInclude').value;
  const notes = document.getElementById('conversionNotes').value.trim();

  if (fromLang !== 'auto' && fromLang === toLang) {
    alert('Source and target stacks are the same. Please select a different target.');
    return;
  }

  const modeDescriptions = {
    full: 'Perform a faithful 1:1 port. Every feature, function, class, and business logic must be preserved exactly. Use equivalent idioms in the target language.',
    idiomatic: 'Port the functionality but rewrite using the target stack\'s idiomatic patterns, conventions, and best practices. Restructure code to feel native to the target ecosystem.',
    modernize: 'Port the code and simultaneously upgrade it to use the latest patterns, APIs, and features of the target stack. Remove deprecated patterns.',
    optimize: 'Port the code and optimize it for performance: use efficient data structures, async patterns, caching hints, and reduce unnecessary operations.'
  };

  const includeDescriptions = {
    all: 'Include: (1) Complete converted source code with file structure, (2) package.json / requirements.txt / pom.xml / go.mod with all dependencies, (3) Converted tests, (4) Migration guide with step-by-step instructions, gotchas, and breaking changes.',
    'code+deps': 'Include: (1) Complete converted source code, (2) Dependency file with all packages.',
    code: 'Include only the converted source code.',
    guide: 'Include only a detailed migration guide: what changed, what to watch out for, manual steps required, and equivalent package/library mappings.'
  };

  const sys = `You are an expert polyglot software engineer specializing in cross-stack code migration.
You have deep expertise in ${fromLang !== 'auto' ? fromLang : 'all major programming languages'} and ${toLang}.
You preserve all business logic, API contracts, and behavior while adapting to target-stack conventions.
Structure your output clearly with file separators: // === FILE: path/to/file.ext ===`;

  const userMsg = `Convert the following project to a new technology stack.

SOURCE STACK: ${fromLang === 'auto' ? 'Auto-detect from code' : fromLang}
TARGET STACK: ${toLang}
CONVERSION MODE: ${modeDescriptions[mode]}
OUTPUT SHOULD INCLUDE: ${includeDescriptions[include]}
${notes ? `SPECIAL INSTRUCTIONS: ${notes}` : ''}

SOURCE CODE:
\`\`\`
${sourceCode.substring(0, 20000)}
\`\`\`
${sourceCode.length > 20000 ? `\n[Truncated to 20,000 chars. Full length: ${sourceCode.length}]` : ''}

REQUIREMENTS:
1. Preserve ALL business logic, validation rules, and API contracts
2. Map every library/package to the best equivalent in ${toLang}
3. Use ${toLang}'s idiomatic error handling, async patterns, and project structure
4. Add inline comments where the conversion is non-trivial
5. Clearly mark each file with // === FILE: filepath ===
6. If include mode requests tests, convert/rewrite all test cases using ${toLang}'s testing framework
7. If include mode requests migration guide, provide detailed human-readable steps`;

  try {
    document.getElementById('convertStatus').textContent = 'Converting...';
    document.getElementById('convertStatus').className = 'split-col-badge active';
    const result = await callClaude(sys, userMsg, `Converting to ${toLang}`);
    state.contents.convert = result;
    setEditorContent('convert', result);
    markDone('convert');
    document.getElementById('convertStatus').textContent = `✓ ${toLang} — ${countLines(result)} lines`;
    document.getElementById('statConvert').textContent = countLines(result);
    addLog('success', `✓ Project converted to ${toLang} (${countLines(result)} lines)`);
    hideLoading();
  } catch (err) {
    hideLoading();
    document.getElementById('convertStatus').textContent = 'Error';
    addLog('error', 'Conversion error: ' + err.message);
  }
}

function downloadConvertedProject() {
  const text = state.contents.convert;
  if (!text) { addLog('error', 'Nothing to download yet.'); return; }
  const toLang = document.getElementById('convertToLang')?.value || 'converted';
  const safeName = toLang.replace(/[^a-z0-9]/gi, '-').toLowerCase();
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${state.projectName}-${safeName}.txt`;
  a.click();
  addLog('success', `Downloaded converted project.`);
}

// ─── Editor Helpers ──────────────────────────────────────────────
function setEditorContent(tab, content) {
  const editor = document.getElementById('editor-' + tab);
  if (!editor) return;
  editor.textContent = content;
  updateLineNumbers(tab);
}

function updateLineNumbers(tab) {
  const editor = document.getElementById('editor-' + tab);
  const lnEl = document.getElementById('lineNums-' + tab);
  if (!editor || !lnEl) return;
  const lines = (editor.textContent || '').split('\n').length;
  lnEl.innerHTML = Array.from({ length: Math.min(lines, 5000) }, (_, i) => i + 1).join('<br>');
}

function markDone(tab) {
  const badge = document.getElementById('badge-' + tab);
  if (badge) badge.classList.remove('hidden');
  const step = document.getElementById('step-' + tab);
  if (step) {
    step.classList.add('done');
    const ss = document.getElementById('stepStatus-' + tab);
    if (ss) ss.textContent = '✓';
  }
}

function updateOutline(specContent) {
  const outlineEl = document.getElementById('outlinePanel');
  const headings = specContent.match(/^#{1,3}\s+.+/gm) || [];
  if (headings.length === 0) { outlineEl.innerHTML = '<div class="outline-empty">No headings found</div>'; return; }
  outlineEl.innerHTML = headings.map(h => {
    const level = h.match(/^(#+)/)[1].length;
    const text = h.replace(/^#+\s+/, '');
    return `<div class="outline-item" style="padding-left:${(level-1)*12+8}px;font-size:${13-level}px">${escapeHtml(text)}</div>`;
  }).join('');
}

function updateCodeMeta(lang) {
  const ext = { 'JavaScript / Node.js': 'js', 'TypeScript / Node.js': 'ts', 'Python / FastAPI': 'py', 'Python / Django': 'py', 'Java / Spring Boot': 'java', 'Go': 'go', 'Rust': 'rs', 'C# / .NET': 'cs', 'Ruby on Rails': 'rb', 'PHP / Laravel': 'php' };
  const e = ext[lang] || 'js';
  document.getElementById('codeFileName').textContent = `⚙️ main.${e}`;
  document.getElementById('codeLangBadge').textContent = lang.split('/')[0].trim();
}

function countLines(text) { return (text || '').split('\n').length; }

function countTestCases(text) {
  const patterns = [/\bit\s*\(/g, /\btest\s*\(/g, /\bdef test_/g, /\b@Test\b/g, /\bfunc Test/g];
  let count = 0;
  patterns.forEach(p => { const m = text.match(p); if (m) count += m.length; });
  return count || Math.floor(countLines(text) / 8);
}

// ─── Console Log ────────────────────────────────────────────────
function addLog(type, message) {
  const log = document.getElementById('consoleLog');
  const icons = { info: 'ℹ', success: '✓', error: '✗', working: '⟳' };
  const entry = document.createElement('div');
  entry.className = `log-entry ${type}`;
  entry.innerHTML = `<span class="log-icon">${icons[type]}</span><span>${escapeHtml(message)}</span>`;
  log.appendChild(entry);
  log.scrollTop = log.scrollHeight;
}

function escapeHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ─── Loading ────────────────────────────────────────────────────
function showLoading(label) {
  document.getElementById('loadingOverlay').classList.remove('hidden');
  document.getElementById('loadingTitle').textContent = 'Claude is working...';
  document.getElementById('loadingSubtitle').textContent = label;
  document.getElementById('sbStatus').textContent = label + '...';
}
function hideLoading() {
  document.getElementById('loadingOverlay').classList.add('hidden');
  document.getElementById('sbStatus').textContent = 'Ready';
}

// ─── Copy & Download ────────────────────────────────────────────
function copyContent(tab) {
  const text = state.contents[tab] || document.getElementById('editor-' + tab)?.textContent || '';
  if (!text.trim()) { addLog('error', 'Nothing to copy yet.'); return; }
  navigator.clipboard.writeText(text).then(() => addLog('success', 'Copied to clipboard.'));
}

function downloadContent(tab, filename) {
  const text = state.contents[tab];
  if (!text) { addLog('error', 'Nothing to download yet.'); return; }
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  addLog('success', `Downloaded ${filename}`);
}

function exportWorkspace() {
  const files = {
    'specification.md': state.contents.spec,
    'main.js': state.contents.code,
    'tests.spec.js': state.contents.tests,
    'code-review.md': state.contents.review,
    'analysis.md': state.contents.analyze,
    'converted-project.txt': state.contents.convert,
    'deploy-config.txt': state.contents.deploy,
    'prompt.txt': document.getElementById('promptInput')?.value,
  };
  const content = Object.entries(files).filter(([,v]) => v)
    .map(([k,v]) => `${'='.repeat(60)}\nFILE: ${k}\n${'='.repeat(60)}\n${v}`).join('\n\n');
  if (!content) { addLog('error', 'No content to export.'); return; }
  const blob = new Blob([content], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${state.projectName}_workspace.txt`;
  a.click();
  addLog('success', 'Workspace exported.');
}

// ─── Menu helpers ────────────────────────────────────────────────
function toggleMenu(id) {
  const menu = document.getElementById(id);
  const wasOpen = menu.classList.contains('open');
  document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('open'));
  if (!wasOpen) menu.classList.add('open');
}
document.addEventListener('click', e => {
  if (!e.target.closest('.menu-item')) document.querySelectorAll('.dropdown').forEach(d => d.classList.remove('open'));
});

function newProject() { if (confirm('Start a new project? This will clear the current workspace.')) clearAll(); }

function clearAll() {
  state.contents = { spec:'', code:'', tests:'', review:'', analyze:'', convert:'', deploy:'' };
  state.uploadedFiles = { analyze:[], convert:[] };
  deployOutputFiles = {};
  selectedPlatform = null;
  ['spec','code','tests','review','analyze','convert','deploy'].forEach(tab => {
    const editor = document.getElementById('editor-' + tab);
    if (editor) editor.innerHTML = `<div class="empty-editor-hint"><div class="hint-icon">${getTabIcon(tab)}</div><div class="hint-title">Empty</div><div class="hint-text">Generate content using the AI pipeline.</div></div>`;
    const badge = document.getElementById('badge-' + tab);
    if (badge) badge.classList.add('hidden');
    const step = document.getElementById('step-' + tab);
    if (step) { step.classList.remove('done'); const ss = document.getElementById('stepStatus-'+tab); if(ss) ss.textContent='⏳'; }
  });
  ['uploadedFilesList','convUploadedFilesList'].forEach(id => { const el = document.getElementById(id); if(el){el.classList.add('hidden');el.innerHTML='';} });
  // Reset deploy UI
  document.querySelectorAll('.platform-card').forEach(c => c.classList.remove('selected'));
  const deployOpts = document.getElementById('deployOptions');
  if (deployOpts) deployOpts.classList.add('hidden');
  const deployTabs = document.getElementById('deployOutputTabs');
  if (deployTabs) deployTabs.innerHTML = '';
  const deployBadge = document.getElementById('deployStatusBadge');
  if (deployBadge) { deployBadge.textContent = 'Select a platform →'; deployBadge.className = 'deploy-status-badge'; }
  const promptEl = document.getElementById('promptInput'); if(promptEl) promptEl.value='';
  const pasteEl = document.getElementById('pasteCodeInput'); if(pasteEl) pasteEl.value='';
  const convEl = document.getElementById('convertSourceCode'); if(convEl) convEl.value='';
  document.getElementById('charCount').textContent='0 characters';
  ['statSpec','statCode','statTests','statAnalyze','statConvert','statDeploy'].forEach(id => { const el=document.getElementById(id); if(el) el.textContent='—'; });
  document.getElementById('consoleLog').innerHTML='<div class="log-entry info"><span class="log-icon">ℹ</span><span>Workspace cleared.</span></div>';
  switchTab('prompt');
}

function getTabIcon(tab) {
  return { spec:'📋', code:'⚙️', tests:'🧪', review:'🔍', analyze:'🔬', convert:'🔄', deploy:'🚀' }[tab] || '📄';
}

function toggleTreeNode(el) {
  const children = el.parentElement.querySelector('.tree-children');
  if (children) children.style.display = children.style.display === 'none' ? '' : 'none';
}

// ══════════════════════════════════════════════════════════════════
// ─── DEPLOY TO PLATFORM ───────────────────────────────────────
// ══════════════════════════════════════════════════════════════════

const PLATFORMS = {
  github: {
    name: 'GitHub Pages', icon: '🐙', color: '#6e7681',
    desc: 'Free static hosting directly from your GitHub repository.',
    buildCmdDefault: 'npm run build', startCmdDefault: '', portDefault: '',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Publish Directory</label>
      <input type="text" id="ghPublishDir" placeholder="dist or build or . (root)"/>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Custom Domain (optional)</label>
      <input type="text" id="ghDomain" placeholder="mysite.com"/>
    </div>`
  },
  netlify: {
    name: 'Netlify', icon: '🟢', color: '#00c7b7',
    desc: 'Deploy with instant CDN, serverless functions, and form handling.',
    buildCmdDefault: 'npm run build', startCmdDefault: '', portDefault: '',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Publish Directory</label>
      <input type="text" id="netlifyPublishDir" placeholder="dist"/>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Functions Directory (optional)</label>
      <input type="text" id="netlifyFunctionsDir" placeholder="netlify/functions"/>
    </div>`
  },
  vercel: {
    name: 'Vercel', icon: '▲', color: '#ffffff',
    desc: 'Zero-config deployments with edge functions and global CDN.',
    buildCmdDefault: 'npm run build', startCmdDefault: 'npm start', portDefault: '3000',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Framework Preset</label>
      <select id="vercelFramework">
        <option value="nextjs">Next.js</option><option value="react">Create React App</option>
        <option value="vite">Vite</option><option value="nuxtjs">Nuxt.js</option>
        <option value="svelte">SvelteKit</option><option value="other">Other / Node.js API</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Output Directory</label>
      <input type="text" id="vercelOutputDir" placeholder=".next or dist"/>
    </div>`
  },
  cloudflare: {
    name: 'Cloudflare Pages', icon: '🔶', color: '#f38020',
    desc: 'Ultra-fast edge deployments with unlimited bandwidth.',
    buildCmdDefault: 'npm run build', startCmdDefault: '', portDefault: '',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Build Output Directory</label>
      <input type="text" id="cfOutputDir" placeholder="dist"/>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Compatibility Date</label>
      <input type="text" id="cfCompatDate" placeholder="2024-01-01"/>
    </div>`
  },
  railway: {
    name: 'Railway', icon: '🚂', color: '#0B0D0E',
    desc: 'Full-stack PaaS with automatic builds, databases, and scaling.',
    buildCmdDefault: 'npm run build', startCmdDefault: 'npm start', portDefault: '3000',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Service Type</label>
      <select id="railwayServiceType">
        <option>Web Service</option><option>Worker</option><option>Cron Job</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Add Database</label>
      <select id="railwayDb">
        <option value="none">None</option><option value="postgres">PostgreSQL</option>
        <option value="mysql">MySQL</option><option value="redis">Redis</option>
        <option value="mongodb">MongoDB</option>
      </select>
    </div>`
  },
  render: {
    name: 'Render', icon: '⚙️', color: '#46E3B7',
    desc: 'Free tier web services, cron jobs, and managed databases.',
    buildCmdDefault: 'npm install && npm run build', startCmdDefault: 'node index.js', portDefault: '10000',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Service Type</label>
      <select id="renderServiceType">
        <option>Web Service</option><option>Static Site</option>
        <option>Background Worker</option><option>Cron Job</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Health Check Path</label>
      <input type="text" id="renderHealthPath" placeholder="/health"/>
    </div>`
  },
  heroku: {
    name: 'Heroku', icon: '💜', color: '#79589f',
    desc: 'Classic PaaS with add-ons ecosystem and easy CLI deploys.',
    buildCmdDefault: '', startCmdDefault: 'node index.js', portDefault: '',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Dyno Type</label>
      <select id="herokuDynoType">
        <option>web</option><option>worker</option><option>clock</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Buildpack</label>
      <select id="herokuBuildpack">
        <option value="nodejs">Node.js</option><option value="python">Python</option>
        <option value="java">Java</option><option value="ruby">Ruby</option>
        <option value="php">PHP</option><option value="go">Go</option>
      </select>
    </div>`
  },
  docker: {
    name: 'Docker / VPS', icon: '🐳', color: '#2496ED',
    desc: 'Full control with Docker containers on any VPS or bare-metal server.',
    buildCmdDefault: 'npm run build', startCmdDefault: 'node server.js', portDefault: '3000',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Base Image</label>
      <select id="dockerBaseImage">
        <option>node:20-alpine</option><option>node:20-slim</option>
        <option>python:3.12-slim</option><option>openjdk:21-slim</option>
        <option>golang:1.22-alpine</option><option>ubuntu:22.04</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Include Reverse Proxy</label>
      <select id="dockerReverseProxy">
        <option value="nginx">Nginx</option><option value="traefik">Traefik</option>
        <option value="caddy">Caddy</option><option value="none">None</option>
      </select>
    </div>`
  },
  aws: {
    name: 'AWS', icon: '☁️', color: '#FF9900',
    desc: 'Enterprise-grade cloud with EC2, ECS, Lambda, S3, and more.',
    buildCmdDefault: 'npm run build', startCmdDefault: 'npm start', portDefault: '3000',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Deployment Target</label>
      <select id="awsTarget">
        <option value="ec2">EC2 (Virtual Machine)</option>
        <option value="ecs">ECS Fargate (Containers)</option>
        <option value="lambda">Lambda (Serverless)</option>
        <option value="eb">Elastic Beanstalk (PaaS)</option>
        <option value="s3">S3 + CloudFront (Static)</option>
        <option value="apprunner">App Runner (Managed)</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>AWS Region</label>
      <select id="awsRegion">
        <option>us-east-1</option><option>us-west-2</option><option>eu-west-1</option>
        <option>eu-central-1</option><option>ap-south-1</option><option>ap-southeast-1</option>
        <option>ap-northeast-1</option>
      </select>
    </div>`
  },
  gcp: {
    name: 'Google Cloud', icon: '🌐', color: '#4285F4',
    desc: 'Scalable cloud with Cloud Run, GKE, Firebase, and App Engine.',
    buildCmdDefault: 'npm run build', startCmdDefault: 'npm start', portDefault: '8080',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Deployment Target</label>
      <select id="gcpTarget">
        <option value="cloudrun">Cloud Run (Serverless Containers)</option>
        <option value="gke">GKE (Kubernetes)</option>
        <option value="appengine">App Engine</option>
        <option value="firebase">Firebase Hosting (Static)</option>
        <option value="cloudfunctions">Cloud Functions</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>GCP Region</label>
      <select id="gcpRegion">
        <option>us-central1</option><option>us-east1</option><option>europe-west1</option>
        <option>europe-west4</option><option>asia-south1</option><option>asia-southeast1</option>
      </select>
    </div>`
  },
  azure: {
    name: 'Microsoft Azure', icon: '🔷', color: '#0078D4',
    desc: 'Enterprise cloud with App Service, AKS, Functions, and Static Web Apps.',
    buildCmdDefault: 'npm run build', startCmdDefault: 'npm start', portDefault: '8080',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Deployment Target</label>
      <select id="azureTarget">
        <option value="appservice">App Service (PaaS)</option>
        <option value="aks">AKS (Kubernetes)</option>
        <option value="functions">Azure Functions (Serverless)</option>
        <option value="staticwebapps">Static Web Apps</option>
        <option value="containerinstances">Container Instances</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Azure Region</label>
      <select id="azureRegion">
        <option>East US</option><option>West US 2</option><option>West Europe</option>
        <option>North Europe</option><option>Southeast Asia</option><option>Central India</option>
      </select>
    </div>`
  },
  digitalocean: {
    name: 'DigitalOcean', icon: '🌊', color: '#0080FF',
    desc: 'Developer-friendly cloud with Droplets, App Platform, and managed DBs.',
    buildCmdDefault: 'npm run build', startCmdDefault: 'npm start', portDefault: '8080',
    extras: `<div class="config-field" style="margin-top:10px">
      <label>Deployment Target</label>
      <select id="doTarget">
        <option value="appplatform">App Platform (PaaS)</option>
        <option value="droplet">Droplet (VM)</option>
        <option value="kubernetes">Kubernetes (DOKS)</option>
      </select>
    </div>
    <div class="config-field" style="margin-top:10px">
      <label>Region</label>
      <select id="doRegion">
        <option>nyc3</option><option>sfo3</option><option>ams3</option>
        <option>fra1</option><option>sgp1</option><option>blr1</option>
      </select>
    </div>`
  }
};

let selectedPlatform = null;
let deployOutputFiles = {}; // filename -> content
let activeDeployFile = null;

function selectPlatform(key) {
  selectedPlatform = key;
  // Highlight selected card
  document.querySelectorAll('.platform-card').forEach(c => c.classList.remove('selected'));
  const card = document.getElementById('plat-' + key);
  if (card) card.classList.add('selected');

  const plat = PLATFORMS[key];
  if (!plat) return;

  // Fill defaults
  const pname = document.getElementById('deployProjectName');
  if (pname && !pname.value) pname.value = (state.projectName || 'my-app').toLowerCase().replace(/\s+/g, '-');
  const buildEl = document.getElementById('deployBuildCmd');
  if (buildEl) buildEl.value = plat.buildCmdDefault;
  const startEl = document.getElementById('deployStartCmd');
  if (startEl) startEl.value = plat.startCmdDefault;
  const portEl = document.getElementById('deployPort');
  if (portEl) portEl.value = plat.portDefault;

  // Render extras
  document.getElementById('deployExtras').innerHTML = plat.extras || '';
  document.getElementById('deployOptionsTitle').textContent = `⚙️ ${plat.name} Configuration`;

  // Show options panel
  document.getElementById('deployOptions').classList.remove('hidden');

  // Update status badge
  const badge = document.getElementById('deployStatusBadge');
  badge.textContent = `${plat.icon} ${plat.name} selected`;
  badge.className = 'deploy-status-badge';

  addLog('info', `Platform selected: ${plat.name}. Fill in config and generate.`);
}

async function generateDeployment() {
  if (!state.apiKey) { alert('Please connect your API key first.'); return; }
  if (!selectedPlatform) { alert('Please select a hosting platform first.'); return; }

  const plat = PLATFORMS[selectedPlatform];
  const appName = document.getElementById('deployProjectName').value || 'my-app';
  const env = document.getElementById('deployEnv').value;
  const runtime = document.getElementById('deployRuntime').value;
  const buildCmd = document.getElementById('deployBuildCmd').value;
  const startCmd = document.getElementById('deployStartCmd').value;
  const port = document.getElementById('deployPort').value || '3000';
  const envVars = document.getElementById('deployEnvVars').value;

  const wantConfig   = document.getElementById('chkDeployConfig').checked;
  const wantCicd     = document.getElementById('chkCicd').checked;
  const wantDocker   = document.getElementById('chkDockerfile').checked;
  const wantCompose  = document.getElementById('chkDockerCompose').checked;
  const wantNginx    = document.getElementById('chkNginx').checked;
  const wantEnv      = document.getElementById('chkEnvExample').checked;
  const wantHealth   = document.getElementById('chkHealthcheck').checked;
  const wantGuide    = document.getElementById('chkStepByStep').checked;

  // Collect platform-specific extras
  const extras = collectPlatformExtras(selectedPlatform);

  // Build project context from generated code/spec if available
  const projectContext = [
    state.contents.spec ? `SPECIFICATION SUMMARY:\n${state.contents.spec.substring(0, 1500)}` : '',
    state.contents.code ? `CODE SNIPPET (first 1500 chars):\n${state.contents.code.substring(0, 1500)}` : '',
  ].filter(Boolean).join('\n\n') || 'No project code provided yet — generate generic best-practice configs.';

  const requestedFiles = [
    wantConfig   && `Platform config file (${getPlatformConfigFilename(selectedPlatform)})`,
    wantCicd     && `GitHub Actions CI/CD workflow (.github/workflows/deploy.yml)`,
    wantDocker   && `Dockerfile (multi-stage, optimized)`,
    wantCompose  && `docker-compose.yml (with services, volumes, networks)`,
    wantNginx    && `nginx.conf (reverse proxy + SSL hints)`,
    wantEnv      && `.env.example (all required env vars with comments)`,
    wantHealth   && `Healthcheck endpoint code snippet`,
    wantGuide    && `Step-by-step deployment guide (markdown)`,
  ].filter(Boolean).join('\n- ');

  const sys = `You are a DevOps expert and deployment specialist with deep knowledge of ${plat.name}.
You generate production-ready deployment configurations, CI/CD pipelines, and infrastructure-as-code.
Always follow security best practices: never hardcode secrets, use env vars, add proper health checks.
Structure each file clearly with a header comment: // === FILE: filename ===\n[content]`;

  const msg = `Generate a complete deployment package for ${plat.name}.

APP NAME: ${appName}
PLATFORM: ${plat.name}
ENVIRONMENT: ${env}
RUNTIME: ${runtime}
BUILD COMMAND: ${buildCmd || 'none'}
START COMMAND: ${startCmd || 'none'}
PORT: ${port}
${extras ? `PLATFORM-SPECIFIC CONFIG:\n${extras}` : ''}
${envVars ? `ENVIRONMENT VARIABLES:\n${envVars}` : ''}

PROJECT CONTEXT:
${projectContext}

GENERATE THESE FILES (separate each with // === FILE: path/filename ===):
- ${requestedFiles}

For each file:
- Include detailed inline comments explaining every section
- Follow ${plat.name} best practices and official documentation conventions
- Add security hardening (non-root user in Docker, least-privilege IAM, secret management)
- Include monitoring/logging hooks where appropriate
- Add cost optimization notes as comments for cloud platforms

${wantGuide ? `The step-by-step guide should include:
1. Prerequisites & account setup
2. CLI tool installation commands
3. Initial project setup / repository configuration
4. First deployment walkthrough (exact commands to run)
5. Environment variables configuration
6. Custom domain setup (if applicable)
7. Monitoring & logging setup
8. Rollback procedure
9. Common troubleshooting issues & fixes
10. Cost estimate / free tier limits` : ''}`;

  try {
    document.getElementById('deployStatusBadge').textContent = 'Generating...';
    document.getElementById('deployStatusBadge').className = 'deploy-status-badge active';
    const result = await callClaude(sys, msg, `Generating ${plat.name} deployment package`);
    parseAndDisplayDeployOutput(result, plat);
    markDone('deploy');
    document.getElementById('statDeploy').textContent = Object.keys(deployOutputFiles).length + ' files';
    addLog('success', `✓ ${plat.name} deployment package generated (${Object.keys(deployOutputFiles).length} files)`);
    hideLoading();
  } catch (err) {
    hideLoading();
    document.getElementById('deployStatusBadge').textContent = 'Error';
    addLog('error', 'Deploy generation error: ' + err.message);
  }
}

function collectPlatformExtras(key) {
  const getVal = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  const extras = {
    github:      `Publish dir: ${getVal('ghPublishDir') || 'dist'}, Custom domain: ${getVal('ghDomain') || 'none'}`,
    netlify:     `Publish dir: ${getVal('netlifyPublishDir') || 'dist'}, Functions dir: ${getVal('netlifyFunctionsDir') || 'none'}`,
    vercel:      `Framework: ${getVal('vercelFramework')}, Output dir: ${getVal('vercelOutputDir') || '.next'}`,
    cloudflare:  `Output dir: ${getVal('cfOutputDir') || 'dist'}, Compat date: ${getVal('cfCompatDate') || '2024-01-01'}`,
    railway:     `Service type: ${getVal('railwayServiceType')}, Database: ${getVal('railwayDb')}`,
    render:      `Service type: ${getVal('renderServiceType')}, Health path: ${getVal('renderHealthPath') || '/health'}`,
    heroku:      `Dyno: ${getVal('herokuDynoType')}, Buildpack: ${getVal('herokuBuildpack')}`,
    docker:      `Base image: ${getVal('dockerBaseImage')}, Reverse proxy: ${getVal('dockerReverseProxy')}`,
    aws:         `Target: ${getVal('awsTarget')}, Region: ${getVal('awsRegion')}`,
    gcp:         `Target: ${getVal('gcpTarget')}, Region: ${getVal('gcpRegion')}`,
    azure:       `Target: ${getVal('azureTarget')}, Region: ${getVal('azureRegion')}`,
    digitalocean:`Target: ${getVal('doTarget')}, Region: ${getVal('doRegion')}`,
  };
  return extras[key] || '';
}

function getPlatformConfigFilename(key) {
  const names = {
    github: '.github/workflows/pages.yml',
    netlify: 'netlify.toml',
    vercel: 'vercel.json',
    cloudflare: 'wrangler.toml',
    railway: 'railway.toml',
    render: 'render.yaml',
    heroku: 'Procfile + app.json',
    docker: 'Dockerfile',
    aws: 'aws-config / task-definition.json',
    gcp: 'cloudbuild.yaml / app.yaml',
    azure: 'azure-pipelines.yml / .azure/config',
    digitalocean: '.do/app.yaml',
  };
  return names[key] || 'platform-config';
}

function parseAndDisplayDeployOutput(rawText, plat) {
  deployOutputFiles = {};
  // Split on file headers
  const fileRegex = /\/\/\s*===\s*FILE:\s*(.+?)\s*===\s*\n([\s\S]*?)(?=\/\/\s*===\s*FILE:|$)/g;
  let match;
  while ((match = fileRegex.exec(rawText)) !== null) {
    const fname = match[1].trim();
    const content = match[2].trim();
    if (fname && content) deployOutputFiles[fname] = content;
  }
  // If no file markers found, put everything in a single file
  if (Object.keys(deployOutputFiles).length === 0) {
    deployOutputFiles['deployment-guide.md'] = rawText;
  }

  // Render tabs
  const tabsEl = document.getElementById('deployOutputTabs');
  tabsEl.innerHTML = '';
  Object.keys(deployOutputFiles).forEach((fname, i) => {
    const tab = document.createElement('div');
    tab.className = 'deploy-out-tab' + (i === 0 ? ' active' : '');
    tab.textContent = getFileEmoji(fname) + ' ' + fname.split('/').pop();
    tab.title = fname;
    tab.onclick = () => showDeployFile(fname);
    tabsEl.appendChild(tab);
  });

  // Show first file
  const firstFile = Object.keys(deployOutputFiles)[0];
  if (firstFile) showDeployFile(firstFile);

  // Update status
  document.getElementById('deployStatusBadge').textContent = `✓ ${plat.name} · ${Object.keys(deployOutputFiles).length} files`;
  document.getElementById('deployStatusBadge').className = 'deploy-status-badge active';
  state.contents.deploy = rawText;
}

function showDeployFile(fname) {
  activeDeployFile = fname;
  const content = deployOutputFiles[fname] || '';
  const editor = document.getElementById('editor-deploy');
  editor.textContent = content;
  updateLineNumbers('deploy');
  // Update active tab
  document.querySelectorAll('.deploy-out-tab').forEach(t => {
    t.classList.toggle('active', t.title === fname);
  });
}

function getFileEmoji(fname) {
  if (fname.endsWith('.yml') || fname.endsWith('.yaml')) return '⚙️';
  if (fname.endsWith('.toml')) return '⚙️';
  if (fname.endsWith('.json')) return '{}';
  if (fname.toLowerCase().includes('dockerfile')) return '🐳';
  if (fname.endsWith('.conf') || fname.endsWith('.nginx')) return '🌐';
  if (fname.endsWith('.md')) return '📋';
  if (fname.startsWith('.env')) return '🔒';
  if (fname.includes('Procfile')) return '📄';
  return '📄';
}

function copyDeployOutput() {
  const text = activeDeployFile ? deployOutputFiles[activeDeployFile] : state.contents.deploy;
  if (!text) { addLog('error', 'No deploy config generated yet.'); return; }
  navigator.clipboard.writeText(text).then(() => addLog('success', 'Copied to clipboard.'));
}

function downloadDeployBundle() {
  if (Object.keys(deployOutputFiles).length === 0) {
    addLog('error', 'No deployment files generated yet.');
    return;
  }
  // Bundle all files into a single download
  const allContent = Object.entries(deployOutputFiles)
    .map(([fname, content]) => `${'#'.repeat(60)}\n# FILE: ${fname}\n${'#'.repeat(60)}\n${content}`)
    .join('\n\n');
  const platName = selectedPlatform || 'deploy';
  const blob = new Blob([allContent], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(state.projectName || 'project').toLowerCase().replace(/\s+/g,'-')}-${platName}-deploy.txt`;
  a.click();
  addLog('success', `Downloaded deployment bundle (${Object.keys(deployOutputFiles).length} files).`);
}
