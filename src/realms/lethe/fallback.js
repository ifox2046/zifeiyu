import { sanitizeLetheStageOutput } from '../../core/llm.js';

const UTILITARIAN_WORDS = [
  'KPI', 'OKR', 'DDL', 'TODO', 'FIXME', 'PM', 'PRD', 'ROI',
  'Q1', 'Q2', 'Q3', 'Q4',
  '截止', '汇报', '复盘', '进度', '目标', '待办', '任务', '安排',
  '对齐', '排期', '会议', '开会', '周报', '月报', '日报', '指标',
  '交付', '上线', '审批', '预算', '客户', '老板', '领导', '同事',
  '甲方', '乙方', '提交', '完成', '跟进', '提醒', '记住', '记得',
  '别忘', '别忘了', '务必', '计划', '清单', '需求', '评审', '确认',
  '核对', '达成', '采购', '报销', '打卡', '缴费', '还款', '取快递',
  '发邮件', '回微信', '打电话', '买药', '买菜'
];

const COMMON_SURNAMES =
  '赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴郁胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍郤璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公';

const PERSONAL_NAME_RE = new RegExp(
  `(?:(?:^|[\\s，、,。！？；：:「」“”"()（）和与跟给对找向让叫请帮带陪问])|(?:碰见|遇见|见到|看见|找到|遇到|约了|联系|告诉|通知|提醒))` +
    `(?:[${COMMON_SURNAMES}][\\u4e00-\\u9fa5]{1,2}|[小老][\\u4e00-\\u9fa5]|(?:[${COMMON_SURNAMES}](?:总|哥|姐|叔|姨|老师|经理|主任|同学|博士)))`,
  'g'
);

const ACTIONABLE_TODO_CLAUSE_RE =
  /(?:记得|别忘|务必|需要去?|必须|得去|要去|确认|核对|联系|发给|抄送|买[东西药菜票书水饭]|取快递|寄快递|寄到|寄给|送到|发到|带到|转给|交给|回电|回复|办理|缴纳|预约|订票|打卡|报销|签字|收尾|落实|同步|推进)/;

const MOOD_RULES = [
  { pattern: /累|疲惫|倦|困|熬夜|加班|撑不住|耗尽/, prose: '身体沉入暮色，倦意比言语更早落下。' },
  { pattern: /焦虑|担心|紧张|怕|慌|压力|来不及|急/, prose: '风在窗棂外催促，心绪一时悬而未落。' },
  { pattern: /烦|生气|愤怒|讨厌|崩溃|郁闷|委屈/, prose: '胸口有微薄的燥热，过一会儿便像雾气散去。' },
  { pattern: /难过|伤心|失落|孤单|空虚|想哭|遗憾/, prose: '屋里静了片刻，似有旧雨轻轻沾湿衣角。' },
  { pattern: /开心|高兴|欣喜|轻松|满足|温柔|喜欢|期待/, prose: '日色在案前停了一会儿，微暖而不必留名。' },
  { pattern: /思考|想法|灵感|觉得|也许|或许|沉默/, prose: '几个念头浮出水面，很快又归于平缓的涟漪。' }
];

/**
 * 96 curated Zhuangzi & shanshui poetic remnants (24 per mood pool),
 * every entry strictly <= 20 Unicode characters with zero utilitarian content.
 */
export const STAGE_3_FRAGMENT_POOLS = {
  // 庄子坐忘 · 逍遥游 · 齐物论 (24)
  zhuangzi: [
    '蝶梦犹未醒，苔痕上阶绿',
    '暮色沉竹影，鱼相忘于江',
    '虚室生微白，万籁各自静',
    '不系之舟去，水阔任浮沉',
    '坐忘归无何，清风满衣袖',
    '北冥云色远，尘念化轻烟',
    '心斋无一物，秋水自澄明',
    '天地原无言，四时各自流',
    '形如枯木静，心似寒灰凉',
    '大泽藏山去，半夜已无踪',
    '得意忘言后，孤松立晚风',
    '濠梁观水去，不辩鱼与我',
    '逍遥无所待，孤云独往还',
    '万物皆刍狗，清溪照落花',
    '朝菌不知晦，微风过竹林',
    '物化无留迹，空潭印月痕',
    '无用之大木，静立广漠野',
    '曳尾涂中去，不羡庙堂尊',
    '解衣盘礴坐，纸外皆苍茫',
    '齐物归寥廓，一苇渡寒烟',
    '梦为胡蝶去，醒来枕畔凉',
    '忘足履之适，忘腰带自宽',
    '独与天地往，疏星落寒塘',
    '天籁起空谷，吹万不同声'
  ],
  // 夜雨 · 倦意 · 孤灯 · 失落 (24)
  rain: [
    '旧雨落空阶，未问归期',
    '灯影摇虚室，残茶冷未收',
    '檐角滴微凉，半窗云已远',
    '夜雨打芭蕉，青灯渐欲微',
    '孤舟泊寒水，细雨湿芦花',
    '湿雾沉山脚，一灯照空庭',
    '残更听落叶，案上墨已干',
    '微雨过池塘，青萍各自散',
    '冷雨敲疏竹，幽人早闭门',
    '暮雨洗苔石，庭前无客踪',
    '长夜灯花落，寒烟绕旧窗',
    '小雨沾衣袖，孤云不肯归',
    '雨声沉屋瓦，睡意如潮生',
    '半盏残茶凉，窗外雾正浓',
    '湿云低古渡，舟子已无言',
    '秋雨滴青瓦，万事皆模糊',
    '檐水滴阶前，一夜听无名',
    '细雨归深林，微灯灭复明',
    '夜凉书卷合，雨雾满空廊',
    '幽雨润苍苔，旧事随水逝',
    '残香消静夜，微雨落寒溪',
    '江雨暮苍茫，孤帆入远烟',
    '雨歇山色淡，庭树滴余凉',
    '一枕江南雨，醒时影已空'
  ],
  // 松风 · 苇岸 · 焦虑释怀 · 远去 (24)
  wind: [
    '纸上尘微，一阵松风散',
    '水月本无痕，何处惹秋声',
    '一念随烟去，山空鸟不鸣',
    '晚风过苇岸，白露沾青石',
    '疏钟沉远雾，万物各自闲',
    '浮萍逐流水，不记旧时春',
    '孤云出岫去，忘却来时路',
    '长风吹大野，尘沙落无声',
    '秋风扫落叶，空阶自清朗',
    '松涛起远壑，吹散案头云',
    '野渡无人处，风吹舟自横',
    '微风拂水面，细纹旋即平',
    '清风过竹径，暑气一时消',
    '雁影穿云去，天高不留痕',
    '寒风摇枯苇，白鹭起沙洲',
    '风止林泉静，残霞落远山',
    '轻舟过万重，回头已苍烟',
    '一阵荷风过，满池碎玉凉',
    '霜风凋老叶，寒枝见晴空',
    '云卷又云舒，原不系心头',
    '晚风吹散雾，远峰淡如眉',
    '流水向东去，不曾为石留',
    '松风洗旧尘，天际一星明',
    '风过寒潭面，清光自往来'
  ],
  // 空山 · 静观 · 墨痕 · 日常淡泊 (24)
  mountain: [
    '墨淡不成字，清溪自东流',
    '霜叶浮寒水，孤舟泊无名',
    '松间生薄霭，案头灰已凉',
    '微澜消岸曲，天色淡如纸',
    '空山新雨后，苔色上青石',
    '白露沾芳草，幽林鸟自啼',
    '远山含浅黛，平湖净无波',
    '竹影扫阶尘，月色满空庭',
    '青松立绝壁，闲云绕半峰',
    '秋水共天淡，孤亭坐晚晴',
    '石泉流细响，幽草自芬芳',
    '日色移花影，清闲无一事',
    '苍山收暮霭，白鹤下平田',
    '溪声入静耳，山色满虚窗',
    '梅影横斜处，暗香浮冷月',
    '柴门临碧水，落日照芦花',
    '寒潭澄似镜，倒映数峰青',
    '古木垂清荫，微凉生石床',
    '雪霁千峰白，孤烟起远村',
    '晴岚浮翠微，山径少人行',
    '清霜铺野径，晨光淡如水',
    '幽兰生深谷，不为无人开',
    '沙鸥眠暖岸，春水绿于蓝',
    '一卷无字书，摊开对远山'
  ]
};

export const ALL_STAGE_3_FRAGMENTS = [
  ...STAGE_3_FRAGMENT_POOLS.zhuangzi,
  ...STAGE_3_FRAGMENT_POOLS.rain,
  ...STAGE_3_FRAGMENT_POOLS.wind,
  ...STAGE_3_FRAGMENT_POOLS.mountain
];

function hashString(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function inferFragmentMood(content) {
  if (/累|疲惫|倦|困|熬夜|加班|难过|伤心|失落|孤单|想哭|雨|夜|冷/.test(content)) {
    return 'rain';
  }
  if (/焦虑|担心|紧张|怕|慌|压力|来不及|急|烦|生气|愤怒|崩溃|截止|KPI|OKR|汇报/.test(content)) {
    return 'wind';
  }
  if (/梦|忘|自由|意义|人生|时间|生死|虚无|执念|放下|庄子|宇宙|活着/.test(content)) {
    return 'zhuangzi';
  }
  return 'mountain';
}

export function degradeToStage2Local(content) {
  const original = String(content || '').trim();
  if (!original) {
    return '曾有一丝未名之念，如今只余淡影。';
  }

  const matchedMoods = MOOD_RULES.filter((rule) => rule.pattern.test(original)).map((r) => r.prose);

  const rawClauses = original
    .split(/[。！？!?\n；;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const nonTodoClauses = rawClauses.filter((clause) => !ACTIONABLE_TODO_CLAUSE_RE.test(clause));

  const stripped = nonTodoClauses
    .join('。')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b[\w.-]+@[\w.-]+\.\w+\b/g, '')
    .replace(/^\s*(?:[-*•]|\d+[.)、])\s*(?:\[[ xX]\]\s*)?/gm, '')
    .replace(/\d{2,4}[-/.年]\d{1,2}(?:[-/.月]\d{1,2}日?)?/g, '')
    .replace(/\d{1,2}:\d{2}(?::\d{2})?/g, '')
    .replace(/(?:今天|明天|后天|昨天|本周|下周|月底|年底|周一|周二|周三|周四|周五|周六|周日|星期[一二三四五六日天]|上午|下午|晚上|凌晨)\S{0,2}/g, '')
    .replace(
      /[¥$€£]?\s*\d+(?:[.,]\d+)?\s*(?:%|万元|亿元|元|块|角|分|万|亿|美元|美金|欧元|港币|人民币|小时|分钟|秒|天|周|个月|月|年|个|次|份|项|条|人|页|字)?/g,
      ''
    )
    .replace(PERSONAL_NAME_RE, ' ')
    .replace(new RegExp(UTILITARIAN_WORDS.join('|'), 'gi'), '')
    .replace(/[A-Za-z0-9_@#]+/g, '');

  const clauses = stripped
    .split(/[。！？!?\n；;]+/)
    .map((part) =>
      part
        .replace(/^[\s，、,：:「」“”"()（）\-元块万亿的了给和与把]+|[\s，、,：:「」“”"()（）\-的了]+$/g, '')
        .trim()
    )
    .filter((part) => Array.from(part).length >= 4);

  const softened = clauses.slice(0, 2).map((clause) => {
    const chars = Array.from(clause);
    return chars.length > 18 ? `${chars.slice(0, 14).join('')}……` : clause;
  });

  if (matchedMoods.length > 0 && softened.length > 0) {
    return `${softened[0]}。${matchedMoods[0]}`;
  }
  if (matchedMoods.length > 0) {
    return matchedMoods.slice(0, 2).join('');
  }
  if (softened.length > 0) {
    return `${softened.join('，')}，其余细节已随风淡去。`;
  }
  if (rawClauses.length > nonTodoClauses.length) {
    return '曾记下几桩琐碎交代与名姓，如今眉目已淡，只剩纸上一缕平淡余温。';
  }
  return '原先记下的事已辨不清眉目，只余纸上一缕平淡余温。';
}

export function degradeToStage3Local(content, seed = 0.5, avoidFragments) {
  const mood = inferFragmentMood(content);
  const primaryPool = STAGE_3_FRAGMENT_POOLS[mood];
  const baseHash = hashString(String(content || '')) + Math.floor(seed * 10_000);

  const freshPrimary = avoidFragments?.size
    ? primaryPool.filter((line) => !avoidFragments.has(line))
    : primaryPool;

  if (freshPrimary.length > 0) {
    return sanitizeLetheStageOutput(freshPrimary[baseHash % freshPrimary.length] || primaryPool[0], 3);
  }

  const freshGlobal = avoidFragments?.size
    ? ALL_STAGE_3_FRAGMENTS.filter((line) => !avoidFragments.has(line))
    : ALL_STAGE_3_FRAGMENTS;

  const pool = freshGlobal.length > 0 ? freshGlobal : primaryPool;
  return sanitizeLetheStageOutput(pool[baseHash % pool.length] || primaryPool[0], 3);
}
