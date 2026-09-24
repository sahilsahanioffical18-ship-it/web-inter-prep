import { spawn, execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import axios from 'axios';
import { getDb } from '../db.js';

const EXECUTION_TIMEOUT = 5000; // 5 seconds

function runCommand(command, args, inputData, timeoutMs, cwd) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let killed = false;

    const child = spawn(command, args, { cwd });

    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    if (child.stdin) {
      if (inputData) {
        child.stdin.write(inputData);
      }
      child.stdin.end();
    }

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        stdout: '',
        stderr: err.message,
        exit_code: 1,
        status: 'Runtime Error'
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (killed) {
        resolve({
          stdout: '',
          stderr: 'Time Limit Exceeded (5s)',
          exit_code: 124,
          status: 'Time Limit Exceeded'
        });
      } else {
        resolve({
          stdout,
          stderr,
          exit_code: code === null ? 1 : code,
          status: code === 0 ? 'Accepted' : 'Runtime Error'
        });
      }
    });
  });
}

export async function runLocalCode(language, code, stdinData = '', timeoutMs = EXECUTION_TIMEOUT) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'code_exec_'));
  const lang = (language || '').toLowerCase().trim();

  try {
    if (lang === 'python' || lang === 'python3') {
      const srcPath = path.join(tmpDir, 'solution.py');
      fs.writeFileSync(srcPath, code, 'utf-8');
      const pyBin = process.platform === 'darwin' && fs.existsSync('/opt/anaconda3/bin/python3') 
        ? '/opt/anaconda3/bin/python3' 
        : 'python3';
      return await runCommand(pyBin, [srcPath], stdinData, timeoutMs, tmpDir);
    } 
    
    if (lang === 'javascript' || lang === 'js') {
      const srcPath = path.join(tmpDir, 'solution.js');
      fs.writeFileSync(srcPath, code, 'utf-8');
      const nodeBin = process.platform === 'darwin' && fs.existsSync('/Users/sahilsahani/.local/bin/node')
        ? '/Users/sahilsahani/.local/bin/node'
        : 'node';
      return await runCommand(nodeBin, [srcPath], stdinData, timeoutMs, tmpDir);
    } 
    
    if (lang === 'cpp' || lang === 'c++') {
      const srcPath = path.join(tmpDir, 'solution.cpp');
      const binPath = path.join(tmpDir, 'solution.out');
      fs.writeFileSync(srcPath, code, 'utf-8');

      // Compile
      const comp = await runCommand('g++', ['-std=c++17', srcPath, '-o', binPath], '', timeoutMs, tmpDir);
      if (comp.exit_code !== 0) {
        return {
          stdout: '',
          stderr: comp.stderr || 'Compilation error',
          exit_code: comp.exit_code,
          status: 'Compilation Error'
        };
      }
      return await runCommand(binPath, [], stdinData, timeoutMs, tmpDir);
    } 
    
    if (lang === 'c') {
      const srcPath = path.join(tmpDir, 'solution.c');
      const binPath = path.join(tmpDir, 'solution.out');
      fs.writeFileSync(srcPath, code, 'utf-8');

      // Compile
      const comp = await runCommand('clang', [srcPath, '-o', binPath], '', timeoutMs, tmpDir);
      if (comp.exit_code !== 0) {
        return {
          stdout: '',
          stderr: comp.stderr || 'Compilation error',
          exit_code: comp.exit_code,
          status: 'Compilation Error'
        };
      }
      return await runCommand(binPath, [], stdinData, timeoutMs, tmpDir);
    } 
    
    if (lang === 'java') {
      const match = code.match(/public\s+class\s+([A-Za-z0-9_]+)/);
      const className = match ? match[1] : 'Main';
      const srcPath = path.join(tmpDir, `${className}.java`);
      fs.writeFileSync(srcPath, code, 'utf-8');

      // Compile
      const comp = await runCommand('javac', [srcPath], '', timeoutMs, tmpDir);
      if (comp.exit_code !== 0) {
        return {
          stdout: '',
          stderr: comp.stderr || 'Compilation error',
          exit_code: comp.exit_code,
          status: 'Compilation Error'
        };
      }
      return await runCommand('java', ['-cp', tmpDir, className], stdinData, timeoutMs, tmpDir);
    }

    return {
      stdout: '',
      stderr: `Unsupported language: ${language}`,
      exit_code: 1,
      status: 'Error'
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}

export async function executeCode(language, code, stdinData = '') {
  const apiKey = (process.env.JUDGE0_API_KEY || '').trim();
  const lang = (language || '').toLowerCase().trim();

  if (apiKey) {
    const judge0LanguageMap = {
      python: 71, // Python (3.8.1)
      javascript: 63, // JavaScript (Node.js 12.14.0)
      cpp: 54, // C++ (GCC 9.2.0)
      c: 50, // C (GCC 9.2.0)
      java: 62 // Java (OpenJDK 13.0.1)
    };
    const langId = judge0LanguageMap[lang];
    if (langId) {
      try {
        const host = process.env.JUDGE0_API_HOST || 'judge0-ce.p.rapidapi.com';
        const submitResp = await axios.post(
          `https://${host}/submissions?base64_encoded=false&wait=true`,
          {
            source_code: code,
            language_id: langId,
            stdin: stdinData
          },
          {
            headers: {
              'x-rapidapi-key': apiKey,
              'x-rapidapi-host': host,
              'Content-Type': 'application/json'
            },
            timeout: 10000
          }
        );

        if (submitResp.status === 201 || submitResp.status === 200) {
          const res = submitResp.data;
          const statusDesc = res.status?.description || 'Unknown';
          return {
            stdout: res.stdout || '',
            stderr: res.stderr || res.compile_output || '',
            status: statusDesc === 'Accepted' ? 'Accepted' : statusDesc,
            execution_time: parseFloat(res.time) || 0,
            memory_used: res.memory || 0,
            exit_code: statusDesc === 'Accepted' ? 0 : 1
          };
        }
      } catch (err) {
        console.warn('Judge0 request error, falling back to local:', err.message);
      }
    }
  }

  // Fallback to local
  return await runLocalCode(lang, code, stdinData);
}

export function getUserCodingStreak(userId) {
  const db = getDb();
  const rows = db.prepare(`
    SELECT DISTINCT date(submitted_at) as sub_date FROM coding_submissions WHERE user_id = ? AND passed = 1
    UNION
    SELECT DISTINCT date(timestamp) as sub_date FROM attempts WHERE user_id = ?
    ORDER BY sub_date DESC
  `).all(userId, userId);

  const activeDates = rows.map((r) => r.sub_date);
  if (!activeDates || activeDates.length === 0) {
    return 0;
  }

  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];

  let streak = 0;
  const firstDate = activeDates[0];

  if (firstDate === todayStr || firstDate === yesterdayStr) {
    let currDate = new Date(firstDate + 'T00:00:00Z');
    for (const dStr of activeDates) {
      const d = new Date(dStr + 'T00:00:00Z');
      if (d.toISOString().split('T')[0] === currDate.toISOString().split('T')[0]) {
        streak++;
        currDate.setUTCDate(currDate.getUTCDate() - 1);
      } else if (d < currDate) {
        break;
      }
    }
  }

  return streak;
}
