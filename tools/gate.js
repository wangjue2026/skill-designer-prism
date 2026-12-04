#!/usr/bin/env node
/**
 * 织雨 · 门禁引擎（两用：执行环节准出 EX / 说明书整体准出 SP）
 *
 * 口径唯一来源：04-workflows-and-cases/准出门禁总表.md
 * 本脚本只做机检（M）项；人检（H）项在输出里以 ⚠️ 提示，由交付时人工核对。
 *
 * 用法:
 *   node tools/gate.js ex 1.1 _output/<业务名>/01-主场景-x.md
 *   node tools/gate.js ex 1.2 _output/<业务名>/02-体验目标-x.md _output/<业务名>/01-主场景-x.md
 *   node tools/gate.js ex 1.3 _output/<业务名>/03-突破点-x.md
 *   node tools/gate.js ex 1.4 _output/<业务名>/草图-x.html
 *   node tools/gate.js sp _output/<业务名>/design-spec-x.html
 */
const fs = require('fs');

const MODE = process.argv[2];
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
let fail = 0, warn = 0;
const ok = (id, m) => console.log('  ✅ ' + id + '  ' + m);
const bad = (id, m) => { console.log('  ❌ ' + id + '  ' + m); fail++; };
const wr = (id, m) => { console.log('  ⚠️ ' + id + '  ' + m); warn++; };
const head = (m) => console.log('\n🔎 ' + m);

// EX-1.2-03：界面痕迹 = 名词控件 + 动词路径 + 通知渠道（名词词表抓不到后两类）
const UI_WORDS = /(弹窗|抽屉|标签页|按钮|下拉框|复选框|搜索框|筛选栏|一屏|跳转|往返|点击|悬浮|Tab|页签|卡片|列设置|点开|点进|打开|进去|上来一趟|切到|排在前|发到|收到|滑出|弹出|手机|短信|邮件)/;
// EX-1.2-04：虚词 + 绝对词（绝对词不可验收，也不会让句子更高）
const EMPTY_WORDS = /(大幅|极致|更加|显著|全新|赋能|体验升级|明显提升|任何时刻|全过程|一次说清|百分之百)/;
// EX-1.2-04：脚手架开头（判档判据被抄进句子）
const SCAFFOLD_WORDS = /^[^，。；]{0,12}(不用|不再|无需|不必)/;
// EX-1.2-05：门槛跃迁必含词
const GATEKEEP_WORDS = /(0\s*基础|零基础|无需经验|不需经验|一线|不出二线|普通用户|新同事|非专家|新手)/;
// EX-1.2-06：可测锚必含词
const ANCHOR_WORDS = /(\d+|一位|一名|一台|一个时间点|三个|三样|两项|一次|一条|一件|五段|十分钟|一刻钟)/;
// EX-1.2-07：幼稚化（语域）计数
const PRONOUN_WORDS = /(这一次|那一个|这一段|这一条|同一条|某个人|某个应用|这一个)/g;
const VERB_COMP_WORDS = /(调回|找回|查回|说清|讲清|交出去|发出去|关上|接上|排在前|上来一趟|捞出来|落下来|接住)/g;
const STAGE_WORDS = /(追踪|结果|查看|定位|详情|下发|提交|编辑|导入|导出|新建)/;
// EX-1.1-02：主场景名必须命中职责词（面状命名），否则还是"点"
const DUTY_WORDS = /(运营|运维|管理|治理|盘点|交付|上架|值守|复核|审计|维护)/;
const ABSTRACT_TITLES = /^(说得清|看不全|敢信|敢信状态|看得清|追得下去|分得清|分得清看不见|不用自己拼|更快|更准|更省)$/;

function readOrDie(p, usage) {
  if (!p || !fs.existsSync(p)) { console.log('用法: ' + usage); process.exit(2); }
  return fs.readFileSync(p, 'utf8');
}

/* ============================ EX ============================ */
function runEX() {
  const stage = process.argv[3];
  const file = process.argv[4];
  const upstream = process.argv[5];
  console.log('============================================================');
  console.log(' 织雨 · 执行环节准出门禁 EX-' + stage + '（口径见 准出门禁总表.md）');
  console.log(' 目标文件: ' + file);
  console.log('============================================================');

  if (stage === '1.1') {
    const md = readOrDie(file, 'node tools/gate.js ex 1.1 <01-主场景.md>');
    head('EX-1.1 主场景拆解');
    const nameRe = /^\|\s*\*{0,2}(S\d+)\.\s*([^|*]+)/gm;
    const scenes = [];
    let m;
    while ((m = nameRe.exec(md))) scenes.push({ id: m[1], name: m[2].trim() });
    if (scenes.length < 1 || scenes.length > 5) bad('EX-1.1-01', '主场景 ' + scenes.length + ' 条，应为 1~5 条（1 条合法；>5 是没收敛）');
    else ok('EX-1.1-01', '主场景 ' + scenes.length + ' 条');
    const badName = scenes.filter((s) => STAGE_WORDS.test(s.name));
    const noDuty = scenes.filter((s) => !DUTY_WORDS.test(s.name));
    if (badName.length) bad('EX-1.1-02', '场景名含阶段词：' + badName.map((s) => s.name).join('、'));
    else if (noDuty.length) bad('EX-1.1-02', '场景名缺职责词（运营/运维/管理/治理/盘点/交付/上架/值守/复核/审计/维护），仍是"点"：' + noDuty.map((s) => s.name).join('、'));
    else ok('EX-1.1-02', '场景名为职责级命名（含职责词、无阶段词）');
    // 按表头解析列位（4 列交付表 / 9 列内部底稿都支持，不再靠 cells 下标猜）
    const hdrLine = md.split(/\r?\n/).find((l) => /^\|\s*场景/.test(l)) || '';
    const hdr = hdrLine.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.replace(/\*\*/g, '').trim());
    const colIdx = (kw) => hdr.findIndex((h) => h.indexOf(kw) >= 0);
    const iDuty = colIdx('要办成的事');
    const iPain = colIdx('现状核心痛点') >= 0 ? colIdx('现状核心痛点') : (colIdx('现状卡点') >= 0 ? colIdx('现状卡点') : colIdx('痛点'));
    const iEnd = colIdx('业务终态');
    const iSrc = colIdx('需求出处');
    // 逐行取单元格（按表头列位，不按固定下标）
    const sRows = md.split(/\r?\n/).filter((l) => /^\|\s*\*{0,2}S\d+\./.test(l));
    const dutyBad = [], painBad = [], thinDuty = [], endBad = [], srcBad = [];
    const ends = [];
    sRows.forEach((l) => {
      const cells = l.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.replace(/\*\*/g, '').trim());
      const id = (cells[0] || '').split('.')[0];
      const duty = iDuty >= 0 ? cells[iDuty] || '' : (cells.length >= 6 ? cells[3] || '' : cells[2] || '');
      const pain = iPain >= 0 ? cells[iPain] || '' : (cells.length >= 6 ? cells[4] || '' : cells[3] || '');
      if (duty.length < 10 || !/(维护|交付|把|一份|台账|清单|建立|取证|交代|形成一个)/.test(duty)) dutyBad.push(id);
      const items = duty.split(/[、；;，,/]/).map((x) => x.trim()).filter((x) => x.length >= 2);
      if (items.length < 3) thinDuty.push(id);
      if (pain.length < 6) painBad.push(id);
      if (iEnd >= 0) {
        const end = cells[iEnd] || '';
        if (end.length < 6 || /(提交了|下发了|看完了|点完了)$/.test(end)) endBad.push(id);
        else ends.push({ id: id, end: end });
      }
      if (iSrc >= 0) {
        const src = cells[iSrc] || '';
        if (src.length < 4 || /【假设】/.test(src)) srcBad.push(id);
      }
    });
    if (dutyBad.length) bad('EX-1.1-03', '主场景内容不像"一份要交付的东西 + 覆盖工作"：' + dutyBad.join('、'));
    else ok('EX-1.1-03', '每条主场景均成形（一份东西 + 工作内容）');
    if (painBad.length) wr('EX-1.1-04', '这些场景的痛点为空或过短（人检补齐 + 标"用户困在"）：' + painBad.join('、'));
    else wr('EX-1.1-04', '痛点已填，仍需人检：每条标出"用户困在"（烦/看不全/不敢信/说不清）；场景须落在本次业务域内，域外职责只记一行');
    if (thinDuty.length) wr('EX-1.1-06', '这些场景的"要办成的事"子事项少于 3 项（还停在点上，回 Step 1 换职责）：' + thinDuty.join('、'));
    else ok('EX-1.1-06', '每条主场景覆盖 ≥3 个子事项');
    if (/REQ-\d|S\d+-P\d/.test(md)) bad('EX-1.1-05', '编号外泄（REQ-xxx / Sx-Py）');
    else ok('EX-1.1-05', '无编号外泄');

    // 07 需求出处（挡"联想扩展"）
    if (iSrc >= 0) {
      if (srcBad.length) bad('EX-1.1-07', '这些场景缺需求出处、或拿【假设】造场景：' + srcBad.join('、') + '（场景必须有需求文档章节 / 原句；【假设】只能用于场景内部细节）');
      else ok('EX-1.1-07', '每条场景都有需求出处：' + sRows.length + ' 条');
    } else {
      wr('EX-1.1-07', '表头没有「需求出处」列（内部底稿 9 列版要求有）：没法机检"联想扩展"，须人检每条场景在需求里的出处');
    }

    // 08 业务终态互异（挡"一条闭环被切成多条场景"）
    if (iEnd >= 0) {
      const dupEnd = [];
      for (let x1 = 0; x1 < ends.length; x1++) {
        for (let y1 = x1 + 1; y1 < ends.length; y1++) {
          const e1 = ends[x1].end, e2 = ends[y1].end;
          if (e1 === e2 || e1.indexOf(e2) >= 0 || e2.indexOf(e1) >= 0) dupEnd.push(ends[x1].id + ' / ' + ends[y1].id);
        }
      }
      if (endBad.length) bad('EX-1.1-08', '这些场景的「业务终态」为空、或写成操作终态（提交 / 下发 / 看完 / 点完）：' + endBad.join('、'));
      else if (dupEnd.length) bad('EX-1.1-08', '这些场景的终态指向同一产物（同一条闭环被切开）：' + dupEnd.join('；') + ' → 回 1.1 Step 4 · 4.1 合并');
      else ok('EX-1.1-08', '业务终态齐备且互异：' + ends.length + ' 条');
    } else {
      wr('EX-1.1-08', '表头没有「业务终态」列（内部底稿 9 列版要求有）：没法机检"闭环是否被切开"，须人检 1.1 Step 5 组②第 5 问');
    }
    wr('EX-1.1-09', '须人检：Step 4 · 4.1 分合判据逐对比较（串行 / 同产物 / 同入口 / 半程，命中任一即合并）');
    wr('EX-1.1-10', '须人检：Step 5 六问逐条有答案且填进「场景自检表」（组①三条 + 组②三条，反问不向用户提出）');
  }

  if (stage === '1.2') {
    const md = readOrDie(file, 'node tools/gate.js ex 1.2 <02-体验目标.md> [01-主场景.md]');
    head('EX-1.2 体验目标');
    const lineRe = /^\s*[-*]?\s*\*\*([^*]+)\*\*\s*[：:]\s*(.+)$/gm;
    const targets = [];
    let m;
    while ((m = lineRe.exec(md))) targets.push({ title: m[1].trim(), body: m[2].trim() });
    if (!targets.length) bad('EX-1.2-02', '未找到 `**场景名**：一句话` 格式的目标行');

    let upScenes = [];
    if (upstream && fs.existsSync(upstream)) {
      const up = fs.readFileSync(upstream, 'utf8');
      const r = /^\|\s*\*{0,2}(S\d+)\.\s*([^|*]+)/gm;
      let x;
      while ((x = r.exec(up))) upScenes.push(x[2].trim());
    }
    if (upScenes.length && targets.length !== upScenes.length) bad('EX-1.2-01', '目标 ' + targets.length + ' 条 ≠ 场景 ' + upScenes.length + ' 条');
    else if (!upScenes.length && (targets.length < 1 || targets.length > 5)) bad('EX-1.2-01', '目标 ' + targets.length + ' 条，应在 1~5（1 条合法；或传上游场景文件做严格比对）');
    else ok('EX-1.2-01', '目标 ' + targets.length + ' 条，与场景数一致');

    const seen = {};
    targets.forEach((t, i) => {
      if (upScenes.length && upScenes.indexOf(t.title) === -1) bad('EX-1.2-02', '第 ' + (i + 1) + ' 条标题「' + t.title + '」不是 1.1 的场景名');
      else if (!upScenes.length && ABSTRACT_TITLES.test(t.title)) bad('EX-1.2-02', '第 ' + (i + 1) + ' 条标题「' + t.title + '」是自造短语，不是场景名');
      if (seen[t.title]) bad('EX-1.2-01', '场景「' + t.title + '」出现多条目标');
      seen[t.title] = 1;
      const ui = t.body.match(UI_WORDS);
      if (ui) bad('EX-1.2-03', '第 ' + (i + 1) + ' 条出现界面痕迹「' + ui[0] + '」（控件/交互路径/通知渠道）');
      const emp = t.body.match(EMPTY_WORDS);
      if (emp) bad('EX-1.2-04', '第 ' + (i + 1) + ' 条出现虚词或绝对词「' + emp[0] + '」');
      const sc = t.body.match(SCAFFOLD_WORDS);
      if (sc) bad('EX-1.2-04', '第 ' + (i + 1) + ' 条以「' + sc[1] + '」作句首骨架（判据不得抄进句子，须写能力陈述句）');
      else if (!/(不再|不必|无需|不用)/.test(t.body)) wr('EX-1.2-04', '第 ' + (i + 1) + ' 条读不出"谁因此不必再做什么"');
      if (t.body.length < 25) wr('EX-1.2-04', '第 ' + (i + 1) + ' 条偏短，可能是口号');
      if (!GATEKEEP_WORDS.test(t.body)) bad('EX-1.2-05', '第 ' + (i + 1) + ' 条缺门槛跃迁（原角色→新角色：0 基础/无需经验/一线/不出二线/新同事/非专家）');
      if (!ANCHOR_WORDS.test(t.body)) bad('EX-1.2-06', '第 ' + (i + 1) + ' 条缺可测锚（一位/三个/一次/五段/一条策略/十分钟…）');
      const pr = (t.body.match(PRONOUN_WORDS) || []).length;
      const vc = (t.body.match(VERB_COMP_WORDS) || []).length;
      if (pr > 2) bad('EX-1.2-07', '第 ' + (i + 1) + ' 条指示代词 ' + pr + ' 个（≤2），须换成业务名词');
      if (vc > 2) bad('EX-1.2-07', '第 ' + (i + 1) + ' 条动补短语 ' + vc + ' 个（≤2），口语化，非承诺书语域');
    });
    if (targets.length && !fail) ok('EX-1.2-02/03/04/05/06/07', '标题为场景名、无界面痕迹、无虚词、无脚手架开头、门槛与锚齐全、语域达标');
    wr('EX-1.2-08', '人检必交证据三件：①跃迁三问 ②删词后版本 ③口语→书面语对照（产物内可见三节，缺一即 FAIL）');
  }

  if (stage === '1.3') {
    const md = readOrDie(file, 'node tools/gate.js ex 1.3 <03-突破方向.md> [01-主场景.md]');
    head('EX-1.3 体验突破方向');
    // 优先匹配表格首列 / 标题 / 方向定义处的 B1..Bn，避免误捕行内引用的原语卡编号（如“借 B5/B6/B7”）
    const defMatches = [...md.matchAll(/^\s*(?:\|\s*\*{0,2}|#{2,4}\s+[^\n]*?|-\s+\*{0,2}方向\s*)(B\d+)\b/gm)].map((m) => m[1]);
    const ids = [...new Set(defMatches.length ? defMatches : (md.match(/\bB\d+\b/g) || []))];
    if (ids.length < 2 || ids.length > 5) bad('EX-1.3-01', '突破方向 ' + ids.length + ' 条，应为 2~5 条（= 1.1 该场景旅程任务块数）');
    else ok('EX-1.3-01', '突破方向 ' + ids.length + ' 条：' + ids.join(' / '));
    const lines = md.split(/\r?\n/);
    ids.forEach((b) => {
      const idx = lines.findIndex((l) => new RegExp('^\\s*(?:\\|\\s*\\*{0,2}|#{2,4}\\s+|-\\s+\\*{0,2}方向\\s*)' + b + '\\b').test(l)) >= 0
        ? lines.findIndex((l) => new RegExp('^\\s*(?:\\|\\s*\\*{0,2}|#{2,4}\\s+|-\\s+\\*{0,2}方向\\s*)' + b + '\\b').test(l))
        : lines.findIndex((l) => l.indexOf(b) !== -1);
      if (idx < 0) return;
      const block = lines.slice(idx, idx + 8).join("\n");
      const blockNoSelf = block.replace(new RegExp('\\bB\\d+\\b', 'g'), '');
      const hasLocalSource = /(目标|入口\s*[12]|感受点|经验|原则|配置运维|运营分析|排障闭环|价值感知|D\d\d-EP|EP-|原语|自由破题|杠杆|借\s*[ABC]\d|\b[AC][1-7]\b)/.test(blockNoSelf);
      if (!hasLocalSource) bad("EX-1.3-02", b + " 局部区块未标来源（感受点 / 经验原则 / 原语卡或自由破题杠杆；已禁用全文短路免检）");
      if (!/(场景|S[1-9]|步骤|任务)/.test(block)) bad("EX-1.3-03", b + " 局部区块未落到具体场景或步骤（已禁用全文短路免检）");
    });
    // EX-1.3-05 骨架对账：方向数应等于 1.1 该场景的任务旅程步骤数（传上游时硬阻断）
    if (upstream) {
      try {
        const up = fs.readFileSync(upstream, 'utf8');
        const seg = (up.split(/主场景任务旅程/)[1] || '').split(/\n### /)[0];
        const steps = [...new Set((seg.match(/[①②③④⑤⑥⑦⑧⑨]/g) || []))].length;
        if (steps && steps !== ids.length) bad('EX-1.3-05', '骨架对账不符：1.1 旅程 ' + steps + ' 步 ≠ 本步 ' + ids.length + ' 条方向（被合并吸收或本期不做请保留 Bx 槽位并注明）');
        else if (steps) ok('EX-1.3-05', '骨架对账：1.1 旅程 ' + steps + ' 步 = ' + ids.length + ' 条方向');
      } catch (e) {
        bad('EX-1.3-05', '上游 01-主场景文件不可读，无法完成骨架对账');
      }
    }
    const hasTiers = (/创新/.test(md) && /优化/.test(md));
    if (!hasTiers) bad('EX-1.3-04', '缺少「创新级 + 优化级」分层（用于质检防虚标与 MVP 降级备选）');
    const hasPair = /方案一/.test(md) && /方案二/.test(md);
    if (!hasPair) bad('EX-1.3-06', '缺少「方案一 / 方案二」跨步串接表，请按全科及格 + 长板错位串接后交付 1.4');
    else if (!/(基本盘|全科及格|防误伤)/.test(md) || !/(wow|峰值体验)/i.test(md)) {
      bad('EX-1.3-06', '两套方案串接表缺少「基本盘保障/防误伤」或「wow 峰值体验」核验项');
    } else if (hasTiers) {
      ok('EX-1.3-04/06', '创新/优化分层齐全，且已输出两套完整方案跨步串接表（含基本盘保障与 wow）');
    }
    if (!fail) ok('EX-1.3-02/03', '每条有局部来源且可落具体场景');
  }

  if (stage === '1.4') {
    const html = readOrDie(file, 'node tools/gate.js ex 1.4 <草图-x.html>');
    head('EX-1.4 草图与方向闸门');
    // 01 两套方案（名称只叫方案一 / 方案二）
    const a1 = (html.match(/方案一/g) || []).length;
    const a2 = (html.match(/方案二/g) || []).length;
    if (a1 < 2 || a2 < 2) bad('EX-1.4-01', '未识别出两套方案（方案一 / 方案二 各需出现 ≥2 次）');
    else ok('EX-1.4-01', '两套方案齐（方案一 ' + a1 + ' 处 / 方案二 ' + a2 + ' 处）');
    if (/基线版/.test(html)) bad('EX-1.4-01', '出现基线版（不该被摆出来选）');
    // 02 对比表（整体设计说明 + 设计思考点）
    if (!/整体设计说明/.test(html)) bad('EX-1.4-02', '顶部缺「整体设计说明」对比表');
    if (!/思考点/.test(html)) bad('EX-1.4-02', '缺「设计思考点」对比表（两套各列各的，条数可不等）');
    if (/整体设计说明/.test(html) && /思考点/.test(html)) ok('EX-1.4-02', '对比表齐（整体说明 + 思考点）');
    // 03 链路完整（2026-11-27 清理历史 SAME 占位残余：概念高保真原型每套方案独立完整呈现，不再要求"与方案一相同"占位，仅禁断链跳转）
    if (/见共用页面|见下方共用/.test(html)) bad('EX-1.4-03', '出现"见共用页面"跳转，链路断裂');
    else ok('EX-1.4-03', '无断链跳转（各方案页面均独立完整呈现）');
    // 07(前置计数) 图下标号说明（EX-1.4-04 归 sketch-selfcheck.sh 结构级 6 条，此处归口 EX-1.4-07 避免撞号）
    const notes = (html.match(/做法/g) || []).length;
    if (notes < 3) bad('EX-1.4-07', '图下标号说明不足（"做法"实得 ' + notes + ' 处）');
    else ok('EX-1.4-07', '图下标号说明 ' + notes + ' 段');
    // 05 禁用内部词（先剥掉 style/script，避免色值误判）
    const plain = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
    // 2026-11-20：移出「留痕 / 处置」（安全运维专业词，写进草图是正常的）、移出「认领」
    // （工单语境是行话、资产语境是自造，同词不同义，机检判不了，交人检）
    const banned = ['采信', '回执', '裁决'];
    const hit = banned.filter(function (w) { return plain.indexOf(w) >= 0; });
    const bx = plain.match(/\bB[1-5]\b/g) || [];
    if (bx.length) hit.push(bx.join('、'));
    if (hit.length) bad('EX-1.4-05', '出现内部词 / 经验编号：' + hit.join('、'));
    else ok('EX-1.4-05', '无内部词与经验编号');
    // 06 页面规模置顶 + 用户选定（人检）
    if (!/本次需求一共\s*N?\s*[\d一二三四五六七八九十]+\s*个页面/.test(html)) wr('EX-1.4-06', '未见"本次需求一共 N 个页面"置顶');
    wr('EX-1.4-06', '人检：用户是否明确选定一套？选定结果要写进下游「方案来源：」，否则不得进 Part2');

    // 07 文案表达（用户视角，机检可判的部分）
    var blocks = html.split(/<div class="page(?:\s+[^"]*)?"/).slice(1);
    var noWhy = [], noPair = [], tooLong = [], badgeMiss = [];
    blocks.forEach(function (blk, idx) {
      // 只保留页面自身（到下一个 h2 / 分隔线为止，避免把文末映射表算进最后一页）
      blk = blk.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      var head0 = (blk.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var pid = (head0.match(/class="pid">([^<]+)</) || [, '第' + (idx + 1) + '块'])[1];
      var notes = (blk.match(/<ul class="notes">[\s\S]*?<\/ul>/g) || []).join('');
      if (!notes) { noWhy.push(pid); return; }
      // 只数"做法/为什么"这两个标签，避免正文里引用「为什么」造成误判
      var how = (notes.match(/<b>做法<\/b>/g) || []).length;
      var why = (notes.match(/<b>为什么<\/b>/g) || []).length;
      if (why === 0) noWhy.push(pid);
      else if (how !== why) noPair.push(pid + '(' + how + '/' + why + ')');
      // 图上标号 vs 图下说明编号
      var pts = {}, ns = {};
      (blk.match(/<i class="pt">(\d+)<\/i>/g) || []).forEach(function (s) { pts[(s.match(/(\d+)/) || [])[1]] = 1; });
      (blk.match(/<span class="n">(\d+)<\/span>/g) || []).forEach(function (s) { ns[(s.match(/(\d+)/) || [])[1]] = 1; });
      var pk = Object.keys(pts).sort().join(','), nk = Object.keys(ns).sort().join(',');
      if (pk !== nk) badgeMiss.push(pid + '（图上 ' + (pk || '无') + ' / 图下 ' + (nk || '无') + '）');
      // 单条说明过长（一段超过 160 字，说明没想清）
      (notes.match(/<li>[\s\S]*?<\/li>/g) || []).forEach(function (li) {
        var t = li.replace(/<[^>]*>/g, '').replace(/\s+/g, '');
        if (t.length > 200) tooLong.push(pid);
      });
    });
    if (noWhy.length) bad('EX-1.4-07', '这些页面没有图下"为什么"说明：' + noWhy.join('、'));
    if (noPair.length) bad('EX-1.4-07', '「做法」与「为什么」条数不配对：' + noPair.join('、'));
    if (badgeMiss.length) bad('EX-1.4-07', '图上标号与图下说明编号不一致：' + badgeMiss.join('；'));
    if (tooLong.length) wr('EX-1.4-07', '这些页面的单条说明过长（>200 字），拆成两句：' + Array.from(new Set(tooLong)).join('、'));
    // 空洞词 / 营销词（「已闭环」是 PRD 状态枚举名而非营销话术，扫描前先剔除，否则合法状态名被误拦）
    // 2026-11-20：移出「闭环 / 收口 / 影响面 / 态势」——这些是安全运营专业术语（"告警收敛率""影响面 3 个部门""态势总览"），
    // 一刀切禁会把专业表达逼成外行话。仅保留"纯自我评价"类（说了好、没说是什么）。
    // 原 `已闭环` 兜底补丁随之删除（词已不在列表里，不再需要特例）。
    var hollow = ['提升体验', '优化体验', '更清晰', '更高效', '更智能', '更省心', '大幅提升', '赋能', '极致'];
    var plainForHollow = plain;
    var hollowHit = hollow.filter(function (w) { return plainForHollow.indexOf(w) >= 0; });
    if (hollowHit.length) bad('EX-1.4-07', '出现空洞词 / 营销词：' + hollowHit.join('、') + '（换成"能看见什么、能做什么"）');
    // 主按钮文案必须说明做什么，不许只写"确定/提交/保存"
    var dumbBtn = plain.match(/>(确定|提交|保存|是|否)</g) || [];
    if (dumbBtn.length) wr('EX-1.4-07', '有按钮只写"' + dumbBtn[0].replace(/[><]/g, '') + '"，应写明做什么（如"确定并下发"）');
    if (!noWhy.length && !noPair.length && !badgeMiss.length && !hollowHit.length) {
      ok('EX-1.4-07', '文案：每页有做法+为什么、标号与说明一一对应、无空洞词');
    }

    // 08 页面命名合规：名词化 / ≤6 字 / 无问句与指示代词（清单表的页面名须用 <b> 包裹）
    var nm = [];
    var rowRe = /<tr><td>P\d+<\/td><td><b>([^<]+)<\/b><\/td>/g;
    var mm;
    while ((mm = rowRe.exec(html))) nm.push(mm[1].trim());
    if (!nm.length) {
      // 无页面清单表时，从页面头取名字（<span class="pid">P1</span><h3>名称</h3>），两套同名只算一次
      var hdRe = /<span class="pid">(P\d+)<\/span>\s*<h3>([^<]+)<\/h3>/g;
      var seen = {};
      while ((mm = hdRe.exec(html))) { if (!seen[mm[1]]) { seen[mm[1]] = 1; nm.push(mm[2].trim()); } }
    }
    var badName = nm.filter(function (n) {
      var core = n.replace(/\s/g, '');
      return core.length > 6
        || /(谁|哪|怎么|什么|一次|这一片|这一条|还有|总览|口径)/.test(core)
        || /^(打开|查看|选择|进入|处理|交给|查询|新建|新增|编辑|删除)/.test(core);
    });
    if (!nm.length) wr('EX-1.4-08', '未识别到页面清单（需形如 <tr><td>P1</td><td><b>页面名</b></td>），无法校命名');
    else if (badName.length) bad('EX-1.4-08', '页面名不合规（须名词化 / ≤6 字 / 无问句与指示代词）：' + badName.join('、'));
    else ok('EX-1.4-08', '页面名合规 ' + nm.length + ' 个：' + nm.join(' / '));

    // 09 信息架构四件套（先 IA 后页面）：模块定位 / 信息架构树 / 页面清单 5 列 / 页内视图清单
    var iaNeed = ['模块定位', '信息架构', '页面清单'];
    if (/class="[^"]*tabbar/.test(html)) iaNeed.push('view-ledger');
    var iaMiss = iaNeed.filter(function (k) { return plain.indexOf(k) < 0; });
    if (iaMiss.length) bad('EX-1.4-09', '缺信息架构件：' + iaMiss.join('、') + '（四件套：模块定位 / 信息架构树 / 页面清单 5 列 / 页内视图清单 view-ledger）');
    else ok('EX-1.4-09', '信息架构件齐（模块定位 / 信息架构树 / 页面清单 5 列' + (iaNeed.length > 3 ? ' / 页内视图清单' : '') + '）');

    // 10 不线上化的能力必须写线下承接
    if (/本期不做|不线上化/.test(plain) && !/线下/.test(plain)) bad('EX-1.4-10', '声明了本期不做 / 不线上化，但没写线下承接方式');
    else ok('EX-1.4-10', '不线上化能力已交代线下承接方式（或无此声明）');

    // 11 标题专业化：块标题必须写成 <b class="t">，并按名词规则校验（黑名单查不住无限组合的口语）
    var tArr = [];
    var tRe = /<b class="t">([^<]{1,30})<\/b>/g;
    var ttm;
    while ((ttm = tRe.exec(plain))) tArr.push(ttm[1].trim());
    var SPOKEN2 = /(我|你|他|这|那|哪|谁|什么|怎么|为什么|吗|呢|吧)/;
    var VERB_HEAD = /^(不是|按|一起|先问|交给|导出|标记|给我|挑一个|选一个|发给|看一下|看下|打开|新增|创建|发布新)/;
    var PUNCT = /[，。；？！,]/;
    var NOMINAL = /(范围|对象|分组|条件|级别|通知|静默|优先级|状态|记录|历史|校验|清单|模型|指标|阈值|权重|等级|分布|走势|归因|预演|比例|名单|依据|行程|结论|材料|方式|规则|配置|概览|事件|诊断|策略|趋势|详情|说明|摘要|设置|计划|目标|统计|汇总|切换|排序|判定|建议|原因|版本|发布|形态|探针|分段|步骤|操作|入口|维度|评分|内容|信息|区域|时段|图|视图|矩阵|看板|沙盘|雷达|泳道|队列|列表|路径|构成|推进|核验|解剖)/;
    var badT = tArr.filter(function (t) {
      return PUNCT.test(t) || SPOKEN2.test(t) || VERB_HEAD.test(t) || t.length > 12 || !NOMINAL.test(t);
    });
    if (!tArr.length) {
      wr('EX-1.4-11', '未识别到块标题（须写成 <b class="t">标题</b>　内容），无法校标题命名');
    } else if (badT.length) {
      bad('EX-1.4-11', '块标题不是名词短语（含标点/口语词/动词开头/超 12 字/无名词词尾）：' + badT.map(function (t) { return '「' + t + '」'; }).join('、'));
    } else {
      ok('EX-1.4-11', '块标题全部为名词短语 ' + tArr.length + ' 个');
    }

    // 12 配置类页面必备项不得省略：策略/配置页需同时出现 对象/触发/通知/生效/状态
    var cfgMiss = [];
    blocks.forEach(function (blk, idx) {
      blk = blk.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      if (/class="same"/.test(blk)) return; // 占位条页面没有内容，不要求必备项
      var hd = (blk.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var nm = (hd.match(/<h3>([^<]+)<\/h3>/) || [, ''])[1];
      var pid0 = (hd.match(/class="pid">([^<]+)</) || [, 'P' + (idx + 1)])[1];
      var need = null;
      // 集合页（列表）只承载"找 / 看 / 启停"，通知与合并属于详情页，不在列表页要求
      var listPage = /列表/.test((hd.match(/class="form">([^<]+)</) || [, ''])[1]) || /集合页/.test(hd);
      if (/策略/.test(nm)) need = listPage
        ? [/(监测对象|对象范围|对象与分组)/, /(触发|判定条件)/, /(生效|启停|状态)/]
        : [/(监测对象|对象范围|对象与分组)/, /(触发|判定条件)/, /(通知|送达|收件人)/, /(生效|启停|状态)/, /(合并|静默|重复)/];
      else if (/采集/.test(nm)) need = [/(接入形态|探针|采集点)/, /(检查|校验)/, /(对象圈定|监测对象|对象范围)/, /(生效|状态|数据可见)/];
      else if (/模型/.test(nm)) need = [/(指标)/, /(阈值)/, /(权重|等级)/, /(版本|发布)/];
      if (need) {
        var missN = need.filter(function (re) { return !re.test(blk); }).length;
        if (missN >= 2) cfgMiss.push(pid0 + ' ' + nm + '（缺 ' + missN + ' 项）');
      }
    });
    if (cfgMiss.length) bad('EX-1.4-12', '配置类页面缺必备项（对象范围 / 触发条件 / 通知配置 / 生效状态）：' + cfgMiss.join('、'));
    else ok('EX-1.4-12', '配置类页面必备项齐（或本文件无配置页）');

    // 13 仿真数据：声明 + 无占位符 + 标识/时间戳密度（剔除 style/script，避免 BEM 类名 __ 误伤）
    var simText = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ');
    var simDecl = /(仿真|示例|快照)/.test(plain);
    var ph = (simText.match(/__/g) || []).length;
    var ids = (plain.match(/[A-Z]{2,4}-\d{2,4}/g) || []).length;
    var ts = (plain.match(/\d{2}:\d{2}(:\d{2})?/g) || []).length;
    if (!simDecl) bad('EX-1.4-13', '未见仿真数据声明（页头须写示例环境 + 快照时间 + 规模）');
    else if (ph > 0) bad('EX-1.4-13', '仍有 ' + ph + ' 处 __ 占位，须替换为仿真数据');
    else if (ids < 2 || ts < 3) wr('EX-1.4-13', '仿真密度不足（对象标识 ' + ids + ' 处 / 时间戳 ' + ts + ' 处），建议补到 2+ 与 3+');
    else ok('EX-1.4-13', '仿真数据齐（声明 + 标识 ' + ids + ' / 时间戳 ' + ts + ' / 无占位符）');

    // 14 能力项必须在图上占位、且位置正确（列表页：筛选/时间在表格之前、排序有落点）
    var capMiss = [];
    blocks.forEach(function (blk, idx) {
      blk = blk.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      if (/class="same"/.test(blk)) return; // 占位条页面不参与能力位检查
      var hd = (blk.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var nm = (hd.match(/<h3>([^<]+)<\/h3>/) || [, ''])[1];
      var form = (hd.match(/class="form">([^<]+)</) || [, ''])[1];
      var pid0 = (hd.match(/class="pid">([^<]+)</) || [, 'P' + (idx + 1)])[1];
      var isList = /列表/.test(form) || /(事件|台账|清单|名单|任务)$/.test(nm);
      // 剔除「P3 视图①」这类跨页引用（映射表里引用别页的视图名，不是本页多面信息）
      var blkPlain = strip(blk).replace(/P\d+\s*视图[①②③④⑤1-5]/g, '');
      // 页内 Tab：一个页面有多面信息时，必须画 Tab 切换条并标当前选中；不许用「视图①②」自造词
      var viewMarks = (blkPlain.match(/视图[①②③④⑤1-5]/g) || []).length;
      var tabMarks = (blkPlain.match(/页内\s*Tab|Tab\s*[:：]/g) || []).length;
      if (viewMarks >= 2 && tabMarks === 0) {
        capMiss.push(pid0 + ' 用「视图①②…」代替了页内 Tab（没画切换条，下游认不出这是 Tab）');
      } else if (viewMarks >= 1 && tabMarks > 0) {
        capMiss.push(pid0 + ' 仍保留「视图①②…」自造词，应统一写「页内 Tab：…」');
      }
      if (tabMarks >= 2 && !/(当前选中|选中态|class="[^"]*tab)/.test(blk)) {
        capMiss.push(pid0 + ' 写了页内 Tab 名但没画切换条 / 没标当前选中');
      }
      if (!isList || !/<table/.test(blk)) return;
      var filterRe = /(筛选|时间范围|日期范围|时间窗)/;
      var filterPos = blk.search(filterRe);
      if (filterPos < 0) {
        capMiss.push(pid0 + ' 无筛选/时间范围能力位');
      } else if (filterPos > blk.indexOf('<table')) {
        capMiss.push(pid0 + ' 筛选/时间在表格之后（应在页头右侧或表格工具栏）');
      }
      if (!/(排序|按[^，。]{0,8}排序|↓|↑)/.test(strip(blk))) capMiss.push(pid0 + ' 无排序能力位');
    });
    if (capMiss.length) bad('EX-1.4-14', '能力项占位不全或位置不对：' + capMiss.join('；') + '（能力项要占位，不许只写正文）');
    else ok('EX-1.4-14', '列表类页面筛选/排序能力位齐且位置正确（或本文件无列表页）');

    // 15 占位可交接（EX-1.4-17）：五类语义标记 + 占位清单 + 编号闭合
    var phEls = html.match(/<[a-z]+[^>]*class="(?:[^"]*\s)?(?:ph|cap)(?:\s[^"]*)?"[^>]*>/g) || [];
    var noType = [], noId = [], dupId = [], allIds = [], seenPh = {};
    phEls.forEach(function (tag) {
      if (!/data-ph="(CAP|KEEP|OFF|DATA)"/.test(tag)) noType.push(tag.replace(/[<>]/g, '').slice(0, 50));
      if (!/data-ph-id="[^"]+"/.test(tag)) noId.push(tag.replace(/[<>]/g, '').slice(0, 50));
    });
    (html.match(/data-ph-id="([^"]+)"/g) || []).forEach(function (s) {
      var id = s.replace(/^data-ph-id="/, '').replace(/"$/, '');
      if (seenPh[id]) dupId.push(id); else { seenPh[id] = 1; allIds.push(id); }
    });
    var typeNoId = (html.match(/<[a-z]+[^>]*data-ph="(CAP|KEEP|OFF|DATA)"[^>]*>/g) || []).filter(function (t) { return !/data-ph-id="[^"]+"/.test(t); });
    var sameLeft = (html.match(/class="[^"]*\bsame\b[^"]*"|data-ph="SAME"/g) || []);
    var ledger = (html.match(/<table[^>]*class="[^"]*ph-ledger[^"]*"[\s\S]*?<\/table>/) || [''])[0];
    var ledgerIds = ledger ? Array.from(new Set((ledger.match(/PH-[A-Za-z0-9_@-]+/g) || []).map(function (x) { return x.split('@')[0]; }))) : [];
    var figBase = allIds.map(function (id) { return id.split('@')[0]; });
    var missInLedger = figBase.filter(function (id) { return ledgerIds.indexOf(id) < 0; });
    var missOnFig = ledgerIds.filter(function (id) { return figBase.indexOf(id) < 0; });
    var typesUsed = ['CAP', 'KEEP', 'OFF', 'DATA'].filter(function (t) { return new RegExp('\\b' + t + '\\b').test(ledger); });
    // 交接件位置：必须在所有页面之后（放文末折叠区），不许夹在方案前面/中间干扰阅读
    var ledgerAt = html.search(/<table[^>]*class="[^"]*ph-ledger/);
    var lastPageAt = html.lastIndexOf('<div class="page"');
    if (ledger && ledgerAt > 0 && lastPageAt > 0 && ledgerAt < lastPageAt) {
      bad('EX-1.4-17', '占位清单夹在方案前面/中间：它是给下游的交接件，须移到文末并用 <details class="handoff"> 折叠，不干扰用户读方案');
    }
    if (!ledger) bad('EX-1.4-17', '缺占位清单（<table class="ph-ledger">）：下游无法判断每个灰块该展开、沿用、不做还是补数据');
    if (noType.length) bad('EX-1.4-17', '这些占位没有类型（data-ph=CAP/KEEP/SAME/OFF/DATA）：' + noType.slice(0, 3).join('；'));
    if (noId.length) bad('EX-1.4-17', '这些占位没有唯一编号（data-ph-id）：' + noId.slice(0, 3).join('；'));
    if (typeNoId.length) bad('EX-1.4-17', '这些元素写了类型但没写编号：' + typeNoId.slice(0, 3).join('；'));
    if (dupId.length) bad('EX-1.4-17', '占位编号重复：' + Array.from(new Set(dupId)).join('、') + '（同一页多次出现时，编号要加 __<实例> 后缀）');
    if (sameLeft.length) bad('EX-1.4-17', '出现已退役的 SAME 占位（' + sameLeft.length + ' 处）：新结构要求每处出现都画全，不许"与另一套相同"');
    if (ledger && !/出现于/.test(ledger)) wr('EX-1.4-17', '占位清单缺「出现于」列：同一页多次出现时，下游看不出这个能力在哪几处生效');
    if (ledger && missInLedger.length) bad('EX-1.4-17', '图上占位未登记进清单：' + missInLedger.join('、'));
    if (ledger && missOnFig.length) bad('EX-1.4-17', '清单里的编号在图上找不到对应占位：' + missOnFig.join('、'));
    if (ledger && typesUsed.indexOf('CAP') < 0) bad('EX-1.4-17', '占位清单里没有 CAP（能力位）：本需求至少应有一处能力位占位');
    var capNoItems = [];
    if (ledger && !/能力项/.test(ledger)) {
      bad('EX-1.4-17', '占位清单缺「能力项」列：下游没有可逐条对账的能力清单，CAP 就只能靠读文案猜');
    } else if (ledger) {
      (ledger.match(/<tr>[\s\S]*?<\/tr>/g) || []).forEach(function (r) {
        var cells = (r.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) || []).map(function (c) { return c.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); });
        if (cells.length < 8 || !/^CAP\b/i.test(cells[3] || '')) return;
        var its = (cells[6] || '').split('/').filter(function (x) { return x.trim().length >= 2; });
        if (!its.length) capNoItems.push(cells[0] || '（无编号）');
      });
      if (capNoItems.length) bad('EX-1.4-17', '这些 CAP 占位没填「能力项」：' + capNoItems.join('、') + '（用 / 分隔，一个词对应下游一个控件组）');
    }
    if (ledger && !noType.length && !noId.length && !typeNoId.length && !dupId.length && !missInLedger.length && !missOnFig.length && typesUsed.indexOf('CAP') >= 0) {
      ok('EX-1.4-17', '占位可交接：' + allIds.length + ' 条带类型与编号，清单 ' + ledgerIds.length + ' 行（' + typesUsed.join(' / ') + '）');
    }

    // 18 页内 Tab 面板齐全且拆到块（EX-1.4-18）：N 个 Tab = N 块 data-pane 面板，每块 ≥2 个命名区块，禁一句话代替面板
    var paneLack = [];
    var ALT_PANE = /(此处换成|内容同上|其余同上|此处略|面板略|另\s*[一二三四五1-5]\s*个\s*Tab\s*(内容)?(同上|略))/;
    blocks.forEach(function (blk2, idx2) {
      var b2 = blk2.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      if (/class="same"/.test(b2)) return;
      var hd2 = (b2.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var pid2 = (hd2.match(/class="pid">([^<]+)</) || [, 'P' + (idx2 + 1)])[1];
      var bar = (b2.match(/<div[^>]*class="[^"]*tabbar[^"]*"[\s\S]*?<\/div>/) || [''])[0];
      var tabs = [];
      (bar.match(/<([a-zA-Z]+)[^>]*class="[^"]*tabx[^"]*"[^>]*>[^<]+<\/\1>/g) || []).forEach(function (s) {
        var n = s.replace(/<[^>]+>/g, '').trim();
        if (n) tabs.push(n);
      });
      var panes = [];
      (b2.match(/data-pane="([^"]+)"/g) || []).forEach(function (s) {
        panes.push(s.replace(/^data-pane="/, '').replace(/"$/, '').trim());
      });
      var altHit = (b2.match(ALT_PANE) || [])[0];
      if (!tabs.length) {
        if (altHit) paneLack.push(pid2 + '：用「' + altHit + '」代替面板内容');
        // 2026-11-20 堵自证豁免：没有 tabbar 不等于"本页没有视图"。
        // 页面里出现多视图切换语义（多 pane / view-switch / 左树右表）却没立账 → 判缺内容（不误杀普通筛选分段按钮）
        var multiHint = (b2.match(/data-pane="|class="[^"]*\b(view-switch|switch-group|left-tree)\b/g) || []).length;
        if (multiHint >= 1) paneLack.push(pid2 + '：页面有视图切换语义（' + multiHint + ' 处 pane/分段/切换控件），但没有 tabbar、也没登记视图');
        return;
      }
      if (!panes.length) { paneLack.push(pid2 + '：有 ' + tabs.length + ' 个页内 Tab（' + tabs.join(' / ') + '），但一块面板内容都没画'); return; }
      var missPane = tabs.filter(function (t) { return panes.indexOf(t) < 0; });
      if (missPane.length) paneLack.push(pid2 + '：缺面板「' + missPane.join('」「') + '」（Tab ' + tabs.length + ' 个 / 面板 ' + panes.length + ' 块）');
      if (altHit) paneLack.push(pid2 + '：用「' + altHit + '」代替面板内容');
      // 逐面拆到块：按平衡 div 提取每个 data-pane 真实内部区域（修复末面板切片借用页脚/notes 的 Bug）
      var extractBalancedDiv = function (src, openStart) {
        var openEnd = src.indexOf('>', openStart);
        if (openEnd < 0) return '';
        var depth = 1, pos = openEnd + 1;
        var re = /<\/?div\b[^>]*>/gi;
        re.lastIndex = pos;
        var m;
        while ((m = re.exec(src)) !== null && depth > 0) {
          if (m[0].slice(0, 2).toLowerCase() === '</') depth--;
          else if (!m[0].endsWith('/>')) depth++;
          if (depth === 0) return src.slice(openStart, m.index + m[0].length);
        }
        return src.slice(openStart, Math.min(src.length, openStart + 3000));
      };
      var pAt = [], pRe2 = /data-pane="([^"]+)"/g, pM2;
      while ((pM2 = pRe2.exec(b2))) pAt.push({ name: pM2[1], at: pM2.index });
      pAt.forEach(function (o) {
        var tagStart = b2.lastIndexOf('<div', o.at);
        var tag = tagStart >= 0 ? b2.slice(tagStart, b2.indexOf('>', o.at) + 1) : '';
        var seg = tagStart >= 0 ? extractBalancedDiv(b2, tagStart) : '';
        var titles = (seg.match(/class="t"/g) || []).length;
        var textLen = seg.replace(/<[^>]*>/g, '').replace(/\s+/g, '').length;
        var thin = /data-thin="sys"/.test(tag);
        if (thin) {
          if (titles < 1) paneLack.push(pid2 + ' 面板「' + o.name + '」标了 data-thin="sys" 但没有内容小标题（<b class="t">）');
          else if (textLen < 16) paneLack.push(pid2 + ' 面板「' + o.name + '」标了 data-thin="sys" 但正文仅 ' + textLen + ' 字（疑似空壳）');
        } else {
          if (titles < 2) paneLack.push(pid2 + ' 面板「' + o.name + '」只有 ' + titles + ' 个命名区块（<b class="t">），至少要 2 个；只有一块时须标 data-thin="sys" 并写清系统接管了什么');
          else if (textLen < 24) paneLack.push(pid2 + ' 面板「' + o.name + '」有标题没内容（去标签后仅 ' + textLen + ' 字）');
        }
        // 防敷衍加固（概念原型模式下无论是否 data-thin，均阻断“文字壳”非默认 Tab）：
        if (/data-mode="prototype"/.test(html)) {
          if (/(链路|拓扑|流向|分布|热力|趋势|时间轴)/.test(o.name) && !/<(svg|canvas)\b|class="[^"]*(viz-svg|chain|mx|stack|bars|seg|trace-)/.test(seg)) {
            paneLack.push(pid2 + ' 面板「' + o.name + '」属可视化视角，但未画任何图形载体（禁止仅用一行文字描述敷衍）');
          }
          if (!/<(table|svg|canvas|textarea|input|select)\b|class="[^"]*(chat-turn|rule-card|code-blk|tool-card|media-card|ui-ctrl|btn\b)/.test(seg)) {
            paneLack.push(pid2 + ' 面板「' + o.name + '」仅有标题与文字占位，未做真实界面设计');
          }
        }
      });
    });
    if (paneLack.length) {
      bad('EX-1.4-18', '页内 Tab 面板不齐 / 未拆到块：' + paneLack.join('；') + '（N 个 Tab 必须有 N 块面板，每块挂 data-pane="<Tab 名>" 且内拆 ≥2 个 <b class="t"> 命名区块；禁止「切到 X 时此处换成」这类替代句）');
    } else {
      ok('EX-1.4-18', '页内 Tab 面板齐全且逐面拆到块：每个 Tab 都有对应 data-pane 面板，面板内 ≥2 个命名区块，无替代句');
    }

    // 19 场景链路账（EX-1.4-19）：flow-ledger 覆盖每条场景；data-go 目标页必须存在
    // 2026-11-23 改：页面会按场景重复出现，"全篇 E ≥ N-1"在重复实例下无意义，连通性交给 34/35 按场景判
    var flowLedger = (html.match(/<table[^>]*class="[^"]*flow-ledger[\s\S]*?<\/table>/) || [''])[0];
    var pidSet = [];
    (html.match(/<span class="pid">\s*(P\d+)\s*<\/span>/g) || []).forEach(function (s) {
      var id = s.replace(/[^P\d]/g, '');
      if (pidSet.indexOf(id) < 0) pidSet.push(id);
    });
    var edges = [], goRe2 = /data-go="\s*(P\d+)\s*"/g, gm2;
    while ((gm2 = goRe2.exec(html))) edges.push({ to: gm2[1] });
    var flow19 = [];
    var flowSceneIds = [];
    if (!flowLedger) {
      flow19.push('缺场景链路表（<table class="flow-ledger">）');
    } else {
      (flowLedger.match(/S\d+/g) || []).forEach(function (s) { if (flowSceneIds.indexOf(s) < 0) flowSceneIds.push(s); });
      if (!flowSceneIds.length) flow19.push('flow-ledger 里没有 S1~Sn 场景行');
      flowSceneIds.forEach(function (sc) {
        if (!new RegExp('<td>\\s*' + sc + '\\s*</td>').test(flowLedger)) flow19.push('flow-ledger 缺 ' + sc + ' 的步骤行');
      });
    }
    if (!pidSet.length) flow19.push('未识别到页面（<span class="pid">Pn</span>）');
    if (!edges.length) flow19.push('全篇没有跨页入口锚点（data-go），页面之间只能靠文字讲');
    var badTarget = edges.filter(function (e) { return pidSet.indexOf(e.to) < 0; }).map(function (e) { return '→' + e.to; });
    if (badTarget.length) flow19.push('这些锚点指向不存在的页：' + Array.from(new Set(badTarget)).join('、'));
    if (flow19.length) {
      bad('EX-1.4-19', '场景链路账不成立：' + flow19.join('；') + '（flow-ledger 每条场景要有行；data-go 只能指向已画页面）');
    } else {
      ok('EX-1.4-19', '场景链路账成立：flow-ledger 覆盖 ' + flowSceneIds.length + ' 条场景，' + edges.length + ' 条锚点目标均存在（全篇连通性改由 34/35 按场景判）');
    }

    // 20 页内视图清单闭合（EX-1.4-20）：view-ledger 一视图一行，面板 data-view 与表对应
    var viewLedger = (html.match(/<table[^>]*class="[^"]*view-ledger[\s\S]*?<\/table>/) || [''])[0];
    var view20 = [];
    var hasTabbar = /class="[^"]*tabbar/.test(html);
    var viewIds = [];
    (html.match(/data-view="([^"]+)"/g) || []).forEach(function (s) {
      var v = s.replace(/^data-view="/, '').replace(/"$/, '').trim();
      if (v && viewIds.indexOf(v) < 0) viewIds.push(v);
    });
    if (hasTabbar) {
      if (!viewLedger) {
        view20.push('有页内 Tab 但缺页内视图清单（<table class="view-ledger">）');
      } else {
        if (!/视图编号/.test(viewLedger) || !/主导图形/.test(viewLedger) || !/关键区块/.test(viewLedger)) {
          view20.push('view-ledger 表头须含「视图编号 / 主导图形 / 关键区块」三列');
        }
        var vRows = (viewLedger.match(/<tr>[\s\S]*?<\/tr>/g) || []);
        var ledgerViews = [], vBadBlock = [];
        vRows.forEach(function (r) {
          var cs = (r.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) || []).map(function (c) { return c.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); });
          if (!cs.length || !/^P\d+-V\d+/.test(cs[0] || '')) return;
          ledgerViews.push(cs[0]);
          var blocks = (cs[5] || '').split('/').filter(function (x) { return x.trim().length >= 2; });
          if (blocks.length < 2) vBadBlock.push(cs[0] + '（关键区块 ' + blocks.length + ' 项）');
        });
        if (!ledgerViews.length) view20.push('view-ledger 没有数据行（形如 P2-V1）');
        var noView = viewIds.filter(function (v) { return ledgerViews.indexOf(v) < 0; });
        if (noView.length) view20.push('这些面板的 data-view 在清单里找不到：' + noView.join('、'));
        var noPane = ledgerViews.filter(function (v) { return viewIds.indexOf(v) < 0; });
        if (noPane.length) view20.push('这些视图登记了却没有对应面板：' + noPane.join('、'));
        if (vBadBlock.length) view20.push('这些视图的关键区块不足 2 项（等于没拆开）：' + vBadBlock.join('、'));
      }
    }
    if (view20.length) {
      bad('EX-1.4-20', '页内视图清单不闭合：' + view20.join('；') + '（每个 Tab 是一个承载单元：view-ledger 一行 + 面板 ≥2 个命名区块，两边编号逐字一致）');
    } else {
      ok('EX-1.4-20', hasTabbar ? ('页内视图清单闭合：' + viewIds.length + ' 个视图，面板与清单一一对应') : '无页内 Tab，本项不适用');
    }

    // 21 交付面纯净：台账不得泄漏进正文，必须进文末 <details class="handoff">
    var body = html
      .replace(/<details[^>]*class="[^"]*handoff[^"]*"[\s\S]*?<\/details>/gi, '')
      .replace(/<details[^>]*class="[^"]*notes-more[^"]*"[\s\S]*?<\/details>/gi, '');
    var bodyPlain = body.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
    var ledgerPat = /class="[^"]*(view-ledger|flow-ledger|ph-ledger|g05|闭环覆盖|覆盖矩阵|动作覆盖)[^"]*"|页内视图清单|场景链路表|清单\s*[×x]\s*草图覆盖|闭环覆盖校验|动作覆盖表|占位清单[（(]?/g;
    var ledgerHit = bodyPlain.match(ledgerPat);
    if (ledgerHit) {
      bad('EX-1.4-21', '台账泄漏进正文：' + Array.from(new Set(ledgerHit)).slice(0, 6).join('、') + '（须移进文末 <details class="handoff"> 折叠区）');
    } else {
      ok('EX-1.4-21', '交付面纯净：正文无台账表，交接件均在文末折叠区');
    }

    // 22 主图存在性与反敷衍校验：核心非占位页须有 data-hero 图形区（轻量确认弹窗/简单表单页豁免，防硬塞假图）
    var heroLack = [];
    var heroFake = [];
    blocks.forEach(function (blk3, idx3) {
      var b3 = blk3.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      if (/class="same"/.test(b3)) return;
      var hd3 = (b3.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var pid3 = (hd3.match(/class="pid">([^<]+)</) || [, 'P' + (idx3 + 1)])[1];
      var form3 = (hd3.match(/class="form">([^<]+)</) || [, ''])[1];
      if (/data-thin="sys"/.test(b3)) return;
      // 收窄主图豁免：仅豁免轻量确认弹窗/简单表单/显式 data-hero-exempt（不再对“治理/管理/列表/看板”一刀切免检）
      var isModalExempt = /data-hero-exempt/.test(b3) || /(弹窗|确认|简单表单)/.test(form3) || /class="[^"]*wf-modal\b/.test(b3);
      // 语法无关：按平衡标签精确抓取 data-hero 区块（修复向后截 4000 字符吃进后面表格数字的 Bug）
      var heroStart = b3.search(/<([a-zA-Z][\w-]*)[^>]*(?:class="[^"]*hero[^"]*"[^>]*data-hero|data-hero[^>]*class="[^"]*hero|data-hero\b)/);
      if (heroStart < 0) {
        if (!isModalExempt) heroLack.push(pid3 + '（无 data-hero 主图区）');
        return;
      }
      var heroTagM = b3.slice(heroStart).match(/^<([a-zA-Z][\w-]*)/);
      var heroTag = heroTagM ? heroTagM[1] : 'div';
      var heroOpenEnd = b3.indexOf('>', heroStart);
      var seg = '';
      if (heroOpenEnd > heroStart) {
        var hDepth = 1, hRe = new RegExp('<\\/?' + heroTag + '\\b[^>]*>', 'gi');
        hRe.lastIndex = heroOpenEnd + 1;
        var hm;
        while ((hm = hRe.exec(b3)) !== null && hDepth > 0) {
          if (hm[0].slice(0, 2).toLowerCase() === '</') hDepth--;
          else if (!hm[0].endsWith('/>')) hDepth++;
          if (hDepth === 0) { seg = b3.slice(heroStart, hm.index + hm[0].length); break; }
        }
      }
      if (!seg) seg = b3.slice(heroStart, Math.min(b3.length, heroStart + 2500));
      // 数据呈现单元：SVG 几何元素 或 HTML 语义块（seg/stage/bar-fill/dot/card-v/step）
      var units = (seg.match(/<(rect|circle|path|line|polyline|polygon)\b/g) || []).length
                + (seg.match(/class="[^"]*(seg|stage|bar-fill|dot|card-v|step)\b/g) || []).length;
      // 数字标签：>文本< 里含数字（SVG 的 <text> 或 HTML 的元素文本）
      var nums = (seg.match(/>[^<>]*\d[^<>]*</g) || []).length;
      if (units < 2) heroLack.push(pid3 + '（仅 ' + units + ' 个数据单元，疑似示意色块）');
      else if (nums < 2) heroLack.push(pid3 + '（主图仅 ' + nums + ' 处数字，缺真实数据呈现）');
      // 防敷衍检查：若主图只是 .chain 里多个等大纯文字框 + 箭头，无任何长度/面积/色阶/SVG 视觉编码 → 明确阻断
      var chainNodes = (seg.match(/class="[^"]*chain-node\b/g) || []).length;
      var hasRealEncoding = /<(svg|canvas)\b|class="[^"]*(bar-fill|seg|heat|gauge|spark|scale|meter)\b|style="[^"]*(?:width|height)\s*:\s*\d+%|data-scale="/i.test(seg);
      if (chainNodes >= 2 && !hasRealEncoding) {
        heroFake.push(pid3 + '（仅 ' + chainNodes + ' 个等大 .chain-node 文字框，缺长度/面积/色阶/SVG 视觉编码）');
      }
    });
    if (heroLack.length || heroFake.length) {
      if (heroLack.length) bad('EX-1.4-22', '主图不合格：' + heroLack.join('、') + '（核心页面须有 data-hero 主图区 + ≥2 数据单元 + ≥2 处真实数字；轻量确认弹窗已豁免）');
      if (heroFake.length) bad('EX-1.4-22', '拦截“等大文字框+箭头”敷衍主图（必须升级为带视觉编码的 SVG/比例条/轨迹图）：' + Array.from(new Set(heroFake)).join('；'));
    } else {
      ok('EX-1.4-22', '主图完整：核心页面均有真实数据主图（≥2 数据单元、≥2 处真实数字，无等大文字框敷衍）');
    }

    // 30 视图声明（EX-1.4-30）：每页必须显式声明"几面"，不声明判未完成
    // 根因：旧口径只在有 tabbar 时检查视图，不画切换条 = 全部跳过且判绿（自证豁免）。
    var viewDeclLack = [];
    blocks.forEach(function (blk4, idx4) {
      var b4 = blk4.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      if (/class="same"/.test(b4)) return;
      var hd4 = (b4.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var pid4 = (hd4.match(/class="pid">([^<]+)</) || [, 'P' + (idx4 + 1)])[1];
      if (!/data-single-view="[^"]+"|data-view-count="\d+"/.test(b4)) viewDeclLack.push(pid4);
    });
    if (viewDeclLack.length) {
      bad('EX-1.4-30', '这些页面没有声明"几面"：' + viewDeclLack.join('、') + '（每页必须写 data-single-view="原因" 或 data-view-count="N"；不声明就无法判断页内视图漏没漏画）');
    } else {
      ok('EX-1.4-30', '每页都已声明视图数（单视图给原因 / 多视图给数量）');
    }

    // 31 高保真区可交接（EX-1.4-31）：data-dx 与 dx-ledger 对账，Token 必须写图下
    var dxIds = [];
    (html.match(/data-dx="([^"]+)"/g) || []).forEach(function (s) { dxIds.push(s.replace(/^data-dx="/, '').replace(/"$/, '').trim()); });
    var dxLedger = (html.match(/<table[^>]*class="[^"]*dx-ledger[\s\S]*?<\/table>/) || [''])[0];
    var dx31 = [];
    (html.match(/<[^>]+data-dx="[^"]+"[^>]*>/g) || []).forEach(function (tag) {
      if (/data-ph="/.test(tag)) dx31.push('同一块既标 data-dx 又标 data-ph（身份冲突）：' + strip(tag).slice(0, 24));
    });
    if (dxIds.length) {
      if (!dxLedger) dx31.push('有 ' + dxIds.length + ' 个 data-dx 但缺 dx-ledger 清单');
      else {
        var dxMiss = dxIds.map(function (id) { return id.split('@')[0]; }).filter(function (id) { return dxLedger.indexOf(id) < 0; });
        if (dxMiss.length) dx31.push('这些高保真区没登记进 dx-ledger：' + dxMiss.join('、'));
      }
      if (!/Token[:：]/.test(html)) dx31.push('有高保真区但全篇找不到 `Token：` 行（Token 必须写图下）');
    }
    if (dx31.length) bad('EX-1.4-31', '高保真区不可交接：' + dx31.join('；'));
    else ok('EX-1.4-31', dxIds.length ? ('高保真区可交接：' + dxIds.length + ' 个区域已登记，Token 在图下') : '无高保真区（全按占位处理；若本需求有创新点子，确认是否漏画）');

    // 24 框内解释句禁令（结构化判据：词表命中 OR 图框内成句的"操作→结论 / 极值解读"口语式）
    // 词表法追不上口语变体（实测漏检：「按状态筛一下就知道有没有压着的事」「最久压了 3 小时 12 分」），
    // 故升级为结构法：只扫 .frame 图框内的可见文本，按句判"操作→结论"或"极值口语解读"句式。
    var frameZone = html
      .replace(/<ul class="notes">[\s\S]*?<\/ul>/g, '')
      .replace(/<details[^>]*class="[^"]*handoff[^"]*"[\s\S]*?<\/details>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
    var explainPat = /(做法[:：]|为什么[:：]|即可|当场|越[\u4e00-\u9fa5]{0,4}越|放大\s*[\d.]+\s*倍|粘贴原文)/g;
    var explainHit = frameZone.match(explainPat) || [];
    var frameSegs = frameZone.match(/<div[^>]*class="[^"]*\bframe\b[^"]*"[\s\S]*?(?=<div[^>]*class="[^"]*(?:\bframe\b|\bpanel\b)|<ul[^>]*class="[^"]*notes|<details|<h2)/g) || [];
    var STRUCT_EXPLAIN = [
      /(按|通过|点|选|切|筛)[^，。；]{0,14}(筛|选|点|切|查|看)[^，。；]{0,14}(就|便|即可)[^，。；]{0,14}(知道|看出|发现|清楚|明白)/,
      /(最久|最快|最多|最少|最长|最短)[^，。；]{0,10}(压了|等了|花了|用了|拖了|卡了|滞留)/,
      /就知道(有没有|是不是|为什么|为不为)|就能(看出|知道|判断)(你|有没有|是不是)/
    ];
    var structHit = [];
    frameSegs.forEach(function (seg) {
      // 文本节点按闭合标签断开，避免 span/div 粘连成一句导致命中点显示错位
      var flat = seg.replace(/<\/(span|div|b|li|p|i|h[2-6]|td|th)>/gi, '\u0001')
        .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ')
        .replace(/\u0001/g, '\n');
      flat.split(/[。；\n]/).forEach(function (sent) {
        var mt = null;
        for (var ri = 0; ri < STRUCT_EXPLAIN.length; ri++) { mt = STRUCT_EXPLAIN[ri].exec(sent); if (mt) break; }
        if (mt && strip(sent).length >= 6) {
          var at = mt.index;
          structHit.push(strip(sent.slice(Math.max(0, at - 6), at + mt[0].length + 6)));
        }
      });
    });
    if (explainHit.length || structHit.length) {
      var showHit = Array.from(new Set(explainHit)).slice(0, 5).concat(Array.from(new Set(structHit)).slice(0, 5));
      bad('EX-1.4-24', '框内出现解释句：' + showHit.join('、') + '（解释一律放图下 notes；判据 = 已知词表 或 图框内成句的"操作→结论/极值解读"结构式）');
    } else {
      ok('EX-1.4-24', '框内文案纯净：无解释句泄漏（词表 + 结构双重判据通过）');
    }

    // 32 图内禁规格值（EX-1.4-32）：色值 / 尺寸一律写图下 Token 行
    // 根因：图内写 #1C6EFF / 14px 会把画面弄脏，也让人误以为这是定稿尺寸；Token 属于图下 notes。
    // 只扫"可见文本"里的值，不扫属性（fill="#1C6EFF" 是实现手段，不是图内标注；
    // 判的是"把色值/尺寸当文字写在图上"这件事）
    // 剔除图下 Token 行（它本来就该有值），再剥标签扫可见文本
    var frameText = frameZone
      .replace(/<p[^>]*class="[^"]*tkn[^"]*"[\s\S]*?<\/p>/gi, ' ')
      .replace(/<[^>]+>/g, ' ');
    var valueHit = (frameText.match(/#[0-9A-Fa-f]{3,8}\b|\b\d+(?:\.\d+)?px\b/g) || []);
    if (valueHit.length) {
      bad('EX-1.4-32', '图框内出现规格值 ' + valueHit.length + ' 处（' + Array.from(new Set(valueHit)).slice(0, 3).join(' / ') + '）：色值 / 尺寸一律写图下 Token 行，图内只放内容');
    } else {
      ok('EX-1.4-32', '图框内无规格值（色值与尺寸均在图下）');
    }

    // 26 跨方案切换面板完整（EX-1.4-26）：方案一 / 方案二两级切换的每个 tab 必须指向同 id 的非空 panel
    // 盲区根因：EX-1.4-18 只查页内 Tab（tabbar/data-pane），跨方案切换（.tab[data-tab] → .panel#id）零检查，
    // 实测方案二整块点开空白仍门禁全绿。本条专堵此洞——tab 有面板、面板有真页、默认选中唯一。
    var planTabs = [];
    (html.match(/<div[^>]*class="[^"]*\btab\b[^"]*"[^>]*data-tab="[^"]+"[^>]*>[^<]+<\/div>/g) || []).forEach(function (el) {
      var mid = el.match(/data-tab="([^"]+)"/);
      var nm = strip(el);
      if (mid && nm) planTabs.push({ id: mid[1], name: nm, at: html.indexOf(el), el: el });
    });
    var planIssues = [];
    if (planTabs.length < 2) {
      planIssues.push('未识别出跨方案切换条（须有 ≥2 个 <div class="tab" data-tab="…">方案一/方案二</div>）');
    } else {
      planTabs.forEach(function (tp) {
        var re = new RegExp('<(?:section|div)[^>]*id="' + tp.id + '"[^>]*>');
        var pm = re.exec(html);
        if (!pm) { planIssues.push('方案「' + tp.name + '」data-tab="' + tp.id + '" 无同 id 面板（点开必空白）'); return; }
        var rest = html.slice(pm.index + pm[0].length);
        var em = /<(?:section|div)[^>]*class="[^"]*\bpanel\b|<script|<details|交接清单（不渲染）/.exec(rest);
        var panelHtml = em ? rest.slice(0, em.index) : rest;
        var pages = (panelHtml.match(/<div[^>]*class="[^"]*\bpage\b[^"]*"/g) || []).length;
        var same = (panelHtml.match(/class="same"/g) || []).length;
        var titles = (panelHtml.match(/class="t"/g) || []).length;
        if (pages - same < 1) planIssues.push('方案「' + tp.name + '」面板无真画页面（page ' + pages + ' / same 占位 ' + same + '，只有占位条=点开空白）');
        if (titles < 1) planIssues.push('方案「' + tp.name + '」面板无命名区块（class="t"），实质为空');
      });
      var onCount = planTabs.filter(function (x) { return /class="[^"]*\bon\b/.test(x.el); }).length;
      if (onCount === 0) planIssues.push('切换条无默认选中项');
      if (onCount > 1) planIssues.push('切换条有 ' + onCount + ' 个默认选中项（只能一个）');
      // 交付形态提醒：纯 JS 切换在无 JS 预览器里非默认方案不可见——只提示，不阻断（有面板内容即达标）
      if (/display:\s*none/.test(html) && !/<noscript/.test(html)) wr('EX-1.4-26', '方案面板靠 display:none + JS 切换：无 JS 预览器（邮件/PDF/部分工具）里非默认方案不可见，交付时确认用户端能正常切换；如需静态可读可补 <noscript> 兜底');
    }
    if (planIssues.length) {
      bad('EX-1.4-26', '跨方案切换面板不完整：' + planIssues.join('；') + '（每个方案 tab 须有同 id panel，panel 内 ≥1 真画页面 + ≥1 命名区块，相同页占位不算真页）');
    } else {
      ok('EX-1.4-26', '跨方案切换面板完整：' + planTabs.length + ' 个方案各有非空面板、含真画页面与命名区块，默认选中唯一');
    }

    // 25 页面内禁止说明文字（EX-1.4-25）：动线行 / 职责句 / 主图元说明 一律不进页面
    var pageZone = html
      .replace(/<details[^>]*class="[^"]*handoff[^"]*"[\s\S]*?<\/details>/gi, '')
      .replace(/<ul class="notes">[\s\S]*?<\/ul>/g, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
    var notePat = /进入：|去向：|这一页管什么|·\s*这一页|画法示意|一眼看出|实际由模型|选形不设限|说明选形|选哪种不规定/g;
    var noteHit = pageZone.match(notePat);
    if (noteHit) {
      bad('EX-1.4-25', '页面内出现说明文字：' + Array.from(new Set(noteHit)).slice(0, 6).join('、') + '（动线「进入/去向」写进交接区 flow-ledger；职责句删掉；主图只放图形与数据，"一眼看出"等解读放图下 notes）');
    } else {
      ok('EX-1.4-25', '页面内无说明文字：无动线行/职责句/主图元说明');
    }

    // 27 浮层页层级闭合（EX-1.4-27）：抽屉/弹窗页 = 灰化背景页 + 单一浮层，内容不许留在浮层外
    var layerIssues = [];
    blocks.forEach(function (blk4, idx4) {
      var b4 = blk4.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      if (/class="same"/.test(b4)) return;
      var hd4 = (b4.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var pid4 = (hd4.match(/class="pid">([^<]+)</) || [, 'P' + (idx4 + 1)])[1];
      var form4 = (hd4.match(/class="form">([^<]+)</) || [, ''])[1];
      var isLayer = /(抽屉|弹窗)/.test(form4) || /class="[^"]*wf-(drawer|modal)/.test(b4);
      if (!isLayer) return;
      if (!/class="[^"]*ghost/.test(b4)) layerIssues.push(pid4 + ' 浮层页缺「灰化背景页」轮廓');
      if (!/class="[^"]*\btrig\b/.test(b4)) layerIssues.push(pid4 + ' 背景页上没标触发锚点（哪一行 / 哪个按钮点开的）');
      var drawerAt = b4.search(/class="[^"]*wf-(drawer|modal)/);
      var contentAt = b4.search(/class="(?:blk|sec)\b|class="[^"]*\bhero\b/);
      if (drawerAt >= 0 && contentAt >= 0 && contentAt < drawerAt) {
        layerIssues.push(pid4 + ' 有内容块画在浮层容器之前（会被读成「页面里又套了一个抽屉」）');
      }
    });
    if (layerIssues.length) {
      bad('EX-1.4-27', '浮层页层级不闭合：' + layerIssues.join('；') + '（抽屉/弹窗页须 = 灰化背景页（带触发锚点）+ 单一浮层，浮层外不许有内容块）');
    } else {
      ok('EX-1.4-27', '浮层页层级闭合：抽屉/弹窗页均有灰化背景页与触发锚点，内容全部在浮层内');
    }

    // 28 序列关系不换行（EX-1.4-28）：链路 / 流程 >=4 段，不许用会自动折行的容器承载
    var wrapIssues = [];
    if (/\.chain[^{]*\{[^}]*flex-wrap\s*:\s*wrap/.test(html)) wrapIssues.push('.chain 被声明为 flex-wrap:wrap（链路会被折断）');
    blocks.forEach(function (blk5, idx5) {
      var b5 = blk5.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      var hd5 = (b5.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var pid5 = (hd5.match(/class="pid">([^<]+)</) || [, 'P' + (idx5 + 1)])[1];
      var stepC = (b5.match(/class="step"/g) || []).length;
      if (stepC >= 4) wrapIssues.push(pid5 + ' 用 .steps 承载 ' + stepC + ' 段序列（该容器按宽度折行，链路会断成两排）');
    });
    if (wrapIssues.length) {
      bad('EX-1.4-28', '序列关系会换行：' + wrapIssues.join('；') + '（>=4 段的链路 / 流程必须一条轴排完：.chain + min-width:0 + nowrap）');
    } else {
      ok('EX-1.4-28', '序列关系不换行：链路 / 流程均为单轴承载，无折行容器');
    }

    // 29 主图不得是卡片墙（EX-1.4-29）：主图必须有共享承载空间；页内指标卡不许堆成墙
    var vizWall = [];
    blocks.forEach(function (blk6, idx6) {
      var b6 = blk6.split(/<hr[^>]*>|<h2[^>]*>/)[0];
      if (/class="same"/.test(b6)) return;
      var hd6 = (b6.match(/page-hd[\s\S]*?<\/div>/) || [''])[0];
      var pid6 = (hd6.match(/class="pid">([^<]+)</) || [, 'P' + (idx6 + 1)])[1];
      var kpiC = (b6.match(/class="kpi"/g) || []).length;
      if (kpiC >= 6) vizWall.push(pid6 + ' 页内 ' + kpiC + ' 个指标卡（卡片墙）');
      var heroAt = b6.search(/data-hero/);
      if (heroAt < 0 || /data-hero-exempt/.test(b6)) return;
      var heroSeg = b6.slice(heroAt, heroAt + 4000);
      var hasSpace = /<svg\b|class="[^"]*(chart|chain|\bmx\b|rank|stack|tl|steps|track|bars|viz-svg|seg|waterfall|sankey|topo)/.test(heroSeg);
      if (!hasSpace) vizWall.push(pid6 + ' 主图只有卡片 / 数字，没有共享承载空间（轴 / 网格 / 链路 / 构成条 / SVG 图）');
    });
    if (vizWall.length) {
      bad('EX-1.4-29', '主图退化：' + vizWall.join('；') + '（主图必须把数据之间的关系编码进同一承载空间）');
    } else {
      ok('EX-1.4-29', '主图未退化：每张主图都有共享承载空间，页内无指标卡墙');
    }

    // 33 跨方案切换后落到 P1（EX-1.4-33）
    var hasPlanTab = /<div[^>]*class="[^"]*\btab\b[^"]*"[^>]*data-tab="/.test(html);
    if (hasPlanTab) {
      var hasScroll = /scrollTo\s*\(|scrollIntoView\s*\(/.test(html);
      if (!hasScroll) bad('EX-1.4-33', '有方案切换条但切换后没有定位逻辑：缺 scrollTo / scrollIntoView，点开另一套会停在半空，用户得自己往下找 P1');
      else ok('EX-1.4-33', '方案切换后自动定位到 P1 起点');
      if (/href="#"/.test(html)) wr('EX-1.4-33', '页内 Tab 出现 href="#" 锚点：切换会把页面拉回顶部，该用按钮语义');
    } else {
      ok('EX-1.4-33', '无跨方案切换条，本项不适用');
    }

    // ===== 四层结构：方案 → 场景 → 步骤 → 页面（EX-1.4-34 ~ 38）=====
    function attrOf(tag, name) {
      var m = tag.match(new RegExp('\\b' + name + '="([^"]*)"'));
      return m ? m[1] : '';
    }
    function sliceFrom(markRe, text) {
      var out = [], m;
      var re = new RegExp(markRe.source, 'g');
      while ((m = re.exec(text))) out.push({ at: m.index, end: m.index + m[0].length, id: m[2] || m[1], tag: m[0] });
      return out.map(function (o, i) {
        return { id: o.id, tag: o.tag, seg: text.slice(o.end, (i + 1 < out.length) ? out[i + 1].at : text.length) };
      });
    }
    // 方案层
    var planTabs = (html.match(/<(?:div|button|section)[^>]*data-tab="[^"]+"[^>]*>/g) || []).filter(function (t) { return /data-plan="/.test(t); });
    var planIds = planTabs.map(function (t) { return { tab: attrOf(t, 'data-tab'), plan: attrOf(t, 'data-plan'), on: /class="[^"]*\bon\b/.test(t) }; });
    function panelOf(id) {
      var t = null;
      ['class="[^"]*panel[^"]*"[^>]*id="' + id, 'id="' + id + '"[^>]*class="[^"]*panel[^"]*"'].forEach(function (p) {
        if (t) return;
        var m = html.match(new RegExp('<(?:section|div)[^>]*' + p + '[^>]*>'));
        if (m) t = m;
      });
      if (!t) return '';
      var start = html.indexOf(t[0]) + t[0].length;
      var rest = html.slice(start);
      var next = rest.search(/<(?:section|div)[^>]*class="[^"]*panel[^"]*"/);
      return rest.slice(0, next > 0 ? next : rest.length);
    }
    var isProtoMode = /data-mode="prototype"/.test(html);
    var sceneRe = /<section[^>]*class="(?:[^"]*\s)?scene(?:\s[^"]*)?"[^>]*data-scene="(S\d+)"[^>]*>/;
    var stepRe = /<(?:div|button)[^>]*class="[^"]*\b(?:step-hd|step-pill)\b[^"]*"[^>]*data-step="(S\d+-\d+)"[^>]*>/;
    var pageRe = /<div[^>]*class="page(?:\s+[^"]*)?"[^>]*>/g;
    var plansData = [], allOcc = [], allPageBlocks = [];
    planIds.forEach(function (p) {
      var panel = panelOf(p.tab);
      if (!panel) return;
      var scTabs = (panel.match(/<[a-z]+[^>]*data-scene-tab="(S\d+)"[^>]*>/g) || []).map(function (t) { return { id: attrOf(t, 'data-scene-tab'), on: /class="[^"]*\bon\b/.test(t) }; });
      var scenes = sliceFrom(sceneRe, panel);
      scenes.forEach(function (s) {
        // 2026-11-27 概念高保真原型模式（data-mode="prototype"）：步骤条（.step-pill）集中在场景顶部，
        // 页面块（.page[data-step="Sx-n"]）集中在下方 .proto-stage 中，按 data-step 归属关联。
        var scenePages = [];
        if (isProtoMode) {
          var pmAll, preAll = new RegExp(pageRe.source, 'g');
          while ((pmAll = preAll.exec(s.seg))) {
            var tagAll = pmAll[0];
            scenePages.push({
              page: attrOf(tagAll, 'data-page'), occ: attrOf(tagAll, 'data-occ'), state: attrOf(tagAll, 'data-state'),
              scene: attrOf(tagAll, 'data-scene'), plan: attrOf(tagAll, 'data-plan'), step: attrOf(tagAll, 'data-step'),
              tag: tagAll
            });
          }
        }
        var steps = sliceFrom(stepRe, s.seg).map(function (st) {
          var stepId = attrOf(st.tag, 'data-step');
          var pages = [];
          if (isProtoMode) {
            pages = scenePages.filter(function (pg) { return pg.step === stepId; });
          } else {
            var pm;
            var pre = new RegExp(pageRe.source, 'g');
            while ((pm = pre.exec(st.seg))) {
              var tag = pm[0];
              pages.push({
                page: attrOf(tag, 'data-page'), occ: attrOf(tag, 'data-occ'), state: attrOf(tag, 'data-state'),
                scene: attrOf(tag, 'data-scene'), plan: attrOf(tag, 'data-plan'), step: attrOf(tag, 'data-step'),
                tag: tag
              });
            }
          }
          return {
            id: stepId, tag: st.tag, seg: st.seg,
            pages: pages,
            names: ['step-name', 'step-intent', 'step-pages'].map(function (cls) {
              var m = st.seg.match(new RegExp('class="[^"]*\\b' + cls + '\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/(?:b|span|div)>'));
              return m ? strip(m[1]) : '';
            })
          };
        });
        s.steps = steps;
        s.pages = [];
        steps.forEach(function (st) { st.pages.forEach(function (pg) { s.pages.push(pg); allOcc.push(pg); allPageBlocks.push(pg); }); });
      });
      plansData.push({ plan: p.plan, tab: p.tab, on: p.on, panel: panel, sceneTabs: scTabs, scenes: scenes });
    });
    // 上游 1.1 步骤（可选）：| S1-1 | 步名 | … |
    var upSteps = {};
    var upProvided = false;
    if (upstream && fs.existsSync(upstream)) {
      upProvided = true;
      var um, upRe = /^\|\s*\**\s*(S\d+)-(\d+)\s*\**\s*\|\s*\**\s*([^|*]+)/gm;
      var upTxt = fs.readFileSync(upstream, 'utf8');
      while ((um = upRe.exec(upTxt))) {
        var sid = um[1];
        (upSteps[sid] = upSteps[sid] || []).push({ n: parseInt(um[2], 10), name: um[3].trim() });
      }
    }

    var s34 = [];
    if (planTabs.length < 2) s34.push('没有方案层：缺少带 data-plan 的 data-tab（至少两个）');
    var defTabs = planIds.filter(function (p) { return p.on; }).length;
    if (defTabs !== 1) s34.push('方案 tab 默认选中 ' + defTabs + ' 个（应恰好 1 个）');
    if (plansData.length < 2) s34.push('方案面板没有都找到（data-tab 与面板 id 必须成对）');
    var sceneSets = [];
    plansData.forEach(function (p) {
      if (!p.sceneTabs.length) s34.push('方案 ' + p.plan + ' 没有场景 tab（data-scene-tab）');
      var tabIds = p.sceneTabs.map(function (t) { return t.id; });
      var scIds = p.scenes.map(function (s) { return s.id; });
      if (tabIds.join(',') !== scIds.join(',')) s34.push('方案 ' + p.plan + ' 的场景 tab 与场景段不一致（tab：' + tabIds.join('/') + '；段：' + scIds.join('/') + '）');
      if (p.sceneTabs.filter(function (t) { return t.on; }).length !== 1) s34.push('方案 ' + p.plan + ' 的场景 tab 默认选中不是恰好 1 个');
      else if (p.sceneTabs[0] && !p.sceneTabs[0].on) s34.push('方案 ' + p.plan + ' 的默认场景不是第一个（应默认 S1）');
      sceneSets.push(tabIds.join(','));
      var onScenes = p.scenes.filter(function (s) { return /class="[^"]*\bon\b/.test(s.tag); });
      if (onScenes.length !== 1) s34.push('方案 ' + p.plan + ' 同时显示 ' + onScenes.length + ' 个场景（一次只能显示一个：场景是互斥面板，不是长页）');
      else if (p.scenes[0] && !/class="[^"]*\bon\b/.test(p.scenes[0].tag)) s34.push('方案 ' + p.plan + ' 的默认场景不是 S1');
      p.scenes.forEach(function (s) {
        if (!s.steps.length) { s34.push('场景 ' + s.id + ' 没有 step-hd（步骤头）'); return; }
        var seq = s.steps.map(function (st) { return st.id; });
        var expect = [];
        for (var i = 1; i <= s.steps.length; i++) expect.push(s.id + '-' + i);
        if (seq.join(',') !== expect.join(',')) s34.push('场景 ' + s.id + ' 的步骤号不连续：' + seq.join(' / ') + '（应为 ' + expect.join(' / ') + '）');
        var up = upSteps[s.id];
        // 局部化合并吸收声明：剥离 HTML 注释，且必须关联本场景 ID 或在场景节点上标 data-merged=（杜绝全文任意处写一次就全局免检）
        var htmlNoCmt = html.replace(/<!--[\s\S]*?-->/g, '');
        var hasMergeDecl = new RegExp(s.id + '[^\\n]{0,40}(合并吸收|精简为\\s*\\d+\\s*步)|data-merged="[^"]*' + s.id, 'i').test(htmlNoCmt)
          || new RegExp('data-scene="' + s.id + '"[^>]*data-merged=', 'i').test(htmlNoCmt);
        if (upProvided) {
          if (!up || !up.length) s34.push('1.1 里找不到场景 ' + s.id + ' 的步骤卡（| Sx-n | 步名 | … |）');
          else if (s.steps.length > up.length) {
            s34.push('场景 ' + s.id + ' 步骤数 ' + s.steps.length + ' > 1.1 的 ' + up.length + ' 步（不可凭空多拆步）');
          } else if (s.steps.length < up.length && !hasMergeDecl) {
            s34.push('场景 ' + s.id + ' 步骤数 ' + s.steps.length + ' ≠ 1.1 的 ' + up.length + ' 步（若为 1.3 合并吸收精简步骤，须显式写明「' + s.id + ' … 合并吸收」或挂 data-merged="' + s.id + '"）');
          } else if (s.steps.length === up.length) {
            s.steps.forEach(function (st, k) {
              var nm = st.names[0].replace(/^Step\s*\d+\s*[:：]?\s*/, '').replace(/[【】]/g, '').trim();
              if (up[k] && nm && up[k].name.indexOf(nm) < 0 && nm.indexOf(up[k].name) < 0) {
                s34.push('场景 ' + s.id + ' 第 ' + (k + 1) + ' 步步名「' + nm + '」与 1.1 的「' + up[k].name + '」不一致');
              }
            });
          }
        }
      });
    });
    if (sceneSets.length > 1 && sceneSets[0] !== sceneSets[1]) s34.push('两套方案的场景集合/顺序不一致：' + sceneSets.join(' vs '));
    // 页面必须在场景内（不许裸列）
    var totalPageBlocks = (html.match(/<div[^>]*class="page"/g) || []).length;
    if (allPageBlocks.length < totalPageBlocks) s34.push('有 ' + (totalPageBlocks - allPageBlocks.length) + ' 个页面块不在任何「场景 → 步骤」下（按编号裸列）');
    s34 = Array.from(new Set(s34));
    if (s34.length) {
      bad('EX-1.4-34', '四层结构不成立：' + s34.slice(0, 6).join('；') + (s34.length > 6 ? ' 等 ' + s34.length + ' 处' : '') + '（结构：方案 tab → 场景 tab → Step 步骤头 → 页面块；步数与步名必须对得上 1.1）');
    } else {
      ok('EX-1.4-34', '四层结构成立：' + plansData.length + ' 套方案 × ' + (plansData[0] ? plansData[0].scenes.length : 0) + ' 条场景，步骤连续' + (upProvided ? '且与 1.1 对齐' : '（未传 1.1，步名未对账）'));
    }

    // 35 步骤头与页面承接（EX-1.4-35）
    var s35 = [];
    var occSeen = {};
    plansData.forEach(function (p) {
      p.scenes.forEach(function (s) {
        s.steps.forEach(function (st) {
          var labels = ['步名', '意图', '关联界面'];
          st.names.forEach(function (v, i) { if (!v) s35.push('场景 ' + s.id + ' 的 ' + st.id + ' 步骤头缺「' + labels[i] + '」'); });
          var declared = (attrOf(st.tag, 'data-pages') || '').trim().split(/\s+/).filter(Boolean);
          var actual = st.pages.map(function (pg) { return pg.page; });
          if (!declared.length) s35.push(st.id + ' 没写 data-pages（这一步关联哪些页面）');
          else if (declared.join(',') !== actual.join(',')) s35.push(st.id + ' 的 data-pages（' + declared.join('/') + '）与下面页面（' + actual.join('/') + '）不一致');
          if (!st.pages.length) s35.push(st.id + ' 下面没有页面块');
          if (isProtoMode) {
            var pAct = (attrOf(st.tag, 'data-act-text') || '').replace(/^本步骤操作[：:]\s*/, '').trim();
            if (pAct.length < 8) s35.push('方案 ' + p.plan + ' 的 ' + st.id + ' 缺 data-act-text（或过短，要写清动作 + 对象）');
          } else {
            var actM = st.seg.match(/<div[^>]*class="[^"]*step-act[^"]*"[^>]*>([\s\S]*?)<\/div>/);
            if (!actM) s35.push('方案 ' + p.plan + ' 的 ' + st.id + ' 缺「本步骤操作」行（步骤头下一行，写这一页做了什么动作）');
            else {
              var actTag = actM[0].slice(0, actM[0].indexOf('>') + 1);
              if (attrOf(actTag, 'data-act') !== st.id) s35.push('方案 ' + p.plan + ' 的 ' + st.id + ' 的「本步骤操作」data-act 与步骤号不一致（复制别的步骤忘改）');
              var actTxt = strip(actM[1]).replace(/^本步骤操作[：:]\s*/, '').trim();
              if (actTxt.length < 8) s35.push('方案 ' + p.plan + ' 的 ' + st.id + ' 的「本步骤操作」为空或过短（要写清动作 + 对象）');
            }
          }
          st.pages.forEach(function (pg) {
            ['page', 'occ', 'scene', 'plan', 'step'].forEach(function (k) {
              if (!pg[k]) s35.push(st.id + ' 下的页面缺 data-' + k);
            });
            if (pg.scene && pg.scene !== s.id) s35.push(pg.occ + ' 的 data-scene 与所在场景 ' + s.id + ' 不一致');
            if (pg.plan && p.plan && pg.plan !== p.plan) s35.push(pg.occ + ' 的 data-plan 与所在方案 ' + p.plan + ' 不一致');
            if (pg.step && pg.step !== st.id) s35.push(pg.occ + ' 的 data-step 与所在步骤 ' + st.id + ' 不一致');
            if (pg.occ) {
              if (occSeen[pg.occ]) s35.push('实例编号重复：' + pg.occ);
              occSeen[pg.occ] = 1;
            }
          });
        });
        var first = s.steps[0], last = s.steps[s.steps.length - 1];
        var enter = attrOf(first.tag, 'data-enter');
        if (!enter) s35.push(s.id + ' 首步没写 data-enter（从哪一屏开始）');
        else if (first.pages[0] && enter !== first.pages[0].page) s35.push(s.id + ' 的 data-enter=' + enter + '，但首步第一块页面是 ' + first.pages[0].page + '（入口页必须提到首步）');
        var close = attrOf(last.tag, 'data-close');
        if (!close) s35.push(s.id + ' 末步没写 data-close（到哪一屏算完）');
        else if (!last.pages.some(function (pg) { return pg.page === close; })) s35.push(s.id + ' 的 data-close=' + close + ' 不在末步页面里');
        var cm = (isProtoMode ? s.seg : last.seg).match(/class="[^"]*scene-close[^"]*"[^>]*>([\s\S]*?)<\/div>/);
        if (!cm || strip(cm[1]).length < 8) s35.push(s.id + ' 末步缺 scene-close（写清办成了什么 / 记录在哪 / 交给谁）');
      });
    });
    var hasScroll2 = /scrollTo\s*\(|scrollIntoView\s*\(/.test(html);
    if (!hasScroll2) s35.push('缺切换定位脚本（scrollTo / scrollIntoView）：切方案或切场景会停在半空');
    if (!/data-scene-tab/.test(html)) s35.push('场景 tab 没有绑定 data-scene-tab');
    if (!/\.scene\s*\{[^}]*display\s*:\s*none/.test(html) || !/\.scene\.on\s*\{[^}]*display\s*:\s*block/.test(html)) {
      s35.push('场景没有做成互斥面板：CSS 必须 `.scene{display:none}` + `.scene.on{display:block}`，否则一个方案下会无限滚动');
    }
    if (!/(?:step-hd|step-pill)/.test(html.slice(html.indexOf('<script'))) || !/scene-tab/.test(html.slice(html.indexOf('<script')))) {
      s35.push('切换脚本没有处理场景：切方案要回到 S1 并滚到 Step1，切场景要换面板并定位到该场景首个步骤头');
    }
    s35 = Array.from(new Set(s35));
    if (s35.length) {
      bad('EX-1.4-35', '步骤-页面承接不成立：' + s35.slice(0, 6).join('；') + (s35.length > 6 ? ' 等 ' + s35.length + ' 处' : '') + '（步骤头三要素 + 本步骤操作、data-pages 与页块一致、首步入口、末步末态、实例号唯一）');
    } else {
      ok('EX-1.4-35', '步骤-页面承接成立：' + allOcc.length + ' 个页面实例，首步入口与末步末态齐');
    }

    // 40 相邻步骤整页重复必须写变化（治"重复屏看不出差别"，EX-1.4-40）
    var s40 = [];
    plansData.forEach(function (p) {
      p.scenes.forEach(function (sc) {
        var prevPages = null, prevId = '';
        sc.steps.forEach(function (st) {
          var cur = st.pages.map(function (pg) { return pg.page; });
          if (prevPages && cur.length && cur.length === prevPages.length) {
            var same = true;
            cur.forEach(function (x) { if (prevPages.indexOf(x) < 0) same = false; });
            if (same && !(attrOf(st.tag, 'data-delta') || '').trim()) {
              s40.push(sc.id + ' 的 ' + st.id + ' 与 ' + prevId + ' 页面完全相同（' + cur.join('/') + '），但没写 data-delta');
            }
          }
          prevPages = cur; prevId = st.id;
        });
      });
    });
    if (s40.length) bad('EX-1.4-40', '相邻步骤整页重复却没写变化：' + s40.slice(0, 5).join('；') + '（在该步 step-hd 写 data-delta="与上一屏相比变了哪一块"；或合并这两步、或删掉重复那一步）');
    else ok('EX-1.4-40', '相邻步骤无"未声明变化的整页重复"');

    // 36 重复副本一致（EX-1.4-36）
    var byPage = {};
    // 只在同一方案内比：两套方案对同一页可以是不同设计（方案差异），跨套比必然误伤
    allPageBlocks.forEach(function (pg) { if (pg.page) { var k = (pg.plan || 'A') + ':' + pg.page; (byPage[k] = byPage[k] || []).push(pg); } });
    var s36 = [];
    Object.keys(byPage).forEach(function (pid) {
      var list = byPage[pid];
      if (list.length < 2) return;
      var sigs = list.map(function (pg) {
        var titles = (pg.tag + pgSegment(pg)).match(/<b class="t">([^<]+)<\/b>/g) || [];
        return {
          occ: pg.occ,
          titles: titles.map(function (x) { return strip(x); }).sort().join('|'),
          views: ((pg.tag + pgSegment(pg)).match(/data-view="([^"]+)"/g) || []).map(function (x) { return x.replace(/[^A-Za-z0-9-]/g, ''); }).sort().join('|'),
          heroes: ((pg.tag + pgSegment(pg)).match(/data-hero/g) || []).length,
          ph: ((pg.tag + pgSegment(pg)).match(/data-ph="([^"]+)"/g) || []).map(function (x) { return x.replace(/[^A-Z]/g, ''); }).sort().join('|')
        };
      });
      var base = sigs[0];
      sigs.slice(1).forEach(function (sg) {
        ['titles', 'views', 'heroes', 'ph'].forEach(function (k) {
          if (sg[k] !== base[k]) s36.push(pid.replace(':', ' / ') + ' 的 ' + sg.occ + ' 与 ' + base.occ + ' 结构不一致（' + k + '）');
        });
      });
    });
    function pgSegment(pg) {
      var at = html.indexOf(pg.tag);
      if (at < 0) return '';
      var rest = html.slice(at + pg.tag.length);
      var next = rest.search(/<div[^>]*class="page(?:\s+[^"]*)?"|<div[^>]*class="step-hd"|<\/section>/);
      return rest.slice(0, next > 0 ? next : Math.min(rest.length, 24000));
    }
    s36 = Array.from(new Set(s36));
    if (s36.length) {
      bad('EX-1.4-36', '同一页的多个副本结构不一致：' + s36.slice(0, 5).join('；') + '（改母版重生成，不许只改一个副本）');
    } else {
      var dupN = Object.keys(byPage).filter(function (k) { return byPage[k].length > 1; }).length;
      ok('EX-1.4-36', '重复副本一致：' + dupN + ' 个页面有多次出现，命名区块/视图/主图/占位类型一致');
    }

    // 37 覆盖（EX-1.4-37）：页头资产数、页面清单、实际出现三者对账
    var s37 = [];
    var assetIds = [];
    allPageBlocks.forEach(function (pg) { if (pg.page && assetIds.indexOf(pg.page) < 0) assetIds.push(pg.page); });
    var declaredN = (html.match(/本次需求一共\s*(\d+)\s*个页面/) || [, ''])[1];
    if (!declaredN) s37.push('页头缺「本次需求一共 N 个页面」声明');
    else if (parseInt(declaredN, 10) !== assetIds.length) s37.push('页头声明 ' + declaredN + ' 个页面，实际出现 ' + assetIds.length + ' 个页面资产（按资产算，不按块算）');
    assetIds.forEach(function (pid) {
      if (!/^P\d+$/.test(pid)) s37.push('页面编号不合规：' + pid);
    });
    var listStart = html.search(/页面清单/);
    var listEnd = html.search(/方案一和方案二的设计对比|## 方案对比|草图思路发散/);
    var listSeg = (listStart >= 0 && listEnd > listStart) ? html.slice(listStart, listEnd) : '';
    if (listSeg) {
      assetIds.forEach(function (pid) {
        var nm = '';
        allPageBlocks.some(function (pg) { if (pg.page === pid) { var m = pgSegment(pg).match(/<h3>([^<]+)<\/h3>/); nm = m ? m[1].trim() : ''; return !!nm; } });
        if (nm && listSeg.indexOf(nm) < 0) s37.push('页面清单里找不到 ' + pid + '「' + nm + '」');
      });
    }
    var listed = (listSeg.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || []).filter(function (r) { return /P\d+/.test(r); }).length;
    if (listed && listed < assetIds.length) s37.push('页面清单只有 ' + listed + ' 行带编号，少于实际 ' + assetIds.length + ' 个页面');
    s37 = Array.from(new Set(s37));
    if (s37.length) {
      bad('EX-1.4-37', '页面覆盖对不上：' + s37.slice(0, 6).join('；') + '（清单、页头资产数、剧本里实际出现的页面必须三者一致）');
    } else {
      ok('EX-1.4-37', '页面覆盖一致：' + assetIds.length + ' 个页面资产均在清单内且至少出现 1 次');
    }

    // 38 两套剧本对齐（EX-1.4-38 · 2026-12-03 适配 1.3 v3.0：允许因「合并吸收/精简步骤」产生步数分岔）
    var s38 = [];
    var hasMergeDecl38 = /(合并吸收|精简为\s*\d+\s*步|data-merged=)/.test(html);
    if (plansData.length >= 2) {
      var a = plansData[0], b = plansData[1];
      a.scenes.forEach(function (sa) {
        var sb = b.scenes.filter(function (x) { return x.id === sa.id; })[0];
        if (!sb) { s38.push('方案二缺场景 ' + sa.id); return; }
        var na = sa.steps.map(function (x) { return x.names[0]; }).join('|');
        var nb = sb.steps.map(function (x) { return x.names[0]; }).join('|');
        if (na !== nb && !hasMergeDecl38) s38.push(sa.id + ' 两套步骤/步名不一致（若因 1.3 合并吸收分岔，须注明「合并吸收」或「精简为 N 步」）');
        if (!sb.pages.length) s38.push(sa.id + ' 在方案二里一个页面都没画');
      });
    }
    s38 = Array.from(new Set(s38));
    if (s38.length) {
      bad('EX-1.4-38', '两套剧本对不齐：' + s38.slice(0, 5).join('；') + '（同一场景须两套覆盖且均有页面；步数差异仅在显式声明合并吸收时放行）');
    } else {
      ok('EX-1.4-38', '两套剧本对齐：场景完整覆盖，方案二各场景均有页面' + (hasMergeDecl38 ? '（已声明步骤合并吸收分岔）' : '，步骤/步名一致'));
    }

    // 39 监控 / 概览页的可视化布局（EX-1.4-39）：交由 viz-split-audit 做契约审计，不再只数字符串
    //   旧实现只数 data-viz=" 个数，导致「加一条全宽横条 + 造三个数」即可骗过机检；
    //   现按 1.4 §43 自含口径逐块验 q / kind / w / src、块间问题互异、关系声明、数据非换皮；
    //   full 只放行核心主图（topo/sankey/mx/scatter），普通件单块 full 判违规；等高对齐人检。
    var vizSplit = require('./viz-split-audit').audit(html);
    vizSplit.errors.forEach(function (e) { bad('EX-1.4-39', e); });
    if (!vizSplit.errors.length) {
      ok('EX-1.4-39', '监控 / 概览页可视化布局合规：' + vizSplit.pages.length + ' 页均满足块数 / 问题互异 / 载体 / 宽度角色 / 关系 / 真源锚点契约');
    }
    vizSplit.warnings.forEach(function (w) { wr('EX-1.4-39', w); });

  }

  if (stage === '4.1') {
    const html = readOrDie(file, 'node tools/gate.js ex 4.1 <草图或页面清单.html>');
    const scanArg = process.argv[5];
    head('EX-4.1 页面清单与装配（历史兼容模式 · 硬验收已收口至 gate-sp.sh）');
    wr('EX-4.1', '2026-11-27 效率瘦身：4.1 已收敛为轻量化装配台账，所有硬验收已合入 gate-sp.sh，本入口仅作历史兼容保留');
    // EX-4.1-01 覆盖率：动作覆盖表
    const rows = html.match(/<tr>[\s\S]*?<\/tr>/g) || [];
    const coverRows = rows.filter((r) => {
      const cells = (r.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(strip);
      return cells.length >= 4 && /(安装|升级|卸载|解绑|批量|配置|导入|导出|标签|新增|编辑|删除|查看|合并|拆分|指派|处置|停用|启用)/.test(cells[1] || '');
    });
    if (!coverRows.length) {
      bad('EX-4.1-01', '未识别到「业务对象 × 动作/状态」覆盖表：定稿页面清单前必须逐项认领页面落点');
    } else {
      const noPage = [];
      const noMark = [];
      coverRows.forEach((r) => {
        const cells = (r.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(strip);
        const act = (cells[1] || '').slice(0, 10);
        if (!(cells[2] || '').trim()) noPage.push(act);
        if (!/(是|否|本期不做)/.test(cells[3] || '')) noMark.push(act);
      });
      if (noPage.length) bad('EX-4.1-01', '这些动作没有页面落点：' + noPage.join('、'));
      else ok('EX-4.1-01', '动作覆盖表 ' + coverRows.length + ' 项，均有页面落点');
      if (noMark.length) wr('EX-4.1-01', '这些动作未标"本期是否做"：' + noMark.join('、'));
      const noDo = coverRows.filter((r) => /<td[^>]*>[^<]*本期不做/.test(r) || /未做|不做/.test(strip(r))).length;
      if (noDo) wr('EX-4.1-01', '有 ' + noDo + ' 项标了"本期不做"，交付时须口头点一次，不许埋在表里');
    }
    // EX-4.1-02 继承对账：页面清单齐（页面 / 名称 / 形态 / 职责）
    const pageRows = rows.filter((r) => /^\s*<tr[^>]*>\s*<td[^>]*>\s*P\d+\s*<\/td>/.test(r));
    const uniq = new Set();
    pageRows.forEach((r) => {
      const cells = (r.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(strip);
      const id = cells[0];
      if (uniq.has(id)) return;
      uniq.add(id);
      if (cells.length < 4 || !cells[2] || !cells[3]) wr('EX-4.1-02', '页面 ' + id + ' 缺"形态"或"职责"，无法与草图对账');
    });
    if (uniq.size) ok('EX-4.1-02', '页面清单 ' + uniq.size + ' 页，字段可对账');
    else bad('EX-4.1-02', '未找到页面清单');

    // EX-4.1-03 功能域继承：草图的 IA 树 ↔ 页面清单的「所属功能域」列
    var doms = [];
    var dmRe = /[├└]─\s*([^\s·<]+)\s*·/g;
    var dm;
    while ((dm = dmRe.exec(html))) doms.push(dm[1].trim());
    var pageDom = [];
    var prRe = /<tr><td>P\d+<\/td><td><b>[^<]+<\/b><\/td><td>([^<]+)<\/td>/g;
    var pm;
    while ((pm = prRe.exec(html))) pageDom.push(pm[1].trim());
    if (!doms.length) {
      if (/功能域/.test(html)) wr('EX-4.1-03', '未识别到 IA 树（形如「├─ 体验观测 · Observation」），无法核对功能域继承');
      else wr('EX-4.1-03', '未见功能域：1.4 的 IA 未带下来，说明书第 7 节会失去章节骨架');
    } else if (pageDom.length) {
      var orphan = pageDom.filter(function (d) { return doms.indexOf(d) < 0; });
      if (orphan.length) bad('EX-4.1-03', '页面清单里的功能域在 IA 树中不存在：' + orphan.join('、'));
      else ok('EX-4.1-03', '功能域继承一致 ' + doms.length + ' 个：' + doms.join(' / '));
    } else {
      var missDom = doms.filter(function (d) { return html.indexOf(d) < 0; });
      if (missDom.length) bad('EX-4.1-03', '页面清单缺这些功能域：' + missDom.join('、'));
      else ok('EX-4.1-03', '功能域已继承 ' + doms.length + ' 个（清单未带列，按关键字核对）');
    }
    wr('EX-4.1-02', '人检：页面数 / 主结构 / 进入关系 / 突破点落点与 1.4 选定草图逐项对，结构差异 >30% 回 1.4（内部回退，不新增停顿）');

    // EX-4.1-05 逐页决策域扫读表（第三参数传扫读表；未传只告警）
    if (!scanArg || !fs.existsSync(scanArg)) {
      wr('EX-4.1-05', '未传逐页决策域扫读表，无法核对每页必查域是否扫全（用法：bash tools/gate-ex.sh 4.1 <草图.html> _output/<业务名>/04-扫读-<业务名>.md）');
    } else {
      const scan = fs.readFileSync(scanArg, 'utf8');
      const pageRows = [];
      scan.split(/\r?\n/).forEach((ln) => {
        if (!/^\s*\|/.test(ln)) return;
        const raw = ln.split('|');
        const cells = raw.slice(1, raw.length - 1).map((x) => x.trim());
        if (!cells.length || /^:?-{2,}/.test(cells[0] || '')) return;
        const pidm = (cells[0] || '').match(/Page-\d+/);
        if (!pidm) return;
        pageRows.push({ pid: pidm[0], cells: cells });
      });
      if (!pageRows.length) {
        bad('EX-4.1-05', '扫读表里没有 Page-xx 行：逐页决策域扫读未做（表头须为 页面 / 内容要素 / 必查域 / 取值 / 命中 / 落地 / 落点）');
      } else {
        const noDom = [], noExp = [];
        pageRows.forEach((r) => {
          if (!/D-?\d\d/.test(r.cells[2] || '')) noDom.push(r.pid);
          if (!/D\d\d-EP\d+/.test(r.cells[4] || '') && !/业务独立推导/.test(r.cells[4] || '')) noExp.push(r.pid);
        });
        if (noDom.length) bad('EX-4.1-05', '这些页没有「必查域」：' + noDom.join('、') + '（先按桥协议 Step 2.5 扫内容要素，再定必查域）');
        if (noExp.length) bad('EX-4.1-05', '这些页没有命中编号：' + noExp.join('、') + '（命中列须写 D0x-EPxx + 档位，或「业务独立推导（含场景号）」）');
        if (uniq.size && pageRows.length < uniq.size) bad('EX-4.1-05', '扫读表只覆盖 ' + pageRows.length + ' 页，页面清单有 ' + uniq.size + ' 页');
        if (!noDom.length && !noExp.length && (!uniq.size || pageRows.length >= uniq.size)) ok('EX-4.1-05', '逐页决策域扫读 ' + pageRows.length + ' 页，页页有必查域与命中编号');
      }
    }
    return finish('EX-4.1');
  }

  if (['1.1', '1.2', '1.3', '1.4'].indexOf(stage) === -1) {
    console.log('不支持的环节：' + stage + '（可用 1.1 / 1.2 / 1.3 / 1.4 / 4.1；EX-HO、EX-BC、EX-6.0 为静默自检或人检项）');
    process.exit(2);
  }
  return finish('EX-' + stage);
}

/* ============================ SP ============================ */
function runSP() {
  const specPath = process.argv[3];
  const html = readOrDie(specPath, 'node tools/gate.js sp <design-spec-x.html>');
  console.log('============================================================');
  console.log(' 织雨 · 说明书整体准出门禁 SP（口径见 准出门禁总表.md）');
  console.log(' 目标文件: ' + specPath);
  console.log('============================================================');
  const noSketch = html.replace(/<details class="sketch-fold">[\s\S]*?<\/details>/g, '');

  /* SP-S */
  head('SP-S 结构与规模');
  const parts = (html.match(/<h2[^>]*class="part"/g) || []).length;
  if (parts === 2) {
    const hasTabs = /class="doc-tabs"/.test(html);
    const p2Default = /<section[^>]*id="pane-part2"[^>]*class="tab-pane on"|<section[^>]*class="tab-pane on"[^>]*id="pane-part2"/.test(html);
    if (!hasTabs || !p2Default) bad('SP-S-01', '缺少 Part1 / Part2 双 Tab，或默认未选中 Part2（应为 .doc-tabs + 段落 section#pane-part2 带 class on）');
    else ok('SP-S-01', '两段式 Part1 / Part2 · 双 Tab 默认选中 Part2');
  } else bad('SP-S-01', 'part 标题 ' + parts + ' 个，应为 2（或旧五章）');
  // 门禁结论与确认话术只在对话里给，不进交付文档
  if (/class="checkpoint"|<h3[^>]*>\s*8\.\s*设计说明书准出门禁检视/.test(html)) {
    bad('SP-S-01', '说明书内仍有第 8 节门禁检视 / 末尾 checkpoint 浮层——这两块只在对话里说，不进交付文档');
  }
  const scenes = [];
  let m;
  const sRe = /<td><b>(S\d+)\.\s*([^<]+)<\/b><\/td>/g;
  while ((m = sRe.exec(html))) scenes.push({ id: m[1], name: strip(m[2]) });
  if (scenes.length < 1 || scenes.length > 5) bad('SP-S-03', '主场景 ' + scenes.length + ' 条，应为 1~5 条（1 条合法）');
  else ok('SP-S-03', '主场景 ' + scenes.length + ' 条');
  const badName = scenes.filter((s) => STAGE_WORDS.test(s.name));
  if (badName.length) bad('SP-S-03', '场景名含阶段词：' + badName.map((s) => s.name).join('、'));
  const roleCards = (html.match(/class="role-card/g) || []).length;
  if (roleCards >= 1 && roleCards <= 2) ok('SP-S-04', '角色卡片 ' + roleCards + ' 张（1~2 张合法）');
  else bad('SP-S-04', '角色卡片 ' + roleCards + ' 张，应为 1~2 张（1 张主角色合法，≤2 张）');
  // 页面清单只认第 5 节，避免把交互逻辑表里的 P1/P2 行误计
  const sec5only = (html.split(/<h3[^>]*>\s*5\./)[1] || '').split(/<h2[^>]*class="part"/)[0];
  const pIds = new Set();
  (sec5only.match(/<tr>[\s\S]*?<\/tr>/g) || []).forEach((r) => {
    const x = r.match(/<td>(P\d+)<\/td>/);
    if (x) pIds.add(x[1]);
  });
  const pageH5 = (html.match(/<h5[^>]*>\s*Page-\d+/g) || []).length;
  const pageH4old = (html.match(/<h4[^>]*>\s*7\.\d+\s+Page-\d+/g) || []).length;
  const pageCnt = pageH5 || pageH4old;
  if (pIds.size >= 1 && pageCnt >= 1 && pIds.size === pageCnt) ok('SP-S-02', '页面清单 ' + pIds.size + ' 页 = 分页面小节 ' + pageCnt + ' 个');
  else bad('SP-S-02', '页面清单 ' + pIds.size + ' 页 ≠ 第 7 节页面小节 ' + pageCnt + ' 个（页面小节写成 <h5 id="page-0x">Page-0x …</h5>）');
  wr('SP-S-05', '人检内容预算：目标 ≤5 / 每页映射 ≤8 行 / 无废列');
  // SP-S-06 IA 单一来源：5.1 页面清单必须带「所属菜单」（兼容旧稿「所属功能域」）列，有草图时核对页面承接
  if (!/(所属菜单|所属功能域)/.test(sec5only)) bad('SP-S-06', '5.1 页面清单缺「所属菜单」（或「所属功能域」）列：IA 唯一来源是 1.4 草图，缺此列会让菜单层级在说明书断链');
  else ok('SP-S-06', '页面清单带「所属菜单 / 所属功能域」列（继承 1.4 的 IA）');

  // SP-S-07 第 7 节按菜单/功能域分组：<h4 class="domain">7.x 菜单名</h4>（未分组直接 FAIL）
  const domHeads = [];
  const domRe = /<h4[^>]*class="[^"]*domain[^"]*"[^>]*>\s*7\.\d+\s*([^<]+)/g;
  let dmh;
  while ((dmh = domRe.exec(html))) domHeads.push(dmh[1].trim());
  if (!domHeads.length) {
    bad('SP-S-07', '第 7 节未按菜单/功能域分组（须使用 <h4 class="domain">7.x 菜单名</h4> + 组内 <h5>Page-0x</h5>，禁止按编号平铺）');
  } else {
    const d5 = new Set();
    let domColIdx = 1;
    const thRows = sec5only.match(/<tr[\s\S]*?<\/tr>/g) || [];
    for (const tr of thRows) {
      if (/<th/.test(tr)) {
        const ths = (tr.match(/<th[^>]*>([\s\S]*?)<\/th>/g) || []).map((c) => strip(c));
        const idx = ths.findIndex((t) => /所属菜单|所属功能域/.test(t));
        if (idx >= 0) { domColIdx = idx; break; }
      }
    }
    thRows.forEach((r) => {
      const cells = (r.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || []).map((c) => strip(c));
      if (/^P\d+$/.test((cells[0] || '').trim()) && cells[domColIdx]) d5.add(cells[domColIdx].trim());
    });
    const domPools = [...d5];
    const domOnly = domHeads.filter((d) => !/规则|契约|状态机|口径|数据集|验收|边界/.test(d));
    const matchDom = (d) => domPools.some((x) => d.indexOf(x) >= 0 || x.indexOf(d) >= 0);
    const orphan = domPools.length ? domOnly.filter((d) => !matchDom(d)) : [];
    const missing = domPools.length ? domPools.filter((x) => !domOnly.some((d) => d.indexOf(x) >= 0 || x.indexOf(d) >= 0)) : [];
    if (orphan.length) bad('SP-S-07', '第 7 节分组名在 5.1「所属菜单/功能域」里找不到：' + orphan.join('、'));
    else if (missing.length) bad('SP-S-07', '这些菜单/功能域在 5.1 里有、第 7 节没有对应分组：' + missing.join('、'));
    else ok('SP-S-07', '第 7 节按菜单/功能域分组 ' + domHeads.length + ' 组：' + domHeads.join(' / '));
  }

  /* 解析说明书「方案来源」（剥离 <b> 等内联标签后再匹配；优先匹配“选定 方案一/二”，防止“对比方案二后选定方案一”误判） */
  const plainHtmlForPlan = strip(html);
  const planSrcM = plainHtmlForPlan.match(/方案来源[：:][^。\n]{0,60}/);
  let selectedPlan = '';
  if (planSrcM) {
    const s = planSrcM[0];
    const explicit = s.match(/选定\s*(方案一|方案二)/);
    if (explicit) selectedPlan = explicit[1];
    else {
      const i1 = s.indexOf('方案一'), i2 = s.indexOf('方案二');
      if (i1 >= 0 && (i2 < 0 || i1 < i2)) selectedPlan = '方案一';
      else if (i2 >= 0) selectedPlan = '方案二';
    }
  }
  const selectedCode = selectedPlan === '方案二' ? 'B' : (selectedPlan === '方案一' ? 'A' : '');

  /* SP-A */
  head('SP-A 资产真实性');
  wr('SP-A-01~06', '组件 / 模板 / 色值 / 按钮 / 引用 / 经验落点 六项由 design-spec-selfcheck.sh 机检，见文末汇总');

  /* SP-W */
  head('SP-W 线框与可视化');
  // 剔除 HTML 标签与 BEM 类名（如 wf-kpi-item__label）后再查 `__` 占位，避免误杀 V-23 标准类名
  const plainForPlaceholder = strip(noSketch.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, ''));
  if (/(?:^|[^\w-])__(?:[^\w-]|$)/.test(plainForPlaceholder)) {
    const n = (plainForPlaceholder.match(/(?:^|[^\w-])__(?:[^\w-]|$)/g) || []).length;
    bad('SP-W-04', '线框区仍有 ' + n + ' 处 `__` 占位（草图区免检）');
  } else ok('SP-W-04', '线框区无占位符');

  // SP-W-06 占位已展开：线框区不得残留草图占位形态；列表页能力位必须落成真实控件
  const noStyle = noSketch.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
  const phPat = /class="(?:[^"]*\s)?(?:ph|cap|same)(?:\s[^"]*)?"|data-ph="|到线框再补|线框再补|待线框|本页不展开|此处占位|占位待补/g;
  let phHit = null, phCount = 0;
  while ((phHit = phPat.exec(noStyle)) !== null) phCount++;
  if (phCount) bad('SP-W-06', '线框区残留草图占位形态 ' + phCount + ' 处（如「' + (noStyle.match(phPat) || [''])[0] + '」）：按 1.4 占位清单展开成真实控件 / 登记沿用 / 进实现边界');
  const capLack = [];
  noStyle.split(/<h5[^>]*id="page-/).slice(1).forEach((s) => {
    const body = s.split(/<h5[^>]*id="page-/)[0];
    const idM = body.match(/(Page-\d+)/);
    const pid = idM ? idM[1] : '某页';
    const i = body.indexOf('<div class="wf-container"');
    const j = body.indexOf('<div class="wf-annotation"', i);
    const wf = i >= 0 ? body.slice(i, j > i ? j : undefined) : '';
    if (!wf) { capLack.push(pid + '（未找到线框容器）'); return; }
    if (/page-(table|dashboard|list)/.test(body)) {
      const miss = [];
      // 筛选能力可按控件结构判定：不要求界面文案出现「筛选」字样（否则会逼人把说明文字塞进 UI）
      if (!/(筛选|时间范围|日期范围|时间窗|wf-datefilter|wf-prosearch|wf-select)/.test(wf)) miss.push('筛选/时间范围');
      if (!/(排序|↑|↓)/.test(wf)) miss.push('排序');
      if (!/(分页|共\s*\d+\s*条|第\s*\d+\s*\/\s*\d+\s*页|每页)/.test(wf)) miss.push('分页');
      if (miss.length) capLack.push(pid + '（缺 ' + miss.join(' / ') + '）');
    }
    if (/page-form-/.test(body) && wf.indexOf('wf-btn-primary') < 0) capLack.push(pid + '（表单页线框缺主操作按钮）');
  });
  if (capLack.length) bad('SP-W-06', '线框能力位不全：' + capLack.join('；') + '（草图上的能力位在线框里找不到 = 这条能力被交付丢了）');
  const italic = (noStyle.match(/font-style\s*:\s*italic/g) || []).length;
  if (italic) bad('SP-W-06', '线框区出现 ' + italic + ' 处斜体：草图的占位语汇（灰底 + 12px 斜体）不得复刻进线框，须按组件规范与 Token 重新设计（5.0 铁律 24）');
  if (!phCount && !capLack.length) ok('SP-W-06', '占位已展开：线框无草图占位残留，列表/概览页筛选·排序·分页齐，表单页有主操作');

  // 5.2 草图折叠区：存在即须声明"仅存档、实现以第 7 节为准"（5.2 亦支持轻量化链接引用，不强制内嵌）
  const fold = html.match(/<details[^>]*class="[^"]*sketch-fold[^"]*"[\s\S]*?<\/details>/);
  if (fold && !/存档|以第\s*7\s*节|以第7节|不得作为实现依据/.test(fold[0].slice(0, 800))) {
    wr('SP-W-06', '5.2 草图折叠区未声明"仅存档、实现以第 7 节为准"：按 5.0 铁律 15.1 补 data-purpose="archive" + 摘要「📦 存档：…」+ 区内首行声明');
  }

  /* SP-W-07 占位能力逐条落地（跨文件：按选定方案过滤草图 ph-ledger ↔ 说明书映射清单） */
  const sketchArg = process.argv[4];
  if (!sketchArg || !fs.existsSync(sketchArg)) {
    wr('SP-W-07', '未传草图路径，无法核对占位能力是否逐条落地（用法：bash tools/gate-sp.sh <spec> <草图>）');
  } else {
    const sk = fs.readFileSync(sketchArg, 'utf8');
    const led = (sk.match(/<table[^>]*class="[^"]*ph-ledger[^"]*"[\s\S]*?<\/table>/) || [''])[0];
    if (!led) bad('SP-W-07', '草图里没有 ph-ledger 占位清单，无法核对能力是否逐条落地（先跑 gate-ex.sh 1.4）');
    else {
      const caps = [];
      (led.match(/<tr>[\s\S]*?<\/tr>/g) || []).forEach((r) => {
        const cells = (r.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g) || []).map(strip);
        if (cells.length < 8 || !/^CAP\b/i.test(cells[3] || '')) return;
        // 按选定方案过滤：仅校验选定方案的 CAP 行，跳过未选方案
        if (selectedPlan) {
          const rowPlan = (cells[1] || '').trim();
          const rowId = (cells[0] || '').trim();
          if ((rowPlan === '方案一' || rowPlan === '方案二') && rowPlan !== selectedPlan) return;
          if (/^PH-[AB]-/i.test(rowId) && !new RegExp('^PH-' + selectedCode + '-', 'i').test(rowId)) return;
        }
        const m = (cells[2] || '').match(/(?:Page-)?(\d+)/);
        if (!m) return;
        const items = (cells[6] || '').split('/').map((x) => x.trim()).filter((x) => x.length >= 2);
        if (!items.length) return;
        caps.push({ pid: 'Page-' + ('0' + m[1]).slice(-2), items: items });
      });
      const missItems = [];
      caps.forEach((c) => {
        const num = c.pid.replace('Page-', '');
        const at = noStyle.search(new RegExp('<h5[^>]*id="page-0*' + num + '"'));
        if (at < 0) { missItems.push(c.pid + '（第 7 节找不到该页小节）'); return; }
        const rest = noStyle.slice(at);
        const nxtH5 = rest.indexOf('<h5', 1);
        const nxtSec = rest.search(/<h[23][^>]*>[^<]*(?:编码契约|交互逻辑与状态机)/);
        const cutAt = (nxtH5 > 0 && nxtSec > 0) ? Math.min(nxtH5, nxtSec) : (nxtH5 > 0 ? nxtH5 : (nxtSec > 0 ? nxtSec : rest.length));
        const body = rest.slice(0, cutAt);
        let scope = body;
        const tStart = body.search(/映射清单/);
        if (tStart >= 0) {
          const tbl = body.slice(tStart).match(/<table[\s\S]*?<\/table>/);
          if (tbl) scope = tbl[0];
        }
        const wfIdx = body.indexOf('<div class="wf-container"');
        const wfEnd = body.indexOf('<div class="wf-annotation"', wfIdx);
        const wfArea = wfIdx >= 0 ? body.slice(wfIdx, wfEnd > wfIdx ? wfEnd : undefined) : '';
        const lack = c.items.filter((it) => scope.indexOf(it) < 0);
        if (lack.length) missItems.push(c.pid + ' 映射清单缺「' + lack.join(' / ') + '」');
        if (wfIdx < 0 || strip(wfArea).length < 15) missItems.push(c.pid + ' 线框区为空或未承载 CAP 能力');
      });
      const planTag = selectedPlan ? '（已按选定「' + selectedPlan + '」过滤）' : '';
      if (missItems.length) bad('SP-W-07', '草图占位里的能力没有逐条落到线框映射清单' + planTag + '：' + missItems.join('；') + '（每条 CAP 的每个能力项都要在「界面区域 / 业务能力项」里占一行）');
      else ok('SP-W-07', '占位能力逐条落地' + planTag + '：' + caps.length + ' 组 CAP 能力清单均已在对应页映射清单中出现');
    }
  }

  /* SP-W-06⑥ DX 高保真区落点（跨文件：按选定方案过滤草图 data-dx ↔ 说明书线框 data-dx）
     机检只验「有没有落点 / 有没有留占位」；结构 / 编码 / 位次是否真的一致由人检 */
  if (sketchArg && fs.existsSync(sketchArg)) {
    const skDx = fs.readFileSync(sketchArg, 'utf8');
    const dxIdsOf = (h) => [...new Set((h.match(/data-dx="([^"]+)"/g) || [])
      .map((s) => s.replace(/^data-dx="/, '').replace(/"$/, '').split('@')[0].trim()).filter(Boolean))];
    let srcDx = dxIdsOf(skDx);
    if (selectedCode && srcDx.some((id) => /^DX-[AB]-/i.test(id))) {
      srcDx = srcDx.filter((id) => !/^DX-[AB]-/i.test(id) || new RegExp('^DX-' + selectedCode + '-', 'i').test(id));
    }
    const outDx = dxIdsOf(noStyle);
    if (srcDx.length) {
      const planTag = selectedPlan ? '（已按选定「' + selectedPlan + '」过滤）' : '';
      const miss = srcDx.filter((id) => outDx.indexOf(id) < 0);
      if (miss.length) {
        bad('SP-W-06', 'DX 高保真区没落点' + planTag + '：草图 ' + miss.join('、') + ' 在说明书线框里找不到 data-dx（DX 区须带 data-dx 并保留结构 / 编码 / 位次；SP-W-06⑥）');
      }
      const extra = outDx.filter((id) => srcDx.indexOf(id) < 0);
      if (extra.length) {
        wr('SP-W-06', '说明书出现草图没有的 data-dx：' + extra.join('、') + '（编号须沿用 1.4 dx-ledger，不许新造）');
      }
      const phDx = [];
      const hiddenOrEmptyDx = [];
      const dxTagRe = /<([a-zA-Z][\w-]*)([^>]*\bdata-dx="([^"]+)"[^>]*)>/g;
      let dmDx;
      while ((dmDx = dxTagRe.exec(noStyle)) !== null) {
        const tag = dmDx[0], attrs = dmDx[2], id = dmDx[3].split('@')[0];
        if (/data-ph="/.test(tag)) phDx.push(id);
        if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attrs)) hiddenOrEmptyDx.push(id + '(隐藏)');
        else {
          const closePos = noStyle.indexOf('</' + dmDx[1] + '>', dmDx.index + tag.length);
          const innerSlice = closePos > 0 ? noStyle.slice(dmDx.index + tag.length, Math.min(closePos, dmDx.index + tag.length + 400)) : '';
          if (closePos > 0 && !/<(svg|canvas|table|input|button|select)\b/i.test(innerSlice) && strip(innerSlice).length < 6) {
            hiddenOrEmptyDx.push(id + '(空壳)');
          }
        }
      }
      if (phDx.length) {
        bad('SP-W-06', 'DX 高保真区仍是占位：' + [...new Set(phDx)].join('、') + '（DX 区必须展开成真实控件 / 图表，不许留 data-ph）');
      }
      if (hiddenOrEmptyDx.length) {
        bad('SP-W-06', 'DX 高保真区疑似隐藏或空壳欺骗：' + [...new Set(hiddenOrEmptyDx)].join('、') + '（禁止用 display:none 或空标签骗过 data-dx 对账）');
      }
      if (!miss.length && !phDx.length && !hiddenOrEmptyDx.length) {
        ok('SP-W-06', 'DX 高保真区已落点' + planTag + '：' + srcDx.length + ' 个 data-dx 全部在线框内真实承载，无占位/空壳残留');
      }
    }
  }

  /* SP-W-08 控件形态未照抄草图：时间筛选必须是复合日期筛选器 / 复合搜索框；表单分区标题不许用序号 */
  const wf08 = [];
  noStyle.split(/<h5[^>]*id="page-/).slice(1).forEach((s) => {
    const body = s.split(/<h5[^>]*id="page-/)[0];
    const idM = body.match(/(Page-\d+)/);
    const pid = idM ? idM[1] : '某页';
    const i = body.indexOf('<div class="wf-container"');
    const j = body.indexOf('<div class="wf-annotation"', i);
    const wf = i >= 0 ? body.slice(i, j > i ? j : undefined) : '';
    if (!wf) return;
    // 抓「用一排时间快捷项分段按钮冒充时间筛选」这一具体形态；不再按文本关键词判，避免把说明文字算成控件
    if (/wf-seg[\s\S]{0,700}?(今日|今天)[\s\S]{0,300}?(昨日|昨天|近\s*[0-9]+\s*天|近\s*[0-9]+\s*个月)/.test(wf)) {
      wf08.push(pid + ' 用一排时间快捷项的分段按钮当时间筛选：应换 comp-date-picker 复合日期筛选器（左快捷区 88px + 右日期区 340px 共享外边框、高 32px、最小宽 428px）');
    }
    if (/[①②③④⑤⑥⑦⑧⑨]/.test(wf)) {
      wf08.push(pid + ' 线框里出现 ①②③ 序号：区块 / 表单分区标题须用 design-form §5.4 蓝色竖条标题（wf-form-title），不许用序号充当分组');
    }
  });
  if (wf08.length) bad('SP-W-08', '控件形态仍照抄草图：' + wf08.join('；'));
  else ok('SP-W-08', '控件形态合规：时间筛选为复合日期筛选器 / 复合搜索框，分区标题无序号');

  /* SP-W-09 多视图页面：页内 Tab / 分段切换的每个面板都要有线框内容（不许只画默认面板） */
  const tabLack = [];
  noStyle.split(/<h5[^>]*id="page-/).slice(1).forEach((s) => {
    const body = s.split(/<h5[^>]*id="page-/)[0];
    const idM = body.match(/(Page-\d+)/);
    const pid = idM ? idM[1] : '某页';
    const i = body.indexOf('<div class="wf-container"');
    const j = body.indexOf('<div class="wf-annotation"', i);
    const wf = i >= 0 ? body.slice(i, j > i ? j : undefined) : '';
    if (!wf) return;
    const tabsBlock = (wf.match(/<div class="[^"]*wf-tabs[^"]*"[^>]*>[\s\S]*?<\/div>/) || [''])[0];
    if (!tabsBlock) return;
    const tabNames = (tabsBlock.match(/<(?:span|button|a|li)[^>]*>([^<]*)<\/(?:span|button|a|li)>/g) || []).map((x) => x.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
    // 修复双算计数 Bug：按独立标签节点统计，同一元素同时含 wf-pane-label 与 data-wf-pane= 只计 1 次
    const paneMatches = [...wf.matchAll(/<([a-zA-Z][\w-]*)[^>]*(?:class="[^"]*wf-pane-label[^"]*"|data-wf-pane="[^"]*")[^>]*>/g)];
    const paneCount = paneMatches.length;
    if (paneCount < tabNames.length) {
      tabLack.push(pid + '：' + tabNames.length + ' 个页内 Tab（' + tabNames.join(' / ') + '），线框只画了 ' + paneCount + ' 个面板内容');
    } else {
      // 每个面板标签之后必须有实质线框块 + 账实相符防缩水机检（2026-11-27 加固：禁止标题写（4）却只画 1~2 行凑数）
      const segs = paneMatches.map((m, idx) => wf.slice(m.index, idx + 1 < paneMatches.length ? paneMatches[idx + 1].index : wf.length));
      segs.forEach((seg, k) => {
        const text = seg.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
        const blocks = (seg.match(/<(div|table|tr|ul|svg)/g) || []).length;
        const nm = tabNames[k] || ('第 ' + (k + 1) + ' 个');
        if (text.length < 12) tabLack.push(pid + ' 面板「' + nm + '」只有标签没有内容');
        else if (blocks < 1) tabLack.push(pid + ' 面板「' + nm + '」没有线框结构（只有一句文字）');
        // 账实相符防缩水：Tab 标题声明计数（如「命中规则（4）」「对话原文（4 轮）」「工作链路（3 节点）」）时，面板内实质条目不得严重缩水
        const cntM = nm.match(/[（(]\s*(\d+)\s*(?:条|轮|节点|项|个)?\s*[）)]/);
        if (cntM) {
          const declared = parseInt(cntM[1], 10);
          if (declared >= 3 && declared <= 6) {
            const tbodyM = seg.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
            const trCnt = tbodyM ? (tbodyM[1].match(/<tr\b/gi) || []).length : Math.max(0, (seg.match(/<tr\b/gi) || []).length - 1);
            const itemCnt = (seg.match(/class="[^"]*(?:wf-turn|wf-node|wf-tool-card|chat-turn|tool-card|wf-item)[^"]*"/gi) || []).length;
            const hasSvg = /<svg\b/i.test(seg);
            const actual = Math.max(trCnt, itemCnt);
            if (!hasSvg && actual < Math.min(declared, 3)) {
              tabLack.push(pid + ' 面板「' + nm + '」内容缩水：标题声明 ' + declared + ' 项，但面板仅呈现 ' + actual + ' 项（Part2 子 Tab 信息密度不得低于 Part1，且须账实相符）');
            }
          }
        }
      });
    }
  });
  if (tabLack.length) bad('SP-W-09', '多视图页面面板缺失或空壳：' + tabLack.join('；') + '（每个 Tab 面板都要有线框内容并挂 wf-pane-label 或 data-wf-pane，缺一个就会在 Demo 里变成空白页）');
  else ok('SP-W-09', '多视图页面面板齐：所有页内 Tab 均有对应线框面板且有实际结构');

  /* SP-W-10 有特征物必有决策域经验 + 高频结构类 EP 档位↔线框硬校验（支持 D0x-OVERRIDE / 经验已审视放弃 合法出口） */
  const domLack = [];
  const interactEpsReferenced = new Set();
  noStyle.split(/<h5[^>]*id="page-/).slice(1).forEach((s) => {
    const body = s.split(/<h5[^>]*id="page-/)[0];
    const idM = body.match(/(Page-\d+)/);
    const pid = idM ? idM[1] : '某页';
    const headingLine = (body.split(/<\/h5>/)[0] || '');
    const i = body.indexOf('<div class="wf-container"');
    const j = body.indexOf('<div class="wf-annotation"', i);
    const wf = i >= 0 ? body.slice(i, j > i ? j : undefined) : '';
    if (!wf) return;
    let scope = body;
    const tStart = body.search(/映射清单/);
    if (tStart >= 0) {
      const tbl = body.slice(tStart).match(/<table[\s\S]*?<\/table>/);
      if (tbl) scope = tbl[0];
    } else {
      const tbl = body.match(/<table[\s\S]*?<\/table>/);
      if (tbl) scope = tbl[0];
    }
    // 收紧 D0x-OVERRIDE 出口：每条必须附带 ≥15 字具体理由，单页上限 ≤2 个，且不得绕过 SP-D-02 动态交互对账
    const overrideRows = (scope.match(/<tr>[\s\S]*?<\/tr>/g) || []).filter((tr) => /D\d\d-OVERRIDE|经验已审视放弃/.test(tr));
    const validOverrideDomains = new Set();
    const overrideErrs = [];
    if (overrideRows.length > 2) {
      overrideErrs.push('单页 OVERRIDE/放弃经验 ' + overrideRows.length + ' 条（上限 ≤2 条，禁止批量放弃经验绕过装配）');
    }
    overrideRows.forEach((tr) => {
      const plainTr = strip(tr);
      const dm = plainTr.match(/D\d\d(?=-OVERRIDE)/g) || plainTr.match(/经验已审视放弃[（(][^）)]*(D\d\d)/g) || [];
      const reasonM = plainTr.match(/(?:OVERRIDE|经验已审视放弃)[^：:（(]*[：:（(]([^）)]+)[）)]?/);
      const reasonText = reasonM ? reasonM[1].replace(/D\d\d-EP\d+/g, '').trim() : '';
      if (reasonText.length < 15) {
        overrideErrs.push('OVERRIDE 缺少具体放弃理由（须 ≥15 字，当前仅 ' + reasonText.length + ' 字）');
      } else {
        (plainTr.match(/D\d\d/g) || []).forEach((d) => validOverrideDomains.add(d));
      }
    });
    const hasDom = (codes) => codes.some((c) =>
      new RegExp(c + '-EP\\d+').test(scope) || validOverrideDomains.has(c)
    );
    const isListPage = /page-(table|dashboard|list)/.test(body);
    const hasTable = /<table|wf-table/.test(wf);
    const need = [...overrideErrs];
    // 收集本页映射表中引用的动态交互类 EP（D04/D05/D06/D07，不再因 OVERRIDE 剔除），供 SP-D-02 交互表对账
    (scope.match(/<tr>[\s\S]*?<\/tr>/g) || []).forEach((tr) => {
      (tr.match(/D0[4567]-EP\d{2}/g) || []).forEach((ep) => interactEpsReferenced.add(ep));
    });
    // ① 筛选控件 → D-09（至少 2 条，或含合规的 D09-OVERRIDE 显式审视放弃）
    const hasFilter = /wf-datefilter|wf-prosearch|wf-basic-search/.test(wf) || (isListPage && /wf-select/.test(wf));
    if (hasFilter) {
      const n = new Set(scope.match(/D09-EP\d+/g) || []);
      const hasOverride = validOverrideDomains.has('D09');
      if (n.size < 2 && !hasOverride) need.push('有筛选控件但本页只有 ' + n.size + ' 条 D09-EPxx（至少 2 条：壳 + 触发/回显/排序，或附 ≥15 字理由标注 D09-OVERRIDE）');
    }
    // ①b 高频结构类 EP 档位 ↔ 线框 DOM 硬校验（治「表里写一套、图里画一套」）
    // D09-EP02：多条件筛选壳选型
    const m0902 = scope.match(/D09-EP02[^<]{0,48}/);
    if (m0902 && !/经验已审视放弃|OVERRIDE/.test(m0902[0])) {
      const tier = (m0902[0].match(/[①②③④⑤⑥⑦]/) || [''])[0];
      if (!tier) need.push('引用 D09-EP02 但没写档位（①②③…⑦），无法核对线框是否照档位落地');
      else if (/[④⑤]/.test(tier) && !/wf-prosearch/.test(wf)) need.push('声明 D09-EP02 ' + tier + '（复合搜索框）但线框里没有 wf-prosearch');
      else if (/[②③]/.test(tier) && (wf.match(/wf-select/g) || []).length < 2) need.push('声明 D09-EP02 ' + tier + '（行内平铺）但线框平铺下拉不足 2 个');
    }
    // D02-EP01：主列表 / 台账壳选型（① 左树+表格 / ⑥ 单列卡片流）
    const m0201 = scope.match(/D02-EP01[^<]{0,48}/);
    if (m0201 && !/经验已审视放弃|OVERRIDE/.test(m0201[0])) {
      const tier = (m0201[0].match(/[①②③④⑤⑥]/) || [''])[0];
      if (tier === '①') {
        const hasTree = /wf-tree|tree|左树|分组树|分类树|资产组|组织架构|目录树/.test(wf);
        if (!hasTree || !hasTable) need.push('声明 D02-EP01 ①（左树+高密表格）但线框缺少左树结构或表格');
      } else if (tier === '⑥' && !/wf-card|card-list/.test(wf)) {
        need.push('声明 D02-EP01 ⑥（单列卡片流）但线框里没有 wf-card 卡片流结构');
      }
    }
    // D02-EP02：新增 / 编辑容器选型（①③ 弹窗 → wf-modal / ② 抽屉 → wf-drawer；仅在非纯列表页或浮层/表单页校验）
    const isOverlayOrFormPage = !isListPage || /弹窗|抽屉|新增|编辑|新建|配置/.test(headingLine);
    const m0202 = scope.match(/D02-EP02[^<]{0,48}/);
    if (isOverlayOrFormPage && m0202 && !/经验已审视放弃|OVERRIDE/.test(m0202[0])) {
      const tier = (m0202[0].match(/[①②③④]/) || [''])[0];
      if (/[①③]/.test(tier) && !/wf-modal/.test(wf)) need.push('声明 D02-EP02 ' + tier + '（居中弹窗）但线框里没有 wf-modal 弹窗容器');
      else if (tier === '②' && !/wf-drawer/.test(wf)) need.push('声明 D02-EP02 ②（右侧抽屉）但线框里没有 wf-drawer 抽屉容器');
    }
    // D03-EP01：台账列表分页（排除 ② 局部滚动 / Top N 小表例外）
    const m0301 = scope.match(/D03-EP01[^<]{0,60}/);
    if (hasTable && m0301 && !/经验已审视放弃|OVERRIDE|②|局部滚动|Top\s*N|小表|不挂分页/.test(m0301[0])) {
      const hasPagination = /wf-pagination|wf-pg-num|共\s*[\d,]+\s*[条项]|每页\s*\d+|前往第/.test(wf);
      if (!hasPagination) need.push('声明 D03-EP01（台账分页）但线框缺少分页器（wf-pagination 或共 N 条/每页）');
    }
    // D10-EP02：批量操作（行内勾选 + 顶部批量栏）
    const m1002 = scope.match(/D10-EP02[^<]{0,48}/);
    if (hasTable && m1002 && !/经验已审视放弃|OVERRIDE/.test(m1002[0])) {
      const hasCheckbox = /type=["']checkbox["']|☐|☑|□|wf-checkbox/.test(wf);
      const hasBatchBar = /wf-toolbar|已选|批量|wf-btn-disabled|disabled/.test(wf);
      if (!hasCheckbox || !hasBatchBar) need.push('声明 D10-EP02（行内勾选+顶部批量栏）但线框缺少首列勾选框或顶部批量工具栏');
    }
    // ② 表格 → D-02 或 D-03
    if (hasTable && !hasDom(['D02', 'D03'])) need.push('有表格但缺 D-02 / D-03（壳选型或密度）');
    // ③ 表单录入 → D-07
    if (/wf-form-item|wf-form-title|wf-textarea/.test(wf) && !hasDom(['D07'])) need.push('有表单录入但缺 D-07（控件选型）');
    // ④ 批量 / 导入导出 → D-10（仅扫可见文案，避免误命中 HTML 属性）
    const wfVisibleText = strip(wf);
    if (/批量|导入|导出/.test(wfVisibleText) && !hasDom(['D10'])) need.push('有批量/导入导出但缺 D-10（入口与流程）');
    // ⑤ 危险动作 → D-05（仅扫可见文案，避免误命中 data-viz="REF / 资产未覆盖" 中的「覆盖」）
    if (/删除|停用|禁用|下线|覆盖/.test(wfVisibleText) && !hasDom(['D05'])) need.push('有删除/停用类动作但缺 D-05（拦到什么程度）');
    // ⑥ 统计 / 图表 / 可视化件 → D-11（整页看数则 D-08）
    const VIZ_PROBES = /data-viz=|wf-kpi|wf-segbar|wf-topo|wf-rank|wf-steps|wf-flow|wf-split|wf-preview|wf-objcard|wf-diagram|wf-timeline|wf-chart/;
    if (VIZ_PROBES.test(wf) && !hasDom(['D11', 'D08'])) need.push('有统计/图表件但缺 D-11 或 D-08（件型与嵌入，或标注 D11-OVERRIDE）');
    // ⑦ 页内 Tab → D-06 或 D-01
    if (/wf-tabs|wf-pane-label|data-wf-pane=/.test(wf) && !hasDom(['D06', 'D01'])) need.push('有页内 Tab 但缺 D-06 / D-01（层级与动线）');
    if (need.length) domLack.push(pid + '：' + need.join('；'));
  });
  if (domLack.length) bad('SP-W-10', '特征物缺经验或结构与声明档位不符：' + domLack.join(' ｜ ') + '（按桥协议 Step 2.5 补扫并照档位还原；经审视放弃写 D0x-OVERRIDE + 理由）');
  else ok('SP-W-10', '每页特征物经验齐备，且高频结构类 EP（D02/D03/D09/D10）档位与线框结构一致');

  /* SP-W-11 跨页动线闭合：每页批注写清「进入 / 去向」，提到的页面必须真实存在 */
  const flowLack = [];
  const specPageIds = [];
  (noStyle.match(/<h5[^>]*id="page-[^"]*"[^>]*>([\s\S]*?)<\/h5>/g) || []).forEach((h) => {
    const m = h.match(/(Page-\d{2})/);
    if (m && specPageIds.indexOf(m[1]) < 0) specPageIds.push(m[1]);
  });
  noStyle.split(/<h5[^>]*id="page-/).slice(1).forEach((s) => {
    const body = s.split(/<h5[^>]*id="page-/)[0];
    const idM = body.match(/(Page-\d{2})/);
    const pid = idM ? idM[1] : '某页';
    const secText = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const noIn = !/进入/.test(secText);
    const noOut = !/去向/.test(secText);
    if (noIn || noOut) flowLack.push(pid + ' 未写「' + (noIn ? '进入' : '') + (noIn && noOut ? ' / ' : '') + (noOut ? '去向' : '') + '」');
    const refs = (secText.match(/Page-\d{2}/g) || []).filter((x) => x !== pid);
    const ghost = refs.filter((x) => specPageIds.indexOf(x) < 0);
    if (ghost.length) flowLack.push(pid + ' 提到了不存在的页：' + Array.from(new Set(ghost)).join('、'));
  });
  if (flowLack.length) bad('SP-W-11', '跨页动线断链：' + flowLack.join('；') + '（每页批注首句写清"从 X 的哪个入口进来、办完去 Y"，提到的页必须存在）');
  else ok('SP-W-11', '跨页动线闭合：' + specPageIds.length + ' 页均写明进入 / 去向，引用页均存在');

  wr('SP-W-01~05', '表单结构 / 组件硬指标 / 可视化件声明 由 design-spec-selfcheck.sh（8 项）机检');

  /* SP-W-12 可视化件件型对账（实现 tools/viz-audit.js，数据源 件型落地契约.json）
     治「声明写 VIZ-01-A2、线框画成四张白卡」：键在册 / REF 分流 / 件数与声明对齐 / 未打标 / 形态一致 / 必写值到位 */
  const vizAudit = require('./viz-audit');
  const vres = vizAudit.audit(noStyle);
  if (vres.errors.length) bad('SP-W-12', '件型落地对账失败：' + [...new Set(vres.errors)].join('；'));
  else if (vres.skipped) ok('SP-W-12', '本说明书未出现可视化件，跳过件型对账');
  else ok('SP-W-12', '件型对账通过：' + vres.pages.length + ' 页可视化件均在册或合规走 REF 分流、件数与声明一致');

  /* SP-C */
  head('SP-C 内容一致性（Part1 与 Part2 是否对得上）');
  const t3 = html.split(/<h3[^>]*>\s*3\./)[1] || '';
  const sec3 = t3.split(/<h3[^>]*>\s*4\./)[0] || '';
  const lis = (sec3.match(/<li>[\s\S]*?<\/li>/g) || []);
  if (!sec3) bad('SP-C-01', '未定位到第 3 节体验目标');
  else {
    if (lis.length !== scenes.length) bad('SP-C-01', '目标 ' + lis.length + ' 条 ≠ 场景 ' + scenes.length + ' 条');
    else ok('SP-C-01', '目标条数 = 场景数');
    const seen = [];
    lis.forEach((li, i) => {
      const b = li.match(/<b>([\s\S]*?)<\/b>/);
      const text = strip(li);
      const title = b ? strip(b[1]) : '';
      if (!scenes.some((s) => s.name === title)) {
        bad('SP-C-01', '第 ' + (i + 1) + ' 条标题「' + title + '」不是场景名（1.2：逐字照抄，不自造短语）');
      } else seen.push(title);
      const ui = text.match(UI_WORDS);
      if (ui) bad('SP-C-02', '第 ' + (i + 1) + ' 条出现界面控件词「' + ui[0] + '」');
    });
    scenes.forEach((s) => { if (seen.indexOf(s.name) === -1) bad('SP-C-01', '场景「' + s.name + '」没有对应目标'); });
  }
  const bx = [...new Set((html.match(/<td>\s*B\d+\s*<\/td>/g) || []).map((x) => x.replace(/[^B0-9]/g, '')))];
  if (bx.length < 1) bad('SP-C-03', '未找到任何突破方向 B1..Bn');
  else if (bx.length > 8) wr('SP-C-03', '突破方向 ' + bx.length + ' 条偏多，请确认是否已收敛');
  const rows = (html.match(/<tr>[\s\S]*?<\/tr>/g) || []);
  bx.forEach((b) => {
    const row = rows.find((r) => r.indexOf('<td>' + b + '</td>') !== -1);
    if (!row) { bad('SP-C-03', '找不到 ' + b + ' 的行'); return; }
    const tds = (row.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(strip);
    const src = tds[tds.length - 1] || '';
    if (!src || src === '—') bad('SP-C-03', b + ' 缺来源');
  });
  const s62 = (html.split(/<h4[^>]*>\s*6\.2/)[1] || '').split(/<h3[^>]*>\s*7\./)[0];
  if (!s62) bad('SP-C-04', '未定位到 6.2');
  else {
    bx.forEach((b) => { if (s62.indexOf(b) === -1) bad('SP-C-03', b + ' 未在 6.2 落到场景'); });
    scenes.forEach((s) => {
      const n = s.id.replace('S', '');
      if (!new RegExp('场景\\s*' + n).test(s62)) bad('SP-C-04', '场景 ' + s.id + '「' + s.name + '」在 6.2 没有对应行');
    });
  }
  const sec5 = (html.split(/<h3[^>]*>\s*5\./)[1] || '').split(/<h2[^>]*class="part"/)[0];
  const pRows = (sec5.match(/<tr>[\s\S]*?<\/tr>/g) || []).filter((r) => /<td>P\d+<\/td>/.test(r));
  const done = new Set();
  pRows.forEach((r) => {
    const id = r.match(/<td>(P\d+)<\/td>/)[1];
    if (done.has(id)) return;
    done.add(id);
    if (!/B\d/.test(strip(r))) bad('SP-C-05', '页面 ' + id + ' 未承接任何突破点');
  });
  if (!/方案来源[：:]/.test(plainHtmlForPlan)) bad('SP-C-06', '缺「方案来源：」（用户选定 / 明示跳过），闸门不可追溯');
  else ok('SP-C-06', (planSrcM ? planSrcM[0] : '方案来源已声明'));

  /* SP-D */
  head('SP-D 自包含（六节编码契约 · 含结构化交互表与动效微契约）');
  const NEED = [
    ['SP-D-01', /交互逻辑与状态机/, '①交互逻辑与状态机'],
    ['SP-D-01', /数据口径与演示数据集/, '②数据口径与演示数据集'],
    ['SP-D-01', /组件、\s*Token 与全局样式/, '③组件、Token 与全局样式'],
    ['SP-D-01', /固定文案与状态词表/, '④固定文案与状态词表'],
    ['SP-D-01', /验收清单/, '⑤验收清单'],
    ['SP-D-01', /实现边界/, '⑥实现边界'],
  ];
  const spClean = html.replace(/<!--[\s\S]*?-->/g, '');
  const miss = [];
  const emptySecs = [];
  const secStarts = NEED.map((x) => {
    const m = spClean.match(x[1]);
    return { label: x[2], idx: m ? m.index : -1 };
  });
  secStarts.forEach((s, i) => {
    if (s.idx < 0) { miss.push(s.label); return; }
    const nextIdx = secStarts.slice(i + 1).map((n) => n.idx).find((p) => p > s.idx) || spClean.length;
    const secBody = strip(spClean.slice(s.idx, nextIdx));
    if (secBody.length < 30) emptySecs.push(s.label);
  });
  if (miss.length) bad('SP-D-01', '缺编码契约：' + miss.join('、'));
  else if (emptySecs.length) bad('SP-D-01', '编码契约存在空节（正文 <30 字，禁止只写标题凑数）：' + emptySecs.join('、'));
  else ok('SP-D-01', '六节编码契约齐备且每节均有实质内容');
  // SP-D-02 机检增强：Part3 交互与动效供给校验（要求结构化交互表覆盖页面 + 交互类 EP 对账 + ③节动效声明）
  const spTailIdx = spClean.search(/交互逻辑与状态机/);
  const spTail = spTailIdx >= 0 ? spClean.slice(spTailIdx) : '';
  const interactSecEnd = spTail.search(/数据口径与演示数据集/);
  const interactSec = interactSecEnd > 0 ? spTail.slice(0, interactSecEnd) : spTail;
  const hasInteractTable = /<table[^>]*>[\s\S]*?(触发元素|交互动作|系统响应|联动目标)[\s\S]*?<\/table>/i.test(interactSec);
  const pageIdsInSpec = Array.from(new Set((spClean.match(/id="(page-\d+)"/gi) || []).map((m) => m.match(/page-\d+/i)[0].toUpperCase())));
  const missingPageInInteract = hasInteractTable
    ? pageIdsInSpec.filter((pid) => !new RegExp(pid.replace('-', '[-_]?'), 'i').test(interactSec))
    : [];
  const missingInteractEps = hasInteractTable
    ? Array.from(interactEpsReferenced).filter((ep) => !new RegExp(ep, 'i').test(interactSec))
    : [];
  // SP-D-07 限定在 ③ 节内检查，删除裸 \d+ms（防止业务延迟指标 120ms 误放行）
  const sec3Start = spTail.search(/组件、\s*Token 与全局样式/);
  const sec3End = spTail.search(/固定文案与状态词表/);
  const sec3Body = sec3Start >= 0 ? spTail.slice(sec3Start, sec3End > sec3Start ? sec3End : undefined) : '';
  const hasMotionRef = /(design-motion|motion-dur)/i.test(sec3Body);
  const motionHits = (sec3Body.match(/(transition|translateX|cubic-bezier|prefers-reduced-motion|抽屉|弹窗|Tab|Toast)/gi) || []);
  const hasMotionSpec = hasMotionRef && new Set(motionHits.map((x) => x.toLowerCase())).size >= 2;
  if (!hasInteractTable) {
    bad('SP-D-02', '① 交互逻辑与状态机缺少结构化交互行为表（<table> 需含触发元素/交互动作/系统响应与联动目标列，供 Part3 Demo 直接还原）');
  } else if (missingPageInInteract.length || missingInteractEps.length) {
    if (missingPageInInteract.length) {
      bad('SP-D-02', '交互行为表漏覆盖页面：' + missingPageInInteract.join('、') + '（每页均须有交互与联动条目）');
    }
    if (missingInteractEps.length) {
      bad('SP-D-02', '动态交互类经验未承接到 ① 交互逻辑与状态机表：' + missingInteractEps.join('、') + '（静态线框无法还原 D04~D07 动态契约，须在交互行为表中标注对应 D0x-EPxx 的触发与响应，供 Part3 Demo 落地）');
    }
  } else {
    const epNote = interactEpsReferenced.size ? `，已承接全部 ${interactEpsReferenced.size} 条动态交互经验（D04~D07）` : '';
    ok('SP-D-02', `结构化交互行为表已覆及全部 ${pageIdsInSpec.length} 个页面${epNote}`);
  }
  if (!hasMotionSpec) {
    bad('SP-D-07', '③ 组件、Token 与全局样式缺少动效微契约（须引用 design-motion.md 并声明抽屉/弹窗/Tab/Toast 等动效时长与过渡）');
  } else {
    ok('SP-D-07', '已包含动效微契约声明（供 Part3 Demo 落地）');
  }
  // SP-D-08 机读规格契约校验（防 Part3 静默改表头/文案/组件形态/seed 状态）
  const contractM = html.match(/<script[^>]*id=["']spec-contract["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!contractM) {
    bad('SP-D-08', '缺少机读规格契约块 <script type="application/json" id="spec-contract">（须冻结 tableHeaders / fixedCopy / vizKeys / seedStates 供 Part3 自动对账，防 Demo 静默改稿）');
  } else {
    try {
      const cObj = JSON.parse(contractM[1].trim());
      const hasAnyField = ['tableHeaders', 'fixedCopy', 'vizKeys', 'seedStates'].some((k) => Array.isArray(cObj[k]) && cObj[k].length > 0);
      if (!hasAnyField) {
        bad('SP-D-08', 'spec-contract JSON 为空壳（tableHeaders / fixedCopy / vizKeys / seedStates 至少须冻结一项非空数组）');
      } else {
        ok('SP-D-08', '已冻结机读规格契约 #spec-contract（供 Part3 字段/表头/文案/状态自动对账）');
      }
    } catch (e) {
      bad('SP-D-08', 'spec-contract JSON 解析失败：' + e.message);
    }
  }
  wr('SP-D-03~06', '人检：每个数字有真源（SP-D-03）/ 责任边界句逐字（SP-D-04）/ 自测步骤可照做（SP-D-05）/ 不做清单齐（SP-D-06）');

  return finish('SP');
}

/* ============================ DEMO (Part3 EX-6.0) ============================ */
function runDemo() {
  const demoFile = process.argv[3];
  const specFile = process.argv[4];
  const demo = readOrDie(demoFile, 'node tools/gate.js demo <demo.html> <design-spec.html>');
  const spec = readOrDie(specFile, 'node tools/gate.js demo <demo.html> <design-spec.html>');

  console.log('============================================================');
  console.log(' 织雨 · Part3 高保真 Demo 准出门禁 EX-6.0（口径见 准出门禁总表.md）');
  console.log(' Demo 文件: ' + demoFile);
  console.log(' 对账依据: ' + specFile);
  console.log('============================================================');

  const demoNoCmt = demo.replace(/<!--[\s\S]*?-->/g, '');
  const demoNoStyle = demoNoCmt.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');

  // 1. 页面全量承接对账（EX-6.0-01，基于剥离注释与脚本后的真实 DOM）
  head('EX-6.0-01/02 页面与框架套头全量承接对账');
  const specPages = Array.from(new Set((spec.match(/<h5[^>]*id="(page-\d+)"/gi) || [])
    .map((m) => m.match(/page-\d+/i)[0].toUpperCase())));
  const demoPages = Array.from(new Set((demoNoStyle.match(/data-demo-page="(page-\d+)"/gi) || [])
    .map((m) => m.match(/page-\d+/i)[0].toUpperCase())));
  const missPages = specPages.filter((p) => demoPages.indexOf(p) === -1);
  if (specPages.length === 0) {
    bad('EX-6.0-01', '说明书未提取到 h5#page-0x，无法完成页面跨文件对账（请先过 gate-sp.sh）');
  } else if (missPages.length) {
    bad('EX-6.0-01', `页面遗漏（说明书 ${specPages.length} 页，Demo 缺 ${missPages.join('、')}；请为每页/抽屉/弹窗挂 data-demo-page="Page-0x"）`);
  } else {
    ok('EX-6.0-01', `全部 ${specPages.length} 个页面（${specPages.join(' / ')}）均在 Demo 中有 data-demo-page 承载`);
  }

  // 2. 页内子 Tab 全量承接防缩水对账（EX-6.0-07：兼容 button/span，并真正激活 emptyPanes 校验）
  head('EX-6.0-07 页内子 Tab 全量还原与防缩水对账');
  const specTabMatches = [];
  const specTabRe = /<(?:button|span)[^>]*data-wf-tab="([^"]+)"[^>]*>([\s\S]*?)<\/(?:button|span)>/gi;
  let tm;
  while ((tm = specTabRe.exec(spec)) !== null) {
    const label = strip(tm[2]);
    const baseLabel = label.replace(/[（(]\s*\d+[^）)]*[）)]/g, '').trim();
    specTabMatches.push({ id: tm[1], label, baseLabel });
  }
  const demoTabLabels = [];
  const demoTabRe = /<(?:button|span|a)[^>]*data-demo-tab="([^"]+)"[^>]*>([\s\S]*?)<\/(?:button|span|a)>/gi;
  while ((tm = demoTabRe.exec(demoNoStyle)) !== null) {
    demoTabLabels.push({ id: tm[1], label: strip(tm[2]) });
  }
  const demoPaneIds = Array.from(new Set((demoNoStyle.match(/data-demo-pane="([^"]+)"/gi) || [])
    .map((m) => m.match(/data-demo-pane="([^"]+)"/i)[1])));
  if (specTabMatches.length === 0) {
    ok('EX-6.0-07', '说明书无页内子 Tab，无需子 Tab 对账');
  } else {
    const missTabs = specTabMatches.filter((st) =>
      !demoTabLabels.some((dt) => dt.id === st.id || dt.label.includes(st.baseLabel))
    );
    // 激活原死代码：按平衡标签提取每个 data-demo-pane 内容，拦截空壳面板
    const emptyPanes = [];
    const dpRe = /<([a-zA-Z][\w-]*)[^>]*data-demo-pane="([^"]+)"[^>]*>/gi;
    let dpm;
    while ((dpm = dpRe.exec(demoNoStyle)) !== null) {
      const pTag = dpm[1], pId = dpm[2];
      const openEnd = dpm.index + dpm[0].length;
      let depth = 1, bRe = new RegExp('<\\/?' + pTag + '\\b[^>]*>', 'gi'), inner = '';
      bRe.lastIndex = openEnd;
      let bm;
      while ((bm = bRe.exec(demoNoStyle)) !== null && depth > 0) {
        if (bm[0].slice(0, 2).toLowerCase() === '</') depth--;
        else if (!bm[0].endsWith('/>')) depth++;
        if (depth === 0) { inner = demoNoStyle.slice(openEnd, bm.index); break; }
      }
      if (!/<(svg|canvas|table)\b/i.test(inner) && strip(inner).length < 12) emptyPanes.push(pId);
    }
    const missPanes = demoTabLabels.filter((dt) => demoPaneIds.indexOf(dt.id) === -1).map((dt) => dt.label);
    const fakeShell = /(暂无更多演示数据|敬请期待|其余同上|此处略|待补充|待完善)/.test(demoNoStyle);
    if (missTabs.length) {
      bad('EX-6.0-07', '页内子 Tab 遗漏：' + missTabs.map((t) => t.label).join('、'));
    } else if (missPanes.length) {
      bad('EX-6.0-07', '子 Tab 缺少对应 data-demo-pane 面板：' + missPanes.join('、'));
    } else if (emptyPanes.length) {
      bad('EX-6.0-07', '子 Tab 面板为空壳（无图形/表格且正文 <12 字）：' + emptyPanes.join('、'));
    } else if (fakeShell) {
      bad('EX-6.0-07', '检测到“暂无更多演示数据 / 敬请期待 / 其余同上 / 待补充”空壳敷衍文案，违反子 Tab 全量还原铁律');
    } else {
      ok('EX-6.0-07', `全部 ${specTabMatches.length} 个页内子 Tab（${specTabMatches.map((t) => t.label).join(' / ')}）均已还原且非空壳`);
    }
  }

  // 3. 可视化件全量承接对账（EX-6.0-06 / 09：基于剥离注释/脚本的真实 DOM）
  head('EX-6.0-06/09 可视化件（VIZ-* 与 REF）全量落地对账');
  const specBodyOnly = spec
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<details[^>]*class="[^"]*sec-fold[^"]*"[^>]*>[\s\S]*?<\/details>/gi, '')
    .replace(/<code[^>]*>[\s\S]*?<\/code>/gi, '');
  const specViz = (specBodyOnly.match(/data-viz="([^"]+)"/gi) || []).map((m) => m.match(/data-viz="([^"]+)"/i)[1]);
  const demoViz = (demoNoStyle.match(/data-viz="([^"]+)"/gi) || []).map((m) => m.match(/data-viz="([^"]+)"/i)[1]);
  if (specViz.length === 0) {
    ok('EX-6.0-06', '说明书无可视化件声明');
  } else {
    const specCatalogKeys = [...new Set(specViz.filter((k) => /^(VIZ2-|VIZ-\d)/i.test(k)))];
    const missCatalogKeys = specCatalogKeys.filter((k) => demoViz.indexOf(k) === -1);
    if (demoViz.length < specViz.length) {
      bad('EX-6.0-06', `可视化件数量不足（说明书 ${specViz.length} 件 [${specViz.join(', ')}]，Demo 仅 ${demoViz.length} 件）`);
    } else if (missCatalogKeys.length) {
      bad('EX-6.0-06', `在册可视化资产未按原键名落地（禁止用 REF 或普通组件顶替 Catalog 资产）：缺失 ${missCatalogKeys.join('、')}`);
    } else {
      ok('EX-6.0-06', `可视化件数量与 Catalog 键名均齐全（Demo ${demoViz.length} 件 ≥ 说明书 ${specViz.length} 件：${specViz.join(' / ')}）`);
    }
  }

  // 4. 按钮禁红与视觉降噪（EX-6.0-04）
  head('EX-6.0-04 视觉降噪与按钮禁红安全带');
  const redBtn = /class="[^"]*(btn-danger|danger-btn)[^"]*"/i.test(demoNoStyle)
    || /<button[^>]*style="[^"]*background(?:-color)?\s*:\s*(?:#cf171d|#d9363e|#f52727|red)[^"]*"/i.test(demoNoStyle);
  if (redBtn) bad('EX-6.0-04', '检测到红色实心危险按钮，违反全系统按钮禁红铁律');
  else ok('EX-6.0-04', '无红色实心按钮，符合柔和语义降噪规范');

  // 5. 演示态切换器与异常兜底（EX-6.0-05：要求真实 data-demo-state 属性，防止英文单词 empty 误放行）
  head('EX-6.0-05 异常安全带与演示态切换器');
  const hasChrome = /data-demo-chrome="true"/i.test(demoNoStyle);
  const hasStates = /data-demo-state\s*=/i.test(demoNoStyle);
  if (!hasChrome || !hasStates) {
    bad('EX-6.0-05', '缺少内置可折叠「演示态切换器」（须在真实 DOM 挂 data-demo-chrome="true" 及 data-demo-state 状态切换按钮）');
  } else {
    ok('EX-6.0-05', '已内置可折叠演示态切换器（data-demo-chrome="true" + data-demo-state），支持多异常态实时演练');
  }

  // 6. 交互行为与动效落地（EX-6.0-10）
  head('EX-6.0-10 真实交互闭环、动效 Token 与零死链校验');
  const hasMotionVars = /--motion-dur-/.test(demoNoCmt) && /prefers-reduced-motion/.test(demoNoCmt);
  const scriptBlocks = (demoNoCmt.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || []).join('\n').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const hasAppState = /AppState|addEventListener/.test(scriptBlocks);
  const deadHref = /href\s*=\s*["'](#|javascript:void\(0\))["']/i.test(demoNoStyle);
  if (!hasMotionVars) {
    bad('EX-6.0-10', '缺少 design-motion.md 标准动效 Token（--motion-dur-* 与 prefers-reduced-motion 降级）');
  } else if (!hasAppState) {
    bad('EX-6.0-10', '未检测到交互状态机或事件绑定逻辑，疑似静态壳');
  } else if (deadHref) {
    bad('EX-6.0-10', '检测到 href="#" 空锚点，违反零死按钮铁律（请改用 button 语义或真实交互事件）');
  } else {
    ok('EX-6.0-10', '已接入 design-motion.md 动效 Token + 响应式交互脚本，且无 href="#" 死链');
  }

  // 7. 机读规格契约逐项对账（EX-6.0-11：拦截 Demo 静默改表头/文案/可视化件型/seed 状态）
  head('EX-6.0-11 说明书机读契约 #spec-contract 逐项对账（防静默改稿）');
  const specContractM = spec.match(/<script[^>]*id=["']spec-contract["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!specContractM) {
    wr('EX-6.0-11', '说明书未含 #spec-contract 机读契约块（旧稿跳过字段级自动对账；新稿须由 SP-D-08 强制冻结）');
  } else {
    try {
      const c = JSON.parse(specContractM[1].trim());
      const contractMiss = [];
      const demoPlainAll = strip(demoNoStyle) + ' ' + demoNoCmt;
      (c.tableHeaders || []).forEach((h) => {
        if (h && demoPlainAll.indexOf(h) < 0) contractMiss.push(`表头「${h}」`);
      });
      (c.fixedCopy || []).forEach((t) => {
        if (t && demoPlainAll.indexOf(t) < 0) contractMiss.push(`固定文案「${t}」`);
      });
      (c.seedStates || []).forEach((st) => {
        const val = typeof st === 'string' ? st : (st && st.state ? st.state : '');
        if (val && demoPlainAll.indexOf(val) < 0) contractMiss.push(`状态快照「${val}」`);
      });
      (c.vizKeys || []).forEach((vk) => {
        if (vk && demoViz.indexOf(vk) < 0) contractMiss.push(`可视化件「${vk}」`);
      });
      if (contractMiss.length) {
        bad('EX-6.0-11', 'Demo 偏离说明书冻结契约（严禁静默改表头/文案/状态/件型；若受组件库限制必须变更须先回写说明书）：缺失或被篡改 ' + contractMiss.slice(0, 8).join('、'));
      } else {
        ok('EX-6.0-11', 'Demo 与说明书 #spec-contract 契约 100% 对账一致（表头/文案/状态/可视化件型无静默漂移）');
      }
    } catch (e) {
      bad('EX-6.0-11', '说明书 #spec-contract JSON 格式损坏：' + e.message);
    }
  }

  return finish('EX-6.0 (Demo)');
}

function finish(tag) {
  console.log('\n============================================================');
  if (fail === 0) {
    console.log('🎉 ' + tag + ' 机检通过' + (warn ? '（另有 ' + warn + ' 项人检提示，交付时需人工核对）' : '') + '。');
    process.exit(0);
  }
  console.log('🚫 ' + tag + ' 未通过（' + fail + ' 项）。按编号退回对应环节，不许带病往下一步。');
  process.exit(1);
}

if (MODE === 'ex') runEX();
else if (MODE === 'sp') runSP();
else if (MODE === 'demo') runDemo();
else {
  console.log('用法: node tools/gate.js <ex|sp|demo> <参数...>');
  process.exit(2);
}
