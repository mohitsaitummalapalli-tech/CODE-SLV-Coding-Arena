// src/lib/wandbox.ts
// Utility for executing code via the Wandbox API.
// Caches the compiler list in memory for fast lookup.

interface CompilerInfo {
  name: string;
  language: string;
  version: string;
  // other fields are ignored
}

let compilerCache: CompilerInfo[] | null = null;

async function fetchCompilers(): Promise<CompilerInfo[]> {
  if (compilerCache) return compilerCache;
  const res = await fetch('https://wandbox.org/api/list.json');
  if (!res.ok) throw new Error('Failed to fetch Wandbox compiler list');
  const list = (await res.json()) as CompilerInfo[];
  compilerCache = list;
  return list;
}

function selectCompiler(lang: 'python' | 'cpp' | 'java'): string {
  // Choose the latest matching compiler name.
  // Helper to sort descending (lexicographically works for version numbers).
  const candidates = (compilerCache || []).filter(c => {
    if (lang === 'python') return c.name.startsWith('cpython-3');
    if (lang === 'cpp') return c.name.startsWith('gcc-');
    if (lang === 'java') return c.name.startsWith('openjdk-');
    return false;
  });
  if (candidates.length) {
    // Assume the list is unsorted; pick the one with highest version string.
    candidates.sort((a, b) => (a.name > b.name ? -1 : 1));
    return candidates[0].name;
  }
  // fallback names
  if (lang === 'python') return 'cpython-head';
  if (lang === 'cpp') return 'gcc-head';
  return 'openjdk-head';
}

export interface WandboxResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  runtimeMs: number;
}

export async function runWithWandbox(params: {
  language: 'python' | 'cpp' | 'java';
  code: string;
  stdin?: string;
}): Promise<WandboxResult> {
  await fetchCompilers();
  const compiler = selectCompiler(params.language);
  // Prepare options: only C++ needs a specific flag.
  const options: string[] = [];
  if (params.language === 'cpp') {
    options.push('c++20');
  }
  // Java source adjustment – Wandbox expects class Main without "public".
  let code = params.code;
  if (params.language === 'java') {
    code = code.replace(/public\s+class\s+Main/g, 'class Main');
  }
  const payload = {
    compiler,
    code,
    stdin: params.stdin ?? '',
    // "compiler-option-raw" expects a single string with space‑separated options.
    ...(options.length && { 'compiler-option-raw': options.join(' ') })
  };
  const start = performance.now();
  const response = await fetch('https://wandbox.org/api/compile.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    // No timeout handling needed; Wandbox is fast.
  });
  const elapsed = Math.max(1, Math.round(performance.now() - start));
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Wandbox request failed: ${response.status} ${text}`);
  }
  const data = await response.json();
  // Wandbox response fields: program_output, compiler_error, program_error, status, time
  const stdout = data.program_output ?? '';
  const stderr = (data.compiler_error ?? '') + (data.program_error ?? '');
  const exitCode = data.status ?? 0;
  return { stdout, stderr, exitCode, runtimeMs: elapsed };
}
