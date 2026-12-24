// 规范正文的分段输出，避免单次输出过长被工具截断。
// 两个前端 skill 各带一份以便独立使用，内容必须一致，由仓库的 scripts/read-scripts.test.mjs 校验。

// 按 UTF-8 字节计：工具按字节截断，一个汉字占 3 字节，按字符数会低估近两倍。
// 实测约 3 万字节会被截断，这里留足余量。
export const MAX_BYTES = 16000;

/** 按行分段，优先在标题前断开；拼接各段可还原原文 */
export const paginate = (text, limit = MAX_BYTES) => {
  const size = (lines) => Buffer.byteLength(lines.join('\n')) + 1;
  // 先按标题切块，跳过代码围栏内以 # 开头的行
  const blocks = [[]];
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!fenced && /^#{1,3} /.test(line) && blocks.at(-1).length) blocks.push([]);
    blocks.at(-1).push(line);
  }
  // 单块超限时退化为逐行合并
  const units = blocks.flatMap((block) => (size(block) > limit ? block.map((line) => [line]) : [block]));
  const parts = [];
  let current = [];
  let bytes = 0;
  for (const unit of units) {
    const unitBytes = size(unit);
    if (current.length && bytes + unitBytes > limit) {
      parts.push(current.join('\n'));
      current = [];
      bytes = 0;
    }
    current.push(...unit);
    bytes += unitBytes;
  }
  return [...parts, current.join('\n')];
};

/** 解析 --part=N，缺省为第 1 段；格式不对时返回 null */
export const parsePart = (flags) => {
  const flag = [...flags].find((item) => item.startsWith('--part='));
  if (!flag) return 1;
  const value = Number(flag.slice('--part='.length));
  return Number.isInteger(value) && value > 0 ? value : null;
};

/** 输出指定段并在结尾标明是否读完，返回退出码 */
export const printPart = (text, part, command) => {
  const parts = paginate(text);
  if (part > parts.length) {
    console.error(`[未读取] 共 ${parts.length} 段，没有第 ${part} 段`);
    return 3;
  }
  const position = `第 ${part}/${parts.length} 段`;
  console.log(`[分段] ${position}\n\n${parts[part - 1]}\n`);
  console.log(
    part < parts.length
      ? `[未读完] ${position}，继续执行：${command} --part=${part + 1}`
      : `[读取完毕] ${position}${parts.length > 1 ? '，前面各段也都读到才算读完' : ''}`,
  );
  return 0;
};
