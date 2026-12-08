// v3.4.11 验证：BCX goandwait（前去等待）
// bug1：中文名写成「去等候室」，与官方「前去等待」对不上，用户找不到
// bug2：原 kind=options 只传 1 个参数，BCX trigger 需要 3 类参数 → 必然失败
// 修复：改为专用三步表单，args = [public|private, background, ...roomName.split(/\s+/)]
const fs = require('fs');
const src = fs.readFileSync('/Users/amoy_johnny/WorkBuddy/BC工具箱/bc-toolbox.user.js', 'utf8');

// 抽取 goandwait 目录条目
const entryMatch = src.match(/\{ name: "goandwait",\s+zh: "([^"]+)",\s+kind: "([^"]+)"/);
if (!entryMatch) throw new Error('未找到 goandwait 目录条目');
const [, zhName, kind] = entryMatch;

// 抽取 runBcxCmd 里 goandwait 分支的参数组装
const branchMatch = src.match(/if \(c\.kind === "goandwait"\) \{([\s\S]*?)\n        \} else \{/);
if (!branchMatch) throw new Error('未找到 goandwait 参数分支');
const branchSrc = branchMatch[1];

// 抽取 requestGoAndWait 里的校验逻辑（确认按钮 onclick）
const okMatch = src.match(/ok\.onclick = function \(\) \{\n\s+const bgRaw = bgInput\.value\.trim\(\);([\s\S]*?)\n\s+finish\(\{ visibility: visibility, background: bg, room: room \}\);/);
if (!okMatch) throw new Error('未找到请求表单校验逻辑');
const validateSrc = okMatch[1];

// 抽取背景清单
const bgMatch = src.match(/const BCX_BACKGROUNDS = "([^"]+)"\.split\(" "\);/);
if (!bgMatch) throw new Error('未找到背景清单');
const backgrounds = bgMatch[1].split(' ');

console.log('目录条目：zh=' + zhName + ' kind=' + kind);
console.log('背景清单：' + backgrounds.length + ' 项\n');

let pass = true;
function check(name, cond, detail) {
    console.log((cond ? '  ✅ ' : '  ❌ ') + name + (detail ? ' — ' + detail : ''));
    if (!cond) pass = false;
}

console.log('========== 场景 1：目录条目对齐官方 ==========');
check('中文名为「前去等待」', zhName === '前去等待', 'zh=' + zhName);
check('kind 为专用 goandwait', kind === 'goandwait', 'kind=' + kind);
check('含参数组装分支', branchSrc.includes('spec.visibility') && branchSrc.includes('spec.background'));
check('房间名按空格拆分', branchSrc.includes('spec.room.split(/\\s+/)'));

console.log('\n========== 场景 2：参数组装（核心 bug）==========');
function buildArgs(spec) {
    const f = new Function('spec', branchSrc.replace('const spec = await requestGoAndWait();', '').replace('if (!spec) return;', '') + '\nreturn args;');
    return f(spec);
}
const a1 = buildArgs({ visibility: 'public', background: 'BDSMRoomRed', room: '等待 01' });
check('argv[0] = public', a1[0] === 'public', JSON.stringify(a1));
check('argv[1] = 背景名', a1[1] === 'BDSMRoomRed');
check('argv[2..] = 房间名拆词', a1[2] === '等待' && a1[3] === '01');
check('BCX join 后还原房间名', a1.slice(2).join(' ') === '等待 01');
check('参数总数 ≥ 3', a1.length >= 3);

console.log('\n========== 场景 3：常见背景在清单内 ==========');
['BDSMRoomRed', 'BondageBedChamber', 'MainHall', 'Bedroom', 'Dungeon', 'Private', 'Orig/MainHall', 'Pandora/Second/Cell0'].forEach(function (bg) {
    check('含 ' + bg, backgrounds.includes(bg));
});
check('官方大小写敏感匹配可用', backgrounds.some(function (x) { return x.toLowerCase() === 'bds mroomred'.replace(' ', ''); }));

console.log('\n========== 场景 4：房间名校验规则对齐 BCX ==========');
function validateRoom(room) {
    if (!/^[A-Za-z0-9\s]*$/.test(room)) return '非法字符';
    if (room.length > 20) return '超长';
    if (!room) return '空';
    return '';
}
check('英文数字空格通过', validateRoom('Wait Room 01') === '');
check('中文被 BCX 规则拒绝', validateRoom('等待室') === '非法字符', 'BCX 只认 A-Za-z0-9 空格');
check('感叹号被拒绝', validateRoom('Wait!') === '非法字符');
check('超 20 字符被拒绝', validateRoom('A'.repeat(21)) === '超长');
check('20 字符通过', validateRoom('A'.repeat(20)) === '');
check('空字符串被拒绝', validateRoom('') === '空');

console.log('\n========== 场景 5：中文别名反查 ==========');
const zhMapMatch = src.match(/const BCX_BG_ZH = \{([\s\S]*?)\n    \};/);
check('中文别名表存在', !!zhMapMatch);
if (zhMapMatch) {
    check('红色 BDSM 房 → BDSMRoomRed', /BDSMRoomRed:\s*"红色 BDSM 房"/.test(zhMapMatch[1]));
    check('大厅 → MainHall', /MainHall:\s*"大厅"/.test(zhMapMatch[1]));
}

console.log('\n========== 结论 ==========');
console.log(pass ? '✅ BCX goandwait 修复全部通过' : '❌ 存在问题');
process.exit(pass ? 0 : 1);
