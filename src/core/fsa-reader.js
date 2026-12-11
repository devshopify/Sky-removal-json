const SKIP_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', '.idea', '.vscode',
  '.cache', '__pycache__', '.workbuddy', '.sass-cache', 'dist', 'build',
]);

export function hasDirectoryPicker() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

/** 让用户选一个目录，返回 FileSystemDirectoryHandle */
export async function pickDirectory(mode = 'read') {
  if (!hasDirectoryPicker()) {
    throw new Error('当前浏览器不支持选择文件夹，请改用 Chrome / Edge，或拖入 zip');
  }
  return window.showDirectoryPicker({ mode });
}

/**
 * 基于 File System Access API 的 reader
 */
export async function createFsaReader(dirHandle, { writable = false, onProgress } = {}) {
  const index = new Map();
  const meta = [];

  async function walk(handle, prefix, depth) {
    for await (const [name, child] of handle.entries()) {
      if (name.startsWith('.') || SKIP_DIRS.has(name)) continue;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (child.kind === 'directory') {
        if (depth < 12) await walk(child, rel, depth + 1);
      } else {
        index.set(rel, child);
      }
    }
  }

  await walk(dirHandle, '', 0);

  let count = 0;
  for (const [rel, handle] of index) {
    let size = 0;
    let mtime = 0;
    try {
      const f = await handle.getFile();
      size = f.size;
      mtime = f.lastModified;
    } catch { /* ignore */ }
    meta.push({ rel, size, mtime });
    count += 1;
    if (onProgress && count % 200 === 0) {
      onProgress({ phase: 'index', done: count, total: index.size });
    }
  }

  const getHandle = (rel) => {
    const h = index.get(rel);
    if (!h) throw new Error(`文件不存在：${rel}`);
    return h;
  };

  return {
    label: dirHandle.name,
    kind: 'fsa',
    writable,
    async list() {
      return meta;
    },
    async readText(rel) {
      const file = await getHandle(rel).getFile();
      return file.text();
    },
    async readBytes(rel) {
      const file = await getHandle(rel).getFile();
      return new Uint8Array(await file.arrayBuffer());
    },
    async writeBytes(rel, bytes) {
      if (!writable) throw new Error('该目录未授权写入');
      const parts = rel.split('/');
      const fileName = parts.pop();

      // 磁盘上的文件被别的程序（网盘同步、编辑器）改过时，浏览器会报
      // 「state cached in an interface object… changed since it was read」。
      // 重新取一次句柄再写，绝大多数情况能直接过去。
      const isStale = (e) => /state cached in an interface object|state had changed since it was read/i.test(String(e && e.message));

      let attempt = 0;
      for (;;) {
        attempt += 1;
        let dir = dirHandle;
        for (const p of parts) {
          // eslint-disable-next-line no-await-in-loop
          dir = await dir.getDirectoryHandle(p, { create: true });
        }
        // eslint-disable-next-line no-await-in-loop
        const fh = await dir.getFileHandle(fileName, { create: true });

        try {
          // eslint-disable-next-line no-await-in-loop
          const w = await fh.createWritable();
          // eslint-disable-next-line no-await-in-loop
          await w.write(bytes);
          // eslint-disable-next-line no-await-in-loop
          await w.close();

          index.set(rel, fh);
          // eslint-disable-next-line no-await-in-loop
          const f = await fh.getFile();
          const existing = meta.find((m) => m.rel === rel);
          if (existing) {
            existing.size = f.size;
            existing.mtime = f.lastModified;
          } else {
            meta.push({ rel, size: f.size, mtime: f.lastModified });
          }
          return;
        } catch (e) {
          if (attempt >= 2 || !isStale(e)) throw e;
          // eslint-disable-next-line no-await-in-loop
          await new Promise((r) => setTimeout(r, 120));
        }
      }
    },
  };
}

/**
 * 内存 reader：用于 zip 解压后的虚拟目录
 */
export function createMemoryReader(label, fileMap) {  const files = fileMap; // Map<rel, Uint8Array>
  let meta = null;

  const buildMeta = () => {
    if (meta) return meta;
    meta = [...files.entries()].map(([rel, bytes]) => ({ rel, size: bytes.length, mtime: 0 }));
    return meta;
  };

  return {
    label,
    kind: 'memory',
    writable: true,
    async list() {
      return buildMeta();
    },
    async readText(rel) {
      const b = files.get(rel);
      if (!b) throw new Error(`文件不存在：${rel}`);
      return new TextDecoder('utf-8').decode(b);
    },
    async readBytes(rel) {
      const b = files.get(rel);
      if (!b) throw new Error(`文件不存在：${rel}`);
      return b;
    },
    async writeBytes(rel, bytes) {
      files.set(rel, bytes);
      meta = null;
    },
    exportFiles() {
      return files;
    },
  };
}

/**
 * 基于 <input type="file" webkitdirectory> 的 reader。
 * 用户选完文件夹直接拿到 File 列表，不弹任何授权框，只读。
 */
export function createFileListReader(fileList, fallbackLabel = 'theme') {
  const files = new Map();
  let rootName = '';

  for (const f of fileList) {
    const rel = String(f.webkitRelativePath || f.name).replace(/\\/g, '/');
    if (!rel) continue;
    if (rel.split('/').some((s) => s === '..' || s === '')) continue;
    files.set(rel, f);
    if (!rootName) rootName = rel.split('/')[0] || fallbackLabel;
  }

  const meta = [...files.entries()].map(([rel, f]) => ({
    rel,
    size: f.size,
    mtime: f.lastModified,
  }));

  const get = (rel) => {
    const f = files.get(rel);
    if (!f) throw new Error(`文件不存在：${rel}`);
    return f;
  };

  return {
    label: rootName || fallbackLabel,
    kind: 'filelist',
    writable: false,
    async list() {
      return meta;
    },
    async readText(rel) {
      return get(rel).text();
    },
    async readBytes(rel) {
      return new Uint8Array(await get(rel).arrayBuffer());
    },
  };
}
