// v3.4.10 验证：反束缚表情人名 + 留空静默
// bug1：表情主语写死 Player.Name（账号实名 Elizabeth），应为聊天显示的 Nickname（Mebius QQ）
// bug2：自定义文字留空时仍发默认瞪视表情 + [BC] 本地提示，期望完全静默
const fs = require('fs');
const src = fs.readFileSync('/Users/amoy_johnny/WorkBuddy/BC工具箱/bc-toolbox.user.js', 'utf8');

function extractFn(source, name) {
    const idx = source.indexOf('function ' + name + '(');
    if (idx < 0) throw new Error('未找到 ' + name);
    let depth = 0, started = false, i = idx;
    for (; i < source.length; i++) {
        const c = source[i];
        if (c === '{') { depth++; started = true; }
        else if (c === '}') { depth--; if (started && depth === 0) { i++; break; } }
    }
    return source.slice(idx, i);
}

const FN_DISPLAY = extractFn(src, 'ltDisplayName');
const FN_EMOTE = extractFn(src, 'ltAntiRestraintEmote');
console.log('已抽取 ltDisplayName / ltAntiRestraintEmote\n');

// 抠出 ltDoEscape 里 setTimeout 内「发消息」那段真实逻辑
const t0 = src.indexOf('const custom = getEscapeEmoteText();', src.indexOf('function ltDoEscape'));
const t1 = src.indexOf('} catch (e) { /* ignore */ }', t0);
const notifySrc = src.slice(t0, t1);
if (!notifySrc.includes('hasCustom')) throw new Error('未抽到留空静默逻辑');
console.log('已抽取发消息逻辑（' + notifySrc.length + ' 字符）\n');

function makeEnv(opts) {
    const code = `
        var CurrentScreen = 'ChatRoom';
        var Player = ${JSON.stringify(opts.player)};
        var sent = [], locals = [];
        function ServerSend(type, data) { sent.push({ type: type, data: data }); }
        function ChatRoomSendLocal(msg) { locals.push(msg); }
        function getEscapeEmoteText() { return ${JSON.stringify(opts.custom)}; }
        function getAntiRestraintAnnounce() { return ${opts.announce ? 'true' : 'false'}; }
        function t(key, vars) { return key.replace('{item}', vars.item); }
        ${FN_DISPLAY}
        ${FN_EMOTE}
        var anySucceeded = ${opts.success ? 'true' : 'false'};
        var itemName = ${JSON.stringify(opts.item)};
        var restrainer = ${JSON.stringify(opts.restrainer)};
        ${notifySrc}
        return { sent: sent, locals: locals, display: ltDisplayName(Player) };
    `;
    return new Function(code)();
}

let pass = true;
function check(name, cond, detail) {
    console.log((cond ? '  ✅ ' : '  ❌ ') + name + (detail ? ' — ' + detail : ''));
    if (!cond) pass = false;
}

const player = { Name: 'Elizabeth', Nickname: 'Mebius QQ', MemberNumber: 123 };

console.log('========== 场景 1：有昵称 → 表情主语用昵称，不用实名 ==========');
const e1 = makeEnv({ player, custom: 'glares at {restrainer} as the {item} falls away.', announce: true, success: true, item: '棒棒糖', restrainer: '瑟瑟猫狗' });
check('显示名取昵称', e1.display === 'Mebius QQ', 'display=' + e1.display);
check('发送了 1 条动作', e1.sent.length === 1);
check('主语是 Mebius QQ', e1.sent[0].data.Content.indexOf('Mebius QQ glares') === 0, e1.sent[0].data.Content);
check('不含实名 Elizabeth', e1.sent[0].data.Content.indexOf('Elizabeth') < 0);
check('{restrainer} 已替换', e1.sent[0].data.Content.indexOf('瑟瑟猫狗') >= 0);
check('{item} 已替换', e1.sent[0].data.Content.indexOf('棒棒糖') >= 0);
check('本地提示 1 条', e1.locals.length === 1);

console.log('\n========== 场景 2：自定义文字留空 → 完全静默 ==========');
const e2 = makeEnv({ player, custom: '', announce: true, success: true, item: '棒棒糖', restrainer: '瑟瑟猫狗' });
check('不发房间表情', e2.sent.length === 0, 'sent=' + e2.sent.length);
check('不发 [BC] 本地提示', e2.locals.length === 0, 'locals=' + e2.locals.length);

console.log('\n========== 场景 3：只有空格也算留空 ==========');
const e3 = makeEnv({ player, custom: '   ', announce: true, success: true, item: '棒棒糖', restrainer: '瑟瑟猫狗' });
check('纯空格静默', e3.sent.length === 0 && e3.locals.length === 0);

console.log('\n========== 场景 4：无昵称 → 回退实名 ==========');
const e4 = makeEnv({ player: { Name: 'Elizabeth', MemberNumber: 123 }, custom: 'glares at {restrainer}.', announce: true, success: true, item: '棒棒糖', restrainer: '瑟瑟猫狗' });
check('无昵称回退 Name', e4.display === 'Elizabeth');
check('主语是 Elizabeth', e4.sent[0].data.Content.indexOf('Elizabeth glares') === 0);

console.log('\n========== 场景 5：解除失败 → 即便有文字也不发提示 ==========');
const e5 = makeEnv({ player, custom: 'glares.', announce: true, success: false, item: '棒棒糖', restrainer: '瑟瑟猫狗' });
check('失败时无表情', e5.sent.length === 0);
check('失败时无提示', e5.locals.length === 0);

console.log('\n========== 场景 6：留空但关闭表情开关 → 仍静默 ==========');
const e6 = makeEnv({ player, custom: '', announce: false, success: true, item: '棒棒糖', restrainer: '瑟瑟猫狗' });
check('依然完全静默', e6.sent.length === 0 && e6.locals.length === 0);

console.log('\n========== 结论 ==========');
console.log(pass ? '✅ 反束缚人名+静默修复全部通过' : '❌ 存在问题');
process.exit(pass ? 0 : 1);
