/**
 * 把文件系统类错误翻译成能看懂、能照做的中文。
 *
 * 浏览器的 File System Access API 报错是英文 DOMException，原文长得没法读，
 * 比如「An operation that depends on state cached in an interface object was made
 * but the state had changed since it was read from disk.」——它其实只是说
 * 文件在磁盘上被改过 / 授权过期了，重新选一次目录就行。
 */

const RULES = [
  {
    test: /state cached in an interface object|state had changed since it was read/i,
    hint: 'B 站目录里的文件在磁盘上被改动过（或授权已过期）。点「选择主题文件夹」重新选一次 B 站目录，再执行即可。',
  },
  {
    test: /not allowed by the user agent|not allowed by the platform|permission denied/i,
    hint: '浏览器拒绝了写入权限。重新选择 B 站目录，并在弹窗里点「允许编辑」。',
  },
  {
    test: /user aborted|the user aborted|AbortError/i,
    hint: '授权被取消。重新选择目录后再执行一次。',
  },
  {
    test: /no modification allowed|read-?only/i,
    hint: '目标被标记为只读，无法写入。',
  },
  {
    test: /not ?found|NotFoundError/i,
    hint: '目标文件或目录不存在，可能已被移动、删除，或目录结构变了。重新分析一次。',
  },
  {
    test: /type ?mismatch|TypeMismatchError/i,
    hint: '同一路径上是个目录而不是文件，无法当文件写入。',
  },
  {
    test: /quota|QuotaExceeded/i,
    hint: '浏览器存储配额不足，清理一下磁盘空间再试。',
  },
];

/** 返回中文提示；不认识的错误返回空串，调用方决定是否显示原文 */
export function explainFsError(reason) {
  const msg = String(reason || '');
  if (!msg) return '';
  const hit = RULES.find((r) => r.test.test(msg));
  return hit ? hit.hint : '';
}
